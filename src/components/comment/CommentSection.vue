<template>
  <section ref="sectionElement" class="comment-section" :aria-label="noun">
    <header class="comment-section__header">
      <div class="comment-section__title-group">
        <h2>{{ noun }}</h2>
        <span v-if="comments.target.value" class="comment-section__count" aria-live="polite">
          {{ comments.target.value.comment_count }}
        </span>
      </div>
      <PSegmentedControl
        :model-value="comments.sort.value"
        :options="sortOptions"
        :disabled="comments.loading.value"
        @update:model-value="setSort"
      />
    </header>

    <template v-if="authStore.isAuthenticated && !readonly">
      <CommentComposer
        ref="rootComposer"
        compact
        :compact-avatar-src="authStore.user?.avatar_url || ''"
        :compact-avatar-name="authStore.user?.display_name || authStore.user?.username || '我'"
        :placeholder="`写下${noun}`"
        :initial-content="rootDraftContent"
        :current-time="currentTime"
        :submitting="creating"
        @submit="createRoot"
        @content-change="scheduleRootDraft"
      />
      <PActionFeedback :message="rootMutationError" />
    </template>
    <div v-else-if="readonly" class="comment-section__login">评论已关闭</div>
    <div v-else class="comment-section__login" :class="{ 'comment-section__login--inline': comments.roots.value.length > 0 }">
      <MessageSquare :size="16" aria-hidden="true" />
      <span>{{ compactGuestEmpty && !comments.roots.value.length && !comments.loading.value
        ? '还没有讨论，登录后参与'
        : '登录后' + noun }}</span>
      <PButton size="sm" :href="loginTarget">登录</PButton>
    </div>

    <p v-if="comments.error.value" class="comment-section__error" role="alert">
      <span class="comment-section__status-dot" aria-hidden="true" />
      <span>加载失败，请重试</span>
    </p>
    <div v-if="comments.loading.value && !comments.roots.value.length" class="comment-section__state">加载中...</div>
    <div
      v-else-if="!comments.roots.value.length && !(compactGuestEmpty && !authStore.isAuthenticated && !readonly)"
      class="comment-section__state"
    >还没有{{ noun }}</div>
    <div v-else class="comment-section__threads">
      <CommentThread
        v-for="root in comments.roots.value"
        :key="root.id"
        :root="root"
        :replies="root.replies"
        :expanded="comments.replyState(root.id).expanded"
        :loading-replies="comments.replyState(root.id).loading"
        :has-more-replies="comments.replyState(root.id).hasMore"
        :authenticated="authStore.isAuthenticated"
        :current-user-id="currentUserId"
        :can-mark="Boolean(comments.target.value?.can_mark)"
        :can-delete="props.canDelete ?? Boolean(comments.target.value?.can_mark)"
        :can-reply="!readonly"
        :marked-comment-id="comments.target.value?.marked_comment_id"
        :mark-label="effectiveMarkLabel"
        :current-time="currentTime"
        :like-pending="(id) => comments.isLikePending(id).value"
        :action-pending="isActionPending"
        :draft-key-for="replyDraftKey"
        :on-reply="createReply"
        :on-edit="editComment"
        @seek="$emit('seek', $event)"
        @like="comments.toggleLike"
        @delete="removeComment"
        @report="openReport"
        @mark="markComment"
        @unmark="unmarkComment"
        @expand="expandReplies"
        @more-replies="loadMoreReplies"
      />
    </div>

    <PButton v-if="comments.hasMore.value" block variant="secondary" :loading="comments.loading.value" @click="loadMore">
      加载更多
    </PButton>

    <p v-if="mutationError" class="comment-section__error" role="alert">
      <span class="comment-section__status-dot" aria-hidden="true" />
      <span>{{ mutationError }}</span>
    </p>
    <CommentReportDialog v-model="reportVisible" :above-player="abovePlayer" :on-submit="submitReport" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { MessageSquare } from 'lucide-vue-next'

import type { CommentDTO, CommentTargetRef, CreateCommentInput, ReportCommentInput } from '@/api/comments'
import PButton from '@/components/ui/PButton.vue'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import { useComments } from '@/composables/useComments'
import { commentDraftKey, useCommentDraft } from '@/composables/useCommentDraft'
import { useAuthStore } from '@/stores/auth'
import { useForumStore } from '@/stores/forum'
import { referencePublishErrorMessage } from '@/composables/useReferenceAutocomplete'
import CommentComposer from './CommentComposer.vue'
import CommentReportDialog from './CommentReportDialog.vue'
import CommentThread from './CommentThread.vue'

defineOptions({ name: 'CommentSection' })

const props = withDefaults(defineProps<{
  target: CommentTargetRef
  noun?: '评论' | '讨论' | '回复' | '修订提案'
  markLabel?: '置顶' | '最佳回答'
  currentTime?: () => number | null
  readonly?: boolean
  canDelete?: boolean
  focusCommentId?: string
  focusRootId?: string
  abovePlayer?: boolean
  compactGuestEmpty?: boolean
}>(), {
  noun: '评论',
  compactGuestEmpty: false,
  markLabel: undefined,
  currentTime: undefined,
  readonly: false,
  canDelete: undefined,
  focusCommentId: '',
  focusRootId: '',
  abovePlayer: false,
})

const emit = defineEmits<{
  seek: [seconds: number]
  'marked-change': [marked: boolean]
  'count-change': [count: number]
}>()

const authStore = useAuthStore()
const forumStore = useForumStore()
const comments = useComments(() => props.target)
const commentDraft = useCommentDraft()
const creating = ref(false)
const mutationError = ref('')
const rootMutationError = ref('')
const rootComposer = ref<{ reset: () => void; setContent?: (value: string) => void } | null>(null)
const rootDraftContent = ref('')
const pendingActions = reactive(new Set<string>())
const reportVisible = ref(false)
const reportingCommentId = ref('')
const sectionElement = ref<HTMLElement | null>(null)
const currentUserId = computed(() => authStore.user?.uuid ?? '')
const loginTarget = computed(() => `/login?redirect=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`)
const effectiveMarkLabel = computed(() => props.markLabel
  ?? (comments.target.value?.mark_label === '最佳回答' ? '最佳回答' : comments.target.value?.mark_label === '置顶' ? '置顶' : '置顶'))
const sortOptions = [
  { label: '热门', value: 'hot' as const },
  { label: '最新', value: 'newest' as const },
  { label: '最早', value: 'oldest' as const },
]

let focusRequest = 0
let focusQueue = Promise.resolve()
let targetGeneration = 0
const rootDraftKey = computed(() => commentDraftKey(props.target))
const forumDraftKey = computed(() => `reply:${props.target.resourceId}:root`)
let forumDraftSyncTimer: ReturnType<typeof setTimeout> | null = null

async function restoreRootDraft(request: number) {
  const key = rootDraftKey.value
  if (!key || !authStore.isAuthenticated || props.readonly) return
  const localContent = commentDraft.read(key)
  const draft = props.target.kind === 'forum_topic'
    ? await forumStore.fetchDraft(forumDraftKey.value) ?? forumStore.loadDraftLocal(forumDraftKey.value)
    : null
  if (request !== focusRequest || key !== rootDraftKey.value) return
  rootDraftContent.value = draft?.content ?? localContent
  rootComposer.value?.setContent?.(rootDraftContent.value)
}

async function saveRootDraft() {
  const key = rootDraftKey.value
  if (!key || !authStore.isAuthenticated || props.readonly) return
  const content = rootDraftContent.value.trim()
  if (!content) {
    commentDraft.clear(key)
    if (props.target.kind === 'forum_topic') await forumStore.deleteDraft(forumDraftKey.value)
    return
  }
  commentDraft.save(key, content)
  if (props.target.kind === 'forum_topic') {
    const draft = { context_key: forumDraftKey.value, title: '', content, tags: '' }
    forumStore.saveDraftLocal(forumDraftKey.value, draft)
    await forumStore.putDraft(draft)
  }
}

function scheduleRootDraft(content: string) {
  rootDraftContent.value = content
  if (authStore.isAuthenticated && !props.readonly) commentDraft.schedule(rootDraftKey.value, content)
  if (forumDraftSyncTimer) clearTimeout(forumDraftSyncTimer)
  if (props.target.kind === 'forum_topic' && authStore.isAuthenticated && !props.readonly) {
    forumDraftSyncTimer = setTimeout(() => { void saveRootDraft() }, 600)
  }
}

function replyDraftKey(commentId: string) {
  return commentDraftKey(props.target, { replyToId: commentId })
}

function isActionPending(commentId: string) {
  return pendingActions.has(commentId) || pendingActions.has('target')
}

watch(() => [
  `${props.target.kind}:${props.target.resourceId}`,
  props.focusCommentId,
  props.focusRootId,
] as const, ([targetKey], previous) => {
  if (previous && previous[0] !== targetKey) {
    targetGeneration += 1
    creating.value = false
    rootDraftContent.value = ''
    rootComposer.value?.reset()
    mutationError.value = ''
    rootMutationError.value = ''
  }
  const request = ++focusRequest
  const shouldLoad = !previous || previous[0] !== targetKey || comments.page.value === 0
  focusQueue = focusQueue.catch(() => undefined).then(async () => {
    if (request !== focusRequest) return
    try {
      if (shouldLoad) {
        await comments.load()
        if (request !== focusRequest) return
        emitCount()
      }
      await restoreRootDraft(request)
      if (request !== focusRequest) return
      await focusRequestedComment(request)
    } catch {
      // Existing section error state handles root load failures.
    }
  })
}, { immediate: true })

watch(rootDraftKey, (key) => {
  if (forumDraftSyncTimer) clearTimeout(forumDraftSyncTimer)
  rootDraftContent.value = key ? commentDraft.read(key) : ''
}, { immediate: true })

onBeforeUnmount(() => {
  if (forumDraftSyncTimer) clearTimeout(forumDraftSyncTimer)
  void saveRootDraft()
})

async function focusRequestedComment(request: number) {
  const commentId = props.focusCommentId
  const rootId = props.focusRootId || commentId
  if (!commentId || !rootId) return

  let root = comments.roots.value.find(({ id }) => id === rootId)
  while (!root && comments.hasMore.value && request === focusRequest) {
    const previousPage = comments.page.value
    const previousCount = comments.roots.value.length
    await comments.loadMore()
    if (request !== focusRequest) return
    root = comments.roots.value.find(({ id }) => id === rootId)
    if (!root && previousPage === comments.page.value && previousCount === comments.roots.value.length) break
  }
  if (!root || request !== focusRequest) return

  while (commentId !== root.id) {
    const state = comments.replyState(root.id)
    const found = root.replies.some(({ id }) => id === commentId)
    if (found && state.expanded) break
    if (state.expanded && !state.hasMore) break
    const nextPage = state.expanded ? state.page + 1 : 1
    const previousPage = state.page
    const previousCount = root.replies.length
    const previousExpanded = state.expanded
    try {
      await comments.expandReplies(root.id, nextPage, state.pageSize)
    } catch {
      break
    }
    if (request !== focusRequest) return
    const nextState = comments.replyState(root.id)
    if (previousPage === nextState.page
      && previousCount === root.replies.length
      && previousExpanded === nextState.expanded) break
  }

  await nextTick()
  if (request !== focusRequest) return
  const element = sectionElement.value?.querySelector<HTMLElement>(`#comment-${CSS.escape(commentId)}`)
    ?? sectionElement.value?.querySelector<HTMLElement>(`#comment-${CSS.escape(root.id)}`)
  element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  element?.focus({ preventScroll: true })
}

async function createRoot(input: CreateCommentInput) {
  const requestedTargetKey = targetKey(props.target)
  const requestedTargetGeneration = targetGeneration
  creating.value = true
  rootMutationError.value = ''
  try {
    await comments.create(input)
    if (!isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) return
    if (rootDraftKey.value) commentDraft.clear(rootDraftKey.value)
    if (props.target.kind === 'forum_topic') await forumStore.deleteDraft(forumDraftKey.value)
    rootDraftContent.value = ''
    rootComposer.value?.reset()
    emitCount()
  } catch (error) {
    if (isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) {
      rootMutationError.value = referencePublishErrorMessage(error, '发布失败，请重试')
    }
  } finally {
    if (isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) creating.value = false
  }
}

async function createReply(comment: CommentDTO, input: CreateCommentInput) {
  const requestedTargetKey = targetKey(props.target)
  const requestedTargetGeneration = targetGeneration
  await comments.create({ ...input, reply_to_id: comment.id })
  if (!isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) return
  emitCount()
}

async function editComment(comment: CommentDTO, input: CreateCommentInput) {
  await comments.edit(comment.id, input)
}

async function removeComment(commentId: string) {
  const requestedTargetKey = targetKey(props.target)
  const requestedTargetGeneration = targetGeneration
  if (pendingActions.has(commentId)) return
  pendingActions.add(commentId)
  try {
    await comments.remove(commentId)
    if (!isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) return
    emitCount()
  } catch {
    if (isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) mutationError.value = '删除失败，请重试'
  } finally {
    pendingActions.delete(commentId)
  }
}

function targetKey(target: CommentTargetRef) {
  return `${target.kind}:${target.resourceId}`
}

function isCurrentTarget(requestedKey: string, requestedGeneration: number) {
  return requestedGeneration === targetGeneration && requestedKey === targetKey(props.target)
}

function emitCount() {
  if (comments.target.value) emit('count-change', comments.target.value.comment_count)
}

async function setSort(next: typeof comments.sort.value) {
  const requestedTargetKey = targetKey(props.target)
  const requestedTargetGeneration = targetGeneration
  await comments.setSort(next)
  if (!isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) return
  emitCount()
}

async function loadMore() {
  const requestedTargetKey = targetKey(props.target)
  const requestedTargetGeneration = targetGeneration
  await comments.loadMore()
  if (!isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) return
  emitCount()
}

async function markComment(commentId: string) {
  const requestedTargetKey = targetKey(props.target)
  const requestedTargetGeneration = targetGeneration
  if (pendingActions.has(commentId)) return
  pendingActions.add(commentId)
  try {
    await comments.mark(commentId)
    if (isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) emit('marked-change', true)
  } catch {
    if (isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) mutationError.value = '设置失败，请重试'
  } finally {
    pendingActions.delete(commentId)
  }
}

async function unmarkComment() {
  const requestedTargetKey = targetKey(props.target)
  const requestedTargetGeneration = targetGeneration
  if (pendingActions.has('target')) return
  pendingActions.add('target')
  try {
    await comments.unmark()
    if (isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) emit('marked-change', false)
  } catch {
    if (isCurrentTarget(requestedTargetKey, requestedTargetGeneration)) mutationError.value = '取消失败，请重试'
  } finally {
    pendingActions.delete('target')
  }
}

function expandReplies(rootId: string) {
  return comments.expandReplies(rootId, 1, 20)
}

function loadMoreReplies(rootId: string) {
  const state = comments.replyState(rootId)
  return comments.expandReplies(rootId, state.page + 1, state.pageSize)
}

function openReport(commentId: string) {
  reportingCommentId.value = commentId
  reportVisible.value = true
}

async function submitReport(input: ReportCommentInput) {
  if (!reportingCommentId.value) return
  await comments.report(reportingCommentId.value, input)
  reportingCommentId.value = ''
}
</script>

<style scoped>
.comment-section { display: grid; gap: 0.75rem; min-width: 0; }
.comment-section__header { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--a-color-border-soft); }
.comment-section__title-group { display: inline-flex; align-items: baseline; gap: 0.45rem; min-width: 0; }
.comment-section__header h2 { margin: 0; color: var(--a-color-text); font-size: 1.125rem; font-weight: 500; line-height: 1.25; }
.comment-section__count { color: var(--a-color-muted); font-size: var(--a-text-xs); font-variant-numeric: tabular-nums; }
.comment-section__login, .comment-section__state { display: flex; align-items: center; justify-content: center; gap: 0.65rem; min-height: 6rem; padding: 1rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-bg); color: var(--a-color-text-secondary); font-size: var(--a-text-sm); text-align: center; }
.comment-section__login--inline { justify-content: flex-start; min-height: 2.75rem; padding: 0.5rem 0.75rem; background: var(--a-color-surface); }
.comment-section__login--inline :deep(.p-button) { margin-left: auto; }
.comment-section__login :deep(.p-button) { flex-shrink: 0; }
.comment-section__threads { display: grid; gap: 0; }
.comment-section__error { display: flex; align-items: center; gap: 0.45rem; margin: 0; padding: 0.55rem 0.75rem; border: 1px solid var(--a-color-danger-bg); border-radius: var(--a-radius-control); background: var(--a-color-bg); color: var(--a-color-danger); font-size: var(--a-text-sm); }
.comment-section__status-dot { width: 6px; height: 6px; flex-shrink: 0; border-radius: 999px; background: var(--a-color-danger); }
@media (max-width: 640px) { .comment-section { gap: 0.65rem; } .comment-section__header { align-items: stretch; flex-direction: column; } .comment-section__header :deep(.p-segmented-control) { display: grid; grid-template-columns: repeat(3, 1fr); } }
</style>
