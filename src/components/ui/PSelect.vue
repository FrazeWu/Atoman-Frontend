<template>
  <div class="p-field">
    <label v-if="label" class="p-field-label" :for="triggerId">{{ label }}</label>
    <div ref="rootRef" class="p-select-root" @focusout="handleFocusOut">
      <button
        ref="triggerRef"
        :id="triggerId"
        type="button"
        class="p-select-trigger"
        :class="[
          `p-select-trigger--${size}`,
          open ? 'p-select-trigger--open' : '',
          error ? 'p-select-trigger--error' : '',
        ]"
        :disabled="disabled"
        :aria-label="label || placeholder"
        aria-haspopup="listbox"
        :aria-expanded="open"
        :aria-controls="listboxId"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        :aria-errormessage="errorId"
        @click="toggleOpen"
        @keydown.down.prevent="openFromKeyboard('first')"
        @keydown.up.prevent="openFromKeyboard('last')"
        @keydown.home.prevent="openFromKeyboard('first')"
        @keydown.end.prevent="openFromKeyboard('last')"
        @keydown.esc="handleTriggerEscape"
      >
        <span :class="['p-select-value', selectedOption ? '' : 'p-select-value--placeholder']">
          {{ selectedOption ? selectedOption.label : placeholder }}
        </span>
        <span class="p-select-chevron">▾</span>
      </button>

      <div
        v-if="open"
        ref="panelRef"
        :id="listboxId"
        class="p-select-panel"
        :class="{ 'p-select-panel--up': openUpward, 'p-select-panel--right': alignRight }"
        role="listbox"
        :aria-label="label || placeholder"
      >
        <button
          v-for="(option, index) in normalizedOptions"
          :key="String(option.value)"
          :ref="element => setOptionRef(index, element)"
          type="button"
          class="p-select-option"
          :class="{ 'p-select-option--selected': option.value === modelValue }"
          :disabled="option.disabled"
          role="option"
          :aria-selected="option.value === modelValue"
          :tabindex="focusedIndex === index ? 0 : -1"
          @click="selectOption(option)"
          @keydown="handleOptionKeydown($event, index, option)"
        >
          <span>{{ option.label }}</span>
        </button>
        <div v-if="normalizedOptions.length === 0" class="p-select-empty">暂无选项</div>
      </div>
    </div>
    <div v-if="error" :id="errorId" class="p-field-error" role="alert" aria-live="polite">{{ error }}</div>
    <div v-else-if="hint" :id="hintId" class="p-field-hint">{{ hint }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

interface SelectOption {
  label: string
  value: string | number
  disabled?: boolean
}

const props = withDefaults(defineProps<{
  modelValue?: string | number | null
  options?: SelectOption[]
  placeholder?: string
  label?: string
  hint?: string
  error?: string
  disabled?: boolean
  size?: 'sm' | 'md' | 'lg'
}>(), {
  modelValue: null,
  options: () => [],
  placeholder: '请选择',
  label: '',
  hint: '',
  error: '',
  disabled: false,
  size: 'md',
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number]
}>()

const instanceId = useId()
const triggerId = computed(() => `${instanceId}-trigger`)
const listboxId = computed(() => `${instanceId}-listbox`)
const errorId = computed(() => (props.error ? `${instanceId}-error` : undefined))
const hintId = computed(() => (props.hint && !props.error ? `${instanceId}-hint` : undefined))
const describedBy = computed(() => errorId.value || hintId.value || undefined)
const open = ref(false)
const openUpward = ref(false)
const alignRight = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const optionRefs = new Map<number, HTMLButtonElement>()
const focusedIndex = ref(-1)
const normalizedOptions = computed(() => props.options ?? [])
const selectedOption = computed(() => normalizedOptions.value.find(option => option.value === props.modelValue))

const updatePanelPlacement = async () => {
  await nextTick()
  if (!open.value || !triggerRef.value || typeof window === 'undefined') {
    openUpward.value = false
    alignRight.value = false
    return
  }
  const triggerRect = triggerRef.value.getBoundingClientRect()
  const scrollHost = rootRef.value?.closest<HTMLElement>('.p-modal-body, .sheet-content, .p-sheet-mobile-page__content')
  const hostRect = scrollHost?.getBoundingClientRect()
  const topEdge = hostRect ? Math.max(0, hostRect.top) : 0
  const bottomEdge = hostRect ? Math.min(window.innerHeight, hostRect.bottom) : window.innerHeight
  const leftEdge = hostRect ? Math.max(0, hostRect.left) : 0
  const rightEdge = hostRect ? Math.min(window.innerWidth, hostRect.right) : window.innerWidth
  const spaceBelow = bottomEdge - triggerRect.bottom
  const spaceAbove = triggerRect.top - topEdge
  const panelHeight = panelRef.value?.offsetHeight || 220
  const panelWidth = panelRef.value?.offsetWidth || triggerRect.width
  openUpward.value = spaceBelow < panelHeight && spaceAbove > spaceBelow
  alignRight.value = triggerRect.left + panelWidth > rightEdge - 12 && triggerRect.right - panelWidth >= leftEdge + 12
}

const setOptionRef = (index: number, element: unknown) => {
  if (element instanceof HTMLButtonElement) optionRefs.set(index, element)
  else optionRefs.delete(index)
}

const enabledIndexes = () => normalizedOptions.value
  .map((option, index) => option.disabled ? -1 : index)
  .filter(index => index >= 0)

const focusOption = async (index: number) => {
  focusedIndex.value = index
  await nextTick()
  optionRefs.get(index)?.focus()
}

const close = () => {
  open.value = false
  openUpward.value = false
  alignRight.value = false
  focusedIndex.value = -1
}

const closeAndFocusTrigger = async () => {
  close()
  await nextTick()
  triggerRef.value?.focus()
}

const handleTriggerEscape = (event: KeyboardEvent) => {
  if (!open.value) return
  event.preventDefault()
  event.stopPropagation()
  void closeAndFocusTrigger()
}

const handleFocusOut = (event: FocusEvent) => {
  if (!open.value) return
  const next = event.relatedTarget as Node | null
  if (next && rootRef.value?.contains(next)) return
  close()
}

const openFromKeyboard = async (position: 'first' | 'last') => {
  if (props.disabled) return
  const indexes = enabledIndexes()
  if (indexes.length === 0) return
  open.value = true
  void updatePanelPlacement()
  await focusOption(position === 'first' ? indexes[0] : indexes[indexes.length - 1])
}

const toggleOpen = () => {
  if (props.disabled) return
  open.value = !open.value
  if (open.value) {
    const selectedIndex = normalizedOptions.value.findIndex(option => option.value === props.modelValue && !option.disabled)
    focusedIndex.value = selectedIndex >= 0 ? selectedIndex : enabledIndexes()[0] ?? -1
    void updatePanelPlacement()
  } else {
    openUpward.value = false
    alignRight.value = false
    focusedIndex.value = -1
  }
}

const selectOption = (option: SelectOption) => {
  if (option.disabled) return
  emit('update:modelValue', option.value)
  void closeAndFocusTrigger()
}

const moveOptionFocus = (currentIndex: number, direction: 1 | -1) => {
  const indexes = enabledIndexes()
  const position = indexes.indexOf(currentIndex)
  if (position === -1) return
  const nextPosition = (position + direction + indexes.length) % indexes.length
  void focusOption(indexes[nextPosition])
}

const handleOptionKeydown = (event: KeyboardEvent, index: number, option: SelectOption) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveOptionFocus(index, 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveOptionFocus(index, -1)
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    const indexes = enabledIndexes()
    const target = event.key === 'Home' ? indexes[0] : indexes[indexes.length - 1]
    if (target !== undefined) void focusOption(target)
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    selectOption(option)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    void closeAndFocusTrigger()
  }
}

const handleClickOutside = (event: MouseEvent) => {
  const target = event.target as Node
  if (rootRef.value && !rootRef.value.contains(target)) {
    close()
  }
}

onMounted(() => document.addEventListener('click', handleClickOutside))
onBeforeUnmount(() => document.removeEventListener('click', handleClickOutside))
</script>

<style scoped>
.p-field {
  display: grid;
  min-width: 0;
  max-width: 100%;
  gap: 0.5rem;
}

.p-field-label {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--a-color-muted);
  font-family: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0;
}

.p-select-root {
  position: relative;
  min-width: 0;
  max-width: 100%;
}

.p-select-trigger {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: none !important;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.p-select-trigger--sm {
  height: var(--a-control-height-sm, 2.25rem);
  min-height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.65rem;
  font-size: 12px;
  gap: 0.4rem;
}

.p-select-trigger--md {
  height: 44px;
  min-height: 44px;
  padding: 0.7rem 0.85rem;
}

.p-select-trigger--lg {
  height: var(--a-control-height-lg, 2.75rem);
  min-height: var(--a-control-height-lg, 2.75rem);
  padding: 0 1rem;
  font-size: 1rem;
}

.p-select-trigger:focus-visible,
.p-select-trigger--open {
  border-color: var(--a-color-primary);
}

.p-select-trigger:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--a-color-primary) 24%, transparent);
  outline-offset: 1px;
}

.p-select-trigger--error {
  border-color: var(--a-color-danger) !important;
  box-shadow: none !important;
}

.p-select-trigger--error:focus {
  outline: 2px solid color-mix(in srgb, var(--a-color-danger) 24%, transparent) !important;
  outline-offset: 1px;
  border-color: var(--a-color-danger) !important;
}

.p-select-value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.p-select-value--placeholder,
.p-select-chevron {
  color: var(--a-color-muted);
}

.p-select-panel {
  position: absolute;
  left: 0;
  right: auto;
  min-width: 100%;
  width: max-content;
  max-width: max(100%, min(20rem, calc(100vw - 1.5rem)));
  max-height: 16rem;
  overflow-x: hidden;
  overflow-y: auto;
  top: calc(100% + 4px);
  z-index: var(--a-z-dropdown);
  display: flex;
  flex-direction: column;
  padding: 0.25rem;
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  border: 1px solid var(--a-color-border-soft);
  box-shadow: none !important;
}

.p-select-panel--up {
  top: auto;
  bottom: calc(100% + 4px);
}

.p-select-panel--right {
  left: auto;
  right: 0;
}

.p-select-option {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  padding: 0.5rem 0.9rem 0.5rem 1.15rem;
  border: 0;
  background: transparent;
  color: var(--a-color-text);
  text-align: left;
  cursor: pointer;
  font: inherit;
  font-size: 0.85rem;
  white-space: nowrap;
  border-radius: var(--a-radius-base);
  transition: background-color 0.15s ease;
}

.p-select-option > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.p-select-option:hover {
  background-color: var(--a-color-surface-muted);
}

.p-select-option--selected::before {
  content: '';
  position: absolute;
  left: 0.4rem;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 55%;
  background-color: var(--a-color-text);
  border-radius: 2px;
}

.p-select-option:focus-visible {
  outline: 2px solid var(--a-color-text);
  outline-offset: -2px;
  background: var(--a-color-surface-muted);
}

.p-select-empty,
.p-field-error,
.p-field-hint {
  font-size: 0.75rem;
}

.p-field-error {
  color: var(--a-color-danger);
}

.p-field-hint,
.p-select-empty {
  color: var(--a-color-muted);
}

@media (max-width: 767px) {
  .p-select-trigger,
  .p-select-option {
    min-height: 44px;
  }
}
</style>
