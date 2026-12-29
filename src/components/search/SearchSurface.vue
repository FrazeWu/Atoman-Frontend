<template>
  <div class="search-surface">
    <div class="search-frame" :class="{
      'is-open': showDropdown,
      'is-compact': compact && !showDropdown,
      'is-overlay-results': overlayResults
    }">
      <div v-if="showHeader" class="search-frame__head">
        <span v-if="eyebrow" class="search-frame__eyebrow">{{ eyebrow }}</span>
        <span v-if="status" class="search-frame__status">{{ status }}</span>
      </div>

      <div class="search-main">
        <slot name="input">
          <div class="search-input-wrapper">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              ref="inputRef"
              :value="query"
              class="search-input"
              type="text"
              :placeholder="placeholder"
              :data-testid="inputTestId"
              @input="handleInput"
              @compositionstart="handleCompositionStart"
              @compositionend="handleCompositionEnd"
              @focus="$emit('focus')"
              @blur="$emit('blur')"
              @keydown.enter="$emit('submit')"
            >
            <span v-if="showInlineStatus" class="search-inline-status">{{ status }}</span>
            <button
              v-if="query"
              type="button"
              class="search-clear-btn"
              aria-label="清空搜索词"
              title="清空"
              @click="$emit('update:query', '')"
            >
              ✕
            </button>
          </div>
        </slot>

        <div v-if="$slots.actions" class="search-actions">
          <slot name="actions" />
        </div>

        <div v-if="showSubmit" class="search-btn-wrap">
          <button
            class="search-btn"
            type="button"
            @click="$emit('submit')"
          >
            搜索
          </button>
        </div>
      </div>

      <Transition name="search-dropdown-slide">
        <div v-if="showDropdown" class="search-dropdown" :data-testid="dropdownTestId" :style="dropdownStyle">
          <p v-if="loading" class="search-dropdown__hint">搜索中...</p>
          <template v-else-if="$slots.results">
            <slot name="results" />
          </template>
          <p v-else-if="empty" class="search-dropdown__hint">{{ empty }}</p>
          <p v-else-if="hint" class="search-dropdown__hint">{{ hint }}</p>
        </div>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useSlots } from 'vue'

const props = withDefaults(defineProps<{
  query: string
  open: boolean
  eyebrow: string
  compact?: boolean
  overlayResults?: boolean
  showSubmit?: boolean
  status?: string
  placeholder?: string
  inputTestId?: string
  dropdownTestId?: string
  dropdownHeight?: string
  loading?: boolean
  hint?: string
  empty?: string
}>(), {
  compact: false,
  overlayResults: false,
  showSubmit: true,
  status: '',
  placeholder: '搜索...',
  inputTestId: '',
  dropdownTestId: 'search-surface-dropdown',
  dropdownHeight: '',
  loading: false,
  hint: '',
  empty: '',
})

const slots = useSlots()

const emit = defineEmits<{
  'update:query': [string]
  focus: []
  blur: []
  submit: []
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const isComposing = ref(false)
// Only render the header row above the input when eyebrow text is present;
// status-only updates stay inline so fixed-height search boxes never jump vertically.
const showHeader = computed(() => Boolean(props.eyebrow))
const showInlineStatus = computed(() => !props.eyebrow && Boolean(props.status))

const showDropdown = computed(() => (
  props.open && (
    props.loading ||
    Boolean(props.hint) ||
    Boolean(props.empty) ||
    Boolean(slots.results)
  )
))

const dropdownStyle = computed(() => (
  props.dropdownHeight
    ? { minHeight: props.dropdownHeight, maxHeight: props.dropdownHeight }
    : {}
))

function handleCompositionStart() {
  isComposing.value = true
}

function handleCompositionEnd(event: Event) {
  if (!isComposing.value) return
  isComposing.value = false
  handleInput(event)
}

function handleInput(event: Event) {
  if (isComposing.value) return
  emit('update:query', (event.target as HTMLInputElement).value)
}

defineExpose({
  inputRef,
  focus: () => inputRef.value?.focus(),
  blur: () => inputRef.value?.blur(),
})
</script>

<style scoped>
.search-surface {
  width: 100%;
  height: 100%;
}

.search-frame {
  flex: 1;
  width: 100%;
  min-width: min(100%, 24rem);
  position: relative;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg);
  box-shadow: none !important;
  padding: 0;
  display: grid;
  align-items: stretch;
  gap: 0;
  overflow: hidden;
  box-sizing: border-box;
  height: 100%;
  transition: border-color 0.15s ease;
}

.search-frame:focus-within {
  border-color: var(--a-color-primary, #0ea5e9);
  box-shadow: none !important;
}

.search-frame.is-open:not(.is-overlay-results) {
  padding-bottom: 0;
}

.search-frame.is-compact {
  padding: 0;
}

.search-frame.is-compact .search-frame__eyebrow,
.search-frame.is-compact .search-frame__status {
  font-size: 0.68rem;
}

.search-frame.is-compact .search-input {
  font-size: 0.95rem;
}

.search-main {
  display: flex;
  align-items: stretch;
  gap: 0;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  height: 100%;
}

.search-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
  flex: 1;
  padding: 0 0.75rem;
}

.search-btn-wrap {
  display: flex;
  align-items: stretch;
  flex-shrink: 0;
  border-left: 1px solid var(--a-color-border-soft);
}

.search-btn {
  border: none;
  border-radius: 0 calc(var(--a-radius-control, 4px) - 1px) calc(var(--a-radius-control, 4px) - 1px) 0;
  background: var(--a-color-surface-muted);
  color: var(--a-color-text);
  cursor: pointer;
  font-family: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  padding: 0 0.95rem;
  white-space: nowrap;
  box-shadow: none !important;
  transition: background-color 0.15s ease, color 0.15s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.search-btn:hover {
  background: color-mix(in srgb, var(--a-color-surface-muted) 75%, var(--a-color-border-soft));
  color: var(--a-color-fg);
}

.search-frame__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 0.4rem;
}

.search-inline-status {
  flex-shrink: 0;
  margin-right: 0.35rem;
  color: var(--a-color-muted);
  font-size: 0.72rem;
  font-weight: 500;
  white-space: nowrap;
}

.search-frame__eyebrow,
.search-frame__status {
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.04em;
}

.search-frame__eyebrow {
  color: var(--a-color-muted-soft);
}

.search-frame__status {
  color: var(--a-color-muted);
}

.search-icon {
  color: var(--a-color-text-tertiary, #94a3b8);
  pointer-events: none;
  transition: color 0.15s ease;
  flex-shrink: 0;
  margin-right: 0.5rem;
}

.search-frame:focus-within .search-icon {
  color: var(--a-color-primary, #0ea5e9);
}

.search-input {
  width: 100%;
  min-width: 0;
  flex: 1;
  border: 0;
  background: transparent;
  color: var(--a-color-text-primary, #0f172a);
  padding: 0.3rem 0;
  font-size: 0.95rem;
  font-family: inherit;
  box-sizing: border-box;
  outline: none;
  box-shadow: none !important;
}

.search-input::placeholder {
  color: var(--a-color-text-tertiary, #94a3b8);
}

.search-input::-webkit-search-cancel-button {
  display: none;
}

.search-clear-btn {
  border: 0;
  background: transparent;
  color: var(--a-color-text-tertiary, #94a3b8);
  cursor: pointer;
  padding: 0.15rem 0.35rem;
  font-size: 0.75rem;
  border-radius: var(--a-radius-control, 4px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: none !important;
}

.search-clear-btn:hover {
  color: var(--a-color-text-primary, #0f172a);
  background: var(--a-color-bg-subtle, #f1f5f9);
}

.search-dropdown {
  margin-top: 0.25rem;
  padding: 0.75rem 0 0;
  border-top: 1px solid var(--a-color-border-soft);
  background: transparent;
  max-height: 420px;
  overflow-y: auto;
}

.search-frame.is-overlay-results {
  overflow: visible;
}

.search-frame.is-open.is-overlay-results {
  box-shadow: none;
}

.search-frame.is-overlay-results .search-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: -1px;
  right: -1px;
  margin-top: 0;
  background: var(--a-color-bg);
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  box-shadow: none !important;
  z-index: var(--a-z-dropdown, 40);
  box-sizing: border-box;
}

.search-dropdown__hint {
  margin: 0;
  padding: 0.75rem 1.05rem;
  color: var(--a-color-muted);
  font-size: 0.88rem;
  font-weight: 500;
}

.search-actions {
  display: inline-flex;
  align-items: stretch;
  justify-self: end;
  white-space: nowrap;
}

.search-actions :deep(.ui-action) {
  border: 0;
  background: transparent;
  box-shadow: none;
  padding: 0.35rem 0;
  min-height: auto;
}

.search-actions :deep(.ui-action:hover) {
  background: transparent;
  color: var(--a-color-text);
  box-shadow: none;
}

@media (max-width: 720px) {
  .search-frame {
    min-width: 100%;
  }

  .search-main {
    gap: 0.75rem;
  }

  .search-actions {
    justify-self: stretch;
    padding-top: 0.5rem;
    border-top: 1px solid var(--a-color-border-soft);
  }
}

.search-dropdown-slide-enter-active,
.search-dropdown-slide-leave-active {
  transition:
    max-height var(--a-motion-state) var(--a-motion-ease-enter),
    opacity var(--a-motion-state) var(--a-motion-ease-enter);
  overflow: hidden;
}

.search-dropdown-slide-enter-from,
.search-dropdown-slide-leave-to {
  max-height: 0 !important;
  opacity: 0;
}
</style>
