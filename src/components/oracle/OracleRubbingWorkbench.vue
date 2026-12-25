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

        <button
          type="button"
          class="oracle-tool-btn"
          data-testid="oracle-workbench-download"
          @click="downloadCurrent"
        >
          <Download :size="14" aria-hidden="true" />
          <span>下载</span>
        </button>
      </div>
    </div>

    <div
      class="oracle-workbench__stage"
      :class="{
        'is-inverted': inverted,
        'is-boosted': highContrast,
      }"
      data-testid="oracle-rubbing-stage"
    >
      <div class="oracle-workbench__frame">
        <OracleLoupeSurface
          v-if="!(origin === 'obimd' && kindMode === 'compare')"
          :src="primarySrc"
          :alt="`${title} ${kindMode === 'facsimile' ? '摹本字例' : '拓片字例'}`"
          :zoom="3"
          :filter-style="imageFilterStyle"
          fallback-text="该字例图像暂未就绪"
        />

        <div
          v-else
          ref="compareRef"
          class="oracle-compare-surface"
          :class="{ 'is-holding': compareLoupe }"
          tabindex="0"
          role="img"
          :aria-label="`${title} 拓片摹本对比，按住 3 倍放大`"
          data-testid="oracle-loupe-surface"
          @pointerdown="onCompareDown"
          @pointermove="onCompareMove"
          @pointerup="closeCompareLoupe"
          @pointercancel="closeCompareLoupe"
          @blur="closeCompareLoupe"
        >
          <img
            ref="compareImgRef"
            :src="primarySrc"
            :alt="`${title} 拓片字例`"
            class="oracle-detail-image"
            :style="imageFilterStyle"
            draggable="false"
            @error="compareFailed = true"
          />
          <img
            v-if="!compareFailed"
            :src="facsimileSrc"
            :alt="`${title} 摹本叠印`"
            class="oracle-workbench__compare-layer"
            :style="{ ...imageFilterStyle, opacity: String(compareOpacity / 100) }"
            draggable="false"
          />

          <Teleport to="body">
            <div
              v-if="compareLoupe && !compareFailed"
              class="oracle-loupe-ring"
              :style="compareLensStyle"
              data-testid="oracle-loupe-lens"
              aria-hidden="true"
            >
              <img
                :src="primarySrc"
                alt=""
                class="oracle-loupe-ring__img"
                :style="compareLensImgStyle"
                draggable="false"
              />
              <img
                :src="facsimileSrc"
                alt=""
                class="oracle-loupe-ring__img"
                :style="{ ...compareLensImgStyle, opacity: String(compareOpacity / 100) }"
                draggable="false"
              />
              <span class="oracle-loupe-tick is-top" />
              <span class="oracle-loupe-tick is-bottom" />
              <span class="oracle-loupe-tick is-left" />
              <span class="oracle-loupe-tick is-right" />
              <span class="oracle-loupe-ring__badge">3×</span>
            </div>
          </Teleport>
        </div>
      </div>
    </div>

    <div class="oracle-workbench__compare-slot">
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
      <div v-else class="oracle-workbench__foot">
        <span v-if="rubbingName">著录片号：{{ rubbingName }}</span>
        <span v-else>单字切片</span>
        <span class="oracle-workbench__hint">按住图片 3× 放大，松开关闭</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue'
import { Contrast, Download, SlidersHorizontal } from 'lucide-vue-next'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import OracleLoupeSurface from '@/components/oracle/OracleLoupeSurface.vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { oracleImage } from '@/api/oracle'

const props = defineProps<{
  entryId: string
  origin: string
  sampleIndex: number
  rubbingName?: string
  title: string
}>()

const LENS_SIZE = 188
const ZOOM = 3

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const kindMode = ref<'rubbing' | 'facsimile' | 'compare'>('rubbing')
const modeOptions = [
  { label: '拓片', value: 'rubbing' as const },
  { label: '摹本', value: 'facsimile' as const },
  { label: '对比', value: 'compare' as const },
]

const compareOpacity = ref(50)
const inverted = ref(false)
const highContrast = ref(false)
const compareFailed = ref(false)

const compareRef = ref<HTMLElement | null>(null)
const compareImgRef = ref<HTMLImageElement | null>(null)
const compareLoupe = ref(false)
const cPointerX = ref(0)
const cPointerY = ref(0)
const cNormX = ref(0.5)
const cNormY = ref(0.5)
const cRect = ref({ left: 0, top: 0, width: 0, height: 0 })

const primaryKind = computed<'rubbing' | 'facsimile' | 'preview'>(() => {
  if (props.origin !== 'obimd') return 'preview'
  return kindMode.value === 'facsimile' ? 'facsimile' : 'rubbing'
})

const primarySrc = computed(() =>
  oracleImage(props.entryId, props.sampleIndex, primaryKind.value, 'large'),
)
const facsimileSrc = computed(() =>
  oracleImage(props.entryId, props.sampleIndex, 'facsimile', 'large'),
)

const imageFilterStyle = computed<CSSProperties | undefined>(() => {
  const filters: string[] = []
  if (inverted.value) filters.push('invert(1)')
  if (highContrast.value) filters.push('contrast(1.38) brightness(1.03)')
  return filters.length ? { filter: filters.join(' ') } : undefined
})

function updateComparePoint(clientX: number, clientY: number) {
  const el = compareImgRef.value
  if (!el) return
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return
  cRect.value = { left: r.left, top: r.top, width: r.width, height: r.height }
  cPointerX.value = clientX
  cPointerY.value = clientY
  cNormX.value = Math.max(0, Math.min(1, (clientX - r.left) / r.width))
  cNormY.value = Math.max(0, Math.min(1, (clientY - r.top) / r.height))
}

function onCompareDown(event: PointerEvent) {
  if (compareFailed.value || (event.pointerType === 'mouse' && event.button !== 0)) return
  event.preventDefault()
  updateComparePoint(event.clientX, event.clientY)
  compareLoupe.value = true
  try {
    compareRef.value?.setPointerCapture?.(event.pointerId)
  } catch {
    /* ignore synthetic test events */
  }
}

function onCompareMove(event: PointerEvent) {
  if (!compareLoupe.value) return
  updateComparePoint(event.clientX, event.clientY)
}

function closeCompareLoupe() {
  compareLoupe.value = false
}

const compareLensStyle = computed<CSSProperties>(() => ({
  width: `${LENS_SIZE}px`,
  height: `${LENS_SIZE}px`,
  left: `${cPointerX.value - LENS_SIZE / 2}px`,
  top: `${cPointerY.value - LENS_SIZE / 2}px`,
}))

const compareLensImgStyle = computed<CSSProperties>(() => {
  const scaledW = cRect.value.width * ZOOM
  const scaledH = cRect.value.height * ZOOM
  return {
    ...(imageFilterStyle.value || {}),
    width: `${scaledW}px`,
    height: `${scaledH}px`,
    left: `${LENS_SIZE / 2 - cNormX.value * scaledW}px`,
    top: `${LENS_SIZE / 2 - cNormY.value * scaledH}px`,
  }
})

async function downloadCurrent() {
  if (!auth.isAuthenticated) {
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  try {
    const res = await fetch(primarySrc.value)
    if (!res.ok) return
    const blob = await res.blob()
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const kindLabel = primaryKind.value === 'facsimile' ? '摹本' : '拓片'
    const base = props.rubbingName ? `${props.title}-${props.rubbingName}` : `${props.title}-${props.sampleIndex + 1}`
    a.href = href
    a.download = `${base}-${kindLabel}.jpg`.replace(/[\\/:*?"<>|\s]+/g, '-')
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  } catch {
    /* ignore transient download error */
  }
}

// Reset mode only when switching entry or origin — keep mode/filters when stepping samples.
watch(
  () => [props.entryId, props.origin],
  () => {
    kindMode.value = 'rubbing'
    compareFailed.value = false
    closeCompareLoupe()
  },
)

watch(
  () => props.sampleIndex,
  () => {
    compareFailed.value = false
    closeCompareLoupe()
  },
)

onMounted(() => {
  window.addEventListener('blur', closeCompareLoupe)
})

onBeforeUnmount(() => {
  window.removeEventListener('blur', closeCompareLoupe)
  closeCompareLoupe()
})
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

.oracle-tool-btn {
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

.oracle-tool-btn:hover {
  border-color: var(--a-color-text);
}

.oracle-tool-btn.is-active {
  background: var(--a-color-fg);
  border-color: var(--a-color-fg);
  color: var(--a-color-bg);
}

.oracle-workbench__stage {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  user-select: none;
}

.oracle-workbench__frame {
  width: min(340px, 100%);
  aspect-ratio: 1;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  overflow: hidden;
}

.oracle-compare-surface {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  cursor: zoom-in;
  background: #ffffff;
}

.oracle-compare-surface.is-holding {
  cursor: none;
  touch-action: none;
}

.oracle-detail-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.oracle-workbench__compare-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.oracle-workbench__compare-slot {
  min-height: 2.25rem;
  display: flex;
  align-items: center;
}

.oracle-workbench__compare-ctrl {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.35rem 0.65rem;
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

.oracle-workbench__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  width: 100%;
  font-size: 0.78rem;
  color: var(--a-color-muted-soft);
}

.oracle-workbench__hint {
  color: var(--a-color-muted);
}

@media (max-width: 640px) {
  .oracle-workbench__stage {
    padding: 0.75rem;
  }

  .oracle-workbench__frame {
    width: min(260px, 100%);
  }
}
</style>
