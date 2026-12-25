<template>
  <div class="oracle-study">
    <div class="oracle-study__topbar">
      <div class="oracle-study__nav">
        <PButton
          variant="ghost"
          size="sm"
          :to="{ path: '/oracle', query: { stage } }"
        >
          返回分阶学习
        </PButton>
        <span v-if="!finished && currentEntry" class="oracle-study__counter">
          {{ stageShortLabel }} · 第 {{ currentIndex + 1 }} / {{ entries.length }} 字
        </span>
      </div>

      <div v-if="entries.length" class="oracle-study__progress">
        <span class="oracle-study__progress-text" data-testid="oracle-study-progress">
          已认识 {{ learnedCount }} / {{ entries.length }}
        </span>
        <div
          class="oracle-study__progress-track"
          role="progressbar"
          :aria-valuenow="learnedCount"
          aria-valuemin="0"
          :aria-valuemax="entries.length"
          aria-label="学习进度"
        >
          <span
            class="oracle-study__progress-fill"
            :style="{ width: `${progressPercent}%` }"
          />
        </div>
      </div>
    </div>

    <div v-if="error" class="oracle-study__error" role="alert">
      <span>{{ error }}</span>
      <PButton variant="secondary" size="sm" @click="reload">重试</PButton>
    </div>

    <p v-else-if="loading && !entries.length" role="status" class="oracle-study__status">
      正在加载字形…
    </p>

    <section v-else-if="finished" class="oracle-study__done">
      <div class="oracle-study__done-card">
        <span class="oracle-study__done-kicker">本阶浏览完成</span>
        <strong class="oracle-study__done-score">{{ learnedCount }} / {{ entries.length }}</strong>
        <p class="oracle-study__done-sub">
          {{ pendingEntries.length ? `还有 ${pendingEntries.length} 个字未标记为已认识` : '当前阶段字形已全部认识' }}
        </p>
      </div>

      <div v-if="pendingEntries.length" class="oracle-study__pending">
        <h3 class="oracle-study__pending-title">未标记字形</h3>
        <div class="oracle-study__pending-grid">
          <button
            v-for="item in pendingEntries"
            :key="item.id"
            type="button"
            class="oracle-study__pending-item"
            @click="jumpToEntry(item.id)"
          >
            <span class="oracle-study__pending-img">
              <OracleGlyphImage
                :src="oracleImage(item.id)"
                :alt="`${item.display || item.label} 字形`"
                width="100%"
                height="100%"
                :fallback-text="item.display || item.label"
              />
            </span>
            <strong class="oracle-study__pending-char">{{ item.display || item.label }}</strong>
          </button>
        </div>
      </div>

      <div class="oracle-study__done-actions">
        <PButton variant="secondary" size="sm" @click="restart">再看一遍</PButton>
        <PButton
          v-if="nextStage"
          variant="primary"
          size="sm"
          :to="{ path: '/oracle/practice', query: { stage: nextStage } }"
        >
          前往下一阶段
        </PButton>
        <PButton
          v-else
          variant="primary"
          size="sm"
          :to="{ path: '/oracle', query: { stage } }"
        >
          返回分阶学习
        </PButton>
      </div>
    </section>

    <section v-else-if="currentEntry" class="oracle-study__card" data-testid="oracle-study-card">
      <div class="oracle-study__head">
        <div class="oracle-study__identity">
          <h2 class="oracle-study__glyph-box">
            {{ currentEntry.display || currentEntry.label }}
          </h2>
          <div class="oracle-study__meta">
            <div class="oracle-study__title-row">
              <span v-if="currentEntry.references.length > 1" class="oracle-study__summary">
                参考对应字：{{ currentEntry.references.join('、') }}
              </span>
              <span v-else class="oracle-study__summary">
                共 {{ currentEntry.image_count }} 个字例
              </span>
              <PBadge v-if="isCurrentLearned" type="success" label="已认识" />
            </div>
            <p v-if="currentEntry.gloss" class="oracle-study__dict" data-testid="oracle-study-gloss">
              <span class="oracle-study__dict-src">{{ oracleGlossSourceLabel(currentEntry.gloss.source) }}</span>
              <span v-if="currentEntry.gloss.pinyin" class="oracle-study__dict-py">{{ currentEntry.gloss.pinyin }}</span>
              <span>{{ currentEntry.gloss.gloss }}</span>
            </p>
            <p v-if="entrySummary" class="oracle-study__summary">{{ entrySummary }}</p>
          </div>
        </div>

        <div class="oracle-study__head-actions">
          <PButton
            v-if="currentEntry.image_count > 1"
            variant="secondary"
            size="sm"
            data-testid="oracle-study-swap-sample"
            @click="swapSample"
          >
            换一字例 {{ sampleOrdinal + 1 }}/{{ currentEntry.image_count }}
          </PButton>
          <PButton
            :disabled="!store.ready"
            :variant="isCurrentFav ? 'primary' : 'secondary'"
            size="sm"
            data-testid="oracle-study-fav"
            @click="toggleFavorite"
          >
            {{ isCurrentFav ? '已收藏' : '收藏' }}
          </PButton>
        </div>
      </div>

      <div class="oracle-study__specimens-wrap">
        <div
          class="oracle-study__specimens"
          :class="{ 'is-single': currentEntry.origin !== 'obimd' }"
        >
          <div class="oracle-study__specimen">
            <div class="oracle-study__specimen-head">
              <span class="oracle-study__specimen-label">
                {{ currentEntry.origin === 'obimd' ? '拓片' : '原始拓影' }}
              </span>
              <span v-if="currentRubbingName" class="oracle-study__specimen-code">
                {{ currentRubbingName }}
              </span>
            </div>
            <div class="oracle-study__specimen-frame" data-testid="oracle-study-rubbing">
              <OracleLoupeSurface
                :src="rubbingSrc"
                :alt="`${currentEntry.display || currentEntry.label} 拓片`"
                :zoom="3"
                :fallback-text="currentEntry.display || currentEntry.label"
              />
            </div>
          </div>

          <div v-if="currentEntry.origin === 'obimd'" class="oracle-study__specimen">
            <div class="oracle-study__specimen-head">
              <span class="oracle-study__specimen-label">摹本</span>
              <span v-if="currentRubbingName" class="oracle-study__specimen-code">
                {{ currentRubbingName }}
              </span>
            </div>
            <div class="oracle-study__specimen-frame" data-testid="oracle-study-facsimile">
              <OracleLoupeSurface
                :src="facsimileSrc"
                :alt="`${currentEntry.display || currentEntry.label} 摹本`"
                :zoom="3"
                :fallback-text="currentEntry.display || currentEntry.label"
              />
            </div>
          </div>
        </div>
        <p class="oracle-study__hint">按住拓片或摹本即可 3× 放大检视，松开关闭</p>
      </div>

      <OracleEvolutionStrip
        class="oracle-study__evolution"
        :entry="currentEntry"
        :fallback-rubbing-src="oracleImage(currentEntry.id, sampleOrdinal, currentEntry.origin === 'obimd' ? 'rubbing' : 'preview', 'medium')"
      />

      <div class="oracle-study__foot">
        <PButton
          variant="secondary"
          size="sm"
          :disabled="currentIndex <= 0"
          data-testid="oracle-study-prev"
          @click="goPrev"
        >
          上一字
        </PButton>

        <div class="oracle-study__foot-right">
          <PButton
            variant="ghost"
            size="sm"
            :to="{ path: '/oracle/entry', query: { id: currentEntry.id, n: String(sampleOrdinal), from: 'learn', stage } }"
          >
            查看字形档案
          </PButton>
          <PButton
            :disabled="!store.ready"
            variant="primary"
            size="sm"
            data-testid="oracle-study-next"
            @click="markAndNext"
          >
            {{ nextButtonLabel }}
          </PButton>
        </div>
      </div>
    </section>

    <PEmpty v-else-if="!loading" title="暂无字形" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import PBadge from '@/components/ui/PBadge.vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import OracleEvolutionStrip from '@/components/oracle/OracleEvolutionStrip.vue'
import OracleGlyphImage from '@/components/oracle/OracleGlyphImage.vue'
import OracleLoupeSurface from '@/components/oracle/OracleLoupeSurface.vue'
import {
  oracleGet,
  oracleGlossSourceLabel,
  oracleImage,
  type OracleEntry,
  type OraclePage,
  type OracleSample,
} from '@/api/oracle'
import { useOracleStore } from '@/stores/oracle'
import {
  ORACLE_LEARN_STAGES,
  fetchOracleStageEntries,
  normalizeLearnStage,
  type OracleLearnStage,
} from '@/views/oracle/oracleStageCache'

const route = useRoute()
const store = useOracleStore()

const stage = ref<OracleLearnStage>(normalizeLearnStage(route.query.stage))
const entries = ref<OracleEntry[]>([])
const currentIndex = ref(0)
const sampleOrdinal = ref(0)
const finished = ref(false)
const loading = ref(false)
const error = ref('')
const sampleMetaMap = ref<Record<string, OracleSample>>({})

let loadController: AbortController | null = null
let sampleController: AbortController | null = null
const fetchedSamplePages = new Set<string>()

const currentStageMeta = computed(
  () => ORACLE_LEARN_STAGES.find((s) => s.value === stage.value) ?? ORACLE_LEARN_STAGES[0],
)
const stageShortLabel = computed(() => currentStageMeta.value.shortLabel)

const nextStage = computed<OracleLearnStage | null>(() => {
  const idx = ORACLE_LEARN_STAGES.findIndex((s) => s.value === stage.value)
  return idx >= 0 && idx < ORACLE_LEARN_STAGES.length - 1
    ? ORACLE_LEARN_STAGES[idx + 1].value
    : null
})

const currentEntry = computed<OracleEntry | null>(() => entries.value[currentIndex.value] ?? null)
const learnedSet = computed(() => new Set(store.profile.learned))
const learnedCount = computed(() =>
  entries.value.reduce((n, item) => n + (learnedSet.value.has(item.id) ? 1 : 0), 0),
)
const progressPercent = computed(() =>
  entries.value.length ? Math.min(100, Math.round((learnedCount.value / entries.value.length) * 100)) : 0,
)
const pendingEntries = computed(() =>
  entries.value.filter((item) => !learnedSet.value.has(item.id)),
)

const isCurrentLearned = computed(() =>
  currentEntry.value ? learnedSet.value.has(currentEntry.value.id) : false,
)
const isCurrentFav = computed(() =>
  currentEntry.value ? store.profile.favorites.includes(currentEntry.value.id) : false,
)

const entrySummary = computed(() => {
  const e = currentEntry.value
  if (!e) return ''
  const raw = e.note?.trim() || ''
  if (!raw || raw.includes('编辑性映射') || raw.includes('未逐字独立考释')) return ''
  return raw
})

const rubbingSrc = computed(() => {
  const e = currentEntry.value
  if (!e) return ''
  return oracleImage(e.id, sampleOrdinal.value, e.origin === 'obimd' ? 'rubbing' : 'preview', 'large')
})

const facsimileSrc = computed(() => {
  const e = currentEntry.value
  if (!e || e.origin !== 'obimd') return ''
  return oracleImage(e.id, sampleOrdinal.value, 'facsimile', 'large')
})

const currentRubbingName = computed(() => {
  const e = currentEntry.value
  if (!e) return ''
  return sampleMetaMap.value[`${e.id}:${sampleOrdinal.value}`]?.rubbing_name || ''
})

const nextButtonLabel = computed(() => {
  const isLast = currentIndex.value + 1 >= entries.value.length
  if (isLast) return isCurrentLearned.value ? '完成本阶' : '已认识，完成'
  return isCurrentLearned.value ? '下一字' : '已认识，下一字'
})

async function ensureSampleMeta(entry: OracleEntry, ordinal: number) {
  const page = Math.floor(ordinal / 12) + 1
  const pageKey = `${entry.id}:${page}`
  if (fetchedSamplePages.has(pageKey)) return
  fetchedSamplePages.add(pageKey)
  sampleController?.abort()
  const controller = new AbortController()
  sampleController = controller
  try {
    const res = await oracleGet<OraclePage<OracleSample>>(
      '/samples',
      { id: entry.id, page, limit: 12 },
      controller.signal,
    )
    if (controller.signal.aborted) return
    const next = { ...sampleMetaMap.value }
    for (const item of res.items) {
      next[`${entry.id}:${item.ordinal}`] = item
    }
    sampleMetaMap.value = next
  } catch {
    fetchedSamplePages.delete(pageKey)
  }
}

async function loadStage(targetStage: OracleLearnStage, force = false) {
  loadController?.abort()
  const controller = new AbortController()
  loadController = controller
  loading.value = true
  error.value = ''
  finished.value = false
  sampleOrdinal.value = 0
  try {
    const list = await fetchOracleStageEntries(targetStage, controller.signal, force)
    if (controller.signal.aborted) return
    entries.value = list
    currentIndex.value = 0
    if (list[0]) void ensureSampleMeta(list[0], 0)
  } catch (err) {
    if (!controller.signal.aborted) {
      error.value = err instanceof Error ? err.message : '加载失败，请重试'
    }
  } finally {
    if (loadController === controller) {
      loading.value = false
      loadController = null
    }
  }
}

function reload() {
  void loadStage(stage.value, true)
}

function swapSample() {
  const e = currentEntry.value
  if (!e || e.image_count <= 1) return
  sampleOrdinal.value = (sampleOrdinal.value + 1) % e.image_count
  void ensureSampleMeta(e, sampleOrdinal.value)
}

function toggleFavorite() {
  const e = currentEntry.value
  if (!e || !store.ready) return
  store.edit((p) => {
    p.favorites = p.favorites.includes(e.id)
      ? p.favorites.filter((id) => id !== e.id)
      : [...p.favorites, e.id]
    p.meta[e.id] = { display: e.display }
  })
}

function goPrev() {
  if (currentIndex.value <= 0) return
  currentIndex.value--
  sampleOrdinal.value = 0
  const e = currentEntry.value
  if (e) void ensureSampleMeta(e, 0)
}

function goNextOnly() {
  if (currentIndex.value + 1 >= entries.value.length) return
  currentIndex.value++
  sampleOrdinal.value = 0
  const e = currentEntry.value
  if (e) void ensureSampleMeta(e, 0)
}

function markAndNext() {
  const e = currentEntry.value
  if (!e) return
  if (store.ready && !store.profile.learned.includes(e.id)) {
    store.edit((p) => {
      if (!p.learned.includes(e.id)) p.learned = [...p.learned, e.id]
      p.meta[e.id] = { display: e.display }
    })
  }
  if (currentIndex.value + 1 >= entries.value.length) {
    finished.value = true
  } else {
    currentIndex.value++
    sampleOrdinal.value = 0
    const next = currentEntry.value
    if (next) void ensureSampleMeta(next, 0)
  }
}

function jumpToEntry(id: string) {
  const idx = entries.value.findIndex((item) => item.id === id)
  if (idx < 0) return
  currentIndex.value = idx
  sampleOrdinal.value = 0
  finished.value = false
  const e = currentEntry.value
  if (e) void ensureSampleMeta(e, 0)
}

function restart() {
  currentIndex.value = 0
  sampleOrdinal.value = 0
  finished.value = false
  const e = currentEntry.value
  if (e) void ensureSampleMeta(e, 0)
}

function handleKeydown(event: KeyboardEvent) {
  if (finished.value || !currentEntry.value) return
  const target = event.target as HTMLElement | null
  if (target) {
    const tag = target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
      return
    }
    if (target.closest('[data-testid="oracle-loupe-surface"]')) {
      return
    }
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    goPrev()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    goNextOnly()
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    markAndNext()
  }
}

watch(
  () => route.query.stage,
  (raw) => {
    const next = normalizeLearnStage(raw)
    if (next !== stage.value || !entries.value.length) {
      stage.value = next
      void loadStage(next)
    }
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  loadController?.abort()
  sampleController?.abort()
})
</script>

<style scoped>
.oracle-study {
  display: grid;
  gap: 0.9rem;
  max-width: 52rem;
  margin: 0 auto;
}

.oracle-study__topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.oracle-study__nav {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.oracle-study__counter {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--a-color-text);
  font-variant-numeric: tabular-nums;
}

.oracle-study__progress {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.oracle-study__progress-text {
  font-size: 0.8rem;
  color: var(--a-color-text-secondary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.oracle-study__progress-track {
  width: 6.5rem;
  height: 5px;
  border-radius: 999px;
  background: var(--a-color-border-soft);
  overflow: hidden;
}

.oracle-study__progress-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--a-color-fg);
  transition: width 0.25s ease;
}

.oracle-study__error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--a-color-danger, #dc2626);
  border-radius: var(--a-radius-card);
  color: var(--a-color-danger, #dc2626);
  font-size: 0.875rem;
}

.oracle-study__status {
  margin: 0.75rem 0;
  color: var(--a-color-text-secondary);
  font-size: 0.875rem;
}

.oracle-study__card {
  display: grid;
  gap: 1rem;
  padding: 1.15rem 1.35rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-study__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.oracle-study__identity {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-width: 0;
}

.oracle-study__glyph-box {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3.25rem;
  height: 3.25rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  color: var(--a-color-text);
  font-size: 1.9rem;
  font-weight: 500;
  line-height: 1;
  flex-shrink: 0;
}

.oracle-study__meta {
  display: grid;
  gap: 0.25rem;
  min-width: 0;
}

.oracle-study__title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.oracle-study__char {
  margin: 0;
  font-size: 1.35rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-study__summary {
  margin: 0;
  font-size: 0.875rem;
  color: var(--a-color-text-secondary);
  line-height: 1.5;
}

.oracle-study__dict {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35rem;
  color: var(--a-color-text);
  font-size: 0.85rem;
  line-height: 1.45;
}

.oracle-study__dict-src {
  padding: 0.05rem 0.3rem;
  border: 1px solid var(--a-color-border);
  border-radius: 3px;
  font-size: 0.7rem;
  color: var(--a-color-text-secondary);
  white-space: nowrap;
}

.oracle-study__dict-py {
  color: var(--a-color-muted);
  font-size: 0.8rem;
}

.oracle-study__head-actions {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.oracle-study__specimens-wrap {
  display: grid;
  gap: 0.5rem;
}

.oracle-study__specimens {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.oracle-study__specimens.is-single {
  grid-template-columns: minmax(0, 20rem);
  justify-content: center;
}

.oracle-study__specimen {
  display: grid;
  gap: 0.4rem;
  min-width: 0;
}

.oracle-study__specimen-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.78rem;
}

.oracle-study__specimen-label {
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-study__specimen-code {
  color: var(--a-color-muted);
}

.oracle-study__specimen-frame {
  width: 100%;
  aspect-ratio: 4 / 3;
  max-height: 224px;
  padding: 0.45rem;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: #ffffff;
}

.oracle-study__hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.oracle-study__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-top: 1rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.oracle-study__foot-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.oracle-study__done {
  display: grid;
  gap: 1.25rem;
  max-width: 34rem;
  margin: 1rem auto;
  width: 100%;
}

.oracle-study__done-card {
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  padding: 1.75rem 1.25rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  text-align: center;
}

.oracle-study__done-kicker {
  font-size: 0.8rem;
  color: var(--a-color-muted);
}

.oracle-study__done-score {
  font-size: 2rem;
  font-weight: 500;
  color: var(--a-color-text);
  font-variant-numeric: tabular-nums;
}

.oracle-study__done-sub {
  margin: 0;
  font-size: 0.875rem;
  color: var(--a-color-text-secondary);
}

.oracle-study__pending {
  display: grid;
  gap: 0.65rem;
}

.oracle-study__pending-title {
  margin: 0;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-muted);
}

.oracle-study__pending-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 0.6rem;
}

.oracle-study__pending-item {
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  padding: 0.55rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  color: inherit;
  cursor: pointer;
}

.oracle-study__pending-item:hover {
  border-color: var(--a-color-fg);
}

.oracle-study__pending-img {
  display: block;
  width: 52px;
  height: 52px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  overflow: hidden;
}

.oracle-study__pending-char {
  font-size: 0.95rem;
  font-weight: 500;
}

.oracle-study__done-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
}

@media (max-width: 640px) {
  .oracle-study__card {
    padding: 1rem;
    gap: 1.15rem;
  }

  .oracle-study__specimens {
    grid-template-columns: 1fr;
  }

  .oracle-study__specimen-frame {
    aspect-ratio: 4 / 3;
    max-height: 240px;
  }

  .oracle-study__foot {
    flex-direction: column;
    align-items: stretch;
  }

  .oracle-study__foot-right {
    justify-content: space-between;
  }
}
</style>
