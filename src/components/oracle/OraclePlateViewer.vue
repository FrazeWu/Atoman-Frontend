<template>
  <section class="oracle-plate" aria-label="同版文例与整版上下文">
    <div class="oracle-plate__head">
      <div>
        <h2 class="oracle-plate__title">整版文例</h2>
        <p v-if="inscription" class="oracle-plate__meta">
          {{ [rubbingName || inscription.document_id, inscription.group_category, `${inscription.token_count} 字`].filter(Boolean).join(' · ') }}
        </p>
      </div>

      <div class="oracle-plate__controls">
        <PSegmentedControl v-model="plateKind" :options="plateKindOptions" />
        <button
          type="button"
          class="oracle-plate-btn"
          :class="{ 'is-active': inverted }"
          :aria-pressed="inverted"
          data-testid="oracle-plate-invert"
          @click="inverted = !inverted"
        >
          <Contrast :size="14" aria-hidden="true" />
          <span>反色</span>
        </button>
        <button
          type="button"
          class="oracle-plate-btn"
          :class="{ 'is-active': highContrast }"
          :aria-pressed="highContrast"
          data-testid="oracle-plate-contrast"
          @click="highContrast = !highContrast"
        >
          <SlidersHorizontal :size="14" aria-hidden="true" />
          <span>增强</span>
        </button>
        <button
          type="button"
          class="oracle-plate-btn"
          :class="{ 'is-active': plateZoom > 1 }"
          @click="togglePlateZoom"
        >
          {{ plateZoom > 1 ? '还原整版' : '放大整版' }}
        </button>
        <button
          v-if="inscription?.tokens?.length"
          type="button"
          class="oracle-plate-btn"
          data-testid="oracle-plate-download-gloss"
          @click="downloadGloss"
        >
          <Download :size="14" aria-hidden="true" />
          <span>释文</span>
        </button>
        <button
          type="button"
          class="oracle-plate-btn"
          data-testid="oracle-plate-download-img"
          @click="downloadPlate"
        >
          <Download :size="14" aria-hidden="true" />
          <span>下载</span>
        </button>
      </div>
    </div>

    <div v-if="inscription?.tokens?.length" class="oracle-token-row" aria-label="同版卜辞序列">
      <template v-for="tok in inscription.tokens" :key="tok.token_id">
        <RouterLink
          v-if="tok.entry_id"
          :to="entryTarget(tok.entry_id, tok.sample_ordinal)"
          class="oracle-token-chip"
          :class="{
            'oracle-selected': tok.selected,
            'is-hovered': hoveredTokenId === tok.token_id,
          }"
          :aria-current="tok.selected ? 'true' : undefined"
          :title="tok.reference_candidates?.join(' / ') || '查看对应字形'"
          @mouseenter="hoveredTokenId = tok.token_id"
          @mouseleave="hoveredTokenId = ''"
        >
          {{ tokenDisplay(tok) }}
        </RouterLink>
        <span
          v-else
          class="oracle-token-chip is-static"
          :class="{
            'oracle-selected': tok.selected,
            'is-hovered': hoveredTokenId === tok.token_id,
          }"
          @mouseenter="hoveredTokenId = tok.token_id"
          @mouseleave="hoveredTokenId = ''"
        >
          {{ tokenDisplay(tok) }}
        </span>
      </template>
    </div>

    <div
      class="oracle-plate__viewport"
      :class="{ 'is-zoomed': plateZoom > 1 }"
    >
      <div class="oracle-plate__canvas" :style="canvasStyle">
        <img
          :src="plateSrc"
          :alt="`${rubbingName || inscription?.document_id || '甲骨'} ${plateKind === 'facsimile' ? '整版摹本' : '整版拓片'}`"
          class="oracle-context"
          :style="plateFilterStyle"
          loading="lazy"
        />

        <svg
          v-if="overlayViewBox"
          :viewBox="overlayViewBox"
          class="oracle-plate__overlay"
          preserveAspectRatio="none"
          aria-hidden="false"
        >
          <g v-for="box in tokenBoxes" :key="box.token.token_id">
            <rect
              :x="box.x"
              :y="box.y"
              :width="box.w"
              :height="box.h"
              :class="[
                'oracle-plate__box',
                {
                  'is-selected': box.token.selected,
                  'is-linked': !box.token.selected && !!box.token.entry_id,
                  'is-hovered': hoveredTokenId === box.token.token_id,
                },
              ]"
              @mouseenter="hoveredTokenId = box.token.token_id"
              @mouseleave="hoveredTokenId = ''"
              @click="onBoxClick(box.token)"
            >
              <title>{{ tokenTitle(box.token) }}</title>
            </rect>
          </g>
        </svg>
      </div>
    </div>

    <p v-if="tokenBoxes.length" class="oracle-plate__hint">
      框选同版文例字位，点击其他字框可直接跳转对应字例。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, type CSSProperties } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Contrast, Download, SlidersHorizontal } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import {
  oracleEntryLink,
  oracleImage,
  type OracleInscription,
  type OracleToken,
} from '@/api/oracle'

const props = defineProps<{
  entryId: string
  sampleOrdinal: number
  rubbingName?: string
  selectedDisplay?: string
  inscription: OracleInscription | null
}>()

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const plateKind = ref<'rubbing' | 'facsimile'>('rubbing')
const plateZoom = ref<1 | 2>(1)
const inverted = ref(false)
const highContrast = ref(false)
const hoveredTokenId = ref('')

const plateFilterStyle = computed<CSSProperties | undefined>(() => {
  const filters: string[] = []
  if (inverted.value) filters.push('invert(1)')
  if (highContrast.value) filters.push('contrast(1.38) brightness(1.03)')
  return filters.length ? { filter: filters.join(' ') } : undefined
})

const plateKindOptions = [
  { label: '整版拓片', value: 'rubbing' as const },
  { label: '整版摹本', value: 'facsimile' as const },
]

const plateSrc = computed(() =>
  oracleImage(props.entryId, props.sampleOrdinal, plateKind.value, 'large', true),
)

const overlayViewBox = computed(() => {
  const w = props.inscription?.document_width || 0
  const h = props.inscription?.document_height || 0
  if (w <= 0 || h <= 0) return ''
  return `0 0 ${w} ${h}`
})

interface ParsedBox {
  token: OracleToken
  x: number
  y: number
  w: number
  h: number
}

const tokenBoxes = computed<ParsedBox[]>(() => {
  if (!overlayViewBox.value || !props.inscription?.tokens) return []
  const out: ParsedBox[] = []
  for (const tok of props.inscription.tokens) {
    const parts = (tok.bbox || '').split(',').map((s) => Number(s.trim()))
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) continue
    if (parts[2] <= 0 || parts[3] <= 0) continue
    out.push({ token: tok, x: parts[0], y: parts[1], w: parts[2], h: parts[3] })
  }
  return out
})

const canvasStyle = computed(() =>
  plateZoom.value > 1
    ? { width: `${plateZoom.value * 100}%`, maxWidth: 'none' }
    : undefined,
)

function togglePlateZoom() {
  plateZoom.value = plateZoom.value === 1 ? 2 : 1
}

function tokenDisplay(tok: OracleToken): string {
  if (tok.selected && props.selectedDisplay) return props.selectedDisplay
  return tok.reference_candidates?.[0] || '？'
}

function tokenTitle(tok: OracleToken): string {
  const refs = tok.reference_candidates?.join(' / ') || '未注音字'
  return tok.entry_id ? `${refs}（点击跳转字例）` : refs
}

function entryTarget(id: string, ordinal?: number) {
  return oracleEntryLink(id, typeof ordinal === 'number' && ordinal >= 0 ? ordinal : 0)
}

function onBoxClick(tok: OracleToken) {
  if (tok.entry_id && !tok.selected) {
    void router.push(entryTarget(tok.entry_id, tok.sample_ordinal))
  }
}

function downloadGloss() {
  if (!auth.isAuthenticated) {
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (!props.inscription) return
  const name = props.rubbingName || props.inscription.document_id
  const line = props.inscription.tokens.map((t) => tokenDisplay(t)).join(' ')
  const text = [`著录号：${name}`, props.inscription.group_category ? `分组：${props.inscription.group_category}` : '', `字数：${props.inscription.token_count}`, `释文：${line}`].filter(Boolean).join('\n')
  const blob = new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = `${name}-释文.txt`.replace(/[\\/:*?"<>|\s]+/g, '-')
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

async function downloadPlate() {
  if (!auth.isAuthenticated) {
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  try {
    const url = oracleImage(props.entryId, props.sampleOrdinal, plateKind.value, 'full', true)
    const res = await fetch(url)
    if (!res.ok) return
    const blob = await res.blob()
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const name = props.rubbingName || props.inscription?.document_id || props.entryId
    const label = plateKind.value === 'facsimile' ? '摹本' : '拓片'
    a.href = href
    a.download = `${name}-${label}.jpg`.replace(/[\\/:*?"<>|\s]+/g, '-')
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  } catch {
    /* ignore transient download error */
  }
}
</script>

<style scoped>
.oracle-plate {
  display: grid;
  gap: 0.75rem;
}

.oracle-plate__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.oracle-plate__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-plate__meta {
  margin: 0.2rem 0 0;
  font-size: 0.8rem;
  color: var(--a-color-text-secondary);
}

.oracle-plate__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.oracle-plate-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-height: 32px;
  padding: 0.25rem 0.7rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text);
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
}

.oracle-plate-btn.is-active {
  background: var(--a-color-fg);
  border-color: var(--a-color-fg);
  color: var(--a-color-bg);
}

.oracle-token-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.oracle-token-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.25rem;
  padding: 0.35rem 0.55rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  color: var(--a-color-text);
  text-decoration: none;
  font-size: 0.95rem;
  background: var(--a-color-bg);
}

.oracle-token-chip:not(.is-static):hover {
  border-color: var(--a-color-primary);
  color: var(--a-color-primary);
}

.oracle-token-chip.oracle-selected,
.oracle-token-chip.is-hovered {
  border-color: var(--a-color-primary);
  background: var(--a-color-surface);
  color: var(--a-color-primary);
  font-weight: 500;
}

.oracle-plate__viewport {
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  padding: 0.75rem;
  overflow: auto;
  max-height: 640px;
}

.oracle-plate__canvas {
  position: relative;
  margin: 0 auto;
  width: fit-content;
  max-width: 100%;
}

.oracle-context {
  display: block;
  max-width: 100%;
  height: auto;
  background: #ffffff;
}

.oracle-plate__overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.oracle-plate__box {
  fill: transparent;
  stroke: rgba(15, 23, 42, 0.35);
  stroke-width: 3;
}

.oracle-plate__box.is-linked {
  cursor: pointer;
  stroke: rgba(13, 148, 136, 0.65);
}

.oracle-plate__box.is-linked:hover,
.oracle-plate__box.is-hovered {
  fill: rgba(37, 99, 235, 0.14);
  stroke: var(--a-color-primary);
  stroke-width: 5;
}

.oracle-plate__box.is-selected {
  fill: rgba(37, 99, 235, 0.16);
  stroke: var(--a-color-primary);
  stroke-width: 6;
}

.oracle-plate__hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}
</style>
