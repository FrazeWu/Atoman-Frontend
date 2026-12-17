<template>
  <PInteractionCard
    :id="`note-${note.id}`"
    class="sticky-memo-card"
    :class="{ 'is-read': isRead }"
    variant="flat"
    :ref="setCardAnchor"
    @mouseenter="handleMouseEnter"
  >
    <!-- 1. 紧凑单行头部：作者头像 + 作者 + 相对时间 + 短笺标签 + 作者微操作 -->
    <header class="sticky-memo-head">
      <div class="sticky-memo-head__main">
        <PAvatar
          :src="note.user?.avatar_url"
          :name="author"
          :alt="`${author} 的头像`"
          size="xs"
        />
        <span class="sticky-author">{{ author }}</span>
        <span v-if="note.user?.username" class="sticky-handle">@{{ note.user.username }}</span>
        <span
          v-if="voteTotal > 0"
          class="sticky-stat"
          :aria-label="`点赞率 ${likeRate}，赞踩总数 ${voteTotal}`"
          title="点赞率（赞踩总数）"
        >
          <Heart :size="11" aria-hidden="true" />{{ likeRate }}({{ voteTotal }})
        </span>
        <span class="sticky-time">{{ formatDate(note.created_at) }}</span>
        <span class="sticky-badge">短笺</span>
        <span v-if="note.edited" class="sticky-edited">已编辑</span>
      </div>

      <div v-if="isOwner" class="sticky-owner-actions">
        <RouterLink
          :to="`/posts/notes/${note.id}/edit`"
          class="sticky-action-btn"
          aria-label="编辑短笺"
          title="编辑短笺"
        >
          <Pencil :size="13" />
        </RouterLink>
        <button
          type="button"
          class="sticky-action-btn is-danger"
          aria-label="删除短笺"
          title="删除短笺"
          @click="$emit('delete', note)"
        >
          <Trash2 :size="13" />
        </button>
      </div>
      <div v-else-if="authStore.isAuthenticated" class="sticky-owner-actions">
        <button
          type="button"
          class="sticky-action-btn"
          data-testid="short-note-report-btn"
          :disabled="reported"
          :aria-label="reported ? '已举报该短笺' : '举报短笺'"
          :title="reported ? '已举报' : '举报短笺'"
          @click.stop="openReportDialog"
        >
          {{ reported ? '已举报' : '举报' }}
        </button>
      </div>
    </header>

    <!-- 2. 正文与灵感文字 -->
    <div
      class="sticky-memo-body"
      role="button"
      tabindex="0"
      :aria-expanded="showComments"
      @click="activateBody"
      @keydown.enter="toggleComments"
      @keydown.space="toggleComments"
    >
      <p class="sticky-content">
        <template v-for="(seg, idx) in contentSegments" :key="idx">
          <a
            v-if="seg.type === 'link'"
            :href="seg.href"
            class="sticky-ref-link"
            data-test="short-note-inline-ref-link"
            @click.stop="handleReferenceLinkClick($event, seg.href)"
          >{{ seg.text }}</a>
          <span
            v-else-if="seg.type === 'unavailable'"
            class="sticky-ref-unavailable"
            data-test="short-note-inline-ref-unavailable"
          >{{ seg.text }}</span>
          <button
            v-else-if="seg.type === 'hashtag'"
            type="button"
            class="sticky-hashtag-link"
            data-test="short-note-hashtag"
            @click.stop="handleHashtagClick(seg.tag)"
            @keydown.enter.stop="handleHashtagClick(seg.tag)"
            @keydown.space.stop.prevent="handleHashtagClick(seg.tag)"
          >{{ seg.text }}</button>
          <template v-else>{{ seg.text }}</template>
        </template>
      </p>

      <!-- 媒体多图缩略平铺 -->
      <div
        v-if="note.media && note.media.length"
        class="sticky-media-grid"
        :class="`count-${Math.min(note.media.length, 9)}`"
      >
        <div
          v-for="(item, idx) in note.media"
          :key="item.id"
          class="sticky-media-thumb"
          @click.stop.prevent="openLightbox(idx)"
        >
          <img :src="resolveMediaURL(item.url)" alt="短笺图片" loading="lazy" />
        </div>
      </div>

      <!-- 视听附件挂载卡片 -->
      <MediaAttachmentCard
        v-if="note.media_attachment"
        :attachment="note.media_attachment"
        class="sticky-media-attachment"
        @click.stop
      />

      <PReferenceCardList
        v-if="note.references?.length"
        :references="note.references"
        compact
        class="sticky-references"
        @click.stop
      />
    </div>

    <!-- 3. 极轻量互动操作栏 -->
    <footer class="sticky-memo-footer" @click.stop>
      <PInteractionActions
        :liked="viewerVote === 'up'"
        :like-count="interactions.likeCount.value"
        :disliked="viewerVote === 'down'"
        :dislike-count="dislikeCount"
        :disabled="votePending || !authStore.isAuthenticated"
        :show-ratio-bar="false"
        size="sm"
        @like-change="handleLikeVote"
        @dislike-change="handleDislikeVote"
      />

      <button
        type="button"
        class="sticky-pill-btn"
        :class="{ 'is-active': showComments }"
        @click="toggleComments"
      >
        <MessageSquare :size="13" />
        <span>{{ interactions.commentCount.value ? `${interactions.commentCount.value} 条讨论` : '讨论' }}</span>
      </button>
    </footer>
    <p v-if="voteError" class="sticky-vote-error" role="alert">{{ voteError }}</p>

    <PImageLightbox
      v-model:show="showLightbox"
      :images="mediaUrls"
      :index="lightboxIndex"
    />
  </PInteractionCard>

  <CommentSideSheet
    :show="showComments"
    :title="`短笺讨论-${note.id}`"
    :partial-anchor="cardAnchor"
    :target="{ kind: 'short_note', resourceId: note.id }"
    noun="讨论"
    @close="showComments = false"
    @count-change="interactions.commentCount.value = $event"
  />
  <ContentReportDialog
    v-model="reportDialogOpen"
    title="举报短笺"
    :reasons="SHORT_NOTE_REPORT_REASONS"
    :on-submit="submitReport"
  />
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, ref, watch, watchEffect } from 'vue'
import { Heart, MessageSquare, Pencil, Trash2 } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'
import { apiRequestEnvelope } from '@/api/client'
import { SHORT_NOTE_REPORT_REASONS, submitShortNoteReport, type SubmitReportReasonInput } from '@/api/reports'
import ContentReportDialog from '@/components/shared/ContentReportDialog.vue'
import CommentSideSheet from '@/components/comment/CommentSideSheet.vue'
import PInteractionActions from '@/components/ui/PInteractionActions.vue'
import PAvatar from '@/components/ui/PAvatar.vue'
import PInteractionCard from '@/components/ui/PInteractionCard.vue'
import PImageLightbox from '@/components/ui/PImageLightbox.vue'
import PReferenceCardList from '@/components/shared/PReferenceCardList.vue'
import MediaAttachmentCard from '@/components/shortnote/MediaAttachmentCard.vue'
import { useApi } from '@/composables/useApi'
import { segmentReferencedText } from '@/composables/useReferenceRendering'
import { useShortNoteSync } from '@/composables/blog/useShortNoteSync'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useInteractions } from '@/composables/useInteractions'
import { resolveMediaURL } from '@/utils/mediaUrl'
import type { ShortNote } from '@/types'

const props = defineProps<{ note: ShortNote; isRead?: boolean }>()
const emit = defineEmits<{ delete: [note: ShortNote]; 'mark-read': []; 'select-tag': [tag: string] }>()

const instance = getCurrentInstance()
const api = useApi()
let router: ReturnType<typeof useRouter> | undefined
try {
  router = useRouter()
} catch {
  router = undefined
}
const authStore = useAuthStore()
const reportDialogOpen = ref(false)
const reported = ref(false)

function openReportDialog() {
  if (reported.value) return
  voteError.value = ''
  reportDialogOpen.value = true
}

async function submitReport(input: SubmitReportReasonInput) {
  await submitShortNoteReport(props.note.id, input, authStore.token ?? undefined)
  reported.value = true
}

type NoteContentSegment =
  | { type: 'text'; text: string }
  | { type: 'link'; text: string; href: string }
  | { type: 'unavailable'; text: string }
  | { type: 'hashtag'; text: string; tag: string }

const contentSegments = computed<NoteContentSegment[]>(() => {
  const baseSegments = segmentReferencedText(props.note.content, props.note.references)
  const out: NoteContentSegment[] = []
  const hashtagPattern = /(^|\s)(#([\p{L}\p{N}_-]{1,48}))/gu

  for (const seg of baseSegments) {
    if (seg.type !== 'text') {
      out.push(seg)
      continue
    }
    let lastIndex = 0
    hashtagPattern.lastIndex = 0
    for (const match of seg.text.matchAll(hashtagPattern)) {
      const fullIndex = match.index ?? 0
      const leading = match[1] || ''
      const hashText = match[2] || ''
      const rawTag = match[3] || ''
      const hashStart = fullIndex + leading.length
      if (hashStart > lastIndex) {
        out.push({ type: 'text', text: seg.text.slice(lastIndex, hashStart) })
      }
      out.push({
        type: 'hashtag',
        text: hashText,
        tag: rawTag.toLowerCase(),
      })
      lastIndex = hashStart + hashText.length
    }
    if (lastIndex < seg.text.length) {
      out.push({ type: 'text', text: seg.text.slice(lastIndex) })
    }
  }
  return out
})

function handleHashtagClick(tag: string) {
  const vnodeProps = instance?.vnode.props as Record<string, unknown> | null | undefined
  const hasSelectTagListener = Boolean(vnodeProps && ('onSelectTag' in vnodeProps || 'onSelect-tag' in vnodeProps))
  emit('select-tag', tag)
  if (!hasSelectTagListener && router && typeof router.push === 'function') {
    void router.push({ path: '/posts/notes', query: { tag } })
  }
}

function handleReferenceLinkClick(event: MouseEvent, href: string) {
  event.stopPropagation()
  if (
    event.defaultPrevented
    || event.button !== 0
    || event.metaKey
    || event.ctrlKey
    || event.shiftKey
    || event.altKey
  ) {
    return
  }
  if (href.startsWith('/') && !href.startsWith('//') && router && typeof router.push === 'function') {
    event.preventDefault()
    void router.push(href)
  }
}
const { getNoteState, updateNoteState, isNoteRead, markNoteAsRead } = useShortNoteSync()
const feedStore = useFeedStore()
const interactions = useInteractions('blog', 'short_note', props.note.id)
const dislikeCount = ref(0)
const viewerVote = ref<'up' | 'down' | 'none'>('none')
const votePending = ref(false)
const voteError = ref('')
const localRead = ref(isNoteRead(props.note.id))
const serverReadSynced = ref(Boolean(props.isRead))
const author = computed(() => props.note.user?.display_name || props.note.user?.username || '匿名用户')
const voteTotal = computed(() => (interactions.likeCount.value || 0) + dislikeCount.value)
const likeRate = computed(() => (
  voteTotal.value === 0 ? '0.0' : (((interactions.likeCount.value || 0) / voteTotal.value) * 100).toFixed(1)
))
const isOwner = computed(() => authStore.user?.uuid === props.note.user_id)
const isRead = computed(() => Boolean(props.isRead || localRead.value || isNoteRead(props.note.id)))

function handleMouseEnter() {
  markRead()
}

watch(() => props.note.id, (id) => {
  localRead.value = isNoteRead(id)
  serverReadSynced.value = Boolean(props.isRead)
})

watch(() => props.isRead, (isRead) => {
  if (isRead) serverReadSynced.value = true
})

onMounted(() => {
  if (localRead.value && !serverReadSynced.value) markRead()
})

const showLightbox = ref(false)
const lightboxIndex = ref(0)
const showComments = ref(false)
const cardAnchor = ref<HTMLElement | null>(null)
const mediaUrls = computed(() => (props.note.media || []).map(m => resolveMediaURL(m.url)))

let readRequest: Promise<boolean> | null = null

function markRead() {
  if (serverReadSynced.value || readRequest) return
  if (!isRead.value) {
    localRead.value = true
    markNoteAsRead(props.note.id)
  }
  if (!authStore.isAuthenticated) {
    emit('mark-read')
    return
  }
  readRequest = feedStore.markItemsRead([], [props.note.id]).then((success) => {
    if (success) {
      serverReadSynced.value = true
      emit('mark-read')
    }
    return success
  }).finally(() => {
    readRequest = null
  })
}

function setCardAnchor(value: unknown) {
  const element = value instanceof HTMLElement
    ? value
    : (value as { $el?: unknown } | null)?.$el
  cardAnchor.value = element instanceof HTMLElement ? element : null
}

function openLightbox(idx: number) {
  lightboxIndex.value = idx
  showLightbox.value = true
}

function toggleComments(event?: Event) {
  if (event) {
    event.stopPropagation()
    event.preventDefault()
  }
  showComments.value = !showComments.value
}

function activateBody(event: Event) {
  markRead()
  toggleComments(event)
}

watchEffect(() => {
  const synced = getNoteState(props.note.id)
  const nextViewerVote = synced?.viewerVote ?? props.note.viewer_vote ?? (props.note.liked ? 'up' : 'none')
  viewerVote.value = nextViewerVote
  interactions.liked.value = nextViewerVote === 'up'
  interactions.likeCount.value = synced?.likeCount ?? props.note.likes_count
  dislikeCount.value = synced?.dislikeCount ?? props.note.dislikes_count ?? 0
  interactions.commentCount.value = synced?.commentCount ?? props.note.comments_count
})

watch(() => [interactions.liked.value, interactions.likeCount.value, dislikeCount.value, viewerVote.value, interactions.commentCount.value], () => {
  updateNoteState(props.note.id, {
    liked: interactions.liked.value,
    likeCount: interactions.likeCount.value,
    dislikeCount: dislikeCount.value,
    viewerVote: viewerVote.value,
    commentCount: interactions.commentCount.value,
  })
})

async function setVote(direction: 'up' | 'down' | 'none') {
  if (votePending.value || !authStore.isAuthenticated) return
  votePending.value = true
  voteError.value = ''
  try {
    const response = await apiRequestEnvelope<ShortNote>(api.blog.shortNoteVote(props.note.id), {
      method: direction === 'none' ? 'DELETE' : 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authStore.token}` },
      ...(direction === 'none' ? {} : { body: JSON.stringify({ direction }) }),
    })
    const note = response.data
    viewerVote.value = note.viewer_vote ?? 'none'
    interactions.liked.value = viewerVote.value === 'up'
    interactions.likeCount.value = note.likes_count
    dislikeCount.value = note.dislikes_count ?? 0
  } catch {
    voteError.value = '投票失败，请重试'
  } finally {
    votePending.value = false
  }
}

function handleLikeVote(nextLiked: boolean) {
  void setVote(nextLiked ? 'up' : 'none')
}

function handleDislikeVote(nextDisliked: boolean) {
  void setVote(nextDisliked ? 'down' : 'none')
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
</script>

<style scoped>
.sticky-memo-card {
  position: relative;
  display: grid;
  gap: 0.65rem;
  padding: 0.95rem 1rem;
  margin-bottom: 0;
  border: 0;
  border-top: 1px solid var(--a-color-border-soft);
  border-radius: 0;
  background: transparent;
  transition: background-color 0.18s ease;
  overflow: visible;
}

.sticky-vote-error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: 0.75rem;
}

.sticky-memo-card:not(:has(~ .sticky-memo-card)) {
  border-bottom: 1px solid var(--a-color-border-soft);
}

/* 绿色未读指示短竖线 */
.sticky-memo-card::before {
  content: '';
  position: absolute;
  left: 2.5px;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 14px;
  border-radius: var(--a-radius-control);
  background-color: var(--a-color-success);
  opacity: 1;
  transition: color 0.18s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.18s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.18s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1), transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  pointer-events: none;
}

/* 已读状态隐藏绿色短线 */
.sticky-memo-card.is-read::before {
  opacity: 0;
  background-color: transparent;
}

.sticky-memo-card:hover,
.sticky-memo-card:focus-within {
  background: var(--a-color-surface-muted);
}

/* Hover 状态：显示浅色贯穿边线 */
.sticky-memo-card:hover::before,
.sticky-memo-card:focus-within::before {
  top: 0;
  bottom: 0;
  left: 0;
  width: 2px;
  height: 100%;
  transform: none;
  border-radius: 0;
  background-color: var(--a-color-border);
  opacity: 1;
}

/* 头部 */
.sticky-memo-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.76rem;
}

.sticky-memo-head__main {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
  flex-wrap: wrap;
  color: var(--a-color-muted);
}

.sticky-author-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: var(--a-radius-control);
  background: var(--a-color-text);
  color: var(--a-color-bg);
  font-size: 0.65rem;
  font-weight: 600;
  line-height: 1;
  flex-shrink: 0;
}

.sticky-author {
  font-weight: 600;
  color: var(--a-color-fg);
}

.sticky-handle,
.sticky-stat {
  display: inline-flex;
  align-items: center;
  gap: 0.18rem;
  color: var(--a-color-muted-soft);
  font-size: 0.72rem;
}

.sticky-handle {
  white-space: nowrap;
}

.sticky-dot {
  color: var(--a-color-muted-soft);
}

.sticky-time {
  color: var(--a-color-muted-soft);
  font-size: 0.72rem;
}

.sticky-edited {
  color: var(--a-color-muted-soft);
  font-size: 0.7rem;
}

.sticky-badge {
  font-size: 0.62rem;
  font-weight: 600;
  padding: 0.1em 0.45em;
  border-radius: var(--a-radius-control);
  background: color-mix(in srgb, var(--a-color-warning) 12%, transparent);
  color: var(--a-color-warning);
}

.sticky-owner-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.sticky-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.25rem;
  border: none;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-muted-soft);
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
}

.sticky-action-btn:hover {
  background: var(--a-color-bg);
  color: var(--a-color-fg);
}

.sticky-action-btn.is-danger:hover {
  color: var(--a-color-danger);
}

/* 正文 */
.sticky-memo-body,
.sticky-memo-footer {
  margin-left: 2.5rem;
}

.sticky-memo-body {
  display: grid;
  gap: 0.55rem;
  cursor: pointer;
}

.sticky-content {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.6;
  color: var(--a-color-fg);
  white-space: pre-wrap;
  word-break: break-word;
}

/* 媒体平铺 */
.sticky-media-grid {
  display: grid;
  gap: 0.45rem;
  margin-top: 0.2rem;
}

.sticky-media-grid.count-1 { grid-template-columns: minmax(0, 240px); }
.sticky-media-grid.count-2 { grid-template-columns: repeat(2, minmax(0, 160px)); }
.sticky-media-grid.count-3,
.sticky-media-grid.count-4 { grid-template-columns: repeat(2, minmax(0, 140px)); }
.sticky-media-grid.count-5,
.sticky-media-grid.count-6,
.sticky-media-grid.count-7,
.sticky-media-grid.count-8,
.sticky-media-grid.count-9 { grid-template-columns: repeat(3, minmax(0, 120px)); }

.sticky-media-thumb {
  aspect-ratio: 1;
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: var(--a-color-surface-muted);
  border: 1px solid var(--a-color-border-soft);
}

.sticky-media-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.2s ease;
}

.sticky-media-thumb:hover img {
  transform: scale(1.04);
}

.sticky-media-attachment {
  margin-top: 0.25rem;
}

/* 底部操作栏 */
.sticky-memo-footer {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding-top: 0.35rem;
}

.sticky-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0.55rem;
  border-radius: var(--a-radius-control);
  border: 1px solid transparent;
  background: transparent;
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--a-color-muted);
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.sticky-pill-btn:hover {
  background: var(--a-color-surface-muted);
  color: var(--a-color-fg);
}

.sticky-pill-btn.is-liked {
  border-color: var(--a-color-danger);
  color: var(--a-color-danger);
  background: color-mix(in srgb, var(--a-color-danger) 8%, transparent);
}

.sticky-pill-btn.is-active {
  border-color: var(--a-color-text);
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
}

.sticky-ref-link {
  color: var(--a-color-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sticky-ref-unavailable {
  color: var(--a-color-muted);
  text-decoration: line-through;
}

.sticky-hashtag-link {
  display: inline;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  color: var(--a-color-primary);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}

.sticky-hashtag-link:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

</style>
