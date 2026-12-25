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
        <PButton
          :variant="stage === 'crack' ? 'primary' : 'secondary'"
          size="sm"
          :aria-pressed="stage === 'crack'"
          data-testid="oracle-stage-crack"
          @click="setStage('crack')"
        >
          待释破解
        </PButton>
      </div>

      <div v-if="stage !== 'crack'" class="oracle-learn__actions">
        <PButton
          :to="{ path: '/oracle/practice', query: { stage } }"
          variant="primary"
          size="sm"
          data-testid="oracle-learn-practice"
        >
          开始学习
        </PButton>
      </div>
    </div>

    <template v-if="stage === 'crack'">
      <div class="oracle-learn__progress-row">
        <PSegmentedControl
          v-model="crackTab"
          :options="crackOptions"
          aria-label="待释字分类"
        />
        <span class="oracle-learn__crack-count">
          {{ crackCountLabel }}
        </span>
      </div>

      <div v-if="error" class="oracle-learn__error" role="alert">
        <span>{{ error }}</span>
        <PButton variant="secondary" size="sm" @click="reloadCurrent">重试</PButton>
      </div>

      <p v-else-if="loading" role="status" class="oracle-learn__status">
        正在加载字形…
      </p>

      <template v-if="crackTab === 'candidates' && candidates.length">
        <div class="oracle-crack-grid">
          <article
            v-for="c in candidates.slice(0, candidateLimit)"
            :key="c.id"
            class="oracle-crack-card"
          >
            <RouterLink :to="entryLink(c.id)" class="oracle-crack-card__head">
              <div class="oracle-crack-card__thumb">
                <OracleGlyphImage
                  :src="oracleImage(c.id)"
                  :alt="`${c.label} 待核查字形`"
                  width="64"
                  height="64"
                  :fallback-text="c.label"
                />
              </div>
              <div class="oracle-crack-card__meta">
                <strong>#{{ c.rank }} · {{ c.label }}</strong>
                <small>{{ c.documents }} 块甲片 · {{ c.occurrences }} 字例 · {{ c.sentences }} 条文例</small>
              </div>
            </RouterLink>

            <details v-if="c.pairs?.length" class="oracle-crack-card__pairs">
              <summary>{{ c.pairs.length }} 组同境对照</summary>
              <div
                v-for="p in c.pairs"
                :key="p.comparison_token"
                class="oracle-crack-pair"
              >
                <div class="oracle-crack-pair__thumbs">
                  <RouterLink :to="entryLink(c.id, p.target_ordinal)" class="oracle-crack-pair__item">
                    <span class="oracle-crack-pair__img">
                      <OracleGlyphImage
                        :src="oracleImage(c.id, p.target_ordinal)"
                        :alt="`目标字例 ${p.target_ordinal + 1}`"
                        width="44"
                        height="44"
                        :fallback-text="`#${p.target_ordinal + 1}`"
                      />
                    </span>
                    <span>目标 #{{ p.target_ordinal + 1 }}</span>
                  </RouterLink>

                  <RouterLink :to="entryLink(p.comparison_id, p.comparison_ordinal)" class="oracle-crack-pair__item">
                    <span class="oracle-crack-pair__img">
                      <OracleGlyphImage
                        :src="oracleImage(p.comparison_id, p.comparison_ordinal)"
                        :alt="`对照字例 ${p.comparison_ordinal + 1}`"
                        width="44"
                        height="44"
                        :fallback-text="`#${p.comparison_ordinal + 1}`"
                      />
                    </span>
                    <span>对照 #{{ p.comparison_ordinal + 1 }}</span>
                  </RouterLink>
                </div>
                <small class="oracle-crack-pair__note">
                  {{ p.references?.join('、') || '暂无参考字' }} · {{ p.patterns }} 组同境
                </small>
              </div>
            </details>
          </article>
        </div>

        <div v-if="candidateLimit < candidates.length" class="oracle-learn__more">
          <PButton variant="secondary" size="sm" @click="candidateLimit += 12">
            加载更多
          </PButton>
        </div>
      </template>

      <template v-else-if="crackTab !== 'candidates'">
        <div v-if="crackEntries.length" class="oracle-learn__grid">
          <RouterLink
            v-for="item in crackEntries"
            :key="item.id"
            class="oracle-glyph oracle-learn-card"
            :to="entryLink(item.id)"
          >
            <div class="oracle-learn-card__frame">
              <OracleGlyphImage
                :src="oracleImage(item.id)"
                :alt="`${item.display || item.label || '待释'} 字形`"
                width="100%"
                height="100%"
                :fallback-text="item.display || item.label"
              />
            </div>
            <strong class="oracle-learn-card__char">{{ item.display || item.label }}</strong>
          </RouterLink>
        </div>
        <PEmpty v-else-if="!loading && !error" title="暂无字形" />
        <PaginationBar
          v-if="crackTotal > PAGE_SIZE"
          :meta="crackPageMeta"
          :loading="loading"
          @change="setPage"
        />
      </template>

      <PEmpty v-else-if="!loading && !error" title="暂无候选字形" />
    </template>

    <template v-else>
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
        <PButton variant="secondary" size="sm" @click="reloadCurrent">重试</PButton>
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
          <span
            v-if="item.gloss"
            class="oracle-learn-card__dict"
            :title="`${item.gloss.pinyin ? item.gloss.pinyin + ' · ' : ''}${item.gloss.gloss}`"
          >
            {{ oracleGlossSourceLabel(item.gloss.source) }}：{{ item.gloss.gloss }}
          </span>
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
                variant="secondary"
                size="sm"
                @click="setStage('crack')"
              >
                前往待释破解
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
    </template>
  </div>
</template>

<script lang="ts">
export {
  ORACLE_LEARN_STAGES,
  clearOracleStageCache,
  type OracleLearnStage,
} from '@/views/oracle/oracleStageCache'

export type OracleStageSlot = 'intro' | 'essential' | 'frequent' | 'crack'
export type OracleLearnFilter = 'all' | 'unlearned' | 'learned'
export type OracleCrackTab = 'candidates' | 'dataset_undeciphered' | 'no_reference' | 'unlabeled'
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
import {
  oracleGet,
  oracleGlossSourceLabel,
  oracleImage,
  type OracleCandidate,
  type OracleEntry,
  type OraclePage,
} from '@/api/oracle'
import { useOracleStore } from '@/stores/oracle'
import {
  ORACLE_LEARN_STAGES,
  fetchOracleStageEntries,
  getCachedOracleStage,
  type OracleLearnStage,
} from '@/views/oracle/oracleStageCache'

const PAGE_SIZE = 24

const route = useRoute()
const router = useRouter()
const store = useOracleStore()

const filterOptions = [
  { label: '全部', value: 'all' as OracleLearnFilter, testid: 'oracle-learn-filter-all' },
  { label: '未学', value: 'unlearned' as OracleLearnFilter, testid: 'oracle-learn-filter-unlearned' },
  { label: '已学', value: 'learned' as OracleLearnFilter, testid: 'oracle-learn-filter-learned' },
]

const crackOptions = [
  { label: '重点候选', value: 'candidates' as OracleCrackTab, testid: 'oracle-crack-tab-candidates' },
  { label: '未释分区', value: 'dataset_undeciphered' as OracleCrackTab, testid: 'oracle-crack-tab-undeciphered' },
  { label: '缺少释文', value: 'no_reference' as OracleCrackTab, testid: 'oracle-crack-tab-no-ref' },
  { label: '无主标签', value: 'unlabeled' as OracleCrackTab, testid: 'oracle-crack-tab-unlabeled' },
]

function normalizeSlot(raw: unknown): OracleStageSlot {
  const s = typeof raw === 'string' ? raw : ''
  if (s === 'essential' || s === 'frequent' || s === 'crack') return s
  return 'intro'
}

function normalizeFilter(raw: unknown): OracleLearnFilter {
  const f = typeof raw === 'string' ? raw : ''
  if (f === 'unlearned' || f === 'learned') return f
  return 'all'
}

function normalizeCrackTab(raw: unknown): OracleCrackTab {
  const t = typeof raw === 'string' ? raw : ''
  if (t === 'dataset_undeciphered' || t === 'no_reference' || t === 'unlabeled') return t
  return 'candidates'
}

function normalizePage(raw: unknown): number {
  const n = Number(raw)
  return Number.isSafeInteger(n) && n > 0 ? n : 1
}

const stage = ref<OracleStageSlot>(normalizeSlot(route.query.stage))
const learnFilter = ref<OracleLearnFilter>(normalizeFilter(route.query.filter))
const crackTab = ref<OracleCrackTab>(normalizeCrackTab(route.query.tab))
const page = ref<number>(normalizePage(route.query.page))

const stageEntries = ref<OracleEntry[]>([])
const candidates = ref<OracleCandidate[]>([])
const candidateLimit = ref(12)
const crackEntries = ref<OracleEntry[]>([])
const crackTotal = ref(0)

const loading = ref(false)
const error = ref('')

let activeController: AbortController | null = null
let cachedCandidates: OracleCandidate[] | null = null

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

const crackPageMeta = computed(() => ({
  page: page.value,
  page_size: PAGE_SIZE,
  total: crackTotal.value,
  has_more: page.value * PAGE_SIZE < crackTotal.value,
}))

const crackCountLabel = computed(() => {
  if (crackTab.value === 'candidates') {
    return candidates.value.length ? `共 ${candidates.value.length} 个候选` : ''
  }
  return crackTotal.value ? `共 ${crackTotal.value.toLocaleString()} 条` : ''
})

function entryLink(id: string, ordinal = 0) {
  return {
    path: '/oracle/entry',
    query: { id, n: String(ordinal), from: 'learn', stage: stage.value },
  }
}

function syncQuery() {
  const nextQuery: Record<string, string> = { stage: stage.value }
  if (stage.value === 'crack') {
    if (crackTab.value !== 'candidates') nextQuery.tab = crackTab.value
  } else {
    if (learnFilter.value !== 'all') nextQuery.filter = learnFilter.value
  }
  if (page.value > 1) nextQuery.page = String(page.value)
  if (
    route.query.stage === nextQuery.stage &&
    (route.query.filter ?? undefined) === nextQuery.filter &&
    (route.query.tab ?? undefined) === nextQuery.tab &&
    (route.query.page ?? undefined) === nextQuery.page
  ) {
    return
  }
  void router.replace({ path: route.path, query: nextQuery })
}

function setStage(next: OracleStageSlot) {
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
  if (stage.value === 'crack') {
    page.value = Math.max(1, next)
    syncQuery()
    void loadCrack(false)
    return
  }
  page.value = Math.max(1, Math.min(totalPages.value, next))
  syncQuery()
}

watch(learnFilter, (next, prev) => {
  if (next !== prev && stage.value !== 'crack') {
    page.value = 1
    syncQuery()
  }
})

watch(crackTab, (next, prev) => {
  if (next !== prev && stage.value === 'crack') {
    page.value = 1
    candidateLimit.value = 12
    syncQuery()
    void loadCrack(false)
  }
})

async function loadStage(targetStage: OracleLearnStage, force = false) {
  activeController?.abort()
  error.value = ''

  if (!force && getCachedOracleStage(targetStage)) {
    stageEntries.value = getCachedOracleStage(targetStage) ?? []
    loading.value = false
    return
  }

  const controller = new AbortController()
  activeController = controller
  loading.value = true
  try {
    const items = await fetchOracleStageEntries(targetStage, controller.signal, force)
    if (controller.signal.aborted) return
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

async function loadCrack(force = false) {
  activeController?.abort()
  error.value = ''

  if (crackTab.value === 'candidates') {
    if (!force && cachedCandidates) {
      candidates.value = cachedCandidates
      loading.value = false
      return
    }
    const controller = new AbortController()
    activeController = controller
    loading.value = true
    try {
      const list = await oracleGet<OracleCandidate[]>('/research', {}, controller.signal)
      if (controller.signal.aborted) return
      cachedCandidates = list
      candidates.value = list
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
    return
  }

  const controller = new AbortController()
  activeController = controller
  loading.value = true
  try {
    const res = await oracleGet<OraclePage<OracleEntry>>(
      '/entries',
      {
        status: crackTab.value,
        origin: 'all',
        sort: 'popular',
        page: page.value,
        limit: PAGE_SIZE,
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    crackEntries.value = res.items
    crackTotal.value = res.total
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

function reloadCurrent() {
  if (stage.value === 'crack') void loadCrack(true)
  else void loadStage(stage.value, true)
}

watch(
  () => route.query,
  (q) => {
    const nextStage = normalizeSlot(q.stage)
    const nextFilter = normalizeFilter(q.filter)
    const nextTab = normalizeCrackTab(q.tab)
    const nextPage = normalizePage(q.page)
    if (stage.value !== nextStage) stage.value = nextStage
    if (learnFilter.value !== nextFilter) learnFilter.value = nextFilter
    if (crackTab.value !== nextTab) crackTab.value = nextTab
    if (page.value !== nextPage) page.value = nextPage
  },
)

watch(
  stage,
  (target) => {
    if (target === 'crack') void loadCrack(false)
    else void loadStage(target)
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

.oracle-learn__crack-count {
  font-size: 0.82rem;
  color: var(--a-color-text-secondary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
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

.oracle-learn-card__dict {
  font-size: 0.72rem;
  color: var(--a-color-muted);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oracle-crack-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: 0.75rem;
  align-items: start;
}

.oracle-crack-card {
  display: grid;
  gap: 0.65rem;
  padding: 0.85rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-crack-card__head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: inherit;
  text-decoration: none;
  min-width: 0;
}

.oracle-crack-card__thumb {
  width: 64px;
  height: 64px;
  padding: 4px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  flex-shrink: 0;
  overflow: hidden;
}

.oracle-crack-card__meta {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
}

.oracle-crack-card__meta strong {
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-crack-card__meta small {
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.oracle-crack-card__pairs {
  border-top: 1px solid var(--a-color-border-soft);
  padding-top: 0.5rem;
  font-size: 0.8rem;
}

.oracle-crack-card__pairs summary {
  cursor: pointer;
  color: var(--a-color-text-secondary);
}

.oracle-crack-pair {
  display: grid;
  gap: 0.35rem;
  margin-top: 0.55rem;
  padding: 0.5rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

.oracle-crack-pair__thumbs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}

.oracle-crack-pair__item {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--a-color-text);
  text-decoration: none;
  font-size: 0.75rem;
}

.oracle-crack-pair__img {
  width: 44px;
  height: 44px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  overflow: hidden;
  flex-shrink: 0;
}

.oracle-crack-pair__note {
  color: var(--a-color-muted);
  font-size: 0.75rem;
}

.oracle-learn__more {
  display: flex;
  justify-content: center;
  padding-top: 0.25rem;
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
