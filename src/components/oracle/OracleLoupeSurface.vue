<template>
  <div
    ref="surfaceRef"
    class="oracle-loupe-surface"
    :class="{ 'is-holding': loupeActive, 'is-failed': failed }"
    :tabindex="failed ? -1 : 0"
    role="img"
    :aria-label="`${alt}，按住 ${zoom} 倍放大`"
    data-testid="oracle-loupe-surface"
    @pointerdown="handlePointerDown"
    @pointermove="handlePointerMove"
    @pointerup="closeLoupe"
    @pointercancel="closeLoupe"
    @keydown="handleKeyDown"
    @keyup="handleKeyUp"
    @blur="closeLoupe"
  >
    <span v-if="src && !loaded && !failed" class="oracle-loupe-surface__skeleton" aria-hidden="true" />

    <img
      v-if="src && !failed"
      ref="imgRef"
      :src="src"
      :alt="alt"
      class="oracle-loupe-surface__img"
      :style="filterStyle"
      draggable="false"
      @load="handleLoad"
      @error="failed = true"
    />

    <span v-else class="oracle-loupe-surface__fallback">
      {{ fallbackText }}
    </span>

    <Teleport to="body">
      <div
        v-if="loupeActive && !failed && src"
        class="oracle-loupe-ring"
        :style="lensStyle"
        data-testid="oracle-loupe-lens"
        aria-hidden="true"
      >
        <img
          :src="lensSrc"
          alt=""
          class="oracle-loupe-ring__img"
          :style="lensImgStyle"
          draggable="false"
        />
        <span class="oracle-loupe-tick is-top" />
        <span class="oracle-loupe-tick is-bottom" />
        <span class="oracle-loupe-tick is-left" />
        <span class="oracle-loupe-tick is-right" />
        <span class="oracle-loupe-ring__badge">{{ zoom }}×</span>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue'

const props = withDefaults(
  defineProps<{
    src: string
    zoomSrc?: string
    alt: string
    zoom?: number
    lensSize?: number
    fallbackText?: string
    filterStyle?: CSSProperties
  }>(),
  {
    zoomSrc: '',
    zoom: 3,
    lensSize: 188,
    fallbackText: '图像暂未就绪',
    filterStyle: undefined,
  },
)

const TOUCH_HOLD_MS = 180
const TOUCH_MOVE_CANCEL_PX = 10
const TOUCH_LENS_OFFSET_Y = 72

const surfaceRef = ref<HTMLElement | null>(null)
const imgRef = ref<HTMLImageElement | null>(null)
const loaded = ref(false)
const failed = ref(false)
const loupeActive = ref(false)
const isTouchPointer = ref(false)

const pointerX = ref(0)
const pointerY = ref(0)
const normX = ref(0.5)
const normY = ref(0.5)
const renderedRect = ref({ left: 0, top: 0, width: 0, height: 0 })

let touchTimer: ReturnType<typeof setTimeout> | null = null
let activePointerId: number | null = null
let touchStartX = 0
let touchStartY = 0

const lensSrc = computed(() => props.zoomSrc || props.src)

function clearTouchTimer() {
  if (touchTimer !== null) {
    clearTimeout(touchTimer)
    touchTimer = null
  }
}

function measureRenderedImageRect() {
  const el = imgRef.value
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return null
  const natW = el.naturalWidth
  const natH = el.naturalHeight
  if (!natW || !natH) {
    return { left: r.left, top: r.top, width: r.width, height: r.height }
  }
  const imgRatio = natW / natH
  const boxRatio = r.width / r.height
  let width = r.width
  let height = r.height
  let left = r.left
  let top = r.top
  if (imgRatio > boxRatio) {
    height = r.width / imgRatio
    top = r.top + (r.height - height) / 2
  } else {
    width = r.height * imgRatio
    left = r.left + (r.width - width) / 2
  }
  return { left, top, width, height }
}

function updatePoint(clientX: number, clientY: number) {
  const rect = measureRenderedImageRect()
  if (!rect) return
  renderedRect.value = rect
  pointerX.value = clientX
  pointerY.value = clientY
  normX.value = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  normY.value = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
}

function openAt(clientX: number, clientY: number, pointerId?: number) {
  updatePoint(clientX, clientY)
  if (renderedRect.value.width <= 0 || renderedRect.value.height <= 0) return
  loupeActive.value = true
  if (typeof pointerId === 'number' && surfaceRef.value?.setPointerCapture) {
    try {
      surfaceRef.value.setPointerCapture(pointerId)
      activePointerId = pointerId
    } catch {
      /* ignore synthetic pointer events in tests */
    }
  }
}

function closeLoupe() {
  clearTouchTimer()
  if (activePointerId !== null && surfaceRef.value?.releasePointerCapture) {
    try {
      surfaceRef.value.releasePointerCapture(activePointerId)
    } catch {
      /* ignore already-released capture */
    }
  }
  activePointerId = null
  loupeActive.value = false
}

function handlePointerDown(event: PointerEvent) {
  if (failed.value || !props.src) return
  if (event.pointerType === 'mouse' && event.button !== 0) return

  if (event.pointerType === 'touch') {
    isTouchPointer.value = true
    touchStartX = event.clientX
    touchStartY = event.clientY
    clearTouchTimer()
    touchTimer = setTimeout(() => {
      touchTimer = null
      openAt(touchStartX, touchStartY, event.pointerId)
    }, TOUCH_HOLD_MS)
    return
  }

  isTouchPointer.value = false
  event.preventDefault()
  openAt(event.clientX, event.clientY, event.pointerId)
}

function handlePointerMove(event: PointerEvent) {
  if (event.pointerType === 'touch' && touchTimer !== null && !loupeActive.value) {
    const dx = Math.abs(event.clientX - touchStartX)
    const dy = Math.abs(event.clientY - touchStartY)
    if (dx > TOUCH_MOVE_CANCEL_PX || dy > TOUCH_MOVE_CANCEL_PX) {
      clearTouchTimer()
    }
    return
  }
  if (!loupeActive.value) return
  updatePoint(event.clientX, event.clientY)
}

function handleKeyDown(event: KeyboardEvent) {
  if (failed.value || !props.src) return
  if (event.key === 'Escape') {
    closeLoupe()
    return
  }
  if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
    event.preventDefault()
    event.stopPropagation()
    const rect = measureRenderedImageRect()
    if (!rect) return
    isTouchPointer.value = false
    openAt(rect.left + rect.width / 2, rect.top + rect.height / 2)
  }
}

function handleKeyUp(event: KeyboardEvent) {
  if (event.key === ' ' || event.key === 'Enter') {
    closeLoupe()
  }
}

function handleLoad() {
  loaded.value = true
  failed.value = false
  const rect = measureRenderedImageRect()
  if (rect) renderedRect.value = rect
}

const lensStyle = computed<CSSProperties>(() => {
  const half = props.lensSize / 2
  const offsetY = isTouchPointer.value ? TOUCH_LENS_OFFSET_Y : 0
  return {
    width: `${props.lensSize}px`,
    height: `${props.lensSize}px`,
    left: `${pointerX.value - half}px`,
    top: `${pointerY.value - half - offsetY}px`,
  }
})

const lensImgStyle = computed<CSSProperties>(() => {
  const { width, height } = renderedRect.value
  const scaledW = width * props.zoom
  const scaledH = height * props.zoom
  const left = props.lensSize / 2 - normX.value * scaledW
  const top = props.lensSize / 2 - normY.value * scaledH
  return {
    ...(props.filterStyle || {}),
    width: `${scaledW}px`,
    height: `${scaledH}px`,
    left: `${left}px`,
    top: `${top}px`,
  }
})

watch(
  () => props.src,
  () => {
    loaded.value = false
    failed.value = false
    closeLoupe()
  },
)

onMounted(() => {
  window.addEventListener('blur', closeLoupe)
})

onBeforeUnmount(() => {
  window.removeEventListener('blur', closeLoupe)
  closeLoupe()
})
</script>

<style scoped>
.oracle-loupe-surface {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #ffffff;
  border-radius: inherit;
  overflow: hidden;
  cursor: zoom-in;
  user-select: none;
  -webkit-user-select: none;
}

.oracle-loupe-surface.is-holding {
  cursor: none;
  touch-action: none;
}

.oracle-loupe-surface.is-failed {
  cursor: default;
}

.oracle-loupe-surface:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: -2px;
}

.oracle-loupe-surface__skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    var(--a-color-surface-muted, #f1f5f9) 0%,
    var(--a-color-border-soft, #e2e8f0) 50%,
    var(--a-color-surface-muted, #f1f5f9) 100%
  );
  background-size: 200% 100%;
  animation: oracle-loupe-shimmer 1.4s ease-in-out infinite;
}

.oracle-loupe-surface__img {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.oracle-loupe-surface__fallback {
  font-size: 0.85rem;
  color: var(--a-color-muted);
  text-align: center;
  padding: 0.5rem;
}

@keyframes oracle-loupe-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
</style>

<style>
.oracle-loupe-ring {
  position: fixed;
  z-index: 480;
  border: 2px solid var(--a-color-fg, #111827);
  border-radius: 9999px;
  background: #ffffff;
  overflow: hidden;
  pointer-events: none;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
}

.oracle-loupe-ring__img {
  position: absolute;
  max-width: none;
  max-height: none;
  pointer-events: none;
  background: #ffffff;
}

.oracle-loupe-tick {
  position: absolute;
  background: var(--a-color-fg, #111827);
  opacity: 0.72;
  pointer-events: none;
}

.oracle-loupe-tick.is-top {
  top: 0;
  left: 50%;
  width: 1.5px;
  height: 9px;
  transform: translateX(-50%);
}

.oracle-loupe-tick.is-bottom {
  bottom: 0;
  left: 50%;
  width: 1.5px;
  height: 9px;
  transform: translateX(-50%);
}

.oracle-loupe-tick.is-left {
  left: 0;
  top: 50%;
  width: 9px;
  height: 1.5px;
  transform: translateY(-50%);
}

.oracle-loupe-tick.is-right {
  right: 0;
  top: 50%;
  width: 9px;
  height: 1.5px;
  transform: translateY(-50%);
}

.oracle-loupe-ring__badge {
  position: absolute;
  left: 50%;
  bottom: 10px;
  transform: translateX(-50%);
  padding: 1px 7px;
  border: 1px solid var(--a-color-border, #d1d5db);
  border-radius: 9999px;
  background: var(--a-color-bg, #ffffff);
  color: var(--a-color-text, #111827);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
  pointer-events: none;
}
</style>
