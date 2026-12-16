<template>
  <div class="blog-notes-timeline">
    <!-- Header -->
    <header class="blog-notes-header">
      <div class="blog-notes-header__left">
        <h1 class="blog-notes-header__title">短笺</h1>
        <span class="blog-notes-header__sub">即刻碎片与当下灵感</span>
      </div>

      <MButton
        variant="primary"
        size="sm"
        data-testid="compose-note-btn"
        @click="showComposer = true"
      >
        <MIcon name="plus" size="sm" />
        <span>写短笺</span>
      </MButton>
    </header>

    <!-- Topics & Sort Bar -->
    <div v-if="!props.initialNotes" class="blog-notes-toolbar">
      <div v-if="trendingTopics.length" class="blog-notes-topics" data-testid="mobile-shortnote-topics">
        <button
          v-for="topic in trendingTopics"
          :key="topic.name"
          type="button"
          class="blog-notes-topic-pill"
          :class="{ 'is-active': selectedTag === topic.name }"
          @click="toggleTagFilter(topic.name)"
        >
          #{{ topic.name }}
        </button>
      </div>
      <div class="blog-notes-sort-bar">
        <button
          type="button"
          class="blog-notes-sort-btn"
          :class="{ 'is-active': sortMode === 'recent' }"
          data-testid="mobile-shortnote-sort-recent"
          @click="setSortMode('recent')"
        >
          最新
        </button>
        <button
          type="button"
          class="blog-notes-sort-btn"
          :class="{ 'is-active': sortMode === 'hot' }"
          data-testid="mobile-shortnote-sort-hot"
          @click="setSortMode('hot')"
        >
          热门
        </button>
      </div>
    </div>

    <div v-if="selectedTag" class="blog-notes-filter-banner" data-testid="mobile-shortnote-filter-banner">
      <span>话题筛选：#{{ selectedTag }}</span>
      <button type="button" class="blog-notes-filter-clear" @click="clearTagFilter">清除</button>
    </div>

    <!-- Content Stream -->
    <p v-if="publishError" class="blog-notes-publish-error" role="alert">{{ publishError }}</p>
    <main class="blog-notes-content">
      <!-- Loading Skeleton -->
      <div v-if="loading" class="blog-notes-loading">
        <div v-for="n in 3" :key="n" class="note-card-skeleton" />
      </div>

      <!-- Error State -->
      <div v-else-if="loadError" class="blog-notes-empty" role="alert">
        <p class="blog-notes-empty__title">{{ loadError }}</p>
        <button type="button" class="blog-notes-empty__retry" @click="loadData">重新加载</button>
      </div>

      <!-- Empty State -->
      <div v-else-if="notes.length === 0" class="blog-notes-empty" data-testid="notes-empty-state">
        <p class="blog-notes-empty__title">还没有短笺</p>
        <p class="blog-notes-empty__desc">点击右上角，记下你的第一条思考碎片吧。</p>
        <MButton
          variant="secondary"
          size="sm"
          @click="showComposer = true"
        >
          写下第一条
        </MButton>
      </div>

      <!-- Notes Feed -->
      <div v-else class="blog-notes-feed">
        <article
          v-for="note in notes"
          :key="note.id"
          class="short-note-card"
          data-testid="short-note-card"
        >
          <!-- Author Header -->
          <div class="short-note-card__header">
            <MAvatar
              :src="note.author?.avatar"
              :name="note.author?.name || '匿名'"
              :size="32"
            />
            <div class="short-note-card__author-meta">
              <span class="short-note-card__name">{{ note.author?.name || '匿名' }}</span>
              <span class="short-note-card__time">{{ formatTime(note.created_at) }}</span>
            </div>
          </div>

          <!-- Body Text -->
          <RouterLink
            class="short-note-card__body"
            :to="'/posts/notes/' + note.id"
            :aria-label="'阅读短笺：' + note.content.slice(0, 60)"
          >
            <p class="short-note-card__text">
              <template v-for="(seg, idx) in segmentHashtags(note.content)" :key="idx">
                <button
                  v-if="seg.type === 'hashtag'"
                  type="button"
                  class="short-note-card__hashtag"
                  data-testid="mobile-note-hashtag"
                  @click.stop.prevent="toggleTagFilter(seg.tag)"
                >{{ seg.text }}</button>
                <template v-else>{{ seg.text }}</template>
              </template>
            </p>

            <!-- Image preview if attached -->
            <div
              v-if="note.image || (note.images && note.images.length > 0)"
              class="short-note-card__image-wrap"
            >
              <img
                :src="note.image || note.images?.[0]"
                alt="配图"
                class="short-note-card__img"
                loading="lazy"
              />
            </div>
          </RouterLink>

          <!-- Interaction Footer -->
          <div class="short-note-card__footer">
            <button
              type="button"
              class="note-action-btn"
              :class="{ 'is-liked': note.liked }"
              :data-testid="`note-like-btn-${note.id}`"
              aria-label="赞"
              @click.stop="toggleLike(note)"
            >
              <MIcon name="heart" size="sm" />
              <span>{{ note.likes_count }}</span>
            </button>

            <button
              type="button"
              class="note-action-btn"
              :data-testid="`note-comment-btn-${note.id}`"
              aria-label="回复"
              @click.stop="openNoteDetail(note.id)"
            >
              <MIcon name="notes" size="sm" />
              <span>{{ note.comments_count }}</span>
            </button>
          </div>
        </article>
      </div>
    </main>

    <!-- Composer Sheet -->
    <ShortNoteComposerSheet
      v-model="showComposer"
      :initial-content="stagedInitialContent"
      :submitting="publishingNote"
      :error="publishError"
      @submit="handlePublishNote"
    />
  </div>
</template>

<script setup lang="ts">
import { onDeactivated, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { getActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { formatBookQuoteCitation, useDraftStagingStore } from '@/stores/draftStaging'
import { useApi } from '@/composables/useApi'
import { apiRequestEnvelope } from '@/api/client'
import MIcon from '@mobile/components/ui/MIcon.vue'
import MButton from '@mobile/components/ui/MButton.vue'
import MAvatar from '@mobile/components/ui/MAvatar.vue'
import ShortNoteComposerSheet from './ShortNoteComposerSheet.vue'

export interface ShortNoteFeedItem {
  id: string
  content: string
  author?: {
    name: string
    avatar?: string
  }
  created_at?: string
  likes_count: number
  comments_count: number
  liked?: boolean
  bookmarked?: boolean
  image?: string
  images?: string[]
}

const props = withDefaults(
  defineProps<{
    initialNotes?: ShortNoteFeedItem[]
  }>(),
  {
    initialNotes: undefined,
  }
)

const router = useRouter()
let route: ReturnType<typeof useRoute> | null = null
try {
  route = useRoute()
} catch {
  // Optional outside router context
}
const api = useApi()
const pinia = getActivePinia()
const authStore = pinia ? useAuthStore() : null
const draftStagingStore = pinia ? useDraftStagingStore() : null

const showComposer = ref(false)
const stagedInitialContent = ref('')
const loading = ref(props.initialNotes === undefined)
const loadError = ref('')
const publishError = ref('')
const publishingNote = ref(false)

function normalizeMobileTag(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim().replace(/^#+/, '').toLowerCase()
  return normalized || null
}

const selectedTag = ref<string | null>(normalizeMobileTag(route?.query?.tag))
const sortMode = ref<'recent' | 'hot'>(route?.query?.sort === 'hot' ? 'hot' : 'recent')
const trendingTopics = ref<Array<{ name: string; count?: number }>>([])

function segmentHashtags(content: string): Array<{ type: 'text'; text: string } | { type: 'hashtag'; text: string; tag: string }> {
  if (!content) return []
  const out: Array<{ type: 'text'; text: string } | { type: 'hashtag'; text: string; tag: string }> = []
  const re = /(^|\s)(#([\p{L}\p{N}_-]{1,48}))/gu
  let lastIndex = 0
  for (const match of content.matchAll(re)) {
    const idx = match.index ?? 0
    const leading = match[1] || ''
    const hashText = match[2] || ''
    const rawTag = match[3] || ''
    const hashStart = idx + leading.length
    if (hashStart > lastIndex) {
      out.push({ type: 'text', text: content.slice(lastIndex, hashStart) })
    }
    out.push({ type: 'hashtag', text: hashText, tag: rawTag.toLowerCase() })
    lastIndex = hashStart + hashText.length
  }
  if (lastIndex < content.length) {
    out.push({ type: 'text', text: content.slice(lastIndex) })
  }
  return out
}

function toggleTagFilter(tag: string) {
  const normalized = normalizeMobileTag(tag)
  if (!normalized) return
  selectedTag.value = selectedTag.value === normalized ? null : normalized
  void loadData()
}

function clearTagFilter() {
  selectedTag.value = null
  void loadData()
}

function setSortMode(mode: 'recent' | 'hot') {
  if (sortMode.value === mode) return
  sortMode.value = mode
  void loadData()
}

async function loadTrendingTopics() {
  if (props.initialNotes) return
  try {
    const res = await apiRequestEnvelope<Array<{ name: string; count?: number }>>(api.blog.shortNoteTrendingTopics)
    if (Array.isArray(res?.data)) {
      trendingTopics.value = res.data
    }
  } catch {
    // Graceful fallback when trending endpoint fails
  }
}

const notes = ref<ShortNoteFeedItem[]>(props.initialNotes ? [...props.initialNotes] : [])

async function toggleLike(note: ShortNoteFeedItem) {
  const prevLiked = note.liked
  const prevCount = note.likes_count
  note.liked = !prevLiked
  note.likes_count = prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1

  try {
    await apiRequestEnvelope(api.blog.shortNoteLike(note.id), {
      method: note.liked ? 'POST' : 'DELETE',
    })
  } catch {
    note.liked = prevLiked
    note.likes_count = prevCount
  }
}

function openNoteDetail(id: string) {
  if (router) {
    void router.push(`/posts/notes/${id}`)
  }
}

async function handlePublishNote(payload: { content: string; image?: string; mediaUrls?: string[] }) {
  if (publishingNote.value) return
  const user = authStore?.user
  const mediaUrls = payload.mediaUrls?.length
    ? payload.mediaUrls
    : payload.image
      ? [payload.image]
      : []
  const optimisticNote: ShortNoteFeedItem = {
    id: `local-note-${Date.now()}`,
    content: payload.content,
    author: {
      name: user?.display_name || user?.username || '我',
      avatar: user?.avatar_url || '',
    },
    created_at: new Date().toISOString(),
    likes_count: 0,
    comments_count: 0,
    liked: false,
    image: mediaUrls[0],
  }
  notes.value.unshift(optimisticNote)
  publishError.value = ''
  publishingNote.value = true

  try {
    const res = await apiRequestEnvelope<any>(api.blog.shortNotes, {
      method: 'POST',
      body: JSON.stringify({
        content: payload.content,
        media_urls: mediaUrls,
      }),
    })
    if (res?.data) {
      const saved = res.data
      optimisticNote.id = String(saved.id)
      if (saved.created_at) optimisticNote.created_at = saved.created_at
    }
    stagedInitialContent.value = ''
    showComposer.value = false
    void loadTrendingTopics()
  } catch {
    notes.value = notes.value.filter((note) => note !== optimisticNote)
    publishError.value = '短笺发布失败，请重试。'
  } finally {
    publishingNote.value = false
  }
}

onDeactivated(() => {
  if (!publishingNote.value) showComposer.value = false
})
if (route) {
  watch(() => route.fullPath, () => {
    if (!publishingNote.value) showComposer.value = false
  })
}

function formatTime(isoString?: string): string {
  if (!isoString) return '刚刚'
  try {
    const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000)
    if (diffSec < 60) return '刚刚'
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`
    const d = new Date(isoString)
    return `${d.getMonth() + 1}月${d.getDate()}日`
  } catch {
    return '刚刚'
  }
}

async function loadData() {
  if (props.initialNotes) return
  loading.value = true
  loadError.value = ''
  try {
    const params = new URLSearchParams({
      page: '1',
      page_size: '20',
      sort: sortMode.value,
    })
    if (selectedTag.value) {
      params.set('tag', selectedTag.value)
    }
    const res = await apiRequestEnvelope<any[], { has_more?: boolean }>(`${api.blog.shortNotes}?${params}`)
    if (Array.isArray(res?.data)) {
      notes.value = res.data.map((item: any) => ({
        id: String(item.id),
        content: item.content || '',
        author: {
          name: item.user?.display_name || item.user?.username || '用户',
          avatar: item.user?.avatar_url || '',
        },
        created_at: item.created_at,
        likes_count: item.likes_count ?? 0,
        comments_count: item.comments_count ?? 0,
        liked: Boolean(item.liked),
        images: item.images || (item.image_url ? [item.image_url] : []),
      }))
    } else {
      throw new Error('Invalid notes response')
    }
  } catch {
    loadError.value = '短笺加载失败，请检查网络后重试。'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  const staged = draftStagingStore?.consumePendingQuote('short_note')
  if (staged) {
    stagedInitialContent.value = formatBookQuoteCitation(staged)
    showComposer.value = true
  } else if (route?.query?.compose === '1') {
    showComposer.value = true
  }
  if (!props.initialNotes) {
    void loadData()
    void loadTrendingTopics()
  }
})
</script>

<style scoped>
.blog-notes-publish-error {
  margin: 12px 16px 0;
  padding: 12px 16px;
  background: var(--a-color-surface-muted);
  border: 1px solid var(--a-color-border-soft);
  color: var(--a-color-text);
  font-size: 13px;
}
.blog-notes-timeline {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background: var(--a-color-bg, #ffffff);
  padding-bottom: 48px;
  position: relative;
}

.blog-notes-header {
  padding: 12px 16px;
  background: var(--a-color-bg, #ffffff);
  border-bottom: 1px solid var(--a-color-border-soft, #f0f0f0);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.blog-notes-header__left {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.blog-notes-header__title {
  font-size: 18px;
  font-weight: 600;
  color: var(--a-color-text, #18181b);
  margin: 0;
}

.blog-notes-header :deep([data-testid="compose-note-btn"]) {
  min-height: 44px;
}

.blog-notes-header__sub {
  font-size: 11px;
  color: var(--a-color-text-secondary, #71717a);
}

.blog-notes-toolbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 16px 0;
}

.blog-notes-topics {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
}

.blog-notes-topic-pill {
  flex-shrink: 0;
  padding: 4px 10px;
  border: 1px solid var(--a-color-border-soft, #e4e4e7);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-surface-muted, #f4f4f5);
  color: var(--a-color-text, #18181b);
  font-size: 12px;
  cursor: pointer;
}

.blog-notes-topic-pill.is-active {
  background: var(--a-color-fg, #18181b);
  border-color: var(--a-color-fg, #18181b);
  color: var(--a-color-bg, #ffffff);
}

.blog-notes-sort-bar {
  display: flex;
  gap: 6px;
}

.blog-notes-sort-btn {
  padding: 4px 10px;
  border: 1px solid var(--a-color-border-soft, #e4e4e7);
  border-radius: var(--a-radius-control, 4px);
  background: transparent;
  color: var(--a-color-text-secondary, #71717a);
  font-size: 12px;
  cursor: pointer;
}

.blog-notes-sort-btn.is-active {
  background: var(--a-color-fg, #18181b);
  border-color: var(--a-color-fg, #18181b);
  color: var(--a-color-bg, #ffffff);
}

.blog-notes-filter-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 16px 0;
  padding: 8px 12px;
  background: var(--a-color-surface-muted, #f4f4f5);
  border-radius: var(--a-radius-control, 4px);
  font-size: 12px;
}

.blog-notes-filter-clear {
  border: 0;
  background: transparent;
  color: var(--a-color-primary);
  font-size: 12px;
  cursor: pointer;
}

.short-note-card__hashtag {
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

.blog-notes-content {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.blog-notes-feed {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.short-note-card {
  background: var(--a-color-bg, #ffffff);
  border: 1px solid var(--a-color-border-soft, #ebebeb);
  border-radius: var(--a-radius-card, 4px);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.short-note-card__header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.short-note-card__author-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.short-note-card__name {
  font-size: 13px;
  font-weight: 600;
  color: var(--a-color-text, #18181b);
}

.short-note-card__time {
  font-size: 11px;
  color: var(--a-color-text-secondary, #71717a);
}

.short-note-card__body {
  min-height: 44px;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.short-note-card__body:focus-visible { outline: 2px solid var(--a-color-primary); outline-offset: 2px; }

.short-note-card__text {
  font-size: 14px;
  line-height: 1.6;
  color: var(--a-color-text, #27272a);
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.short-note-card__image-wrap {
  border-radius: var(--a-radius-card, 4px);
  overflow: hidden;
  max-width: 240px;
  border: 1px solid var(--a-color-border-soft, #ebebeb);
}

.short-note-card__img {
  width: 100%;
  max-height: 160px;
  object-fit: cover;
  display: block;
}

.short-note-card__footer {
  display: flex;
  align-items: center;
  gap: 20px;
  padding-top: 4px;
  border-top: 1px solid var(--a-color-border-soft, #f4f4f5);
}

.note-action-btn {
  background: transparent;
  border: none;
  padding: 6px;
  min-width: 44px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  color: var(--a-color-text-secondary, #71717a);
  cursor: pointer;
}

.note-action-btn.is-liked {
  color: #ef4444;
}

.note-action-btn.is-saved {
  color: var(--a-color-primary, #10b981);
}

/* Empty State */
.blog-notes-empty {
  text-align: center;
  padding: 48px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.blog-notes-empty__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--a-color-text, #18181b);
  margin: 0;
}

.blog-notes-empty__desc {
  font-size: 13px;
  color: var(--a-color-text-secondary, #71717a);
  margin: 0 0 8px;
}

/* Skeleton */
.note-card-skeleton {
  height: 120px;
  background: var(--a-color-surface-hover, #f4f4f5);
  border-radius: var(--a-radius-card, 4px);
}
</style>
