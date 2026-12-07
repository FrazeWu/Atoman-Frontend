<template>
  <Teleport to="body">
    <transition name="fade">
      <div
        v-if="visible"
        class="p-toast"
        :class="type ? `p-toast--${type}` : 'p-toast--info'"
        :style="{ top: resolvedTop }"
        role="status"
        @mouseenter="clearTimer"
        @mouseleave="startTimer"
      >
        <span class="p-toast-dot" aria-hidden="true" />
        <div class="p-toast-content">
          <strong v-if="title" class="p-toast-title">{{ title }}</strong>
          <span class="p-toast-message">{{ message }}</span>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script lang="ts">
import { ref } from 'vue'

const activeToastTokens = ref<symbol[]>([])
</script>

<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue'
import { useToast } from '@/composables/useToast'

const props = withDefaults(defineProps<{
  modelValue?: boolean
  show?: boolean
  title?: string
  message: string
  duration?: number
  top?: number
  type?: 'success' | 'warning' | 'danger' | 'error' | 'info'
}>(), {
  modelValue: undefined,
  show: undefined,
  title: '',
  duration: 1800,
  top: 32,
  type: 'info',
})

const emit = defineEmits<{
  'update:modelValue': [boolean]
  'update:show': [boolean]
}>()

const visible = ref(false)
const timer = ref<number | null>(null)
const toastToken = Symbol('p-toast')
const hasExternalVisibilityControl = computed(() => props.modelValue !== undefined || props.show !== undefined)
const controlledValue = computed(() => props.modelValue ?? props.show ?? true)
const { toasts: hostToasts } = useToast()
const toastIndex = computed(() => activeToastTokens.value.indexOf(toastToken))
const stackIndex = computed(() => hostToasts.value.length + Math.max(0, toastIndex.value))
const resolvedTop = computed(() => props.top === 32
  ? `calc(var(--a-topbar-height) + max(1rem, env(safe-area-inset-top, 0px)) + ${stackIndex.value * 52}px)`
  : `${props.top}px`)

const registerToast = () => {
  if (activeToastTokens.value.includes(toastToken)) return
  activeToastTokens.value.push(toastToken)
}

const unregisterToast = () => {
  const index = activeToastTokens.value.indexOf(toastToken)
  if (index >= 0) activeToastTokens.value.splice(index, 1)
}

watch(controlledValue, (value) => {
  visible.value = value
  if (value) {
    registerToast()
    startTimer()
  } else {
    unregisterToast()
    clearTimer()
  }
}, { immediate: true })

function startTimer() {
  clearTimer()
  if (props.duration !== 0) {
    timer.value = window.setTimeout(() => {
      visible.value = false
      unregisterToast()
      if (hasExternalVisibilityControl.value) {
        emit('update:modelValue', false)
        emit('update:show', false)
      }
    }, props.duration)
  }
}

function clearTimer() {
  if (timer.value !== null) {
    clearTimeout(timer.value)
    timer.value = null
  }
}

onUnmounted(() => {
  unregisterToast()
  clearTimer()
})
</script>

<style scoped>
.p-toast {
  position: fixed;
  left: 50%;
  z-index: var(--a-z-toast);
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 140px;
  max-width: 80vw;
  transform: translateX(-50%);
  border-radius: var(--a-radius-none, 4px);
  padding: 8px 14px;
  background: var(--a-color-bg);
  color: var(--a-color-text);
  border: 1px solid var(--a-color-border);
  box-shadow: none !important;
  transition: top var(--a-motion-state) var(--a-motion-ease-enter);
}

.p-toast.p-toast--inline {
  position: static;
  width: 100%;
  min-width: 0;
  max-width: none;
  margin: 1rem 0;
  transform: none;
  border-radius: var(--a-radius-card, 4px);
  box-shadow: none;
}

.p-toast.p-toast--inline .p-toast-content {
  display: inline-flex;
}

.p-toast-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  display: inline-block;
}

.p-toast--info .p-toast-dot {
  background-color: var(--a-color-muted);
}

.p-toast--success .p-toast-dot {
  background-color: var(--a-color-success);
}

.p-toast--warning .p-toast-dot {
  background-color: var(--a-color-warning);
}

.p-toast--danger .p-toast-dot,
.p-toast--error .p-toast-dot {
  background-color: var(--a-color-danger);
}

.p-toast-content {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  font-weight: 500;
  line-height: 1.2;
}

.p-toast-title {
  font-weight: 500;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--a-motion-state) var(--a-motion-ease-enter);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
