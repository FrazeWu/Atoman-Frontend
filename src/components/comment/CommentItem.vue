<template>
  <PInteractionCard
    :id="`comment-${comment.id}`"
    class="comment-item"
    :class="{ 'comment-item--child': depth === 1 }"
    variant="flat"
    :data-comment-depth="depth"
    tabindex="-1"
  >
    <template v-if="isFolded && !revealed">
      <div class="comment-item__folded">
        <div class="comment-item__folded-label">
          <EyeOff :size="15" aria-hidden="true" />
          <span>因多次举报已折叠</span>
        </div>
        <button type="button" data-test="reveal-comment" @click="revealed = true">查看</button>
      </div>
    </template>

    <template v-else>
      <header class="comment-item__header">
        <UserSummaryCard
          :user="comment.author"
          :compact="depth === 1"
          :avatar-size="depth ? 'xs' : 'sm'"
          link
        />
        <span v-if="showMarked" class="comment-item__marked" data-test="marked-label">
          <span class="comment-item__marked-dot" aria-hidden="true" />
          <span>{{ markLabel }}</span>
        </span>
        <span v-if="comment.reply_to_author" class="comment-item__reply-to">
          回复 @{{ comment.reply_to_author.username }}
        </span>
        <time class="comment-item__time" :datetime="comment.created_at" :title="comment.created_at">{{ formatDate(comment.created_at) }}</time>
        <time
          v-if="comment.edited_at"
          class="comment-item__edited"
          data-test="edited-at"
          :datetime="comment.edited_at"
          :title="comment.edited_at"
        >已编辑 {{ formatDate(comment.edited_at) }}</time>
        <span v-if="depth === 0 && comment.floor_number" class="comment-item__floor">#{{ comment.floor_number }}</span>
      </header>

      <div class="comment-item__body">
        <CommentContent :html="renderedContent" />
        <div v-if="comment.attachments.length" class="comment-item__images">
          <a
            v-for="attachment in comment.attachments"
            :key="attachment.id"
            :href="attachment.url"
            target="_blank"
            rel="noreferrer"
          >
            <img :src="attachment.url" alt="评论图片" loading="lazy" />
          </a>
        </div>
        <div v-if="comment.time_anchors.length" class="comment-item__anchors" aria-label="时间点">
          <button
            v-for="anchor in comment.time_anchors"
            :key="`${anchor.start}:${anchor.end}`"
            type="button"
            data-test="time-anchor"
            @click="$emit('seek', anchor.seconds)"
          >
            <Play :size="12" fill="currentColor" aria-hidden="true" />
            <span>{{ anchorText(anchor.start, anchor.end) }}</span>
          </button>
        </div>

        <footer v-if="showFooter" class="comment-item__footer">
          <button
            v-if="authenticated"
            type="button"
            class="comment-item__action"
            :aria-pressed="comment.liked"
            :aria-label="comment.liked ? '取消点赞' : '点赞'"
            :disabled="likePending || actionPending"
            @click="$emit('like')"
          >
            <ThumbsUp :size="14" :fill="comment.liked ? 'currentColor' : 'none'" aria-hidden="true" />
            <span class="comment-item__action-label">{{ comment.like_count ? `点赞 ${comment.like_count}` : '点赞' }}</span>
          </button>
          <span
            v-else-if="comment.like_count > 0"
            class="comment-item__action comment-item__action--readonly"
            :aria-label="`${comment.like_count} 个赞`"
          >
            <ThumbsUp :size="14" aria-hidden="true" />
            <span class="comment-item__action-label">{{ comment.like_count }}</span>
          </span>

          <button
            v-if="authenticated && canReply && !isFolded"
            type="button"
            class="comment-item__action"
            :class="{ 'is-active': replyActive }"
            data-test="reply-comment"
            aria-label="回复"
            :disabled="actionPending"
            @click="$emit('reply')"
          >
            <CornerDownRight :size="14" aria-hidden="true" />
            <span class="comment-item__action-label">回复</span>
          </button>

          <div v-if="authenticated" ref="menuWrapRef" class="comment-item__menu-wrap">
            <button
              ref="menuTriggerRef"
              type="button"
              class="comment-item__more"
              :class="{ 'is-open': menuOpen }"
              title="更多操作"
              aria-label="更多操作"
              aria-haspopup="menu"
              :aria-expanded="menuOpen"
              data-test="comment-more-trigger"
              @click="toggleMenu"
              @keydown.esc.stop="closeMenu(true)"
            >
              <MoreHorizontal :size="15" aria-hidden="true" />
            </button>
            <div
              v-if="menuOpen"
              class="comment-item__menu"
              role="menu"
              aria-label="评论操作"
              @keydown.esc.stop="closeMenu(true)"
            >
              <button v-if="isOwner" type="button" role="menuitem" title="编辑" :disabled="actionPending" @click="runMenuAction('edit')">编辑</button>
              <button v-if="canMark && depth === 0 && !showMarked && !isFolded" type="button" role="menuitem" :title="markLabel" :disabled="actionPending" @click="runMenuAction('mark')">{{ markLabel }}</button>
              <button v-if="canMark && depth === 0 && showMarked" type="button" role="menuitem" :title="`取消${markLabel}`" :disabled="actionPending" @click="runMenuAction('unmark')">取消{{ markLabel }}</button>
              <button type="button" role="menuitem" title="复制链接" @click="copyLink">{{ copied ? '已复制' : '复制链接' }}</button>
              <button v-if="!isOwner" type="button" role="menuitem" title="举报" :disabled="actionPending" @click="runMenuAction('report')">举报</button>
              <button v-if="isOwner || canDelete" type="button" role="menuitem" class="is-danger" title="删除" data-test="delete-comment" :disabled="actionPending" @click="runMenuAction('delete')">删除</button>
            </div>
          </div>
          <span v-if="copied && !menuOpen" class="comment-item__copied" role="status">已复制链接</span>
        </footer>

        <slot name="after" />
      </div>
    </template>
  </PInteractionCard>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, onBeforeUnmount, ref, watch, type VNodeChild } from 'vue'
import { CornerDownRight, EyeOff, MoreHorizontal, Play, ThumbsUp } from 'lucide-vue-next'

import type { CommentDTO } from '@/api/comments'
import PInteractionCard from '@/components/ui/PInteractionCard.vue'
import { renderCommentMarkdown } from '@/composables/useCommentMarkdown'
import { applyResolvedReferences } from '@/composables/useReferenceRendering'
import UserSummaryCard from '@/components/user/UserSummaryCard.vue'

defineOptions({ name: 'CommentItem' })

const allowedCommentTags = new Set(['p', 'br', 'strong', 'em', 'code', 'a', 'blockquote'])

function safeCommentHref(value: string) {
  const href = value.trim()
  if (!href || href.startsWith('//') || /^javascript:/i.test(href) || /^data:/i.test(href)) return ''
  if (href.startsWith('/') || href.startsWith('#') || href.startsWith('?')) return href
  try {
    const url = new URL(href)
    return url.protocol === 'http:' || url.protocol === 'https:' ? href : ''
  } catch {
    return ''
  }
}

function toCommentVNodes(html: string): VNodeChild[] {
  const document = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(document.body.childNodes).map(toCommentVNode)
}

function toCommentVNode(node: Node): VNodeChild {
  if (node.nodeType === 3) return node.textContent ?? ''
  if (node.nodeType !== 1) return null

  const element = node as Element
  const tag = element.tagName.toLowerCase()
  const children = Array.from(element.childNodes).map(toCommentVNode)
  if (!allowedCommentTags.has(tag)) return children
  if (tag === 'a') {
    const href = safeCommentHref(element.getAttribute('href') ?? '')
    if (!href) return children
    return h('a', {
      href,
      rel: element.getAttribute('rel') ?? 'ugc nofollow noopener noreferrer',
    }, children)
  }
  return h(tag, children)
}

const CommentContent = defineComponent({
  name: 'CommentContent',
  props: {
    html: { type: String, required: true },
  },
  setup(props) {
    return () => h('div', {
      class: 'comment-item__content',
      'data-test': 'comment-content',
    }, toCommentVNodes(props.html))
  },
})

const props = withDefaults(defineProps<{
  comment: CommentDTO
  depth?: 0 | 1
  authenticated?: boolean
  currentUserId?: string
  canMark?: boolean
  canDelete?: boolean
  canReply?: boolean
  markedCommentId?: string | null
  markLabel?: '置顶' | '最佳回答'
  likePending?: boolean
  actionPending?: boolean
  replyActive?: boolean
}>(), {
  depth: 0,
  authenticated: false,
  currentUserId: '',
  canMark: false,
  canDelete: false,
  canReply: true,
  markedCommentId: null,
  markLabel: '置顶',
  likePending: false,
  actionPending: false,
  replyActive: false,
})

const emit = defineEmits<{
  seek: [seconds: number]
  like: []
  reply: []
  edit: []
  delete: []
  report: []
  mark: []
  unmark: []
}>()

const revealed = ref(false)
const menuOpen = ref(false)
const copied = ref(false)
const menuWrapRef = ref<HTMLElement | null>(null)
const menuTriggerRef = ref<HTMLButtonElement | null>(null)
let copiedTimer: ReturnType<typeof setTimeout> | null = null

const isFolded = computed(() => props.comment.status === 'auto_folded')
const isOwner = computed(() => Boolean(props.currentUserId && props.currentUserId === props.comment.author_id))
const showMarked = computed(() => props.depth === 0 && (props.markedCommentId
  ? props.markedCommentId === props.comment.id
  : props.comment.marked))
const showFooter = computed(() => props.authenticated || props.comment.like_count > 0 || copied.value)
const renderedContent = computed(() => {
  const rendered = renderCommentMarkdown(applyResolvedReferences(props.comment.content, props.comment.references))
  return rendered.ok ? rendered.html : props.comment.rendered_html
})

function handleOutsidePointerDown(event: PointerEvent) {
  if (!menuOpen.value) return
  if (menuWrapRef.value && !menuWrapRef.value.contains(event.target as Node)) {
    closeMenu()
  }
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value
}

function closeMenu(restoreFocus = false) {
  if (!menuOpen.value) return
  menuOpen.value = false
  if (restoreFocus) menuTriggerRef.value?.focus()
}

function runMenuAction(action: 'edit' | 'mark' | 'unmark' | 'report' | 'delete') {
  closeMenu()
  if (action === 'edit') emit('edit')
  else if (action === 'mark') emit('mark')
  else if (action === 'unmark') emit('unmark')
  else if (action === 'report') emit('report')
  else emit('delete')
}

async function copyLink() {
  const url = `${window.location.origin}${window.location.pathname}${window.location.search}#comment-${encodeURIComponent(props.comment.id)}`
  try {
    await navigator.clipboard?.writeText(url)
    copied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 1800)
  } catch {
    // Ignore clipboard permission rejections in restricted contexts.
  } finally {
    closeMenu()
  }
}

watch(menuOpen, (open) => {
  if (open) document.addEventListener('pointerdown', handleOutsidePointerDown)
  else document.removeEventListener('pointerdown', handleOutsidePointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleOutsidePointerDown)
  if (copiedTimer) clearTimeout(copiedTimer)
})

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (elapsedSeconds < 60) return '刚刚'
  if (elapsedSeconds < 3600) return `${Math.floor(elapsedSeconds / 60)} 分钟前`
  if (elapsedSeconds < 86400) return `${Math.floor(elapsedSeconds / 3600)} 小时前`
  if (elapsedSeconds < 604800) return `${Math.floor(elapsedSeconds / 86400)} 天前`
  return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}

function anchorText(start: number, end: number) {
  return Array.from(props.comment.content).slice(start, end).join('')
}
</script>

<style scoped>
.comment-item {
  min-width: 0;
  padding: 1.125rem 0 1rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.comment-item--child {
  padding: 0.65rem 0;
  border-bottom: 0;
}

.comment-item__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  min-height: 2rem;
  min-width: 0;
}

.comment-item--child .comment-item__header {
  min-height: 1.5rem;
}

.comment-item__header :deep(.user-summary-card__metrics),
.comment-item__header :deep(.user-summary-card__handle) {
  display: none;
}

.comment-item__time,
.comment-item__edited,
.comment-item__reply-to,
.comment-item__floor {
  color: var(--a-color-muted);
  font-size: var(--a-text-xs);
  white-space: nowrap;
}

.comment-item__reply-to {
  overflow: hidden;
  text-overflow: ellipsis;
}

.comment-item__floor {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.comment-item__marked {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--a-color-fg);
  font-size: var(--a-text-xs);
  font-weight: 500;
  white-space: nowrap;
}

.comment-item__marked-dot {
  width: 6px;
  height: 6px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--a-color-success);
}

.comment-item__body {
  display: grid;
  gap: 0.55rem;
  min-width: 0;
  padding-top: 0.3rem;
  padding-left: 2.5rem;
}

.comment-item--child .comment-item__body {
  gap: 0.45rem;
  padding-top: 0.25rem;
  padding-left: 1.65rem;
}

.comment-item__content {
  overflow-wrap: anywhere;
  color: var(--a-color-text-secondary);
  font-size: var(--a-text-sm);
  line-height: 1.65;
}

.comment-item__content :deep(p) {
  margin: 0 0 0.4rem;
}

.comment-item__content :deep(p:last-child) {
  margin-bottom: 0;
}

.comment-item__content :deep(blockquote) {
  margin: 0.5rem 0;
  padding: 0.15rem 0 0.15rem 0.75rem;
  border-left: 2px solid var(--a-color-border);
  color: var(--a-color-muted);
}

.comment-item__content :deep(a) {
  color: var(--a-color-primary);
  text-decoration: none;
}

.comment-item__content :deep(a:hover) {
  text-decoration: underline;
}

.comment-item__images {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 12rem));
  gap: 0.5rem;
}

.comment-item__images a {
  display: block;
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
}

.comment-item__images img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  transition: transform 0.2s ease;
}

.comment-item__images a:hover img {
  transform: scale(1.02);
}

.comment-item__anchors {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.comment-item__anchors button {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-height: 1.75rem;
  padding: 0 0.5rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
  color: var(--a-color-fg);
  cursor: pointer;
  font: inherit;
  font-size: var(--a-text-xs);
  font-variant-numeric: tabular-nums;
  transition: border-color 0.15s ease, color 0.15s ease;
}

.comment-item__anchors button :deep(svg) {
  color: var(--a-color-success);
}

.comment-item__anchors button:hover {
  border-color: var(--a-color-primary);
  color: var(--a-color-primary);
}

.comment-item__anchors button:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.comment-item__folded {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 2.25rem;
  color: var(--a-color-muted);
  font-size: var(--a-text-xs);
}

.comment-item__folded-label {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.comment-item__folded button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 1.75rem;
  padding: 0 0.75rem;
  border: 0;
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted);
  color: var(--a-color-fg);
  cursor: pointer;
  font: inherit;
  font-size: var(--a-text-xs);
  font-weight: 500;
  transition: background-color 0.15s ease;
}

.comment-item__folded button:hover {
  background: var(--a-color-border-soft);
}

.comment-item__folded button:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.comment-item__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.85rem;
  min-height: 1.5rem;
}

.comment-item__action {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 1.75rem;
  padding: 0;
  border: 0;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--a-text-xs);
  font-variant-numeric: tabular-nums;
  transition: color 0.15s ease;
}

.comment-item__action :deep(svg) {
  color: var(--a-color-muted);
}

.comment-item__action:hover:not(:disabled),
.comment-item__action:focus-visible {
  color: var(--a-color-fg);
}

.comment-item__action:hover:not(:disabled) :deep(svg),
.comment-item__action:focus-visible :deep(svg) {
  color: var(--a-color-fg);
}

.comment-item__action[aria-pressed="true"],
.comment-item__action[aria-pressed="true"] :deep(svg),
.comment-item__action.is-active,
.comment-item__action.is-active :deep(svg) {
  color: var(--a-color-primary);
}

.comment-item__action--readonly {
  cursor: default;
  color: var(--a-color-muted);
}

.comment-item__action:focus-visible,
.comment-item__more:focus-visible,
.comment-item__menu button:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.comment-item__action:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.comment-item__menu-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.comment-item__more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  border: 0;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.comment-item__more:hover,
.comment-item__more.is-open {
  background: var(--a-color-surface-muted);
  color: var(--a-color-fg);
}

.comment-item__menu {
  position: absolute;
  top: calc(100% + 0.25rem);
  left: 0;
  z-index: var(--a-z-popover);
  display: grid;
  min-width: 7.5rem;
  padding: 0.25rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  box-shadow: none;
}

.comment-item__menu button {
  min-height: 2rem;
  padding: 0 0.65rem;
  border: 0;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-fg);
  cursor: pointer;
  font: inherit;
  font-size: var(--a-text-xs);
  text-align: left;
  white-space: nowrap;
  transition: background-color 0.15s ease;
}

.comment-item__menu button:hover:not(:disabled) {
  background: var(--a-color-surface);
}

.comment-item__menu button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.comment-item__menu button.is-danger {
  color: var(--a-color-danger);
}

.comment-item__copied {
  color: var(--a-color-success);
  font-size: var(--a-text-xs);
}

@media (max-width: 600px) {
  .comment-item {
    padding: 0.9rem 0;
  }

  .comment-item__body,
  .comment-item--child .comment-item__body {
    padding-left: 0;
  }

  .comment-item__reply-to {
    width: 100%;
  }

  .comment-item__anchors button,
  .comment-item__folded button,
  .comment-item__action,
  .comment-item__more {
    min-height: 2.75rem;
  }

  .comment-item__more {
    min-width: 2.75rem;
  }

  .comment-item__menu {
    left: auto;
    right: 0;
  }

  .comment-item__menu button {
    min-height: 2.5rem;
  }

  .comment-item__images {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
