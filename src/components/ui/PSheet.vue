<template>
  <Teleport v-if="isMobile" to="body" :disabled="isTest || !teleportMobile">
  <Transition name="fade" appear>
    <div
      v-if="isMobile && show && showBackdrop && effectiveIsTopLayer"
      class="p-sheet-mobile-backdrop"
      :class="backdropClass"
      :style="{ zIndex: backdropZIndex }"
      aria-hidden="true"
      @click="$emit('close')"
    />
  </Transition>

  <Transition :name="transitionName" appear>
    <section
      v-if="isMobile && show"
      ref="mobilePanelRef"
      class="p-sheet-mobile-page"
      :class="[panelClass, `is-${side}`, `is-${mode}`, {'p-sheet-mobile-page--above-player':effectiveAbovePlayer}]"
      :style="[mobileSheetStyle, dragStyle]"
      :role="role"
      aria-modal="true"
      :aria-label="railTitle"
      :aria-describedby="ariaDescribedby || undefined"
      tabindex="-1"
      @keydown="handlePanelKeydown"
    >
      <header v-if="title || slots.header" ref="mobileHeaderRef" class="p-sheet-mobile-page__header">
        <button type="button" class="p-sheet-mobile-page__back" :aria-label="closeLabel" @click="$emit('close')">
          <ChevronLeft :size="20" aria-hidden="true" />
          <span>返回</span>
        </button>
        <h1 v-if="title && !slots.header">{{ title }}</h1>
        <slot name="header" />
      </header>
      <nav v-if="navigation" class="p-sheet-mobile-page__navigation" aria-label="切换内容">
        <button type="button" data-navigation="previous" :disabled="!navigation.previous || navigationLoading" :title="navigation.previous?.label" @click="emit('navigate', 'previous')">上一项</button>
        <button type="button" data-navigation="next" :disabled="!navigation.next || navigationLoading" :title="navigation.next?.label" @click="emit('navigate', 'next')">下一项</button>
      </nav>
      <div ref="mobileContentRef" class="p-sheet-mobile-page__content">
        <slot />
      </div>
      <footer v-if="slots.footer" class="p-sheet-footer">
        <slot name="footer" />
      </footer>
    </section>
  </Transition>

  </Teleport>
  <Teleport v-if="!isMobile" to="body" :disabled="isTest || !teleport">
    <div
      class="p-sheet-root"
      :class="{
        'p-sheet-root--above-player': effectiveAbovePlayer,
        'p-sheet-root--partial': isPartial,
      }"
    >
      <!-- Backdrop to catch clicks outside the sheet -->
      <Transition name="fade" appear>
        <div
          v-if="show && showBackdrop && effectiveIsTopLayer && !(allowBackgroundInteraction && isPartial)"
          class="p-sheet-backdrop"
          :class="backdropClass"
          :style="{ top: backdropTop, zIndex: backdropZIndex, left: backdropLeft }"
          @click="$emit('close')"
          @wheel.prevent
        />
      </Transition>

      <Transition :name="transitionName" appear>
        <div
          v-if="show"
          ref="panelRef"
          class="p-sheet-layer p-sheet-panel"
          :class="[
            `is-${side}`,
            panelClass,
            {
              'is-shifted': effectiveIsShifted,
              'is-partial': isPartial,
              'is-partial-pending': partialRequested && !partialResolved,
              'is-reading-mode': readingMode,
            },
          ]"
          :style="sheetStyle"
          :role="role"
          :aria-label="railTitle"
          :aria-describedby="ariaDescribedby || undefined"
          :data-layer-index="effectiveLayerIndex"
          tabindex="-1"
          @keydown="handlePanelKeydown"
          @wheel="handleLayerWheel"
        >
          <div v-if="showLayerRail" class="sheet-layer-rail" @wheel.prevent>
            <div class="sheet-layer-controls" @click.stop>
              <button
                ref="closeButtonRef"
                class="sheet-close-btn-bookmark"
                type="button"
                :aria-label="closeLabel"
                :title="closeLabel"
                @click="$emit('close')"
              >
                <X :size="20" aria-hidden="true" />
              </button>

              <button
                v-if="!effectiveIsTopLayer"
                class="sheet-layer-title sheet-layer-title--action"
                type="button"
                :aria-label="`返回${railTitle}`"
                :title="`返回${railTitle}`"
                @click="handleRailActivate"
              >
                <span>{{ railTitle }}</span>
              </button>
              <span v-else class="sheet-layer-title" :title="railTitle" aria-hidden="true">
                <span>{{ railTitle }}</span>
              </span>

              <div v-if="navigation" class="sheet-navigation" aria-label="切换内容">
                <button
                  class="sheet-navigation-button"
                  data-navigation="previous"
                  type="button"
                  :disabled="!isTopLayer || !navigation.previous || navigationLoading"
                  :aria-label="navigation.previous ? `上一项：${navigation.previous.label}` : '没有上一项'"
                  :title="navigation.previous ? `上一项：${navigation.previous.label}` : '没有上一项'"
                  @click="emit('navigate', 'previous')"
                >
                  <ChevronUp :size="18" aria-hidden="true" />
                  <span v-if="navigation.previous" class="sheet-navigation-preview">{{ navigation.previous.label }}</span>
                </button>
                <button
                  class="sheet-navigation-button"
                  data-navigation="next"
                  type="button"
                  :disabled="!isTopLayer || !navigation.next || navigationLoading"
                  :aria-label="navigation.next ? `下一项：${navigation.next.label}` : '没有下一项'"
                  :title="navigation.next ? `下一项：${navigation.next.label}` : '没有下一项'"
                  @click="emit('navigate', 'next')"
                >
                  <ChevronDown :size="18" aria-hidden="true" />
                  <span v-if="navigation.next" class="sheet-navigation-preview">{{ navigation.next.label }}</span>
                </button>
              </div>
            </div>
          </div>

          <button
            v-else-if="showBookmarkTab"
            ref="closeButtonRef"
            class="sheet-close-btn-bookmark sheet-close-btn-bookmark--legacy"
            type="button"
            :aria-label="closeLabel"
            :title="closeLabel"
            @click="$emit('close')"
          >
            <X :size="20" aria-hidden="true" />
          </button>

          <button
            v-if="showHeaderClose"
            ref="closeButtonRef"
            class="sheet-close-btn-floating"
            type="button"
            :aria-label="`关闭${title}`"
            :title="`关闭${title}`"
            @click="$emit('close')"
          >
            <X :size="20" aria-hidden="true" />
          </button>

          <div
            class="sheet-content hide-scrollbar"
            @click.capture="emit('content-click', $event)"
            :class="{
              'sheet-content--compact': !hasHeader,
              'sheet-content--has-close': showHeaderClose,
              'sheet-content--has-bookmark-close': showLayerRail || showBookmarkTab,
            }"
            :aria-hidden="isTopLayer ? undefined : 'true'"
            :inert="isTopLayer ? undefined : true"
          >
            <Transition :name="contentTransitionName" mode="out-in">
              <div
                :key="navigationKey || 'sheet-content'"
                data-p-sheet-content
                :class="{ 'sheet-content-inner': readingMode || contentMaxWidth }"
                :style="contentMaxWidth ? { maxWidth: contentMaxWidth } : undefined"
              >
                <div v-if="slots.header" class="sheet-content-header-inline">
                  <slot name="header" />
                </div>
                <slot />
              </div>
            </Transition>
          </div>
          <footer v-if="slots.footer" class="p-sheet-footer">
            <slot name="footer" />
          </footer>
        </div>
      </Transition>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, onScopeDispose, provide, reactive, ref, useSlots, watch } from 'vue'
import { getActivePinia } from 'pinia'
import { X, ChevronLeft, ChevronUp, ChevronDown } from 'lucide-vue-next'
import { isStandaloneMobileApp } from '@/utils/appRuntime'
import { useDialogFocus } from '@/composables/useDialogFocus'
import { useSheetGesture } from '@/composables/useSheetGesture'
import { useSheetStore } from '@/stores/sheet'
import { ABOVE_PLAYER_INHERIT_KEY, usePlayerPresentation, usePlayerPresentationLease, type ProtectedPresentation } from '@/composables/music/usePlayerPresentation'

const isTest = typeof process !== 'undefined' && (process.env?.NODE_ENV === 'test' || process.env?.VITEST === 'true')

const isMobile = computed(isStandaloneMobileApp)

const props = withDefaults(defineProps<{
  show: boolean
  title?: string
  ariaLabel?: string
  role?: 'dialog' | 'alertdialog'
  ariaDescribedby?: string
  mode?: 'full' | 'partial'
  partialAnchor?: HTMLElement | null
  partialTopAnchor?: HTMLElement | null
  partialWidth?: string
  width?: string
  maxWidth?: string
  height?: string
  panelClass?: string
  backdropClass?: string
  top?: string
  side?: 'left' | 'right' | 'bottom'
  closeType?: 'bookmark' | 'header' | 'both'
  readingMode?: boolean // If true, adds 720px max-width to content
  contentMaxWidth?: string
  isShifted?: boolean
  isTopLayer?: boolean
  layerIndex?: number
  stackSize?: number
  index?: number
  showBackdrop?: boolean
  abovePlayer?: boolean
  playerPresentation?: ProtectedPresentation
  teleport?: boolean
  // 阅读器等带滚动/变换容器的页面可显式脱离移动端父级定位上下文。
  teleportMobile?: boolean
  focusOnOpen?: boolean
  trapFocus?: boolean
  allowBackgroundInteraction?: boolean
  navigation?: {
    previous?: { label: string } | null
    next?: { label: string } | null
  }
  navigationLoading?: boolean
  navigationKey?: string
  navigationDirection?: 'previous' | 'next'
}>(), {
  title: '',
  role: 'dialog',
  ariaDescribedby: '',
  mode: 'full',
  partialAnchor: null,
  partialTopAnchor: null,
  partialWidth: 'var(--a-comment-sheet-width)',
  width: '100%',
  panelClass: '',
  backdropClass: '',
  top: 'var(--a-topbar-height)',
  side: 'right',
  closeType: 'bookmark',
  readingMode: false,
  contentMaxWidth: '',
  isShifted: false,
  isTopLayer: true,
  stackSize: 1,
  showBackdrop: true,
  abovePlayer: false,
  teleport: true,
  teleportMobile: true,
  focusOnOpen: true,
  trapFocus: true,
  allowBackgroundInteraction: false,
  navigationLoading: false,
  navigationKey: '',
  navigationDirection: 'next',
})

const emit = defineEmits<{
  (event: 'close'): void
  (event: 'activate'): void
  (event: 'mode-change', mode: 'full' | 'partial'): void
  (event: 'navigate', direction: 'previous' | 'next'): void
  (event: 'content-click', originalEvent: MouseEvent): void
}>()

const presentation=usePlayerPresentation()
usePlayerPresentationLease(()=>props.playerPresentation,()=>props.show)
const inheritedAbovePlayer = inject(ABOVE_PLAYER_INHERIT_KEY, undefined)
// Promote the entire active sheet stack together, not just a parent editor.
const effectiveAbovePlayer=computed(()=>props.abovePlayer||Boolean(inheritedAbovePlayer?.value)||Boolean(presentation?.hasTrack.value&&['topbar','background'].includes(presentation.mode.value)))
provide(ABOVE_PLAYER_INHERIT_KEY, effectiveAbovePlayer)
const slots = useSlots()
const panelRef = ref<HTMLElement | null>(null)
const mobilePanelRef = ref<HTMLElement | null>(null)
const mobileHeaderRef = ref<HTMLElement | null>(null)
const mobileContentRef = ref<HTMLElement | null>(null)
const closeButtonRef = ref<HTMLButtonElement | null>(null)

const { dragStyle } = useSheetGesture({
  targetRef: mobilePanelRef,
  headerRef: mobileHeaderRef,
  contentRef: mobileContentRef,
  onDismiss: () => emit('close'),
  enabled: isMobile,
})
const partialRequested = computed(() => (
  props.show && props.mode === 'partial' && props.side === 'right' && !isMobile.value
))
const partialResolved = ref(false)
const partialBounds = ref<{ top: string, right: string, bottom: string, left: string } | null>(null)
const isPartial = computed(() => partialRequested.value && partialResolved.value && partialBounds.value !== null)
const effectiveCloseType = computed(() => {
  if (props.side === 'bottom' && props.closeType === 'bookmark') {
    return 'header'
  }

  return props.closeType
})

const showLayerRail = computed(() => props.side === 'right')
const showBookmarkTab = computed(() => !showLayerRail.value && (effectiveCloseType.value === 'bookmark' || effectiveCloseType.value === 'both'))
const showHeaderClose = computed(() => !showLayerRail.value && (effectiveCloseType.value === 'header' || effectiveCloseType.value === 'both'))
const hasHeader = computed(() => Boolean(slots.header) || showHeaderClose.value)
const railTitle = computed(() => props.title || props.ariaLabel || '页面')

interface SheetChildRegistration {
  isFull: boolean
  close: () => void
}
interface SheetParentControl {
  setChildState: (token: symbol, entry: SheetChildRegistration | null) => void
}
const sheetParentControlKey = 'p-sheet-parent-control'
const parentSheetControl = inject<SheetParentControl | null>(sheetParentControlKey, null)
const activeChildSheets = reactive(new Map<symbol, SheetChildRegistration>())
provide<SheetParentControl>(sheetParentControlKey, {
  setChildState(token, entry) {
    if (entry) activeChildSheets.set(token, entry)
    else activeChildSheets.delete(token)
  },
})

const hasOpenChildSheet = computed(() => activeChildSheets.size > 0)
const hasOpenFullChildSheet = computed(() => [...activeChildSheets.values()].some((entry) => entry.isFull))
const effectiveIsTopLayer = computed(() => props.isTopLayer && !hasOpenChildSheet.value)
const effectiveIsShifted = computed(() => props.isShifted || hasOpenFullChildSheet.value)

const selfChildToken = Symbol('p-sheet-child')
const closeLabel = computed(() => effectiveIsTopLayer.value
  ? `关闭${railTitle.value}`
  : `关闭${railTitle.value}及上方页面`)

const sheetDialogOpen = computed(() => props.show)
const activeDialogRoot = computed(() => (isMobile.value ? mobilePanelRef.value : panelRef.value))
const sheetTrapFocus = computed(() => (
  !isMobile.value
  && props.trapFocus
  && (!partialRequested.value || (partialResolved.value && !isPartial.value))
))
const sheetLockScroll = computed(() => (
  !partialRequested.value || (partialResolved.value && !isPartial.value)
))
const sheetInitialFocus = computed<'auto' | false>(() => (
  !isMobile.value && props.focusOnOpen && sheetTrapFocus.value ? 'auto' : false
))
const isTopLayerRef = computed(() => effectiveIsTopLayer.value)
const { handleKeydown } = useDialogFocus(
  sheetDialogOpen,
  activeDialogRoot,
  () => emit('close'),
  {
    initialFocus: sheetInitialFocus,
    trapFocus: sheetTrapFocus,
    lockScroll: sheetLockScroll,
    isTopLayer: isTopLayerRef,
    preventScroll: true,
  },
)
const handlePanelKeydown = (event: KeyboardEvent) => {
  if (!effectiveIsTopLayer.value) return
  handleKeydown(event)
}

const handleLayerWheel = (event: WheelEvent) => {
  if (!effectiveIsTopLayer.value) {
    event.preventDefault()
  }
}

const handleRailActivate = () => {
  if (hasOpenChildSheet.value && props.isTopLayer) {
    for (const child of [...activeChildSheets.values()]) {
      child.close()
    }
  }
  emit('activate')
}

watch(
  [() => props.show, panelRef, mobilePanelRef],
  async ([open]) => {
    if (!open || typeof document === 'undefined') return
    await nextTick()
    const target = isMobile.value ? mobilePanelRef.value : panelRef.value
    if (!target) return
    const active = document.activeElement
    if (active && target.contains(active)) return
    target.focus({ preventScroll: true })
  },
  { immediate: true },
)

watch(
  [() => props.show, isPartial],
  ([open, partial]) => {
    if (!parentSheetControl) return
    if (open) {
      parentSheetControl.setChildState(selfChildToken, {
        isFull: !partial,
        close: () => emit('close'),
      })
    } else {
      parentSheetControl.setChildState(selfChildToken, null)
    }
  },
  { immediate: true, flush: 'sync' },
)

onScopeDispose(() => {
  parentSheetControl?.setChildState(selfChildToken, null)
})

const transitionName = computed(() => {
  if (isMobile.value) return 'slide-up'
  if (props.side === 'left') return 'slide-left'
  if (props.side === 'bottom') return 'slide-up'
  return 'slide-right'
})

const contentTransitionName = computed(() => (
  props.navigationDirection === 'previous'
    ? 'sheet-content-navigation-previous'
    : 'sheet-content-navigation-next'
))

const sheetIndex = computed(() => {
  if (props.index !== undefined) {
    return props.index
  }
  if (getActivePinia()) {
    const sheetStore = useSheetStore()
    const idx = sheetStore.stack.findIndex(s => s.title === props.title)
    if (idx !== -1) {
      return idx
    }
  }
  return 0
})

const parentLayerIndex = inject('p-sheet-layer-index', computed(() => -1))
const effectiveLayerIndex = computed(() => (
  props.layerIndex
  ?? props.index
  ?? (parentLayerIndex.value >= 0 ? parentLayerIndex.value + 1 : sheetIndex.value)
))
provide('p-sheet-layer-index', effectiveLayerIndex)

let partialResizeObserver: ResizeObserver | undefined
let partialViewportListenersBound = false

const disconnectPartialObserver = () => {
  partialResizeObserver?.disconnect()
  partialResizeObserver = undefined
}

const bindPartialViewportListeners = () => {
  if (partialViewportListenersBound || typeof window === 'undefined') return
  window.addEventListener('resize', updatePartialBounds)
  window.addEventListener('scroll', updatePartialBounds, { capture: true, passive: true })
  partialViewportListenersBound = true
}

const unbindPartialViewportListeners = () => {
  if (!partialViewportListenersBound || typeof window === 'undefined') return
  window.removeEventListener('resize', updatePartialBounds)
  window.removeEventListener('scroll', updatePartialBounds, true)
  partialViewportListenersBound = false
}

const updatePartialBounds = () => {
  disconnectPartialObserver()
  partialBounds.value = null
  partialResolved.value = false

  if (!partialRequested.value || typeof window === 'undefined') {
    unbindPartialViewportListeners()
    partialResolved.value = true
    return
  }

  bindPartialViewportListeners()

  const parentLayerIndex = effectiveLayerIndex.value - 1
  const parentPanel = props.partialAnchor
    ? undefined
    : document.querySelector<HTMLElement>(
      `.p-sheet-panel[data-layer-index="${parentLayerIndex}"]`,
    )
  const parentContent = parentPanel?.querySelector<HTMLElement>('[data-p-sheet-content]')
  const contentAnchor = props.partialAnchor ?? parentContent
  if (!contentAnchor && !props.partialWidth) {
    partialResolved.value = true
    emit('mode-change', 'full')
    return
  }

  const contentRect = contentAnchor?.getBoundingClientRect()
  const panelRect = parentPanel?.getBoundingClientRect()
  const topAnchorRect = props.partialTopAnchor?.getBoundingClientRect()
  const containerLeft = panelRect?.left ?? contentRect?.left ?? 0
  const containerRight = panelRect?.right ?? window.innerWidth
  const containerWidth = Math.max(0, containerRight - containerLeft)
  const gutterWidth = containerWidth * 0.04
  const availableWidth = contentRect
    ? Math.max(0, containerRight - contentRect.right - gutterWidth)
    : 0
  const availableRatio = containerWidth ? availableWidth / containerWidth : 0
  if ((props.partialAnchor || !props.partialWidth) && availableRatio < 0.2) {
    partialResolved.value = true
    emit('mode-change', 'full')
    return
  }

  // Partial sheets may intentionally start below their parent sheet, so the
  // caller's explicit top must remain authoritative when a parent is present.
  const top = topAnchorRect ? `${topAnchorRect.top}px` : props.top
  const right = `${window.innerWidth - containerRight}px`
  const bottom = panelRect ? `${window.innerHeight - panelRect.bottom}px` : '0px'
  if (typeof ResizeObserver !== 'undefined') {
    partialResizeObserver = new ResizeObserver(updatePartialBounds)
    if (contentAnchor) partialResizeObserver.observe(contentAnchor)
    if (parentPanel) partialResizeObserver.observe(parentPanel)
    if (props.partialTopAnchor) partialResizeObserver.observe(props.partialTopAnchor)
  }

  if (props.partialWidth) {
    const minimumLeft = panelRect
      ? `${panelRect.left}px`
      : `calc(var(--a-sidebar-width) + ${effectiveLayerIndex.value * 32}px)`
    partialBounds.value = {
      top,
      right,
      bottom,
      left: `max(${minimumLeft}, calc(100vw - ${props.partialWidth} - ${right}))`,
    }
    partialResolved.value = true
    emit('mode-change', 'partial')
    return
  }

  partialBounds.value = {
    top,
    right,
    bottom,
    left: `${contentRect!.right + gutterWidth}px`,
  }
  partialResolved.value = true
  emit('mode-change', 'partial')
}

watch(
  [
    partialRequested,
    effectiveLayerIndex,
    () => props.partialAnchor,
    () => props.partialTopAnchor,
    () => props.partialWidth,
  ],
  () => {
    void nextTick(updatePartialBounds)
  },
  { immediate: true, flush: 'post' },
)

onMounted(() => {
  void nextTick(updatePartialBounds)
})

onBeforeUnmount(() => {
  disconnectPartialObserver()
  unbindPartialViewportListeners()
})

const layerInset = computed(() => effectiveLayerIndex.value * 32)
const layerTop = computed(() => `calc(${props.top} + ${effectiveLayerIndex.value * 4}px)`)

const layerZIndex = computed(() => {
  const base = effectiveAbovePlayer.value ? '--a-z-player-sheet' : '--a-z-sheet'
  return `calc(var(${base}) + ${effectiveLayerIndex.value})`
})

const backdropZIndex = computed(() => {
  const base = effectiveAbovePlayer.value ? '--a-z-player-sheet' : '--a-z-sheet'
  return `calc(var(${base}) + ${effectiveLayerIndex.value} - 2)`
})

const backdropTop = computed(() => {
  if (isPartial.value && partialBounds.value) return partialBounds.value.top
  if (props.side === 'bottom') return '0px'
  const top = props.partialTopAnchor?.getBoundingClientRect().top
  return typeof top === 'number' ? `${top}px` : props.top
})

const backdropLeft = computed(() => {
  if (isMobile.value || props.side === 'bottom') return '0px'
  if (props.side === 'right') return `calc(var(--a-sidebar-width) + ${layerInset.value}px)`
  return '0px'
})

const sheetStyle = computed(() => {
  if (isPartial.value && partialBounds.value) {
    return {
      ...partialBounds.value,
      width: 'auto',
      'max-width': 'none',
      'z-index': layerZIndex.value,
    }
  }

  if (props.side === 'bottom') {
    return {
      width: '100%',
      'max-width': '100%',
      height: props.height,
      left: 0,
      right: 0,
      'z-index': layerZIndex.value,
    }
  }

  if (props.side === 'right') {
    return {
      width: 'auto',
      'max-width': 'none',
      top: layerTop.value,
      bottom: '0px',
      left: `calc(var(--a-sidebar-width) + ${layerInset.value}px)`,
      right: 0,
      'z-index': layerZIndex.value,
    }
  }

  return {
    width: props.width,
    'max-width': props.maxWidth || 'calc(100vw - var(--a-sidebar-width) - 1rem)',
    top: layerTop.value,
    left: 0,
    'z-index': layerZIndex.value,
  }
})

const mobileSheetStyle = computed(() => {
  const styles: Record<string, string> = {}
  if (effectiveAbovePlayer.value) {
    styles.zIndex = layerZIndex.value
  }
  if (props.mode === 'partial' && props.side === 'right') {
    styles.width = `min(${props.partialWidth || 'var(--a-comment-sheet-width)'}, calc(100vw - 1rem))`
    styles['max-width'] = 'calc(100vw - 1rem)'
  }
  return Object.keys(styles).length ? styles : undefined
})
</script>

<style scoped>
.p-sheet-panel {
	transition: left var(--a-motion-state) var(--a-motion-ease-enter);
}

.p-sheet-panel.is-partial-pending {
  visibility: hidden;
}

.p-sheet-panel.is-shifted {
  opacity: 1;
  pointer-events: none;
}

.p-sheet-panel.is-shifted .sheet-layer-rail {
  pointer-events: auto;
}

.p-sheet-mobile-page {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: var(--a-z-sheet);
  width: min(28rem, 100vw);
  max-width: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100vw;
  padding: max(1rem, env(safe-area-inset-top, 0px)) 0 2rem;
  border-left: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
  box-shadow: none !important;
}

.p-sheet-mobile-page.is-partial {
  width: min(var(--a-comment-sheet-width), calc(100vw - 1rem));
  max-width: calc(100vw - 1rem);
}

.p-sheet-mobile-page.is-left {
  right: auto;
  left: 0;
  border-left: 0;
  border-right: 1px solid var(--a-color-border-soft);
  box-shadow: none !important;
}

.p-sheet-mobile-page.is-bottom {
  top: auto;
  right: 0;
  left: 0;
  width: 100%;
  max-height: 88dvh;
  border-top: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card, 4px) var(--a-radius-card, 4px) 0 0;
  border-right: 0;
  border-left: 0;
  box-shadow: none !important;
}

.p-sheet-mobile-page__header {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding-inline: 1rem;
}

.p-sheet-mobile-page__header h1 {
  flex: 1;
  margin: 0;
  font-size: 1.25rem;
  font-weight: 500;
}

.p-sheet-mobile-page__back {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 0.25rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--a-color-primary);
  font: inherit;
  cursor: pointer;
}

.p-sheet-mobile-page__navigation {
  display: flex;
  gap: 8px;
  margin: 0 16px 16px;
}

.p-sheet-mobile-page__navigation button {
  flex: 1;
  min-height: 44px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text);
  font: inherit;
  cursor: pointer;
}

.p-sheet-mobile-page__navigation button:disabled {
  opacity: 0.45;
  cursor: default;
}

.p-sheet-mobile-page.p-sheet-mobile-page--above-player {
  z-index: var(--a-z-player-sheet);
}

.p-sheet-mobile-backdrop.p-sheet-mobile-backdrop--above-player {
  z-index: var(--a-z-player-sheet-backdrop);
}

:global(html[data-player-active="true"]) .p-sheet-mobile-page:not(.p-sheet-mobile-page--above-player) {
  bottom: var(--a-content-bottom-offset, var(--a-player-reserved-height, 64px));
}

.p-sheet-mobile-page__content {
  flex: 1;
  min-width: 0;
  max-width: 100%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: clip;
  overscroll-behavior: contain;
  padding: 0 1rem calc(64px + env(safe-area-inset-bottom, 0px) + var(--a-content-bottom-offset, 0px));
}

.p-sheet-mobile-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--a-z-sheet-backdrop);
  background: color-mix(in srgb, #000000 12%, transparent);
  overscroll-behavior: contain;
}

.p-sheet-layer {
  position: fixed;
  bottom: var(--a-content-bottom-offset);
  background: var(--a-color-bg);
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--a-color-border-soft);
  z-index: var(--a-z-sheet);
}

.p-sheet-layer.is-right {
  right: 0;
  bottom: 0;
  border-left: 1px solid var(--a-color-border-soft);
  box-shadow: none !important;
}

:global(html[data-player-active="true"]) .p-sheet-root:not(.p-sheet-root--above-player) .p-sheet-layer.is-right {
  bottom: var(--a-content-bottom-offset, var(--a-player-reserved-height, 68px)) !important;
}

.p-sheet-layer.is-left {
  left: 0;
  border-right: 1px solid var(--a-color-border-soft);
  box-shadow: none !important;
}

:global(html[data-player-active="true"]) .p-sheet-root:not(.p-sheet-root--above-player) .p-sheet-layer.is-left {
  bottom: var(--a-content-bottom-offset, var(--a-player-reserved-height, 68px)) !important;
}

.p-sheet-layer.is-bottom {
  left: 0;
  right: 0;
  top: auto;
  border-top: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card, 4px) var(--a-radius-card, 4px) 0 0;
  box-shadow: none !important;
}

:global(html[data-player-active="true"]) .p-sheet-root:not(.p-sheet-root--above-player) .p-sheet-layer.is-bottom {
  bottom: var(--a-content-bottom-offset, var(--a-player-reserved-height, 68px)) !important;
}

.p-sheet-backdrop {
  position: fixed;
  left: 0;
  right: 0;
  bottom: var(--a-content-bottom-offset);
  background: transparent;
  z-index: var(--a-z-sheet-backdrop);
  cursor: default;
}

.p-sheet-root--above-player .p-sheet-layer {
  z-index: var(--a-z-player-sheet);
}

.p-sheet-root--above-player .p-sheet-backdrop {
  z-index: var(--a-z-player-sheet-backdrop);
}

.fade-enter-active,
.fade-leave-active {
	transition: opacity var(--a-motion-state) var(--a-motion-ease-enter);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.sheet-layer-rail {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 1002;
  display: flex;
  width: 32px;
  flex-direction: column;
  align-items: center;
  background: var(--a-color-bg);
}

.sheet-layer-controls {
  display: flex;
  width: 44px;
  flex-direction: column;
  align-self: center;
  align-items: flex-start;
}

.sheet-close-btn-bookmark {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  margin-top: 1.5rem;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  outline: none !important;
  color: var(--a-color-muted);
  cursor: pointer;
  padding: 0;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
	transition: color var(--a-motion-state), opacity var(--a-motion-state);
  opacity: 0.6;
}

.sheet-close-btn-bookmark--legacy {
  position: absolute;
  top: 0;
  right: 1.5rem;
}

.sheet-close-btn-bookmark:hover {
  opacity: 1;
  color: var(--a-color-fg);
}

.sheet-layer-title {
  display: flex;
  min-height: 0;
  flex: 0 0 auto;
  align-items: center;
  justify-content: flex-start;
  width: 44px;
  margin: 0.25rem 0 1.25rem;
  padding: 0.5rem 0;
  overflow: hidden;
  border: 0;
  background: transparent;
  color: var(--a-color-muted);
  font: inherit;
  font-size: 0.78rem;
  line-height: 1.4;
  letter-spacing: 0;
  writing-mode: vertical-rl;
  text-orientation: mixed;
}

.sheet-layer-title > span {
  display: block;
  max-height: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sheet-layer-title--action {
  cursor: pointer;
}

.sheet-layer-title--action:hover,
.sheet-layer-title--action:focus-visible {
  color: var(--a-color-fg);
  outline: none;
}

.sheet-navigation {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 0.15rem;
}

.sheet-navigation-button {
  position: relative;
  display: flex;
  width: 44px;
  height: 36px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  opacity: 0.72;
  transition: color var(--a-motion-state), opacity var(--a-motion-state);
}

.sheet-navigation-button:hover:not(:disabled),
.sheet-navigation-button:focus-visible:not(:disabled) {
  color: var(--a-color-fg);
  opacity: 1;
  outline: none;
}

.sheet-navigation-button:disabled {
  cursor: default;
  opacity: 0.22;
}

.sheet-navigation-preview {
  position: absolute;
  left: 2.75rem;
  top: 50%;
  z-index: 2;
  width: max-content;
  max-width: 12rem;
  padding: 0.35rem 0.5rem;
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.75rem;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: translateY(-50%) translateX(-0.25rem);
  transition: opacity var(--a-motion-state), transform var(--a-motion-state);
}

.sheet-navigation-button:hover .sheet-navigation-preview,
.sheet-navigation-button:focus-visible .sheet-navigation-preview {
  opacity: 1;
  transform: translateY(-50%) translateX(0);
}

.is-right .sheet-content--has-bookmark-close {
  padding-left: 6.5rem;
}

.is-right.is-reading-mode .sheet-content--has-bookmark-close {
  padding-left: 0;
  padding-right: 0;
}

.is-left .sheet-content--has-bookmark-close {
  padding-right: 5rem;
}

.sheet-close-btn-floating {
  position: absolute;
  top: 1.5rem;
  right: 1.5rem;
  width: 44px;
  height: 44px;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  outline: none !important;
  color: var(--a-color-muted);
  cursor: pointer;
  padding: 0;
  line-height: 1;
  z-index: 1002;
  display: flex;
  align-items: center;
  justify-content: center;
	transition: color var(--a-motion-state), opacity var(--a-motion-state);
  opacity: 0.6;
}

.sheet-close-btn-floating:hover {
  opacity: 1;
  color: var(--a-color-fg);
}

.sheet-content-header-inline {
  margin-bottom: 2rem;
  padding-right: 3rem; /* Leave room for floating close button */
}

.sheet-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 2.5rem;
  padding-bottom: calc(5rem + var(--a-content-bottom-offset, 0px));
  display: flex;
  flex-direction: column;
}

.is-reading-mode .sheet-content {
  mask-image: linear-gradient(to bottom, transparent 0, black 24px, black calc(100% - 24px), transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, black 24px, black calc(100% - 24px), transparent 100%);
}

.p-sheet-footer {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  min-height: 4.5rem;
  padding: 0.75rem 2.5rem;
  border-top: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
}

.sheet-content--compact {
  padding-top: 1.5rem;
}

.sheet-content--has-close {
  padding-right: 5rem;
}

.sheet-content-inner {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  align-self: center;
}

.sheet-content-navigation-next-enter-active,
.sheet-content-navigation-next-leave-active,
.sheet-content-navigation-previous-enter-active,
.sheet-content-navigation-previous-leave-active {
  transition: opacity var(--a-motion-navigation) var(--a-motion-ease-enter),
    transform var(--a-motion-navigation) var(--a-motion-ease-enter);
  will-change: opacity, transform;
}

.sheet-content-navigation-next-enter-from {
  opacity: 0;
  transform: translateY(20px);
}

.sheet-content-navigation-next-leave-to {
  opacity: 0;
  transform: translateY(-20px);
}

.sheet-content-navigation-previous-enter-from {
  opacity: 0;
  transform: translateY(-20px);
}

.sheet-content-navigation-previous-leave-to {
  opacity: 0;
  transform: translateY(20px);
}

.hide-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.hide-scrollbar::-webkit-scrollbar {
  display: none;
}

@media (max-width: 767px) {
  .p-sheet-layer {
    width: 100% !important;
    max-width: 100% !important;
    left: 0 !important;
  }

  .p-sheet-panel.is-shifted {
    visibility: hidden;
    transform: none;
    opacity: 1;
  }

  .sheet-layer-rail {
    right: auto;
    bottom: auto;
    width: 56px;
  }

  .sheet-layer-title {
    display: none;
  }

  .is-right .sheet-content--has-bookmark-close {
    padding-left: 1rem;
  }

  .p-sheet-panel.is-right .sheet-content,
  .p-sheet-panel.is-left .sheet-content {
    padding: 4rem 1rem calc(5rem + var(--a-content-bottom-offset, 0px));
  }

  .p-sheet-footer {
    padding-inline: 1rem;
  }

  .sheet-content--has-close {
    padding-top: 4.5rem;
  }
}

.slide-right-enter-active {
	animation: p-sheet-right-enter var(--a-motion-emphasis) var(--a-motion-ease-enter) both;
  will-change: transform;
}

.slide-left-enter-active {
	transition: transform var(--a-motion-overlay) var(--a-motion-ease-enter);
  will-change: transform;
}

.slide-right-leave-active {
	transition: transform var(--a-motion-overlay-exit) var(--a-motion-ease-exit);
  will-change: transform;
}

.slide-left-leave-active {
	transition: transform var(--a-motion-overlay-exit) var(--a-motion-ease-exit);
  will-change: transform;
}

@keyframes p-sheet-right-enter {
  0% {
    transform: translateX(100%);
  }

  72% {
    transform: translateX(-1.25rem);
  }

  100% {
    transform: translateX(0);
  }
}

.slide-right-enter-from,
.slide-right-leave-to {
  transform: translateX(100%);
}

.slide-left-enter-from,
.slide-left-leave-to {
  transform: translateX(-100%);
}

.slide-up-enter-active {
	transition: transform var(--a-motion-overlay) var(--a-motion-ease-enter);
  will-change: transform;
}

.slide-up-leave-active {
	transition: transform var(--a-motion-overlay-exit) var(--a-motion-ease-exit);
  will-change: transform;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
}

@media (max-width: 767px) {
  .p-sheet-layer {
    left: 0 !important;
    right: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
  }

  .p-sheet-panel.is-shifted {
    visibility: hidden;
  }
}

</style>
