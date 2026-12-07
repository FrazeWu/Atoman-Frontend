<template>
  <div
    class="book-selection-toolbar"
    :class="{ 'has-note-open': isNoteOpen, 'is-below': isFlippedBelow }"
    :style="positionStyle"
    role="toolbar"
    aria-label="划线批注工具栏"
    @mousedown.stop
  >
    <!-- 工具操作行 -->
    <div class="book-selection-toolbar__actions">
      <!-- 4 色语义高亮色块 -->
      <div class="book-selection-toolbar__colors" role="radiogroup" aria-label="高亮颜色">
        <button
          v-for="colorOption in colorOptions"
          :key="colorOption.color"
          type="button"
          class="book-selection-toolbar__color-btn"
          :class="{ 'is-active': selectedColor === colorOption.color }"
          :aria-label="colorOption.label"
          :title="colorOption.label"
          :data-color="colorOption.color"
          :aria-pressed="selectedColor === colorOption.color"
          @click="selectColor(colorOption.color)"
        />
      </div>

      <!-- 下划线切换 -->
      <button
        type="button"
        class="book-selection-toolbar__icon-btn"
        :class="{ 'is-active': selectedStyle === 'underline' }"
        title="下划线"
        aria-label="下划线"
        data-testid="style-underline"
        :aria-pressed="selectedStyle === 'underline'"
        @click="toggleStyle"
      >
        <Underline :size="16" aria-hidden="true" />
      </button>

      <!-- 分隔线 -->
      <div class="book-selection-toolbar__divider" aria-hidden="true" />

      <!-- 添加想法切换 -->
      <button
        type="button"
        class="book-selection-toolbar__icon-btn"
        :class="{ 'is-active': isNoteOpen }"
        title="添加想法"
        aria-label="添加想法"
        data-testid="toggle-note"
        :aria-expanded="isNoteOpen"
        @click="toggleNote"
      >
        <MessageSquarePlus :size="16" aria-hidden="true" />
      </button>

      <!-- 复制引用 -->
      <button
        type="button"
        class="book-selection-toolbar__icon-btn"
        title="复制引用"
        aria-label="复制引用"
        data-testid="copy-quote"
        @click="copyQuote"
      >
        <Copy :size="16" aria-hidden="true" />
      </button>

      <!-- 设为公开书摘 -->
      <button
        type="button"
        class="book-selection-toolbar__icon-btn"
        title="设为公开书摘"
        aria-label="设为公开书摘"
        data-testid="quote-btn"
        @click="emitQuote"
      >
        <Quote :size="15" aria-hidden="true" />
      </button>

      <!-- 删除划线（仅编辑现有划线时出现） -->
      <button
        v-if="existingAnnotation"
        type="button"
        class="book-selection-toolbar__icon-btn book-selection-toolbar__icon-btn--danger"
        title="删除划线"
        aria-label="删除划线"
        data-testid="delete-annotation"
        @click="deleteAnnotation"
      >
        <Trash2 :size="16" aria-hidden="true" />
      </button>
    </div>

    <!-- 内嵌折叠想法输入框 -->
    <div v-if="isNoteOpen" class="book-selection-toolbar__note">
      <textarea
        v-model="noteText"
        class="book-selection-toolbar__textarea"
        placeholder="写下你的读书想法..."
        rows="2"
        maxlength="10000"
        data-testid="note-textarea"
        autofocus
      />
      <div class="book-selection-toolbar__note-actions">
        <PButton
          variant="ghost"
          size="sm"
          data-testid="cancel-note"
          @click="cancelNote"
        >
          取消
        </PButton>
        <PButton
          variant="primary"
          size="sm"
          data-testid="save-note"
          @click="saveNote"
        >
          保存
        </PButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  Copy,
  MessageSquarePlus,
  Quote,
  Trash2,
  Underline,
} from 'lucide-vue-next'
import PButton from '@/components/ui/PButton.vue'
import type { BookAnnotation, BookHighlightColor, BookHighlightStyle } from '@/api/books'

const props = withDefaults(
  defineProps<{
    position?: { x: number; y: number } | null
    selectedText: string
    existingAnnotation?: BookAnnotation | null
    bookTitle?: string
  }>(),
  {
    position: null,
    existingAnnotation: null,
    bookTitle: '',
  },
)

const emit = defineEmits<{
  highlight: [color: BookHighlightColor, style: BookHighlightStyle]
  'save-note': [note: string, color: BookHighlightColor, style: BookHighlightStyle]
  quote: [color: BookHighlightColor, style: BookHighlightStyle]
  delete: [id: string]
  copy: [text: string]
  close: []
}>()

const colorOptions = [
  { color: 'yellow' as const, label: '黄色高亮' },
  { color: 'green' as const, label: '绿色高亮' },
  { color: 'blue' as const, label: '蓝色高亮' },
  { color: 'pink' as const, label: '粉色高亮' },
]

const selectedColor = ref<BookHighlightColor>(props.existingAnnotation?.color || 'yellow')
const selectedStyle = ref<BookHighlightStyle>(props.existingAnnotation?.style || 'highlight')
const isNoteOpen = ref<boolean>(Boolean(props.existingAnnotation?.note))
const noteText = ref<string>(props.existingAnnotation?.note || '')

watch(
  () => props.existingAnnotation,
  (ann) => {
    if (ann) {
      selectedColor.value = ann.color || 'yellow'
      selectedStyle.value = ann.style || 'highlight'
      noteText.value = ann.note || ''
      if (ann.note) {
        isNoteOpen.value = true
      }
    }
  },
  { immediate: true },
)

const isFlippedBelow = computed(() => {
  if (!props.position) return false
  return props.position.y < (isNoteOpen.value ? 220 : 120)
})

const positionStyle = computed(() => {
  if (!props.position) return {}
  const maxX = typeof window !== 'undefined' ? Math.max(132, window.innerWidth - 132) : props.position.x
  const clampedX = Math.max(132, Math.min(maxX, props.position.x))
  const clampedY = Math.max(12, props.position.y)
  return {
    left: `${clampedX}px`,
    top: `${clampedY}px`,
  }
})

function selectColor(color: BookHighlightColor) {
  selectedColor.value = color
  emit('highlight', color, selectedStyle.value)
}

function toggleStyle() {
  selectedStyle.value = selectedStyle.value === 'underline' ? 'highlight' : 'underline'
  emit('highlight', selectedColor.value, selectedStyle.value)
}

function toggleNote() {
  isNoteOpen.value = !isNoteOpen.value
}

function cancelNote() {
  noteText.value = props.existingAnnotation?.note || ''
  isNoteOpen.value = false
}

function saveNote() {
  emit('save-note', noteText.value.trim(), selectedColor.value, selectedStyle.value)
  isNoteOpen.value = false
}

function emitQuote() {
  emit('quote', selectedColor.value, selectedStyle.value)
}

async function copyQuote() {
  const quote = `“${props.selectedText}” —— 《${props.bookTitle || '图书'}》`
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(quote)
    }
  } catch {
    // Clipboard API may be denied or unavailable in non-secure/test contexts
  }
  emit('copy', quote)
}

function deleteAnnotation() {
  if (props.existingAnnotation?.id) {
    emit('delete', props.existingAnnotation.id)
  }
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<style scoped>
.book-selection-toolbar {
  position: fixed;
  transform: translate(-50%, -100%) translateY(-10px);
  background: var(--p-surface-elevated, #ffffff);
  border: 1px solid var(--a-color-border-soft, #e2e8f0);
  border-radius: var(--a-radius-card, 4px);
  box-shadow: none !important;
  z-index: var(--a-z-popover, 45);
  display: flex;
  flex-direction: column;
  user-select: none;
  min-width: 14.5rem;
  transition: border-radius 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}

.book-selection-toolbar.is-below {
  transform: translate(-50%, 14px);
}

:global(.dark) .book-selection-toolbar,
:global([data-theme='dark']) .book-selection-toolbar,
:global([data-reader-theme='night']) .book-selection-toolbar {
  background: rgba(36, 36, 40, 0.95);
  border-color: rgba(255, 255, 255, 0.15);
  box-shadow: none !important;
}

.book-selection-toolbar.has-note-open {
  border-radius: var(--a-radius-card, 4px);
  min-width: 18rem;
}

.book-selection-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.625rem;
  height: 2.75rem;
  box-sizing: border-box;
}

.book-selection-toolbar__colors {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding-right: 0.25rem;
}

.book-selection-toolbar__color-btn {
  width: 20px;
  height: 20px;
  border-radius: var(--a-radius-control, 4px);
  border: 1px solid rgba(0, 0, 0, 0.15);
  cursor: pointer;
  padding: 0;
  position: relative;
  box-shadow: none;
  transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1), outline-color 0.15s ease;
}

.book-selection-toolbar__color-btn[data-color="yellow"] {
  background: #fde047;
}

.book-selection-toolbar__color-btn[data-color="green"] {
  background: #86efac;
}

.book-selection-toolbar__color-btn[data-color="blue"] {
  background: #93c5fd;
}

.book-selection-toolbar__color-btn[data-color="pink"] {
  background: #f472b6;
}

.book-selection-toolbar__color-btn:hover {
  transform: scale(1.15);
}

.book-selection-toolbar__color-btn.is-active {
  outline: 2px solid var(--a-color-primary, #007aff);
  outline-offset: 1px;
}

.book-selection-toolbar__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.875rem;
  height: 1.875rem;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: var(--a-radius-control, 4px);
  color: #4b5563;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, transform 0.1s ease;
}

:global(.dark) .book-selection-toolbar__icon-btn,
:global([data-theme='dark']) .book-selection-toolbar__icon-btn,
:global([data-reader-theme='night']) .book-selection-toolbar__icon-btn {
  color: #9ca3af;
}

.book-selection-toolbar__icon-btn:hover {
  background: rgba(0, 0, 0, 0.07);
  color: #111827;
}

:global(.dark) .book-selection-toolbar__icon-btn:hover,
:global([data-theme='dark']) .book-selection-toolbar__icon-btn:hover,
:global([data-reader-theme='night']) .book-selection-toolbar__icon-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #f3f4f6;
}

.book-selection-toolbar__icon-btn:active {
  transform: scale(0.92);
}

.book-selection-toolbar__icon-btn.is-active {
  background: rgba(0, 122, 255, 0.12);
  color: #007aff;
}

.book-selection-toolbar__icon-btn--danger:hover {
  background: rgba(239, 68, 68, 0.12);
  color: #ef4444;
}

.book-selection-toolbar__divider {
  width: 1px;
  height: 1.125rem;
  background: rgba(0, 0, 0, 0.1);
  margin: 0 0.125rem;
}

:global(.dark) .book-selection-toolbar__divider,
:global([data-theme='dark']) .book-selection-toolbar__divider,
:global([data-reader-theme='night']) .book-selection-toolbar__divider {
  background: rgba(255, 255, 255, 0.14);
}

.book-selection-toolbar__note {
  border-top: 1px solid rgba(0, 0, 0, 0.07);
  padding: 0.625rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  background: transparent;
}

:global(.dark) .book-selection-toolbar__note,
:global([data-theme='dark']) .book-selection-toolbar__note,
:global([data-reader-theme='night']) .book-selection-toolbar__note {
  border-top-color: rgba(255, 255, 255, 0.08);
}

.book-selection-toolbar__textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 0.5rem 0.625rem;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 0.8125rem;
  line-height: 1.45;
  color: var(--a-color-text, #1f2937);
  background: rgba(0, 0, 0, 0.03);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: var(--a-radius-control, 4px);
  resize: none;
  outline: none;
  transition: border-color 0.15s ease, background 0.15s ease;
}

:global(.dark) .book-selection-toolbar__textarea,
:global([data-theme='dark']) .book-selection-toolbar__textarea,
:global([data-reader-theme='night']) .book-selection-toolbar__textarea {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
  color: #f3f4f6;
}

.book-selection-toolbar__textarea:focus {
  background: var(--a-color-bg, #ffffff);
  border-color: var(--a-color-primary, #007aff);
  outline: 2px solid var(--a-color-primary, #007aff);
  outline-offset: 1px;
  box-shadow: none !important;
}

:global(.dark) .book-selection-toolbar__textarea:focus,
:global([data-theme='dark']) .book-selection-toolbar__textarea:focus,
:global([data-reader-theme='night']) .book-selection-toolbar__textarea:focus {
  background: rgba(20, 20, 24, 0.8);
}

.book-selection-toolbar__note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.375rem;
}
</style>
