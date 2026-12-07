<template>
  <Teleport to="body" :disabled="!teleport || isTest">
    <Transition name="m-sheet">
      <div
        v-if="modelValue"
        ref="sheetRootRef"
        class="m-sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="title || '弹出面板'"
        v-bind="$attrs"
        @keydown="handleKeydown"
      >
        <div class="m-sheet__backdrop" @click="handleBackdropClick" />
        <div
          class="m-sheet__panel"
          :class="{ 'm-sheet__panel--keyboard-open': isKeyboardOpen }"
          :style="panelStyle"
        >
          <div class="m-sheet__handle-wrapper">
            <div class="m-sheet__handle" />
          </div>
          <header v-if="title || $slots.header" class="m-sheet__header">
            <slot name="header">
              <h2 class="m-sheet__title">{{ title }}</h2>
            </slot>
            <button
              type="button"
              class="m-sheet__close"
              aria-label="关闭"
              @click="handleClose"
            >
              <MIcon name="xmark" size="sm" />
            </button>
          </header>
          <div class="m-sheet__content">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script lang="ts">
export default {
  inheritAttrs: false,
}
</script>

<script setup lang="ts">
import { computed, effectScope, onUnmounted, ref, watch } from 'vue'
import { useMobileKeyboard } from '@mobile/composables/useMobileKeyboard'
import { useDialogFocus } from '@/composables/useDialogFocus'
import MIcon from './MIcon.vue'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    title?: string
    teleport?: boolean
    closeOnBackdrop?: boolean
  }>(),
  {
    title: '',
    teleport: true,
    closeOnBackdrop: true,
  }
)

const emit = defineEmits<{
  'update:modelValue': [boolean]
  close: []
}>()

const isTest =
  (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
  (typeof process !== 'undefined' && (process.env?.NODE_ENV === 'test' || process.env?.VITEST === 'true'))

const sheetRootRef = ref<HTMLElement | null>(null)
const isKeyboardOpen = ref(false)
const keyboardHeight = ref(0)
const visualViewportHeight = ref(0)
let activeScope: ReturnType<typeof effectScope> | null = null

const isOpen = computed(() => props.modelValue)
const { handleKeydown } = useDialogFocus(isOpen, sheetRootRef, handleClose, {
  initialFocus: false,
  trapFocus: false,
  lockScroll: true,
  preventScroll: true,
})

watch(
  () => props.modelValue,
  (isOpen) => {
    if (activeScope) {
      activeScope.stop()
      activeScope = null
    }

    if (isOpen) {
      activeScope = effectScope()
      activeScope.run(() => {
        const keyboard = useMobileKeyboard()
        watch(keyboard.isKeyboardOpen, (val) => {
          isKeyboardOpen.value = val
        }, { immediate: true })
        watch(keyboard.keyboardHeight, (val) => {
          keyboardHeight.value = val
        }, { immediate: true })
        watch(keyboard.visualViewportHeight, (val) => {
          visualViewportHeight.value = val
        }, { immediate: true })
      })
    } else {
      isKeyboardOpen.value = false
      keyboardHeight.value = 0
      visualViewportHeight.value = 0
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  if (activeScope) {
    activeScope.stop()
    activeScope = null
  }
})

const panelStyle = computed(() => {
  const styles: Record<string, string> = {}
  if (keyboardHeight.value > 0) {
    styles.paddingBottom = `calc(var(--mobile-keyboard-height, ${keyboardHeight.value}px) + env(safe-area-inset-bottom, 16px))`
  }
  if (visualViewportHeight.value > 0) {
    styles.maxHeight = keyboardHeight.value > 0
      ? `calc(var(--mobile-keyboard-height, ${keyboardHeight.value}px) + var(--mobile-viewport-height, ${visualViewportHeight.value}px) * 0.88)`
      : `calc(var(--mobile-viewport-height, ${visualViewportHeight.value}px) * 0.88)`
  }
  return styles
})

function handleBackdropClick() {
  if (!props.closeOnBackdrop) return
  handleClose()
}

function handleClose() {
  emit('update:modelValue', false)
  emit('close')
}
</script>

<style scoped>
.m-sheet {
  position: fixed;
  inset: 0;
  z-index: var(--a-z-player-sheet, 740);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  overscroll-behavior: contain;
}

.m-sheet__backdrop {
  position: absolute;
  inset: 0;
  background-color: rgba(15, 23, 42, 0.4);
  -webkit-tap-highlight-color: transparent;
  overscroll-behavior: contain;
}

.m-sheet__panel {
  position: relative;
  z-index: 1;
  width: 100%;
  max-height: calc(var(--mobile-viewport-height, 100dvh) * 0.88);
  background-color: var(--a-color-bg, #ffffff);
  border-top-left-radius: var(--a-radius-control, 4px);
  border-top-right-radius: var(--a-radius-control, 4px);
  border-top: 1px solid var(--a-color-border-soft, #e2e8f0);
  box-shadow: none !important;
  display: flex;
  flex-direction: column;
  padding-bottom: calc(var(--mobile-keyboard-height, 0px) + env(safe-area-inset-bottom, 16px));
  transition: padding-bottom 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
  overflow: hidden;
}

.m-sheet__panel--keyboard-open {
  /* Marker hook for keyboard-open state */
}

.m-sheet__handle-wrapper {
  display: flex;
  justify-content: center;
  padding: 8px 0 4px;
}

.m-sheet__handle {
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background-color: var(--a-color-border, #cbd5e1);
}

.m-sheet__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px 12px;
  border-bottom: 1px solid var(--a-color-border-soft, #e2e8f0);
}

.m-sheet__title {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--a-color-text, #0f172a);
}

.m-sheet__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--a-radius-control, 4px);
  border: none;
  background: transparent;
  color: var(--a-color-muted, #64748b);
  cursor: pointer;
  padding: 0;
}

.m-sheet__close:hover,
.m-sheet__close:active {
  background-color: var(--a-color-surface-muted, #f8fafc);
  color: var(--a-color-text, #0f172a);
}

.m-sheet__content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 16px;
}

/* Animations */
.m-sheet-enter-active,
.m-sheet-leave-active {
  transition: opacity 0.2s ease;
}

.m-sheet-enter-active .m-sheet__panel,
.m-sheet-leave-active .m-sheet__panel {
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

.m-sheet-enter-from,
.m-sheet-leave-to {
  opacity: 0;
}

.m-sheet-enter-from .m-sheet__panel,
.m-sheet-leave-to .m-sheet__panel {
  transform: translateY(100%);
}
</style>
