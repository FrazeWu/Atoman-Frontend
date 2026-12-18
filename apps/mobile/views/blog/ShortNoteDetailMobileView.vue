<template>
  <div class="short-note-detail-mobile">
    <!-- Topbar -->
    <header class="short-note-detail-topbar">
      <button
        type="button"
        class="topbar-back-btn"
        data-testid="note-detail-back-btn"
        aria-label="返回"
        @click="handleBack"
      >
        <MIcon name="chevron-left" size="md" />
      </button>

      <span class="topbar-title">短笺详情</span>

      <button
        type="button"
        class="topbar-action-btn"
        aria-label="分享"
        @click="handleShare"
      >
        <MIcon name="share" size="sm" />
      </button>
    </header>

    <!-- Main Content -->
    <main class="short-note-detail-content">
      <div v-if="loading && !note" class="short-note-detail-state">
        <p class="short-note-detail-state__text">正在加载短笺...</p>
      </div>

      <div v-else-if="loadError && !note" class="short-note-detail-state" role="alert" data-testid="note-load-error">
        <p class="short-note-detail-state__text">{{ loadError }}</p>
        <MButton size="sm" variant="secondary" @click="loadDetailData">重试</MButton>
      </div>

      <template v-else-if="note">
      <article class="detail-note-card">
        <!-- Author Row -->
        <div class="detail-author-row">
          <MAvatar
            :src="note.author?.avatar"
            :name="note.author?.name || '匿名'"
            :size="36"
          />
          <div class="detail-author-info">
            <span class="detail-author-name">{{ note.author?.name || '匿名' }}</span>
            <span class="detail-author-time">{{ formatTime(note.created_at) }}</span>
          </div>
        </div>

        <!-- Note Text Body -->
        <p class="detail-note-text">{{ note.content }}</p>

        <!-- Image Gallery if present -->
        <div v-if="note.image || (note.images && note.images.length > 0)" class="detail-note-images">
          <img
            :src="note.image || note.images?.[0]"
            alt="短笺配图"
            class="detail-full-img"
          />
        </div>

        <!-- Stats & Actions Row -->
        <div class="detail-actions-row">
          <button
            type="button"
            class="detail-action-btn"
            :class="{ 'is-liked': note.liked }"
            @click="toggleLike"
          >
            <MIcon name="heart" size="sm" />
            <span>{{ note.likes_count ?? 0 }} 赞</span>
          </button>
        </div>
      </article>

      <!-- Comments Section -->
      <section class="detail-comments-section">
        <h3 class="comments-section-title">回复 ({{ comments.length }})</h3>

        <div v-if="comments.length === 0" class="comments-empty">
          <p class="comments-empty-text">暂无回复，写下第一条观点吧。</p>
        </div>

        <div v-else class="comments-list">
          <div
            v-for="c in comments"
            :key="c.id"
            class="comment-item"
          >
            <MAvatar :src="c.author.avatar" :name="c.author.name" :size="24" />
            <div class="comment-body">
              <div class="comment-header">
                <span class="comment-author">{{ c.author.name }}</span>
                <span class="comment-time">{{ formatTime(c.created_at) }}</span>
              </div>
              <p class="comment-text">{{ c.text }}</p>
            </div>
          </div>
        </div>
      </section>
      </template>
    </main>

    <!-- Bottom Quick Reply Bar -->
    <footer v-if="note" class="detail-reply-bar">
      <div class="detail-reply-bar__row">
        <input
          v-model="replyText"
          type="text"
          class="reply-input"
          placeholder="写下你的回复..."
          @focus="handleInputFocus"
          @keyup.enter="handleSendReply"
        />
        <MButton
          variant="primary"
          size="sm"
          :disabled="!replyText.trim() || sendingReply"
          @click="handleSendReply"
        >
          {{ sendingReply ? '发送中' : '发送' }}
        </MButton>
      </div>
      <p v-if="replyError" class="detail-reply-bar__error" role="alert">{{ replyError }}</p>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { useApi } from '@/composables/useApi'
import { apiRequestEnvelope } from '@/api/client'
import { useMobileKeyboard } from '@mobile/composables/useMobileKeyboard'
import MIcon from '@mobile/components/ui/MIcon.vue'
import MButton from '@mobile/components/ui/MButton.vue'
import MAvatar from '@mobile/components/ui/MAvatar.vue'

export interface ShortNoteDetailItem {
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

export interface CommentItem {
  id: string
  author: {
    name: string
    avatar?: string
  }
  text: string
  created_at?: string
}

const props = withDefaults(
  defineProps<{
    initialNote?: ShortNoteDetailItem
  }>(),
  {
    initialNote: undefined,
  }
)

const route = useRoute()
const router = useRouter()
const { scrollFocusedElementIntoView } = useMobileKeyboard()

function handleInputFocus(event: FocusEvent) {
  scrollFocusedElementIntoView(event.target as HTMLElement)
}
const api = useApi()
const authStore = getActivePinia() ? useAuthStore() : null

const replyText = ref('')
const replyError = ref('')
const sendingReply = ref(false)
const loading = ref(false)
const loadError = ref('')

const note = ref<ShortNoteDetailItem | null>(props.initialNote || null)
const comments = ref<CommentItem[]>([])

function handleBack() {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    router.back()
  } else {
    void router.push('/posts/notes')
  }
}

function handleShare() {
  if (!note.value) return
  if (navigator.share) {
    void navigator.share({
      title: '短笺分享',
      text: note.value.content,
      url: window.location.href,
    })
  }
}

async function toggleLike() {
  if (!note.value) return
  const prevLiked = note.value.liked
  const prevCount = note.value.likes_count
  note.value.liked = !prevLiked
  note.value.likes_count = prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1

  try {
    await apiRequestEnvelope(api.blog.shortNoteLike(note.value.id), {
      method: note.value.liked ? 'POST' : 'DELETE',
    })
  } catch {
    if (note.value) {
      note.value.liked = prevLiked
      note.value.likes_count = prevCount
    }
  }
}

async function handleSendReply() {
  if (!note.value) return
  const text = replyText.value.trim()
  if (!text || sendingReply.value) return
  sendingReply.value = true
  replyError.value = ''

  try {
    const res = await apiRequestEnvelope<any>(api.blog.shortNoteComments(note.value.id), {
      method: 'POST',
      body: JSON.stringify({ content: text }),
    })
    const newComment: CommentItem = {
      id: res?.data?.id ? String(res.data.id) : `c-${Date.now()}`,
      author: {
        name: authStore?.user?.display_name || authStore?.user?.username || '我',
        avatar: authStore?.user?.avatar_url || '',
      },
      text,
      created_at: new Date().toISOString(),
    }
    comments.value.unshift(newComment)
    replyText.value = ''
    note.value.comments_count = (note.value.comments_count || 0) + 1
  } catch {
    replyError.value = '回复发送失败，请稍后重试'
  } finally {
    sendingReply.value = false
  }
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

async function loadDetailData() {
  if (props.initialNote) return
  const id = route.params.id as string
  if (!id) {
    loadError.value = '未找到短笺信息'
    return
  }

  loading.value = true
  loadError.value = ''
  try {
    const res = await apiRequestEnvelope<any>(api.blog.shortNote(id))
    if (res?.data) {
      const data = res.data
      note.value = {
        id: String(data.id),
        content: data.content || '',
        author: {
          name: data.user?.display_name || data.user?.username || '用户',
          avatar: data.user?.avatar_url || '',
        },
        created_at: data.created_at,
        likes_count: data.likes_count ?? 0,
        comments_count: data.comments_count ?? 0,
        liked: Boolean(data.liked),
        bookmarked: Boolean(data.bookmarked),
        images: Array.isArray(data.media) ? data.media.map((m: any) => m.url) : [],
        image: Array.isArray(data.media) && data.media[0] ? data.media[0].url : undefined,
      }
    } else {
      loadError.value = '未找到该短笺'
    }
  } catch {
    loadError.value = '短笺加载失败，请重试'
  }

  if (note.value) {
    try {
      const commentsRes = await apiRequestEnvelope<any[]>(api.blog.shortNoteComments(id))
      if (commentsRes?.data && Array.isArray(commentsRes.data)) {
        comments.value = commentsRes.data.map((c: any) => ({
          id: String(c.id),
          author: {
            name: c.author?.display_name || c.author?.username || c.user?.display_name || c.user?.username || '用户',
            avatar: c.author?.avatar_url || c.user?.avatar_url || '',
          },
          text: c.content || '',
          created_at: c.created_at,
        }))
      }
    } catch {
      comments.value = []
    }
  }
  loading.value = false
}

onMounted(() => {
  void loadDetailData()
})
</script>

<style scoped>
.short-note-detail-mobile {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background: var(--a-color-bg, #ffffff);
  padding-bottom: calc(76px + var(--mobile-app-player-reserved-height, 0px) + env(safe-area-inset-bottom, 0px));
}

.short-note-detail-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 56px 16px;
  text-align: center;
}

.short-note-detail-state__text {
  margin: 0;
  font-size: 13px;
  color: var(--a-color-muted, #64748b);
}

.short-note-detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  background: var(--a-color-bg, #ffffff);
  border-bottom: 1px solid var(--a-color-border-soft, #f0f0f0);
  position: sticky;
  top: 0;
  z-index: 10;
}

.topbar-back-btn,
.topbar-action-btn {
  background: transparent;
  border: none;
  padding: 6px;
  cursor: pointer;
  color: var(--a-color-text, #18181b);
  display: flex;
  align-items: center;
  justify-content: center;
}

.topbar-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--a-color-text, #18181b);
}

.short-note-detail-content {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.detail-note-card {
  background: var(--a-color-bg, #ffffff);
  border: 1px solid var(--a-color-border-soft, #ebebeb);
  border-radius: var(--a-radius-card, 4px);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-author-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.detail-author-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.detail-author-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--a-color-text, #18181b);
}

.detail-author-time {
  font-size: 11px;
  color: var(--a-color-text-secondary, #71717a);
}

.detail-note-text {
  font-size: 15px;
  line-height: 1.65;
  color: var(--a-color-text, #27272a);
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.detail-note-images {
  border-radius: var(--a-radius-card, 4px);
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft, #ebebeb);
}

.detail-full-img {
  width: 100%;
  max-height: 280px;
  object-fit: cover;
  display: block;
}

.detail-actions-row {
  display: flex;
  align-items: center;
  gap: 24px;
  padding-top: 10px;
  border-top: 1px solid var(--a-color-border-soft, #f4f4f5);
}

.detail-action-btn {
  background: transparent;
  border: none;
  padding: 4px 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--a-color-text-secondary, #71717a);
  cursor: pointer;
}

.detail-action-btn.is-liked {
  color: #ef4444;
}

.detail-action-btn.is-saved {
  color: var(--a-color-primary, #10b981);
}

/* Comments */
.detail-comments-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.comments-section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--a-color-text, #18181b);
  margin: 0;
}

.comments-empty {
  padding: 24px 0;
  text-align: center;
}
.comments-empty-text {
  font-size: 13px;
  color: var(--a-color-text-secondary, #a1a1aa);
  margin: 0;
}

.comments-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.comment-item {
  display: flex;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--a-color-border-soft, #f4f4f5);
}

.comment-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.comment-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.comment-author {
  font-size: 12px;
  font-weight: 600;
  color: var(--a-color-text, #18181b);
}

.comment-time {
  font-size: 11px;
  color: var(--a-color-text-secondary, #a1a1aa);
}

.comment-text {
  font-size: 13px;
  line-height: 1.5;
  color: var(--a-color-text, #27272a);
  margin: 0;
}

/* Bottom Reply Bar */
.detail-reply-bar {
  position: fixed;
  bottom: max(var(--mobile-keyboard-height, 0px), var(--mobile-app-player-reserved-height, 0px));
  left: 0;
  right: 0;
  background: var(--a-color-bg, #ffffff);
  border-top: 1px solid var(--a-color-border-soft, #ebebeb);
  padding: 8px 16px calc(8px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 4px;
  z-index: var(--a-z-navigation, 100);
  transition: bottom 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
  box-shadow: none !important;
}

.detail-reply-bar__row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.detail-reply-bar__error {
  margin: 0;
  font-size: 12px;
  color: var(--a-color-danger, #dc2626);
}

.reply-input {
  flex: 1;
  border: 1px solid var(--a-color-border-soft, #e4e4e7);
  border-radius: var(--a-radius-card, 4px);
  padding: 8px 12px;
  font-size: 16px;
  font-size: max(16px, 1rem);
  color: var(--a-color-text, #18181b);
  background: var(--a-color-bg, #ffffff);
  outline: none;
}

.reply-input:focus {
  border-color: var(--a-color-primary, #10b981);
}
</style>
