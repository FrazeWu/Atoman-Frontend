<template>
  <div class="oracle-learn">
    <div class="oracle-learn__bar">
      <div class="oracle-learn__stages" role="group" aria-label="学习阶段">
        <PButton
          v-for="s in ORACLE_LEARN_STAGES"
          :key="s.value"
          :variant="stage === s.value ? 'primary' : 'secondary'"
          size="sm"
          :aria-pressed="stage === s.value"
          :data-testid="`oracle-stage-${s.value}`"
          @click="setStage(s.value)"
        >
          {{ s.label }}
        </PButton>
      </div>

      <div class="oracle-learn__actions">
        <PButton
          v-if="store.ready && dueCount > 0"
          :to="{ path: '/oracle/practice', query: { stage, mode: 'due' } }"
          variant="secondary"
          size="sm"
          data-testid="oracle-learn-due"
        >
          到期复习 ({{ dueCount }})
        </PButton>
        <PButton
          :to="{ path: '/oracle/practice', query: { stage } }"
          variant="primary"
          size="sm"
          data-testid="oracle-learn-practice"
        >
          开始练习
        </PButton>
      </div>
    </div>

    <div class="oracle-learn__progress-row">
      <div class="oracle-learn__progress-info">
        <span class="oracle-learn__progress-label" data-testid="oracle-learn-progress-text">
          已学 {{ learnedCount }} / {{ stageTotal }}
        </span>
        <div
          class="oracle-learn__progress-track"
          role="progressbar"
          :aria-valuenow="learnedCount"
          aria-valuemin="0"
          :aria-valuemax="stageTotal"
          :aria-label="`${currentStageLabel}学习进度`"
        >
          <span
            class="oracle-learn__progress-fill"
            :style="{ width: `${progressPercent}%` }"
          />
        </div>
      </div>

      <PSegmentedControl
        v-model="learnFilter"
        :options="filterOptions"
        aria-label="学习状态筛选"
      />
    </div>

    <div v-if="error" class="oracle-learn__error" role="alert">
      <span>{{ error }}</span>
      <PButton variant="secondary" size="sm" @click="reloadStage">重试</PButton>
    </div>

    <p v-else-if="loading && !visibleEntries.length" role="status" class="oracle-learn__status">
      正在加载字形…
    </p>

    <div v-if="visibleEntries.length" class="oracle-learn__grid">
      <RouterLink
        v-for="item in visibleEntries"
        :key="item.id"
        class="oracle-glyph oracle-learn-card"
        :class="{ 'is-learned': learnedSet.has(item.id) }"
        :to="entryLink(item.id)"
      >
        <span
          v-if="learnedSet.has(item.id)"
          class="oracle-learn-card__badge"
          title="已学"
          aria-label="已学"
        >
          <Check :size="12" aria-hidden="true" />
        </span>

        <div class="oracle-learn-card__frame">
          <OracleGlyphImage
            :src="oracleImage(item.id)"
            :alt="`${item.display || item.label || '甲骨'} 字形`"
            width="100%"
            height="100%"
            :fallback-text="item.display || item.label"
          />
        </div>
        <strong class="oracle-learn-card__char">{{ item.display || item.label }}</strong>
      </RouterLink>
    </div>

    <div v-else-if="!loading && !error" class="oracle-learn__empty">
      <PEmpty
        v-if="learnFilter === 'unlearned' && stageEntries.length > 0"
        title="本阶段已全部学完"
      >
        <template #action>
          <div class="oracle-learn__empty-actions">
            <PButton
              v-if="nextStageValue"
              variant="primary"
              size="sm"
              @click="setStage(nextStageValue)"
            >
              前往下一阶段
            </PButton>
            <PButton
              :to="{ path: '/oracle/practice', query: { stage } }"
              variant="secondary"
              size="sm"
            >
              开始练习
            </PButton>
          </div>
        </template>
      </PEmpty>
      <PEmpty
        v-else-if="learnFilter === 'learned'"
        title="尚未标记已学字形"
      >
        <template #action>
          <PButton variant="secondary" size="sm" @click="setFilter('all')">
            查看全部
          </PButton>
        </template>
      </PEmpty>
      <PEmpty v-else title="暂无字形" />
    </div>

    <PaginationBar
      v-if="filteredEntries.length > PAGE_SIZE"
      :meta="pageMeta"
      :loading="loading"
      @change="setPage"
    />
  </div>
</template>

<script lang="ts">
import type { OracleEntry } from '@/api/oracle'

export type OracleLearnStage = 'intro' | 'essential' | 'frequent'
export type OracleLearnFilter = 'all' | 'unlearned' | 'learned'

export const ORACLE_LEARN_STAGES: ReadonlyArray<{
  value: OracleLearnStage
  label: string
  size: number
}> = [
  { value: 'intro', label: '入门 · 13', size: 13 },
  { value: 'essential', label: '核心 · 120', size: 120 },
  { value: 'frequent', label: '常用 · 500', size: 500 },
]

const stageEntriesCache = new Map<OracleLearnStage, OracleEntry[]>()

export function clearOracleStageCache(): void {
  stageEntriesCache.clear()
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check } from 'lucide-vue-next'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import OracleGlyphImage from '@/components/oracle/OracleGlyphImage.vue'
import { oracleGet, oracleImage, type OraclePage } from '@/api/oracle'
import { useOracleStore } from '@/stores/oracle'

const PAGE_SIZE = 24
const FETCH_LIMIT = 60
const FETCH_CONCURRENCY = 3

const route = useRoute()
const router = useRouter()
const store = useOracleStore()

const filterOptions = [
  { label: '全部', value: 'all' as OracleLearnFilter, testid: 'oracle-learn-filter-all' },
  { label: '未学', value: 'unlearned' as OracleLearnFilter, testid: 'oracle-learn-filter-unlearned' },
  { label: '已学', value: 'learned' as OracleLearnFilter, testid: 'oracle-learn-filter-learned' },
]

function normalizeStage(raw: unknown): OracleLearnStage {
  const s = typeof raw === 'string' ? raw : ''
  if (s === 'essential' || s === 'frequent') return s
  return 'intro'
}

function normalizeFilter(raw: unknown): OracleLearnFilter {
  const f = typeof raw === 'string' ? raw : ''
  if (f === 'unlearned' || f === 'learned') return f
  return 'all'
}

function normalizePage(raw: unknown): number {
  const n = Number(raw)
  return Number.isSafeInteger(n) && n > 0 ? n : 1
}

const stage = ref<OracleLearnStage>(normalizeStage(route.query.stage))
const learnFilter = ref<OracleLearnFilter>(normalizeFilter(route.query.filter))
const page = ref<number>(normalizePage(route.query.page))
const stageEntries = ref<OracleEntry[]>([])
const loading = ref(false)
const error = ref('')

let activeController: AbortController | null = null

const currentStageMeta = computed(
  () => ORACLE_LEARN_STAGES.find((s) => s.value === stage.value) ?? ORACLE_LEARN_STAGES[0],
)
const currentStageLabel = computed(() => currentStageMeta.value.label)
const stageTotal = computed(() => stageEntries.value.length || currentStageMeta.value.size)

const nextStageValue = computed<OracleLearnStage | null>(() => {
  const idx = ORACLE_LEARN_STAGES.findIndex((s) => s.value === stage.value)
  return idx >= 0 && idx < ORACLE_LEARN_STAGES.length - 1
    ? ORACLE_LEARN_STAGES[idx + 1].value
    : null
})

const learnedSet = computed(() => new Set(store.profile.learned))

const learnedCount = computed(() =>
  stageEntries.value.reduce((count, item) => count + (learnedSet.value.has(item.id) ? 1 : 0), 0),
)

const progressPercent = computed(() => {
  if (stageTotal.value <= 0) return 0
  return Math.min(100, Math.round((learnedCount.value / stageTotal.value) * 100))
})

const dueCount = computed(() =>
  Object.values(store.profile.reviews).filter((r) => r.due <= Date.now()).length,
)

const filteredEntries = computed(() => {
  if (learnFilter.value === 'learned') {
    return stageEntries.value.filter((item) => learnedSet.value.has(item.id))
  }
  if (learnFilter.value === 'unlearned') {
    return stageEntries.value.filter((item) => !learnedSet.value.has(item.id))
  }
  return stageEntries.value
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredEntries.value.length / PAGE_SIZE)))

const visibleEntries = computed(() => {
  const safePage = Math.min(page.value, totalPages.value)
  const start = (safePage - 1) * PAGE_SIZE
  return filteredEntries.value.slice(start, start + PAGE_SIZE)
})

const pageMeta = computed(() => {
  const safePage = Math.min(page.value, totalPages.value)
  return {
    page: safePage,
    page_size: PAGE_SIZE,
    total: filteredEntries.value.length,
    has_more: safePage * PAGE_SIZE < filteredEntries.value.length,
  }
})

function entryLink(id: string) {
  return {
    path: '/oracle/entry',
    query: { id, n: '0', from: 'learn', stage: stage.value },
  }
}

function syncQuery() {
  const nextQuery: Record<string, string> = { stage: stage.value }
  if (learnFilter.value !== 'all') nextQuery.filter = learnFilter.value
  if (page.value > 1) nextQuery.page = String(page.value)
  if (
    route.query.stage === nextQuery.stage &&
    (route.query.filter ?? undefined) === nextQuery.filter &&
    (route.query.page ?? undefined) === nextQuery.page
  ) {
    return
  }
  void router.replace({ path: route.path, query: nextQuery })
}

function setStage(next: OracleLearnStage) {
  if (stage.value === next) return
  stage.value = next
  page.value = 1
  syncQuery()
}

function setFilter(next: OracleLearnFilter) {
  if (learnFilter.value === next) return
  learnFilter.value = next
  page.value = 1
  syncQuery()
}

function setPage(next: number) {
  page.value = Math.max(1, Math.min(totalPages.value, next))
  syncQuery()
}

watch(learnFilter, (next, prev) => {
  if (next !== prev) {
    page.value = 1
    syncQuery()
  }
})

async function fetchAllStageEntries(
  targetStage: OracleLearnStage,
  signal: AbortSignal,
): Promise<OracleEntry[]> {
  const first = await oracleGet<OraclePage<OracleEntry>>(
    '/entries',
    { stage: targetStage, page: 1, limit: FETCH_LIMIT },
    signal,
  )
  const expectedPages = Math.max(1, Math.ceil(first.total / FETCH_LIMIT))
  if (expectedPages <= 1) return first.items

  const restPages = Array.from({ length: expectedPages - 1 }, (_, i) => i + 2)
  const collected: OracleEntry[] = [...first.items]
  for (let i = 0; i < restPages.length; i += FETCH_CONCURRENCY) {
    const batch = restPages.slice(i, i + FETCH_CONCURRENCY)
    const results = await Promise.all(
      batch.map((p) =>
        oracleGet<OraclePage<OracleEntry>>(
          '/entries',
          { stage: targetStage, page: p, limit: FETCH_LIMIT },
          signal,
        ),
      ),
    )
    for (const res of results) {
      collected.push(...res.items)
    }
  }
  return collected
}

async function loadStage(targetStage: OracleLearnStage, force = false) {
  activeController?.abort()
  error.value = ''

  if (!force && stageEntriesCache.has(targetStage)) {
    stageEntries.value = stageEntriesCache.get(targetStage) ?? []
    loading.value = false
    return
  }

  const controller = new AbortController()
  activeController = controller
  loading.value = true
  try {
    const items = await fetchAllStageEntries(targetStage, controller.signal)
    if (controller.signal.aborted) return
    stageEntriesCache.set(targetStage, items)
    stageEntries.value = items
  } catch (err) {
    if (!controller.signal.aborted) {
      error.value = err instanceof Error ? err.message : '加载失败，请重试'
    }
  } finally {
    if (activeController === controller) {
      loading.value = false
      activeController = null
    }
  }
}

function reloadStage() {
  void loadStage(stage.value, true)
}

watch(
  () => route.query,
  (q) => {
    const nextStage = normalizeStage(q.stage)
    const nextFilter = normalizeFilter(q.filter)
    const nextPage = normalizePage(q.page)
    if (stage.value !== nextStage) stage.value = nextStage
    if (learnFilter.value !== nextFilter) learnFilter.value = nextFilter
    if (page.value !== nextPage) page.value = nextPage
  },
)

watch(
  stage,
  (target) => {
    void loadStage(target)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  activeController?.abort()
})
</script>

<style scoped>
.oracle-learn {
  display: grid;
  gap: 1rem;
}

.oracle-learn__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.oracle-learn__stages {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  overflow-x: auto;
  scrollbar-width: none;
}

.oracle-learn__stages::-webkit-scrollbar {
  display: none;
}

.oracle-learn__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.oracle-learn__progress-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.7rem 0.9rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
}

.oracle-learn__progress-info {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1 1 200px;
  min-width: 0;
}

.oracle-learn__progress-label {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--a-color-text);
  white-space: nowrap;
}

.oracle-learn__progress-track {
  flex: 1;
  max-width: 240px;
  height: 5px;
  border-radius: 999px;
  background: var(--a-color-border-soft);
  overflow: hidden;
}

.oracle-learn__progress-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--a-color-fg);
  transition: width 0.25s ease;
}

.oracle-learn__error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--a-color-danger, #dc2626);
  border-radius: var(--a-radius-card);
  color: var(--a-color-danger, #dc2626);
  font-size: 0.875rem;
}

.oracle-learn__status {
  margin: 0.5rem 0;
  color: var(--a-color-text-secondary);
  font-size: 0.875rem;
}

.oracle-learn__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 0.75rem;
}

.oracle-learn-card {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 0.45rem;
  padding: 0.75rem 0.65rem 0.65rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  color: inherit;
  text-decoration: none;
  text-align: center;
  min-width: 0;
  overflow: hidden;
  transition: border-color var(--a-motion-micro, 0.15s) ease;
}

.oracle-learn-card:hover {
  border-color: var(--a-color-fg);
}

.oracle-learn-card.is-learned {
  border-color: var(--a-color-border-strong, var(--a-color-border));
}

.oracle-learn-card__badge {
  position: absolute;
  top: 0.4rem;
  right: 0.4rem;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: var(--a-color-success, #16a34a);
  color: #ffffff;
}

.oracle-learn-card__frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1;
  padding: 0.45rem;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  overflow: hidden;
}

.oracle-learn-card__frame :deep(img) {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.oracle-learn-card__char {
  font-size: 1.15rem;
  font-weight: 500;
  line-height: 1.2;
  color: var(--a-color-text);
}

.oracle-learn__empty {
  padding: 1.5rem 0;
}

.oracle-learn__empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}

@media (max-width: 640px) {
  .oracle-learn__bar {
    flex-direction: column;
    align-items: stretch;
  }

  .oracle-learn__actions {
    justify-content: flex-end;
  }

  .oracle-learn__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .oracle-learn-card {
    padding: 0.55rem 0.45rem 0.5rem;
  }

  .oracle-learn__progress-track {
    max-width: none;
  }
}
</style>
