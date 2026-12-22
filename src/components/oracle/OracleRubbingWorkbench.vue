<template>
  <section class="oracle-workbench" aria-label="拓片高清检视工作台">
    <div class="oracle-workbench__bar">
      <PSegmentedControl
        v-if="origin === 'obimd'"
        v-model="kindMode"
        :options="modeOptions"
      />
      <span v-else class="oracle-workbench__tag">原始拓影</span>

      <div class="oracle-workbench__tools">
        <button
          type="button"
          class="oracle-tool-btn"
          :class="{ 'is-active': loupeActive }"
          :aria-pressed="loupeActive"
          data-testid="oracle-loupe-toggle"
          @click="toggleLoupe"
        >
          <Search :size="14" aria-hidden="true" />
          <span>{{ loupeActive ? '退出放大' : '放大镜' }}</span>
        </button>

        <template v-if="loupeActive">
          <div class="oracle-zoom-group" role="group" aria-label="放大倍率">
            <button
              v-for="z in zoomLevels"
              :key="z"
              type="button"
              class="oracle-zoom-btn"
              :class="{ 'is-active': zoom === z }"
              :aria-pressed="zoom === z"
              @click="zoom = z"
            >
              {{ z }}×
            </button>
          </div>
        </template>

        <button
          type="button"
          class="oracle-tool-btn"
          :class="{ 'is-active': inverted }"
          :aria-pressed="inverted"
          data-testid="oracle-invert-toggle"
          @click="inverted = !inverted"
        >
          <Contrast :size="14" aria-hidden="true" />
          <span>反色</span>
        </button>

        <button
          type="button"
          class="oracle-tool-btn"
          :class="{ 'is-active': highContrast }"
          :aria-pressed="highContrast"
          data-testid="oracle-contrast-toggle"
          @click="highContrast = !highContrast"
        >
          <SlidersHorizontal :size="14" aria-hidden="true" />
          <span>增强</span>
        </button>
      </div>
    </div>

    <div
      v-if="origin === 'obimd' && kindMode === 'compare'"
      class="oracle-workbench__compare-ctrl"
    >
      <label class="oracle-compare-label" for="oracle-facsimile-opacity">
        摹本叠印 {{ Math.round(compareOpacity) }}%
      </label>
      <input
        id="oracle-facsimile-opacity"
        v-model.number="compareOpacity"
        type="range"
        min="0"
        max="100"
        step="5"
        class="oracle-compare-range"
      />
    </div>

    <div
      ref="stageRef"
      class="oracle-workbench__stage"
      :class="{
        'is-loupe': loupeActive,
        'is-inverted': inverted,
        'is-boosted': highContrast,
      }"
      :style="stageFilterStyle"
      data-testid="oracle-rubbing-stage"
      @click="handleStageClick"
      @pointermove="handlePointerMove"
      @wheel="handleWheel"
      @keydown.esc="closeLoupe"
    >
      <div ref="frameRef" class="oracle-workbench__frame">
        <img
          ref="mainImgRef"
          :src="primarySrc"
          :alt="`${title} ${kindMode === 'facsimile' ? '摹本字例' : '拓片字例'}`"
          class="oracle-detail-image"
          :class="{ 'is-hidden-error': primaryFailed }"
          draggable="false"
          @load="onMainImageLoad"
          @error="primaryFailed = true"
        />
        <img
          v-if="origin === 'obimd' && kindMode === 'compare' && !primaryFailed"
          :src="facsimileSrc"
          :alt="`${title} 摹本叠印`"
          class="oracle-workbench__compare-layer"
          :style="{ opacity: compareOpacity / 100 }"
          draggable="false"
        />

        <div v-if="primaryFailed" class="oracle-workbench__empty">
          <span>该字例图像暂未就绪</span>
        </div>

        <span
          v-if="loupeActive && boxRect.width > 0"
          class="oracle-reticle-dot"
          :style="dotStyle"
          aria-hidden="true"
        />

        <div
          v-if="loupeActive && !primaryFailed && boxRect.width > 0"
          class="oracle-loupe-lens"
          :style="lensContainerStyle"
          data-testid="oracle-loupe-lens"
          role="region"
          :aria-label="`拓片 ${zoom} 倍放大镜`"
          @click.stop
        >
          <div class="oracle-loupe-canvas" :style="lensImageWrapperStyle">
            <img
              :src="primaryZoomSrc"
              alt=""
              class="oracle-loupe-img"
              draggable="false"
            />
            <img
              v-if="origin === 'obimd' && kindMode === 'compare'"
              :src="facsimileZoomSrc"
              alt=""
              class="oracle-loupe-img is-overlay"
              :style="{ opacity: compareOpacity / 100 }"
              draggable="false"
            />
          </div>
          <span class="oracle-loupe-crosshair-h" aria-hidden="true" />
          <span class="oracle-loupe-crosshair-v" aria-hidden="true" />
          <span class="oracle-loupe-badge">{{ zoom }}×</span>
        </div>
      </div>
    </div>

    <div class="oracle-workbench__foot">
      <span v-if="rubbingName">著录片号：{{ rubbingName }}</span>
      <span v-else>单字切片</span>
      <span class="oracle-workbench__hint">
        {{ loupeActive ? (loupeLocked ? '已锁定位置 · 点击画布关闭放大' : '移动指针检视 · 点击可锁定 · 滚轮调节倍率') : '点击图像开启放大镜' }}
      </span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Contrast, Search, SlidersHorizontal } from 'lucide-vue-next'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import { oracleImage } from '@/api/oracle'

const props = defineProps<{
  entryId: string
  origin: string
  sampleIndex: number
  rubbingName?: string
  title: string
}>()

const kindMode = ref<'rubbing' | 'facsimile' | 'compare'>('rubbing')
const modeOptions = [
  { label: '拓片', value: 'rubbing' as const },
  { label: '摹本', value: 'facsimile' as const },
  { label: '对比', value: 'compare' as const },
]

const zoomLevels = [2, 3, 5] as const
const zoom = ref<2 | 3 | 5>(3)
const compareOpacity = ref(50)
const loupeActive = ref(false)
const loupeLocked = ref(false)
const inverted = ref(false)
const highContrast = ref(false)
const primaryFailed = ref(false)

const normX = ref(0.5)
const normY = ref(0.5)
const boxRect = ref({ width: 0, height: 0 })

const stageRef = ref<HTMLElement | null>(null)
const frameRef = ref<HTMLElement | null>(null)
const mainImgRef = ref<HTMLImageElement | null>(null)

const primaryKind = computed<'rubbing' | 'facsimile' | 'preview'>(() => {
  if (props.origin !== 'obimd') return 'preview'
  return kindMode.value === 'facsimile' ? 'facsimile' : 'rubbing'
})

const primarySrc = computed(() =>
  oracleImage(props.entryId, props.sampleIndex, primaryKind.value, 'large'),
)
const primaryZoomSrc = primarySrc
const facsimileSrc = computed(() =>
  oracleImage(props.entryId, props.sampleIndex, 'facsimile', 'large'),
)
const facsimileZoomSrc = facsimileSrc

const stageFilterStyle = computed(() => {
  const filters: string[] = []
  if (inverted.value) filters.push('invert(1)')
  if (highContrast.value) filters.push('contrast(1.38) brightness(1.03)')
  return filters.length ? { filter: filters.join(' ') } : undefined
})

const LENS_SIZE = 168

const dotStyle = computed(() => ({
  left: `${normX.value * 100}%`,
  top: `${normY.value * 100}%`,
}))

const lensContainerStyle = computed(() => {
  const { width, height } = boxRect.value
  const cx = normX.value * width
  const cy = normY.value * height
  let left = cx - LENS_SIZE / 2
  let top = cy - LENS_SIZE / 2
  const maxLeft = Math.max(0, width - LENS_SIZE + 12)
  const maxTop = Math.max(0, height - LENS_SIZE + 12)
  left = Math.max(-12, Math.min(maxLeft, left))
  top = Math.max(-12, Math.min(maxTop, top))
  return {
    width: `${LENS_SIZE}px`,
    height: `${LENS_SIZE}px`,
    left: `${left}px`,
    top: `${top}px`,
  }
})

const lensImageWrapperStyle = computed(() => {
  const { width, height } = boxRect.value
  const scaledW = width * zoom.value
  const scaledH = height * zoom.value
  const tx = LENS_SIZE / 2 - normX.value * scaledW
  const ty = LENS_SIZE / 2 - normY.value * scaledH
  return {
    width: `${scaledW}px`,
    height: `${scaledH}px`,
    transform: `translate(${tx}px, ${ty}px)`,
  }
})

function measureFrame() {
  const el = mainImgRef.value
  if (!el) return
  const r = el.getBoundingClientRect()
  if (r.width > 0 && r.height > 0) {
    boxRect.value = { width: r.width, height: r.height }
  }
}

function updatePointFromEvent(event: { clientX: number; clientY: number }) {
  const el = mainImgRef.value
  if (!el) return
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return
  boxRect.value = { width: r.width, height: r.height }
  normX.value = Math.max(0, Math.min(1, (event.clientX - r.left) / r.width))
  normY.value = Math.max(0, Math.min(1, (event.clientY - r.top) / r.height))
}

function toggleLoupe() {
  if (loupeActive.value) {
    closeLoupe()
  } else {
    measureFrame()
    loupeActive.value = true
    loupeLocked.value = false
  }
}

function closeLoupe() {
  loupeActive.value = false
  loupeLocked.value = false
}

function handleStageClick(event: MouseEvent) {
  if (primaryFailed.value) return
  updatePointFromEvent(event)
  if (!loupeActive.value) {
    loupeActive.value = true
    loupeLocked.value = false
    return
  }
  if (!loupeLocked.value) {
    loupeLocked.value = true
    return
  }
  closeLoupe()
}

function handlePointerMove(event: PointerEvent) {
  if (!loupeActive.value || loupeLocked.value) return
  updatePointFromEvent(event)
}

function handleWheel(event: WheelEvent) {
  if (!loupeActive.value) return
  event.preventDefault()
  const idx = zoomLevels.indexOf(zoom.value)
  if (event.deltaY < 0 && idx < zoomLevels.length - 1) {
    zoom.value = zoomLevels[idx + 1]
  } else if (event.deltaY > 0 && idx > 0) {
    zoom.value = zoomLevels[idx - 1]
  }
}

function onMainImageLoad() {
  primaryFailed.value = false
  void nextTick(measureFrame)
}

function handleGlobalKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && loupeActive.value) {
    closeLoupe()
  }
}

let resizeObs: ResizeObserver | null = null

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKey)
  if (typeof ResizeObserver !== 'undefined' && mainImgRef.value) {
    resizeObs = new ResizeObserver(() => measureFrame())
    resizeObs.observe(mainImgRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKey)
  resizeObs?.disconnect()
})

watch(
  () => [props.entryId, props.sampleIndex, props.origin],
  () => {
    primaryFailed.value = false
    kindMode.value = 'rubbing'
    loupeLocked.value = false
  },
)
</script>

<style scoped>
.oracle-workbench {
  display: grid;
  gap: 0.65rem;
}

.oracle-workbench__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.oracle-workbench__tag {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-text-secondary);
  padding: 0.25rem 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

.oracle-workbench__tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.oracle-tool-btn,
.oracle-zoom-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-height: 30px;
  padding: 0.25rem 0.55rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text);
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
}

.oracle-tool-btn:hover,
.oracle-zoom-btn:hover {
  border-color: var(--a-color-text);
}

.oracle-tool-btn.is-active,
.oracle-zoom-btn.is-active {
  background: var(--a-color-fg);
  border-color: var(--a-color-fg);
  color: var(--a-color-bg);
}

.oracle-zoom-group {
  display: inline-flex;
  gap: 2px;
}

.oracle-zoom-btn {
  min-height: 30px;
  padding: 0.25rem 0.45rem;
}

.oracle-workbench__compare-ctrl {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.4rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

.oracle-compare-label {
  font-size: 0.78rem;
  color: var(--a-color-text-secondary);
  white-space: nowrap;
}

.oracle-compare-range {
  flex: 1;
  min-width: 0;
  accent-color: var(--a-color-primary);
}

.oracle-workbench__stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 300px;
  max-height: 440px;
  padding: 1.5rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  cursor: zoom-in;
  overflow: visible;
  user-select: none;
}

.oracle-workbench__stage.is-loupe {
  cursor: crosshair;
  touch-action: none;
}

.oracle-workbench__frame {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  max-height: 380px;
}

.oracle-detail-image {
  display: block;
  width: min(260px, 100%);
  height: auto;
  min-width: 160px;
  min-height: 140px;
  max-width: 100%;
  max-height: 360px;
  object-fit: contain;
  background: #ffffff;
  border-radius: 2px;
}

.oracle-detail-image.is-hidden-error {
  display: none;
}

.oracle-workbench__compare-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  border-radius: 2px;
}

.oracle-workbench__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 180px;
  color: var(--a-color-muted);
  font-size: 0.85rem;
}

.oracle-reticle-dot {
  position: absolute;
  width: 8px;
  height: 8px;
  margin: -4px 0 0 -4px;
  border: 1px solid var(--a-color-primary);
  border-radius: 50%;
  background: rgba(37, 99, 235, 0.25);
  pointer-events: none;
}

.oracle-loupe-lens {
  position: absolute;
  z-index: 12;
  border: 2px solid var(--a-color-fg);
  border-radius: var(--a-radius-card);
  background: #ffffff;
  overflow: hidden;
  pointer-events: none;
}

.oracle-loupe-canvas {
  position: relative;
  transform-origin: top left;
}

.oracle-loupe-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #ffffff;
}

.oracle-loupe-img.is-overlay {
  position: absolute;
  inset: 0;
}

.oracle-loupe-crosshair-h {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background: rgba(37, 99, 235, 0.35);
  pointer-events: none;
}

.oracle-loupe-crosshair-v {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  background: rgba(37, 99, 235, 0.35);
  pointer-events: none;
}

.oracle-loupe-badge {
  position: absolute;
  right: 6px;
  bottom: 6px;
  padding: 1px 6px;
  border: 1px solid var(--a-color-border);
  border-radius: 3px;
  background: #ffffff;
  color: var(--a-color-text);
  font-size: 0.72rem;
  font-weight: 500;
}

.oracle-workbench__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.78rem;
  color: var(--a-color-muted-soft);
}

.oracle-workbench__hint {
  color: var(--a-color-muted);
}

@media (max-width: 640px) {
  .oracle-workbench__stage {
    min-height: 230px;
    max-height: 320px;
    padding: 0.9rem;
  }

  .oracle-detail-image {
    width: min(220px, 100%);
    min-width: 120px;
    min-height: 112px;
    max-height: 260px;
  }
}
</style>
