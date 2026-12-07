<template>
  <div ref="rootRef" class="p-dropdown-root" @keydown.esc="handleEscape" @focusout="handleFocusOut">
    <div v-if="$slots.trigger" ref="triggerWrapRef" @click="toggleOpen">
      <slot name="trigger" :open="open">{{ label }}</slot>
    </div>
    <button
      v-else
      ref="defaultTriggerRef"
      type="button"
      class="p-dropdown-trigger"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="toggleOpen"
    >
      {{ label }}
    </button>
    <div
      v-if="open"
      ref="panelRef"
      class="p-dropdown-panel"
      :class="[
        position === 'left' ? 'p-dropdown-panel--left' : 'p-dropdown-panel--right',
        { 'p-dropdown-panel--up': openUpward },
      ]"
      role="menu"
    >
      <slot :close="close" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{
  label?: string
  position?: 'left' | 'right'
  closeOnClickOutside?: boolean
}>(), {
  label: 'Menu',
  position: 'right',
  closeOnClickOutside: true,
})

const open = ref(false)
const openUpward = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const triggerWrapRef = ref<HTMLElement | null>(null)
const defaultTriggerRef = ref<HTMLButtonElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)

const focusTrigger = () => {
  if (defaultTriggerRef.value) {
    defaultTriggerRef.value.focus()
    return
  }
  const focusable = triggerWrapRef.value?.querySelector<HTMLElement>(
    'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
  )
  focusable?.focus()
}

const close = () => {
  open.value = false
  openUpward.value = false
}

const closeAndFocusTrigger = async () => {
  close()
  await nextTick()
  focusTrigger()
}

const handleEscape = (event: KeyboardEvent) => {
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

const updatePanelPlacement = async () => {
  await nextTick()
  if (!open.value || !rootRef.value || typeof window === 'undefined') {
    openUpward.value = false
    return
  }
  const triggerRect = rootRef.value.getBoundingClientRect()
  const scrollHost = rootRef.value.closest<HTMLElement>('.p-modal-body, .sheet-content, .p-sheet-mobile-page__content')
  const hostRect = scrollHost?.getBoundingClientRect()
  const topEdge = hostRect ? Math.max(0, hostRect.top) : 0
  const bottomEdge = hostRect ? Math.min(window.innerHeight, hostRect.bottom) : window.innerHeight
  const spaceBelow = bottomEdge - triggerRect.bottom
  const spaceAbove = triggerRect.top - topEdge
  const panelHeight = panelRef.value?.offsetHeight || 200
  openUpward.value = spaceBelow < panelHeight && spaceAbove > spaceBelow
}

const toggleOpen = () => {
  open.value = !open.value
  if (open.value) {
    void updatePanelPlacement()
  } else {
    openUpward.value = false
  }
}

const handleClickOutside = (event: MouseEvent) => {
  if (!props.closeOnClickOutside) return
  const target = event.target as Node
  if (rootRef.value && !rootRef.value.contains(target)) {
    close()
  }
}

onMounted(() => document.addEventListener('click', handleClickOutside))
onBeforeUnmount(() => document.removeEventListener('click', handleClickOutside))
</script>
