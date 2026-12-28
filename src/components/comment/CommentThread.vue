<template>
  <section class="comment-thread">
    <CommentItem
      :comment="root"
      :authenticated="authenticated"
      :current-user-id="currentUserId"
      :can-mark="canMark"
      :can-delete="canDelete"
      :can-reply="canReply"
      :marked-comment-id="markedCommentId"
      :mark-label="markLabel"
      :like-pending="likePending(root.id)"
      :action-pending="actionPending(root.id) || mutationPending"
      :reply-active="replyingTo?.id === root.id"
      @seek="$emit('seek', $event)"
      @like="$emit('like', root.id)"
      @reply="toggleReply(root)"
      @edit="editing = root"
      @delete="$emit('delete', root.id)"
      @report="$emit('report', root.id)"
      @mark="$emit('mark', root.id)"
      @unmark="$emit('unmark')"
    >
      <template #after>
        <CommentComposer
          v-if="replyingTo?.id === root.id"
          :key="`reply-${root.id}`"
          class="comment-thread__composer"
          dense
          :reply-to-name="root.author.display_name || root.author.username"
          :current-time="currentTime"
          :initial-content="replyDraftContent"
          submit-label="回复"
          :submitting="mutationPending"
          @cancel="replyingTo = null"
          @content-change="scheduleReplyDraft"
          @submit="submitReply"
        />
        <CommentComposer
          v-if="editing?.id === root.id"
          :key="`edit-${root.id}`"
          class="comment-thread__composer"
          dense
          :initial-content="root.content"
          :initial-attachment-ids="root.attachments.map(({ id }) => id)"
          :initial-mentions="root.mentions"
          submit-label="保存"
          :submitting="mutationPending"
          @cancel="editing = null"
          @submit="submitEdit"
        />
        <p v-if="mutationError && isActiveMutationOn(root.id)" class="comment-thread__error" role="alert">{{ mutationError }}</p>

        <div v-if="visibleReplies.length && !branchCollapsed" class="comment-thread__replies">
          <button
            type="button"
            class="comment-thread__line-toggle"
            aria-label="折叠回复分支"
            title="折叠回复"
            data-test="collapse-branch"
            @click="branchCollapsed = true"
          >
            <span class="comment-thread__line" aria-hidden="true" />
          </button>

          <CommentItem
            v-for="reply in visibleReplies"
            :key="reply.id"
            :comment="reply"
            :depth="1"
            :authenticated="authenticated"
            :current-user-id="currentUserId"
            :can-delete="canDelete"
            :can-reply="canReply"
            :marked-comment-id="markedCommentId"
            :mark-label="markLabel"
            :like-pending="likePending(reply.id)"
            :action-pending="actionPending(reply.id) || mutationPending"
            :reply-active="replyingTo?.id === reply.id"
            @seek="$emit('seek', $event)"
            @like="$emit('like', reply.id)"
            @reply="toggleReply(reply)"
            @edit="editing = reply"
            @delete="$emit('delete', reply.id)"
            @report="$emit('report', reply.id)"
          >
            <template #after>
              <CommentComposer
                v-if="replyingTo?.id === reply.id"
                :key="`reply-${reply.id}`"
                class="comment-thread__composer"
                dense
                :reply-to-name="reply.author.display_name || reply.author.username"
                :current-time="currentTime"
                :initial-content="replyDraftContent"
                submit-label="回复"
                :submitting="mutationPending"
                @cancel="replyingTo = null"
                @content-change="scheduleReplyDraft"
                @submit="submitReply"
              />
              <CommentComposer
                v-if="editing?.id === reply.id"
                :key="`edit-${reply.id}`"
                class="comment-thread__composer"
                dense
                :initial-content="reply.content"
                :initial-attachment-ids="reply.attachments.map(({ id }) => id)"
                :initial-mentions="reply.mentions"
                submit-label="保存"
                :submitting="mutationPending"
                @cancel="editing = null"
                @submit="submitEdit"
              />
              <p v-if="mutationError && isActiveMutationOn(reply.id)" class="comment-thread__error" role="alert">{{ mutationError }}</p>
            </template>
          </CommentItem>
        </div>

        <div v-if="showThreadControls" class="comment-thread__controls">
          <button
            v-if="branchCollapsed"
            type="button"
            class="comment-thread__expand"
            data-test="expand-branch"
            @click="branchCollapsed = false"
          >
            <ChevronsDown :size="14" aria-hidden="true" />
            <span>展开 {{ root.reply_count }} 条回复</span>
          </button>
          <template v-else>
            <button
              v-if="showExpand"
              type="button"
              class="comment-thread__expand"
              data-test="expand-replies"
              :disabled="loadingReplies"
              @click="$emit('expand', root.id)"
            >
              <ChevronsDown :size="14" aria-hidden="true" />
              <span>{{ loadingReplies ? '加载中...' : `展开全部 ${root.reply_count} 条回复` }}</span>
            </button>
            <button
              v-else-if="expanded && hasMoreReplies"
              type="button"
              class="comment-thread__expand"
              :disabled="loadingReplies"
              @click="$emit('more-replies', root.id)"
            >
              <ChevronsDown :size="14" aria-hidden="true" />
              <span>继续加载回复</span>
            </button>
            <button
              v-if="showCollapseExpanded"
              type="button"
              class="comment-thread__collapse"
              data-test="collapse-replies"
              @click="branchCollapsed = true"
            >
              <ChevronsUp :size="14" aria-hidden="true" />
              <span>收起回复</span>
            </button>
          </template>
        </div>

        <p v-if="mutationError && !replyingTo && !editing" class="comment-thread__error" role="alert">{{ mutationError }}</p>
      </template>
    </CommentItem>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronsDown, ChevronsUp } from 'lucide-vue-next'

import type { CommentDTO, CreateCommentInput } from '@/api/comments'
import CommentComposer from './CommentComposer.vue'
import CommentItem from './CommentItem.vue'
import { referencePublishErrorMessage } from '@/composables/useReferenceAutocomplete'
import { useCommentDraft } from '@/composables/useCommentDraft'

defineOptions({ name: 'CommentThread' })

const props = withDefaults(defineProps<{
  root: CommentDTO
  replies?: CommentDTO[]
  expanded?: boolean
  loadingReplies?: boolean
  hasMoreReplies?: boolean
  authenticated?: boolean
  currentUserId?: string
  canMark?: boolean
  canDelete?: boolean
  canReply?: boolean
  markedCommentId?: string | null
  markLabel?: '置顶' | '最佳回答'
  currentTime?: () => number | null
  likePending?: (id: string) => boolean
  actionPending?: (id: string) => boolean
  draftKeyFor?: (commentId: string) => string
  onReply?: (comment: CommentDTO, input: CreateCommentInput) => Promise<unknown>
  onEdit?: (comment: CommentDTO, input: CreateCommentInput) => Promise<unknown>
}>(), {
  replies: undefined,
  expanded: false,
  loadingReplies: false,
  hasMoreReplies: false,
  authenticated: false,
  currentUserId: '',
  canMark: false,
  canDelete: false,
  canReply: true,
  markedCommentId: null,
  markLabel: '置顶',
  currentTime: undefined,
  likePending: () => false,
  actionPending: () => false,
  draftKeyFor: undefined,
  onReply: undefined,
  onEdit: undefined,
})

const emit = defineEmits<{
  seek: [seconds: number]
  like: [commentId: string]
  delete: [commentId: string]
  report: [commentId: string]
  mark: [commentId: string]
  unmark: []
  expand: [rootId: string]
  'more-replies': [rootId: string]
}>()

const replyingTo = ref<CommentDTO | null>(null)
const editing = ref<CommentDTO | null>(null)
const branchCollapsed = ref(false)
const mutationPending = ref(false)
const mutationError = ref('')
const replyDraftContent = ref('')
const commentDraft = useCommentDraft()
const allReplies = computed(() => props.replies ?? props.root.replies)
const visibleReplies = computed(() => props.expanded ? allReplies.value : allReplies.value.slice(0, 2))
const showExpand = computed(() => !props.expanded && props.root.reply_count > visibleReplies.value.length)
const showCollapseExpanded = computed(() => props.expanded && visibleReplies.value.length > 2)
const showThreadControls = computed(() => branchCollapsed.value
  ? props.root.reply_count > 0
  : showExpand.value || (props.expanded && props.hasMoreReplies) || showCollapseExpanded.value)

watch(replyingTo, (comment) => {
  replyDraftContent.value = comment && props.draftKeyFor ? commentDraft.read(props.draftKeyFor(comment.id)) : ''
  if (comment && comment.id !== props.root.id) branchCollapsed.value = false
})

function toggleReply(comment: CommentDTO) {
  editing.value = null
  replyingTo.value = replyingTo.value?.id === comment.id ? null : comment
}

function isActiveMutationOn(commentId: string) {
  return replyingTo.value?.id === commentId || editing.value?.id === commentId
}

function actionPending(commentId: string) {
  return props.actionPending?.(commentId) ?? false
}

function scheduleReplyDraft(content: string) {
  replyDraftContent.value = content
  if (replyingTo.value && props.draftKeyFor) {
    commentDraft.schedule(props.draftKeyFor(replyingTo.value.id), content)
  }
}

async function submitReply(input: CreateCommentInput) {
  if (!replyingTo.value) return
  const submitted = replyingTo.value
  mutationPending.value = true
  mutationError.value = ''
  try {
    await props.onReply?.(submitted, input)
    if (props.draftKeyFor) commentDraft.clear(props.draftKeyFor(submitted.id))
    replyDraftContent.value = ''
    branchCollapsed.value = false
    if (replyingTo.value?.id === submitted.id) replyingTo.value = null
  } catch (error) {
    if (replyingTo.value?.id === submitted.id) {
      mutationError.value = referencePublishErrorMessage(error, '回复失败，请重试')
    }
  } finally {
    mutationPending.value = false
  }
}

async function submitEdit(input: CreateCommentInput) {
  if (!editing.value) return
  const submitted = editing.value
  mutationPending.value = true
  mutationError.value = ''
  try {
    await props.onEdit?.(submitted, input)
    if (editing.value?.id === submitted.id) editing.value = null
  } catch (error) {
    if (editing.value?.id === submitted.id) {
      mutationError.value = referencePublishErrorMessage(error, '保存失败，请重试')
    }
  } finally {
    mutationPending.value = false
  }
}
</script>

<style scoped>
.comment-thread {
  content-visibility: auto;
  contain-intrinsic-size: 0 100px;
  min-width: 0;
}

.comment-thread:has(.comment-item__menu) {
  content-visibility: visible;
  position: relative;
  z-index: 2;
}

.comment-thread__replies {
  position: relative;
  display: grid;
  gap: 0.15rem;
  margin-top: 0.25rem;
  padding-left: 1rem;
}

.comment-thread__line-toggle {
  position: absolute;
  top: 0.25rem;
  bottom: 0.25rem;
  left: -0.35rem;
  display: flex;
  justify-content: center;
  width: 0.75rem;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.comment-thread__line {
  width: 1px;
  height: 100%;
  background: var(--a-color-border-soft);
  transition: background-color 0.15s ease;
}

.comment-thread__line-toggle:hover .comment-thread__line,
.comment-thread__line-toggle:focus-visible .comment-thread__line {
  background: var(--a-color-primary);
}

.comment-thread__line-toggle:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.comment-thread__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding-left: 1rem;
}

.comment-thread__expand,
.comment-thread__collapse {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  width: fit-content;
  min-height: 1.75rem;
  padding: 0;
  border: 0;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-primary);
  cursor: pointer;
  font: inherit;
  font-size: var(--a-text-xs);
  font-weight: 500;
}

.comment-thread__collapse {
  color: var(--a-color-muted);
}

.comment-thread__expand:hover:not(:disabled),
.comment-thread__collapse:hover:not(:disabled) {
  text-decoration: underline;
}

.comment-thread__collapse:hover:not(:disabled) {
  color: var(--a-color-fg);
}

.comment-thread__expand:focus-visible,
.comment-thread__collapse:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.comment-thread__expand:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.comment-thread__composer {
  margin-top: 0.25rem;
}

.comment-thread__error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: var(--a-text-xs);
}

@media (max-width: 600px) {
  .comment-thread__replies {
    margin-left: 0.35rem;
    padding-left: 0.85rem;
  }

  .comment-thread__controls {
    padding-left: 0.85rem;
  }

  .comment-thread__expand,
  .comment-thread__collapse {
    min-height: 2.5rem;
  }
}
</style>
