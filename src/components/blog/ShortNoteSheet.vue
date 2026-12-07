<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import { MessageSquare, Pencil, Trash2 } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { apiRequestEnvelope } from '@/api/client'
import CommentSideSheet from '@/components/comment/CommentSideSheet.vue'
import PAvatar from '@/components/ui/PAvatar.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PButton from '@/components/ui/PButton.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PImageLightbox from '@/components/ui/PImageLightbox.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PInteractionActions from '@/components/ui/PInteractionActions.vue'
import { useApi } from '@/composables/useApi'
import { useBlogSheets } from '@/composables/useBlogSheets'
import { useShortNoteSync } from '@/composables/blog/useShortNoteSync'
import { useInteractions } from '@/composables/useInteractions'
import { useAuthStore } from '@/stores/auth'
import { resolveMediaURL } from '@/utils/mediaUrl'
import type { ShortNote } from '@/types'
import type { ShortNoteLayer } from '@/components/blog/blogSheetTypes'
import { useBlogSheetNavigation } from '@/composables/useBlogSheetNavigation'

const props = withDefaults(defineProps<{
  layer: ShortNoteLayer
  layerIndex?: number
  stackSize?: number
}>(), {
  layerIndex: 0,
  stackSize: 1,
})

const api = useApi()
const authStore = useAuthStore()
const router = useRouter()
const sheets = useBlogSheets()
const { getNoteState, updateNoteState } = useShortNoteSync()

const note = ref<ShortNote | null>(null)
const loading = ref(false)
const deleting = ref(false)
const deletePending = ref(false)
const errorMessage = ref('')
let loadSequence = 0

const showLightbox = ref(false)
const lightboxIndex = ref(0)
const mediaUrls = computed(() => note.value?.media.map(m => resolveMediaURL(m.url)) || [])

const noteId = computed(() => props.layer.payload.noteId)
const replaceCurrentNote = (id: string) => sheets.replaceShortNote(id, '短笺')
const interactions = useInteractions('blog', 'short_note', noteId)
const dislikeCount = ref(0)
const viewerVote = ref<'up' | 'down' | 'none'>('none')
const votePending = ref(false)
const voteError = ref('')
const commentsOpen = ref(false)
const commentSheetMode = ref<'full' | 'partial'>('partial')
const commentsBlockParent = computed(() => commentsOpen.value && commentSheetMode.value === 'full')
const isTopSheet = computed(() => sheets.isTop(props.layer.key) && !commentsBlockParent.value)
const { navigation, loading: navigationLoading, direction: navigationDirection, navigate } = useBlogSheetNavigation('short_note', noteId, replaceCurrentNote, isTopSheet)
const commentSheetTitle = computed(() => `短笺评论-${note.value?.id || props.layer.title || '未命名'}`)

function openComments() {
  commentSheetMode.value = 'partial'
  commentsOpen.value = true
}

function closeComments() {
  commentsOpen.value = false
  commentSheetMode.value = 'partial'
}

const author = computed(() => note.value?.user?.display_name || note.value?.user?.username || '匿名用户')
const isOwner = computed(() => authStore.user?.uuid === note.value?.user_id)

function openLightbox(idx: number) {
  lightboxIndex.value = idx
  showLightbox.value = true
}

async function loadNote() {
  const requestedNoteId = noteId.value
  const requestSequence = ++loadSequence
  loading.value = true
  errorMessage.value = ''
  commentsOpen.value = false
  commentSheetMode.value = 'partial'
  showLightbox.value = false
  try {
    const res = await apiRequestEnvelope<ShortNote>(api.blog.shortNote(requestedNoteId))
    if (requestSequence !== loadSequence || requestedNoteId !== noteId.value) return
    note.value = res.data
    if (note.value) {
      const synced = getNoteState(requestedNoteId)
      viewerVote.value = synced?.viewerVote ?? note.value.viewer_vote ?? (note.value.liked ? 'up' : 'none')
      interactions.liked.value = viewerVote.value === 'up'
      interactions.likeCount.value = synced?.likeCount ?? note.value.likes_count
      dislikeCount.value = synced?.dislikeCount ?? note.value.dislikes_count ?? 0
      interactions.commentCount.value = synced?.commentCount ?? note.value.comments_count
    }
  } catch {
    if (requestSequence !== loadSequence || requestedNoteId !== noteId.value) return
    note.value = null
    errorMessage.value = '短笺不存在或暂时无法加载'
  } finally {
    if (requestSequence === loadSequence && requestedNoteId === noteId.value) loading.value = false
  }
}

watchEffect(() => {
  const current = note.value
  if (!current) return
  const synced = getNoteState(current.id)
  const nextViewerVote = synced?.viewerVote ?? current.viewer_vote ?? (current.liked ? 'up' : 'none')
  viewerVote.value = nextViewerVote
  interactions.liked.value = nextViewerVote === 'up'
  interactions.likeCount.value = synced?.likeCount ?? current.likes_count
  dislikeCount.value = synced?.dislikeCount ?? current.dislikes_count ?? 0
  interactions.commentCount.value = synced?.commentCount ?? current.comments_count
})

watch(
  () => [viewerVote.value, interactions.likeCount.value, dislikeCount.value, interactions.commentCount.value],
  () => {
    if (note.value) {
      updateNoteState(note.value.id, {
        liked: interactions.liked.value,
        likeCount: interactions.likeCount.value,
        dislikeCount: dislikeCount.value,
        viewerVote: viewerVote.value,
        commentCount: interactions.commentCount.value,
      })
    }
  },
)

async function setVote(direction: 'up' | 'down' | 'none') {
  if (votePending.value || !authStore.isAuthenticated) return
  const requestedNoteId = noteId.value
  votePending.value = true
  voteError.value = ''
  try {
    const response = await apiRequestEnvelope<ShortNote>(api.blog.shortNoteVote(requestedNoteId), {
      method: direction === 'none' ? 'DELETE' : 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authStore.token}` },
      ...(direction === 'none' ? {} : { body: JSON.stringify({ direction }) }),
    })
    if (requestedNoteId !== noteId.value) return
    const updated = response.data
    viewerVote.value = updated.viewer_vote ?? 'none'
    interactions.liked.value = viewerVote.value === 'up'
    interactions.likeCount.value = updated.likes_count
    dislikeCount.value = updated.dislikes_count ?? 0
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

function handleCommentCountChange(count: number) {
  interactions.commentCount.value = count
  updateNoteState(noteId.value, { commentCount: count })
}

function remove() {
  if (!note.value || deleting.value) return
  deletePending.value = true
}

async function confirmRemove() {
  if (!note.value || deleting.value) return
  deleting.value = true
  try {
    await apiRequestEnvelope(api.blog.shortNote(note.value.id), {
      method: 'DELETE',
      headers: authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {},
    })
    sheets.closeLayer(props.layer.key)
  } catch {
    errorMessage.value = '删除失败，请重试'
  } finally {
    deleting.value = false
    deletePending.value = false
  }
}

function editNote() {
  if (!note.value) return
  sheets.closeLayer(props.layer.key)
  void router.push(`/posts/notes/${note.value.id}/edit`)
}

function formatDate(value?: string) {
  if (!value) return ''
  return new Date(value).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

watch(noteId, () => void loadNote(), { immediate: true })
</script>

<template>
  <PSheet player-presentation="topbar"
    :show="sheets.isActive(layer.key)"
    :title="layer.title || '短笺'"
    mode="full"
    :index="layerIndex"
    :layer-index="layerIndex"
    :stack-size="stackSize"
    :is-shifted="sheets.isShifted(layer.key) || commentsBlockParent"
    :is-top-layer="sheets.isTop(layer.key) && !commentsBlockParent"
    reading-mode
    close-type="both"
    :navigation="navigation"
    :navigation-key="noteId"
    :navigation-direction="navigationDirection"
    :navigation-loading="navigationLoading"
    @close="sheets.closeLayer(layer.key)"
    @activate="sheets.returnToLayer(layer.key)"
    @navigate="navigate"
  >
    <div v-if="loading" class="short-note-sheet-loading" aria-label="正在加载短笺">
      <div class="a-skeleton short-note-sheet-skeleton" />
    </div>
    <PEmpty v-else-if="errorMessage" title="加载失败" :description="errorMessage">
      <template #action>
        <PButton variant="secondary" size="sm" @click="loadNote">重试</PButton>
      </template>
    </PEmpty>
    <div v-else-if="note" class="short-note-sheet-container">
      <article class="short-note-sheet-card">
        <header class="short-note-sheet-header">
          <PAvatar :src="note.user?.avatar_url" :name="author" size="sm" />
          <div class="short-note-sheet-meta">
            <span class="short-note-sheet-author">{{ author }}</span>
            <span class="short-note-sheet-time">
              {{ formatDate(note.created_at) }}
              <span v-if="note.edited" class="short-note-sheet-edited">· 已编辑</span>
            </span>
          </div>
          <div v-if="isOwner" class="short-note-sheet-owner-actions">
            <button
              type="button"
              class="short-note-sheet-action-btn"
              aria-label="编辑短笺"
              title="编辑短笺"
              @click="editNote"
            >
              <Pencil :size="15" />
            </button>
            <button
              type="button"
              class="short-note-sheet-action-btn is-danger"
              aria-label="删除短笺"
              title="删除短笺"
              @click="remove"
            >
              <Trash2 :size="15" />
            </button>
          </div>
        </header>

        <p class="short-note-sheet-content">{{ note.content }}</p>

        <div
          v-if="note.media.length"
          class="short-note-sheet-media"
          :class="`count-${Math.min(note.media.length, 9)}`"
        >
          <div
            v-for="(item, idx) in note.media"
            :key="item.id"
            class="short-note-sheet-media-item"
            @click.stop.prevent="openLightbox(idx)"
          >
            <img :src="resolveMediaURL(item.url)" alt="短笺图片" loading="lazy" />
          </div>
        </div>

        <footer class="short-note-sheet-footer">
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
          <p v-if="voteError" class="short-note-sheet-error" role="alert">{{ voteError }}</p>
          <button type="button" class="short-note-sheet-comment-button" @click="openComments">
            <MessageSquare :size="15" aria-hidden="true" />
            <span>{{ interactions.commentCount.value || 0 }}</span>
          </button>
        </footer>
      </article>

    </div>

    <PImageLightbox
      v-model:show="showLightbox"
      :images="mediaUrls"
      :index="lightboxIndex"
    />
  </PSheet>

  <CommentSideSheet
    v-if="note"
    :show="commentsOpen"
    :title="commentSheetTitle"
    :index="layerIndex + 1"
    player-presentation="topbar"
    :target="{ kind: 'short_note', resourceId: note.id }"
    @close="closeComments"
    @activate="closeComments"
    @mode-change="commentSheetMode = $event"
    @count-change="handleCommentCountChange"
  />

  <PConfirm
    :show="deletePending"
    title="删除短笺"
    message="确定删除这条短笺吗？"
    confirm-text="删除"
    danger
    :loading="deleting"
    @confirm="confirmRemove"
    @cancel="deletePending = false"
  />
</template>

<style scoped>
.short-note-sheet-loading,
.short-note-sheet-container {
  padding: 1.5rem 1rem 4rem;
}

.short-note-sheet-skeleton {
  height: 14rem;
  border-radius: var(--a-radius-card);
}

.short-note-sheet-card {
  padding: 1.25rem;
  margin-bottom: 1.5rem;
  background: var(--a-color-bg);
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
}

.short-note-sheet-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.85rem;
}

.short-note-sheet-meta {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.short-note-sheet-author {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--a-color-fg);
  line-height: 1.2;
}

.short-note-sheet-time {
  color: var(--a-color-muted);
  font-size: 0.75rem;
  line-height: 1.2;
}

.short-note-sheet-edited {
  color: var(--a-color-muted-soft);
  margin-left: 0.2rem;
}

.short-note-sheet-owner-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: auto;
}

.short-note-sheet-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  color: var(--a-color-muted);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control);
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
}

.short-note-sheet-action-btn:hover {
  background: var(--a-color-surface-muted);
  color: var(--a-color-fg);
  border-color: var(--a-color-border-soft);
}

.short-note-sheet-action-btn.is-danger:hover {
  background: color-mix(in srgb, var(--a-color-danger) 8%, var(--a-color-bg));
  color: var(--a-color-danger);
  border-color: var(--a-color-danger-border);
}

.short-note-sheet-content {
  margin: 0 0 0.85rem;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.95rem;
  line-height: 1.6;
  color: var(--a-color-fg);
}

.short-note-sheet-media {
  display: grid;
  gap: 0.4rem;
  border-radius: var(--a-radius-control);
  overflow: hidden;
  max-width: 100%;
  margin-bottom: 0.85rem;
}

.short-note-sheet-media.count-1 {
  grid-template-columns: 1fr;
  max-width: 26rem;
}

.short-note-sheet-media.count-1 .short-note-sheet-media-item {
  max-height: 22rem;
  aspect-ratio: auto;
}

.short-note-sheet-media.count-2 {
  grid-template-columns: repeat(2, 1fr);
  max-width: 30rem;
}

.short-note-sheet-media.count-3,
.short-note-sheet-media.count-5,
.short-note-sheet-media.count-6,
.short-note-sheet-media.count-7,
.short-note-sheet-media.count-8,
.short-note-sheet-media.count-9 {
  grid-template-columns: repeat(3, 1fr);
}

.short-note-sheet-media.count-4 {
  grid-template-columns: repeat(2, 1fr);
  max-width: 28rem;
}

.short-note-sheet-media-item {
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--a-color-surface-muted);
  border-radius: var(--a-radius-base);
}

.short-note-sheet-media-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.short-note-sheet-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.short-note-sheet-error {
  margin: 0.5rem 0 0;
  color: var(--a-color-danger);
  font-size: 0.8rem;
}

.short-note-sheet-comment-button {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2rem;
  padding: 0.25rem 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  font-size: 0.78rem;
}

.short-note-sheet-comment-button:hover {
  border-color: var(--a-color-border);
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
}

</style>
