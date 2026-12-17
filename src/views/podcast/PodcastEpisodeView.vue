<script setup lang="ts">
import {
  addPodcastEpisodeBookmark,
  createPodcastShowBookmark,
  getPodcastBookmarks,
  getPodcastEpisode,
  getPodcastShowBookmarks,
  removePodcastEpisodeBookmark,
  removePodcastShowBookmark,
  setPodcastRating,
  deletePodcastRating,
} from '@/api/podcast'
import { Bookmark, Check, Flag, Headphones } from 'lucide-vue-next'
import RatingControl from '@/components/shared/RatingControl.vue'
import ContentReportDialog from '@/components/shared/ContentReportDialog.vue'
import { submitContentReport, type SubmitReportReasonInput } from '@/api/reports'
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { PodcastEpisode } from '@/types'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { usePlayerStore } from '@/stores/player'
import PButton from '@/components/ui/PButton.vue'
import PodcastShownotes from '@/components/podcast/PodcastShownotes.vue'
import CommentSideSheet from '@/components/comment/CommentSideSheet.vue'
import PDiscussionFAB from '@/components/ui/PDiscussionFAB.vue'
import { useContentLifecycle } from '@/composables/useContentLifecycle'
import { writePodcastProgress } from '@/composables/usePodcastProgress'
import { buildCanonicalUrl, buildMetaDescription, usePageMeta } from '@/composables/usePageMeta'

const authStore = useAuthStore()
const feedStore = useFeedStore()
const player = usePlayerStore()
const lifecycle = useContentLifecycle()
const route = useRoute()
const { setPageMeta, restorePageMeta } = usePageMeta()
const ratingsEnabled = import.meta.env.VITE_PODCAST_RATINGS_ENABLED !== 'false'
const showRoute = (slug: string) => (route.path.startsWith('/podcasts') ? `/podcasts/show/${slug}` : `/show/${slug}`)
const ep = ref<PodcastEpisode | null>(null)

watch(
  ep,
  (current) => {
    if (!current) {
      restorePageMeta()
      return
    }
    const epTitle = current.post?.title?.trim() || current.channel?.name?.trim() || current.id
    const cover = episodeCover(current)
    setPageMeta({
      title: `${epTitle} - 播客`,
      description: buildMetaDescription(current.post?.summary || current.post?.content, epTitle),
      canonical: buildCanonicalUrl(showRoute(current.channel?.slug || '') === `/show/${current.channel?.slug || ''}`
        ? `/episode/${encodeURIComponent(current.id)}`
        : `/podcasts/episode/${encodeURIComponent(current.id)}`),
      image: cover || undefined,
      publishedAt: current.post?.published_at || current.created_at,
      updatedAt: current.post?.updated_at,
      ogType: 'article',
      schemaType: 'PodcastEpisode',
    })
  },
  { immediate: true },
)
const loading = ref(true)
const error = ref('')
const actionMessage = ref('')
const reportDialogOpen = ref(false)
const ratingLoading = ref(false)
const ratingError = ref('')
const commentsOpen = ref(false)
const commentCount = ref<number | undefined>(undefined)
const isFavorited = ref(false)
const isListenLater = ref(false)
const isSubscribed = ref(false)
const favoriteBookmarkId = ref<string | null>(null)
const listenLaterBookmarkId = ref<string | null>(null)
const showBookmarkId = ref<string | null>(null)
const coverFailed = ref(false)
const episodeContentAnchor = ref<HTMLElement | null>(null)
let latestRequest = 0

watch(() => [route.params.id, authStore.token, authStore.user?.id] as const, ([id]) => {
  if (typeof id === 'string' && id) void loadEpisode(id)
}, { immediate: true })

async function loadEpisode(id: string) {
  const request = ++latestRequest
  ep.value = null
  isFavorited.value = false
  isListenLater.value = false
  isSubscribed.value = false
  favoriteBookmarkId.value = null
  listenLaterBookmarkId.value = null
  showBookmarkId.value = null
  coverFailed.value = false
  error.value = ''
  actionMessage.value = ''
  ratingLoading.value = false
    ratingError.value = ''
    commentsOpen.value = false
    reportDialogOpen.value = false
  commentCount.value = undefined
  loading.value = true

  try {
    const episode = await getPodcastEpisode(id, authStore.token ?? undefined)
      if (request !== latestRequest) return
      ep.value = episode
      if (authStore.token) {
        void lifecycle.recordEvent({
          module: 'podcast',
          content_id: episode.id,
          event: 'open',
          source: typeof route.query.source === 'string' ? route.query.source : 'direct',
        }).then(() => feedStore.fetchSubscriptionHubTree()).catch(() => undefined)
        const serverProgress = await lifecycle.getProgress('podcast', episode.id).catch(() => null)
        if (request !== latestRequest) return
        if (serverProgress?.position_sec) {
          writePodcastProgress({
            episode_id: episode.id,
            position_sec: serverProgress.position_sec,
            duration_sec: serverProgress.duration_sec,
            completed: serverProgress.completed,
            last_played_at: serverProgress.updated_at || new Date().toISOString(),
          })
        }
        void hydrateBookmarkStates(episode.id, episode.channel_id, request)
      }
      const startAt = typeof route.query.t === 'string' ? Number(route.query.t) : NaN
      if (Number.isFinite(startAt) && startAt >= 0) {
        playEpisode()
        player.seek(startAt)
      }
  } catch {
    if (request !== latestRequest) return
    error.value = '加载失败，请重试'
  } finally {
    if (request === latestRequest) loading.value = false
  }
}

async function saveRating(score: number | null) {
  if (!ep.value || !authStore.token || ratingLoading.value) return
  const id = ep.value.id
  const request = latestRequest
  ratingLoading.value = true
  ratingError.value = ''
  try {
    const summary = await (score === null
      ? deletePodcastRating(id, authStore.token)
      : setPodcastRating(id, score, authStore.token))
    if (request !== latestRequest) return
    Object.assign(ep.value!, summary)
    actionMessage.value = score === null ? '评分已清除' : '评分已保存'
  } catch {
    if (request === latestRequest) ratingError.value = '评分未保存，请重试'
  } finally {
    if (request === latestRequest) ratingLoading.value = false
  }
}

function fmtDuration(sec: number) {
  if (!sec) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  return `${m}:${s.toString().padStart(2, '0')}`
}

function episodeCover(episode: PodcastEpisode) {
  return episode.episode_cover_url || episode.post?.cover_url || episode.post?.collections?.[0]?.cover_url || episode.collections?.[0]?.cover_url || episode.channel?.cover_url || ''
}

function playEpisode() {
  if (!ep.value) return
  player.setQueueFromPodcastEpisodes([ep.value])
  player.playQueuedSong(player.createPodcastEpisodeSong(ep.value))
}

async function submitPodcastReport(input: SubmitReportReasonInput) {
  if (!ep.value) return
  actionMessage.value = ''
  await submitContentReport(
    {
      target_type: 'podcast_episode',
      target_id: String(ep.value.id),
      reason: input.reason,
      note: input.note,
    },
    authStore.token ?? undefined,
  )
  actionMessage.value = '已提交举报'
}

async function hydrateBookmarkStates(episodeId: string, channelId: string | undefined, request: number) {
  if (!authStore.token) return
  try {
    const [favRes, llRes, showRes] = await Promise.allSettled([
      getPodcastBookmarks<{ data?: Array<{ id?: string; episode_id?: string; episode?: { id?: string } }> }>('favorite', authStore.token),
      getPodcastBookmarks<{ data?: Array<{ id?: string; episode_id?: string; episode?: { id?: string } }> }>('listen_later', authStore.token),
      getPodcastShowBookmarks<{ data?: Array<{ id?: string; channel_id?: string; channel?: { id?: string } }> }>(authStore.token),
    ])
    if (request !== latestRequest) return
    if (favRes.status === 'fulfilled' && Array.isArray(favRes.value?.data)) {
      const hit = favRes.value.data.find((b) => (b.episode_id || b.episode?.id) === episodeId)
      favoriteBookmarkId.value = hit?.id ?? null
      isFavorited.value = Boolean(hit)
    }
    if (llRes.status === 'fulfilled' && Array.isArray(llRes.value?.data)) {
      const hit = llRes.value.data.find((b) => (b.episode_id || b.episode?.id) === episodeId)
      listenLaterBookmarkId.value = hit?.id ?? null
      isListenLater.value = Boolean(hit)
    }
    if (channelId && showRes.status === 'fulfilled' && Array.isArray(showRes.value?.data)) {
      const hit = showRes.value.data.find((b) => (b.channel_id || b.channel?.id) === channelId)
      showBookmarkId.value = hit?.id ?? null
      isSubscribed.value = Boolean(hit)
    }
  } catch {
    // Graceful fallback if bookmark endpoints return unexpected shape
  }
}

async function subscribeShow() {
  if (!ep.value?.channel_id) return
  if (!authStore.token) {
    actionMessage.value = '请先登录'
    return
  }
  try {
    if (isSubscribed.value) {
      let id = showBookmarkId.value
      if (!id) {
        const list = await getPodcastShowBookmarks<{ data?: Array<{ id?: string; channel_id?: string; channel?: { id?: string } }> }>(authStore.token).catch(() => null)
        id = list?.data?.find((b) => (b.channel_id || b.channel?.id) === ep.value?.channel_id)?.id ?? null
      }
      if (id) {
        await removePodcastShowBookmark(id, authStore.token)
      }
      showBookmarkId.value = null
      isSubscribed.value = false
      actionMessage.value = '已取消订阅'
    } else {
      const res = await createPodcastShowBookmark(ep.value.channel_id, authStore.token)
      const createdId = res?.data?.id ?? res?.id ?? null
      showBookmarkId.value = createdId
      isSubscribed.value = true
      actionMessage.value = '已订阅'
    }
  } catch {
    actionMessage.value = isSubscribed.value ? '取消订阅失败，请重试' : '订阅失败，请重试'
  }
}

async function favoriteEpisode() {
  if (!ep.value?.id) return
  if (!authStore.token) {
    actionMessage.value = '请先登录'
    return
  }
  try {
    if (isFavorited.value) {
      let id = favoriteBookmarkId.value
      if (!id) {
        const list = await getPodcastBookmarks<{ data?: Array<{ id?: string; episode_id?: string; episode?: { id?: string } }> }>('favorite', authStore.token).catch(() => null)
        id = list?.data?.find((b) => (b.episode_id || b.episode?.id) === ep.value?.id)?.id ?? null
      }
      if (id) {
        await removePodcastEpisodeBookmark(id, authStore.token)
      }
      favoriteBookmarkId.value = null
      isFavorited.value = false
      actionMessage.value = '已取消收藏'
    } else {
      const res = await addPodcastEpisodeBookmark(ep.value.id, 'favorite', authStore.token)
      favoriteBookmarkId.value = res?.data?.id ?? res?.id ?? null
      isFavorited.value = true
      actionMessage.value = '已收藏'
    }
  } catch {
    actionMessage.value = isFavorited.value ? '取消收藏失败' : '收藏失败'
  }
}

async function listenLater() {
  if (!ep.value?.id) return
  if (!authStore.token) {
    actionMessage.value = '请先登录'
    return
  }
  try {
    if (isListenLater.value) {
      let id = listenLaterBookmarkId.value
      if (!id) {
        const list = await getPodcastBookmarks<{ data?: Array<{ id?: string; episode_id?: string; episode?: { id?: string } }> }>('listen_later', authStore.token).catch(() => null)
        id = list?.data?.find((b) => (b.episode_id || b.episode?.id) === ep.value?.id)?.id ?? null
      }
      if (id) {
        await removePodcastEpisodeBookmark(id, authStore.token)
      }
      listenLaterBookmarkId.value = null
      isListenLater.value = false
      actionMessage.value = '已取消稍后听'
    } else {
      const res = await addPodcastEpisodeBookmark(ep.value.id, 'listen_later', authStore.token)
      listenLaterBookmarkId.value = res?.data?.id ?? res?.id ?? null
      isListenLater.value = true
      actionMessage.value = '已加入稍后听'
    }
  } catch {
    actionMessage.value = '操作失败'
  }
}

async function shareEpisode() {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(window.location.href)
    actionMessage.value = '已复制链接'
  } catch {
    actionMessage.value = '复制失败，请手动复制地址'
  }
}

function currentCommentTime() {
  if (!ep.value
    || player.currentSong?.source_type !== 'podcast_episode'
    || player.currentSong.source_id !== ep.value.id) return null
  return player.currentTime
}
</script>

<template>
  <div v-if="loading" class="pev-state">加载中…</div>
  <div v-else-if="error" class="pev-state pev-error">{{ error }}</div>
  <div v-else-if="ep" ref="episodeContentAnchor" class="pev-wrap">
    <!-- 封面 + 标题区 -->
    <div class="pev-header">
      <img
        v-if="episodeCover(ep) && !coverFailed"
        :src="episodeCover(ep)"
        class="pev-cover"
        :alt="ep.post?.title || '单集封面'"
        @error="coverFailed = true"
      />
      <div v-else class="pev-cover pev-cover--fallback" aria-hidden="true">
        <Headphones :size="36" />
      </div>
      <div class="pev-info">
        <h1 class="pev-title">{{ ep.post?.title }}</h1>
        <RouterLink
          v-if="ep.channel"
          :to="showRoute(ep.channel.slug)"
          class="pev-show"
        >{{ ep.channel.name }}</RouterLink>
        <div class="pev-meta">
          <span v-if="ep.season_number > 1">第 {{ ep.season_number }} 季</span>
          <span v-if="ep.episode_number">第 {{ ep.episode_number }} 集</span>
          <span v-if="ep.duration_sec">{{ fmtDuration(ep.duration_sec) }}</span>
        </div>
        <div class="pev-actions">
          <PButton size="sm" label="播放" @click="playEpisode" />
          <PButton size="sm" :label="isSubscribed ? '已订阅' : '订阅'" variant="secondary" @click="subscribeShow" />
          <PButton size="sm" variant="secondary" :title="isFavorited ? '取消收藏' : '收藏'" @click="favoriteEpisode">
            <Check v-if="isFavorited" :size="15" aria-hidden="true" />
            <Bookmark v-else :size="15" aria-hidden="true" />
            {{ isFavorited ? '已收藏' : '收藏' }}
          </PButton>
          <PButton size="sm" :label="isListenLater ? '已加入稍后听' : '稍后听'" variant="secondary" @click="listenLater" />
          <PButton
            v-if="ep.post?.visibility !== 'private'"
            size="sm"
            label="分享"
            variant="secondary"
            @click="shareEpisode"
          />
          <PButton
            v-if="authStore.isAuthenticated && ep.post?.user_id !== authStore.user?.uuid"
            size="sm"
            variant="secondary"
            data-testid="podcast-report"
            @click="reportDialogOpen = true"
          >
            <Flag :size="15" aria-hidden="true" />
            举报
          </PButton>
        </div>
        <RatingControl
          v-if="ratingsEnabled && ep.post?.status === 'published'"
          aria-label="播客单集评分"
          :rating-score="ep.rating_score"
          :rating-count="ep.rating_count"
          :viewer-rating="ep.viewer_rating"
          :disabled="!authStore.token"
          :loading="ratingLoading"
          :error-message="ratingError"
          @rate="saveRating($event)"
          @clear="saveRating(null)"
        />
        <p v-if="actionMessage" class="pev-action-message" role="status">{{ actionMessage }}</p>
      </div>
    </div>

    <!-- Shownotes / 节目说明 -->
    <div v-if="ep.post?.content" class="pev-notes">
      <h2 class="pev-notes-title">节目说明</h2>
      <PodcastShownotes :text="ep.post.content" />
    </div>

    <PDiscussionFAB
      v-if="!commentsOpen"
      :count="commentCount"
      @click="commentsOpen = true"
    />
    <CommentSideSheet
      :show="commentsOpen"
      :title="`节目评论-${ep.post?.title || ep.id}`"
      :partial-anchor="episodeContentAnchor"
      :target="{ kind: 'podcast_episode', resourceId: ep.id }"
      :current-time="currentCommentTime"
      @close="commentsOpen = false"
      @seek="player.seek($event)"
      @count-change="commentCount = $event"
    />
    <ContentReportDialog
      v-model="reportDialogOpen"
      title="举报播客单集"
      above-player
      :on-submit="submitPodcastReport"
    />
  </div>
</template>

<style scoped>
.pev-state { text-align: center; padding: 6rem 0; color: var(--a-color-muted); }
.pev-error { color: var(--a-color-danger); }
.pev-wrap { max-width: 52rem; margin: 0 auto; padding: 1.5rem 1.5rem 5rem; }
.pev-header { display: flex; gap: 1.5rem; margin-bottom: 1.5rem; }
.pev-cover { width: 7.5rem; height: 7.5rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); object-fit: cover; flex-shrink: 0; }
.pev-cover--fallback { display: flex; align-items: center; justify-content: center; background: var(--a-color-surface-muted); color: var(--a-color-muted); }
.pev-info { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 0.25rem; }
.pev-title { margin: 0; font-size: clamp(1.25rem, 2.2vw, 1.65rem); font-weight: 600; line-height: 1.3; color: var(--a-color-text); }
.pev-show { font-size: 0.875rem; color: var(--a-color-text-secondary); text-decoration: none; }
.pev-show:hover { text-decoration: underline; }
.pev-meta { display: flex; gap: 0.75rem; font-size: 0.78rem; color: var(--a-color-muted); margin-top: 0.2rem; }
.pev-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.85rem; }
.pev-action-message { margin: 0.5rem 0 0; color: var(--a-color-text-secondary); font-size: 0.8125rem; }
.pev-notes { margin-top: 1.75rem; padding-top: 1.5rem; border-top: 1px solid var(--a-color-border-soft); }
.pev-notes-title { margin: 0 0 0.75rem; font-size: 1rem; font-weight: 500; color: var(--a-color-text); }
@media (max-width: 640px) {
  .pev-header { flex-direction: column; gap: 1rem; }
}
</style>
