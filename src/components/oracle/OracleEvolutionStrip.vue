<template>
  <section class="oracle-evo" aria-label="字形演变序列">
    <div class="oracle-evo__head">
      <div class="oracle-evo__title-row">
        <h2 class="oracle-evo__title">字形演变</h2>
        <span class="oracle-evo__sub">甲骨 → 金 → 篆 → 隶 → 楷 → 行</span>
      </div>

      <div
        v-if="candidates.length > 1"
        class="oracle-evo__candidates"
        role="group"
        aria-label="参考对应现代字"
      >
        <button
          v-for="cand in candidates"
          :key="cand"
          type="button"
          class="oracle-evo__cand-btn"
          :class="{ 'is-active': selectedChar === cand }"
          :aria-pressed="selectedChar === cand"
          @click="selectedChar = cand"
        >
          {{ cand }}
        </button>
      </div>
    </div>

    <div v-if="candidates.length === 0" class="oracle-evo__empty">
      未定释字或待核查字形，暂不匹配后续演变谱系。
    </div>

    <div v-else-if="loading" class="oracle-evo__grid" aria-busy="true">
      <div v-for="stage in ORACLE_EVOLUTION_STAGES" :key="stage.key" class="oracle-evo__card is-loading">
        <span class="oracle-evo__stage-label">{{ stage.label }}</span>
        <span class="oracle-evo__box" />
        <span class="oracle-evo__meta">加载中</span>
      </div>
    </div>

    <div v-else class="oracle-evo__grid" data-testid="oracle-evolution-grid">
      <div
        v-for="stage in ORACLE_EVOLUTION_STAGES"
        :key="stage.key"
        class="oracle-evo__card"
        :class="{
          'is-selected': activeStage === stage.key,
          'is-clickable': stageCount(stage.key) > 0,
        }"
      >
        <button
          type="button"
          class="oracle-evo__card-btn"
          :aria-label="`${stage.label}，点击切换标本或查看详情`"
          @click="handleStageClick(stage.key)"
        >
          <div class="oracle-evo__card-top">
            <span class="oracle-evo__stage-label">{{ stage.label }}</span>
            <span v-if="stageCount(stage.key) > 1" class="oracle-evo__count">
              {{ variantIdx(stage.key) + 1 }}/{{ stageCount(stage.key) }}
            </span>
          </div>

          <div class="oracle-evo__box">
            <svg
              v-if="currentSpecimen(stage.key)"
              :viewBox="currentSpecimen(stage.key)!.v"
              class="oracle-evo__svg"
              aria-hidden="true"
            >
              <path
                v-for="(d, idx) in specimenPaths(currentSpecimen(stage.key)!)"
                :key="idx"
                :d="d"
                fill="currentColor"
              />
            </svg>

            <img
              v-else-if="stage.key === 'oracle' && fallbackRubbingSrc"
              :src="fallbackRubbingSrc"
              :alt="`${selectedChar} 拓片字形`"
              class="oracle-evo__thumb"
            />

            <span
              v-else-if="stage.key === 'kaishu' || stage.key === 'xingshu'"
              class="oracle-evo__font-glyph"
              :class="`is-${stage.key}`"
            >
              {{ selectedChar }}
            </span>

            <span v-else class="oracle-evo__dash" aria-label="暂无标本">—</span>
          </div>

          <span class="oracle-evo__meta" :title="stageMetaTitle(stage.key)">
            {{ stageMetaShort(stage.key) }}
          </span>
        </button>
      </div>
    </div>

    <div v-if="candidates.length > 0 && activeDetail" class="oracle-evo__detail">
      <strong>{{ activeStageLabel }}</strong>
      <span>{{ activeDetail }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { OracleEntry } from '@/api/oracle'
import {
  ORACLE_EVOLUTION_STAGES,
  loadCharacterEvolution,
  resolveEvolutionCandidates,
  specimenPaths,
  specimenSourceText,
  type CharacterEvolution,
  type EvolutionSpecimen,
  type EvolutionStageKey,
} from '@/utils/oracleEvolution'

const props = defineProps<{
  entry: OracleEntry
  fallbackRubbingSrc?: string
}>()

const candidates = computed(() => resolveEvolutionCandidates(props.entry))
const selectedChar = ref('')
const evolution = ref<CharacterEvolution | null>(null)
const loading = ref(false)
const activeStage = ref<EvolutionStageKey>('oracle')
const variantIndexByStage = ref<Partial<Record<EvolutionStageKey, number>>>({})

let requestSeq = 0

async function refreshEvolution(ch: string) {
  const seq = ++requestSeq
  variantIndexByStage.value = {}
  if (!ch) {
    evolution.value = null
    loading.value = false
    return
  }
  loading.value = true
  try {
    const data = await loadCharacterEvolution(ch)
    if (seq !== requestSeq) return
    evolution.value = data
  } catch {
    if (seq !== requestSeq) return
    evolution.value = null
  } finally {
    if (seq === requestSeq) {
      loading.value = false
    }
  }
}

watch(
  candidates,
  (list) => {
    const next = list.includes(selectedChar.value) ? selectedChar.value : (list[0] || '')
    selectedChar.value = next
    void refreshEvolution(next)
  },
  { immediate: true },
)

watch(selectedChar, (ch, prev) => {
  if (ch !== prev) {
    void refreshEvolution(ch)
  }
})

function stageList(stage: EvolutionStageKey): EvolutionSpecimen[] {
  return evolution.value?.[stage] || []
}

function stageCount(stage: EvolutionStageKey): number {
  return stageList(stage).length
}

function variantIdx(stage: EvolutionStageKey): number {
  const list = stageList(stage)
  if (!list.length) return 0
  return (variantIndexByStage.value[stage] ?? 0) % list.length
}

function currentSpecimen(stage: EvolutionStageKey): EvolutionSpecimen | undefined {
  const list = stageList(stage)
  if (!list.length) return undefined
  return list[variantIdx(stage)]
}

function handleStageClick(stage: EvolutionStageKey) {
  if (activeStage.value === stage && stageCount(stage) > 1) {
    variantIndexByStage.value = {
      ...variantIndexByStage.value,
      [stage]: (variantIdx(stage) + 1) % stageCount(stage),
    }
    return
  }
  activeStage.value = stage
}

function stageMetaShort(stage: EvolutionStageKey): string {
  const spec = currentSpecimen(stage)
  if (spec) {
    return spec.p || spec.src || stageFallbackPeriod(stage)
  }
  if (stage === 'oracle' && props.fallbackRubbingSrc) return '当前字例'
  if (stage === 'kaishu' || stage === 'xingshu') return '字库排印'
  return '暂缺'
}

function stageMetaTitle(stage: EvolutionStageKey): string {
  const spec = currentSpecimen(stage)
  if (!spec) return stageMetaShort(stage)
  return specimenSourceText(spec) || stageMetaShort(stage)
}

function stageFallbackPeriod(stage: EvolutionStageKey): string {
  return ORACLE_EVOLUTION_STAGES.find((s) => s.key === stage)?.periodLabel || ''
}

const activeStageLabel = computed(
  () => ORACLE_EVOLUTION_STAGES.find((s) => s.key === activeStage.value)?.label || '',
)

const activeDetail = computed(() => {
  const stage = activeStage.value
  const spec = currentSpecimen(stage)
  if (spec) {
    const info = specimenSourceText(spec)
    const countNote = stageCount(stage) > 1 ? `（共 ${stageCount(stage)} 件标本，点击可切换）` : ''
    return info ? `${info}${countNote}` : `${stageFallbackPeriod(stage)}${countNote}`
  }
  if (stage === 'oracle' && props.fallbackRubbingSrc) return '当前字例拓片影像'
  if (stage === 'kaishu') return '标准楷体排印'
  if (stage === 'xingshu') return '标准行楷排印'
  return '该阶段暂未收录对应出土或文献字形'
})
</script>

<style scoped>
.oracle-evo {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-evo__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.oracle-evo__title-row {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.oracle-evo__title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-evo__sub {
  font-size: 0.75rem;
  color: var(--a-color-muted);
}

.oracle-evo__candidates {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.oracle-evo__cand-btn {
  min-width: 28px;
  min-height: 28px;
  padding: 0.15rem 0.45rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text);
  font-size: 0.85rem;
  font-weight: 500;
  cursor: pointer;
}

.oracle-evo__cand-btn.is-active {
  background: var(--a-color-fg);
  border-color: var(--a-color-fg);
  color: var(--a-color-bg);
}

.oracle-evo__empty {
  padding: 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
  color: var(--a-color-text-secondary);
  font-size: 0.85rem;
}

.oracle-evo__grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.5rem;
}

.oracle-evo__card {
  min-width: 0;
}

.oracle-evo__card-btn {
  display: grid;
  gap: 0.35rem;
  width: 100%;
  padding: 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text);
  text-align: center;
  cursor: pointer;
}

.oracle-evo__card-btn:hover {
  border-color: var(--a-color-border);
}

.oracle-evo__card.is-selected .oracle-evo__card-btn {
  border-color: var(--a-color-fg);
  background: var(--a-color-surface);
}

.oracle-evo__card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem;
}

.oracle-evo__stage-label {
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--a-color-text-secondary);
}

.oracle-evo__count {
  font-size: 0.68rem;
  color: var(--a-color-primary);
}

.oracle-evo__box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1;
  padding: 0.35rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  color: var(--a-color-fg);
  overflow: hidden;
}

.oracle-evo__svg {
  display: block;
  width: 86%;
  height: 86%;
}

.oracle-evo__thumb {
  display: block;
  max-width: 88%;
  max-height: 88%;
  object-fit: contain;
}

.oracle-evo__font-glyph {
  font-size: 2rem;
  line-height: 1;
}

.oracle-evo__font-glyph.is-kaishu {
  font-family: "Kaiti SC", "STKaiti", "KaiTi", "BiauKai", serif;
}

.oracle-evo__font-glyph.is-xingshu {
  font-family: "HanziPen SC", "Xingkai SC", "STXingkai", "Kaiti SC", serif;
}

.oracle-evo__dash {
  color: var(--a-color-disabled-fg);
  font-size: 1rem;
}

.oracle-evo__meta {
  display: block;
  font-size: 0.7rem;
  color: var(--a-color-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.oracle-evo__detail {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.5rem;
  padding-top: 0.25rem;
  border-top: 1px solid var(--a-color-border-soft);
  font-size: 0.8rem;
  color: var(--a-color-text-secondary);
}

.oracle-evo__detail strong {
  color: var(--a-color-text);
  font-weight: 500;
}

@media (max-width: 640px) {
  .oracle-evo__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
