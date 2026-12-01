<template>
  <div class="tl-tools-panel" :class="{ 'is-compact': compact }">
    <div v-if="compact" class="tl-seg" role="tablist" aria-label="读史工具切换">
      <button
        type="button"
        role="tab"
        class="tl-seg__btn"
        :class="{ 'is-active': currentTab === 'era' }"
        @click="currentTab = 'era'"
      >
        纪年换算
      </button>
      <button
        type="button"
        role="tab"
        class="tl-seg__btn"
        :class="{ 'is-active': currentTab === 'cross-section' }"
        @click="currentTab = 'cross-section'"
      >
        同年横截面
      </button>
      <button
        type="button"
        role="tab"
        class="tl-seg__btn"
        :class="{ 'is-active': currentTab === 'graph' }"
        @click="currentTab = 'graph'"
      >
        人物关系网
      </button>
    </div>

    <div class="tl-tools-grid" :class="{ 'tl-tools-grid--single': compact }">
      <!-- Tool 1: Era & GanZhi Converter -->
      <section v-show="!compact || currentTab === 'era'" class="tl-tool-card">
        <h2 class="tl-tool-card__title">纪年与干支换算</h2>
        <p class="tl-tool-card__desc">输入诸侯王公纪年（如“鲁僖公二十八年”）或公元年份（如“-632”），自动对照干支与列国纪年。</p>
        <div class="tl-tool-row">
          <PInput v-model="eraQuery" placeholder="如：鲁僖公二十八年 或 -632" @keydown.enter="runEraConvert" />
          <PButton size="sm" :disabled="eraLoading" @click="runEraConvert">换算</PButton>
        </div>
        <div class="tl-quick-tags">
          <button type="button" class="tl-chip" @click="quickEra('鲁僖公二十八年')">鲁僖公二十八年</button>
          <button type="button" class="tl-chip" @click="quickEra('-770')">前 770 年</button>
          <button type="button" class="tl-chip" @click="quickEra('-403')">前 403 年</button>
        </div>
        <p v-if="eraError" class="tl-error">{{ eraError }}</p>
        <div v-if="eraResults.length" class="tl-result-list">
          <div v-for="item in eraResults" :key="item.input_year" class="tl-result-item">
            <div class="tl-result-item__head">
              <strong>{{ item.year_label }}</strong>
              <span class="tl-badge">{{ item.ganzhi }}年</span>
            </div>
            <div class="tl-muted">{{ item.matches.join(' · ') }}</div>
          </div>
        </div>
      </section>

      <!-- Tool 2: Historical Year Cross-Section -->
      <section v-show="!compact || currentTab === 'cross-section'" class="tl-tool-card">
        <h2 class="tl-tool-card__title">历史同年横截面</h2>
        <p class="tl-tool-card__desc">查看某一历史年份的同期在世人物及年龄、同期政权与前后三年重大事件。</p>
        <div class="tl-tool-row">
          <PInput v-model="crossYearText" type="number" placeholder="输入年份（前用负数，如 -632）" @keydown.enter="loadCrossSection" />
          <PButton size="sm" :disabled="crossLoading" @click="loadCrossSection">生成横截面</PButton>
        </div>
        <div v-if="crossSection" class="tl-cross-body">
          <div class="tl-cross-head">
            <strong>{{ crossSection.year_label }}</strong>
            <span class="tl-badge">{{ crossSection.ganzhi }}年</span>
            <span class="tl-muted">{{ crossSection.regnal_notes.slice(0, 2).join(' · ') }}</span>
            <RouterLink
              :to="`/timeline/map?year=${crossSection.year}`"
              class="tl-chip"
              @click="emit('navigate')"
            >
              在地球查看当年格局 →
            </RouterLink>
          </div>

          <div class="tl-subsec">
            <div class="tl-subsec__title">在世人物与年龄（{{ crossSection.alive_persons.length }}）</div>
            <div class="tl-chips">
              <RouterLink
                v-for="p in crossSection.alive_persons"
                :key="p.id"
                :to="`/timeline/person/${p.id}`"
                class="tl-chip"
                @click="emit('navigate')"
              >
                {{ p.name }}<span v-if="p.age != null">（{{ p.age }}岁）</span>
              </RouterLink>
            </div>
          </div>

          <div class="tl-subsec">
            <div class="tl-subsec__title">前后三年事件（{{ crossSection.events.length }}）</div>
            <div class="tl-result-list">
              <RouterLink
                v-for="ev in crossSection.events.slice(0, 6)"
                :key="ev.id"
                :to="`/timeline?event=${ev.id}`"
                class="tl-result-item tl-result-item--link"
                @click="emit('navigate')"
              >
                <strong>{{ ev.title }}</strong>
                <span class="tl-muted">{{ ev.date_display }} · {{ ev.location }}</span>
              </RouterLink>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Tool 3: Person Co-occurrence Network -->
    <section v-show="!compact || currentTab === 'graph'" class="tl-tool-card tl-tool-card--wide">
      <div class="tl-tool-head">
        <div>
          <h2 class="tl-tool-card__title">人物交集关系网</h2>
          <p class="tl-tool-card__desc">依据共同参与的历史事件与同国君臣脉络，自动梳理历史人物交游网络；点击图谱节点可聚焦该人物。</p>
        </div>
        <div class="tl-tool-controls">
          <div class="tl-person-select-wrap">
            <PSelect
              :model-value="centerPersonId"
              :options="personSelectOptions"
              placeholder="默认精选网络"
              @update:model-value="onSelectCenterPerson"
            />
          </div>
          <div class="tl-view-seg" role="group" aria-label="关系网展示方式">
            <button
              type="button"
              class="tl-view-seg__btn"
              :class="{ 'is-active': graphViewMode === 'canvas' }"
              @click="graphViewMode = 'canvas'"
            >
              关系图谱
            </button>
            <button
              type="button"
              class="tl-view-seg__btn"
              :class="{ 'is-active': graphViewMode === 'list' }"
              @click="graphViewMode = 'list'"
            >
              脉络列表
            </button>
          </div>
          <PButton
            v-if="centerPersonId"
            size="sm"
            variant="secondary"
            @click="onSelectCenterPerson('')"
          >
            重置全景
          </PButton>
        </div>
      </div>

      <PEmpty
        v-if="!graphLoading && graph && !graph.nodes.length"
        title="暂未生成人物关系"
        description="为事件关联更多参与人物后，这里会自动展示人物交集网络。"
      />
      <template v-else-if="graph">
        <TimelinePersonGraphCanvas
          v-if="graphViewMode === 'canvas'"
          :graph="graph"
          :center-person-id="centerPersonId"
          :polities="polities"
          :loading="graphLoading"
          @focus-person="onFocusPersonNode"
        />
        <div v-else class="tl-graph-grid">
          <div class="tl-graph-col">
            <div class="tl-subsec__title">网络人物（{{ graph.nodes.length }}）</div>
            <div class="tl-chips">
              <RouterLink
                v-for="n in graph.nodes"
                :key="n.id"
                :to="`/timeline/person/${n.id}`"
                class="tl-chip"
                @click="emit('navigate')"
              >
                {{ n.name }}
                <span v-if="n.birth_year" class="tl-muted">（{{ formatHistoricalYear(n.birth_year) }}）</span>
              </RouterLink>
            </div>
          </div>
          <div class="tl-graph-col">
            <div class="tl-subsec__title">关联脉络（{{ graph.edges.length }}）</div>
            <div class="tl-result-list">
              <div v-for="e in graph.edges" :key="e.id" class="tl-result-item">
                <span>{{ nodeName(e.source) }} ↔ {{ nodeName(e.target) }}</span>
                <span class="tl-muted">{{ e.label }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import TimelinePersonGraphCanvas from '@/components/timeline/TimelinePersonGraphCanvas.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import type { TimelineToolTab } from '@/composables/timeline/useTimelineToolsSheet'
import type {
  TimelineEraConvertResult,
  TimelinePerson,
  TimelinePersonGraph,
  TimelinePolity,
  TimelineYearCrossSection,
} from '@/types/timeline'
import { formatHistoricalYear } from '@/utils/historicalDate'

const props = withDefaults(
  defineProps<{
    compact?: boolean
    activeTab?: TimelineToolTab
    initialYear?: number | null
  }>(),
  {
    compact: false,
    activeTab: 'era',
    initialYear: null,
  },
)

const emit = defineEmits<{
  navigate: []
  'update:activeTab': [tab: TimelineToolTab]
}>()

const currentTab = computed({
  get: () => props.activeTab,
  set: (v: TimelineToolTab) => emit('update:activeTab', v),
})

const eraQuery = ref('鲁僖公二十八年')
const eraLoading = ref(false)
const eraError = ref('')
const eraResults = ref<TimelineEraConvertResult[]>([])

const crossYearText = ref(props.initialYear ? String(props.initialYear) : '-632')
const crossLoading = ref(false)
const crossSection = ref<TimelineYearCrossSection | null>(null)

const persons = ref<TimelinePerson[]>([])
const polities = ref<TimelinePolity[]>([])
const centerPersonId = ref('')
const graphLoading = ref(false)
const graphViewMode = ref<'canvas' | 'list'>(props.compact ? 'list' : 'canvas')
const graph = ref<TimelinePersonGraph | null>(null)

const personSelectOptions = computed(() => [
  { label: '默认精选网络', value: '' },
  ...persons.value.map((p) => ({ label: p.name, value: p.id })),
])

watch(
  () => props.initialYear,
  (val) => {
    if (val && val !== 0) {
      crossYearText.value = String(val)
      void loadCrossSection()
    }
  },
)

function nodeName(id: string) {
  return graph.value?.nodes.find((n) => n.id === id)?.name || '历史人物'
}

async function runEraConvert() {
  if (!eraQuery.value.trim()) return
  eraLoading.value = true
  eraError.value = ''
  try {
    eraResults.value = (await timelineWikiApi.convertEra(eraQuery.value.trim())) || []
  } catch (err) {
    eraError.value = err instanceof Error ? err.message : '换算失败，请检查输入格式。'
    eraResults.value = []
  } finally {
    eraLoading.value = false
  }
}

function quickEra(q: string) {
  eraQuery.value = q
  void runEraConvert()
}

async function loadCrossSection() {
  const y = Number(crossYearText.value)
  if (!Number.isFinite(y) || y === 0) return
  crossLoading.value = true
  try {
    crossSection.value = await timelineWikiApi.getYearCrossSection(y)
  } finally {
    crossLoading.value = false
  }
}

async function loadPersonGraph() {
  graphLoading.value = true
  try {
    graph.value = await timelineWikiApi.getPersonGraph(centerPersonId.value || undefined)
  } catch {
    graph.value = null
  } finally {
    graphLoading.value = false
  }
}

function onSelectCenterPerson(val: string | number) {
  centerPersonId.value = String(val || '')
  void loadPersonGraph()
}

function onFocusPersonNode(personId: string) {
  centerPersonId.value = personId === centerPersonId.value ? '' : personId
  void loadPersonGraph()
}

onMounted(async () => {
  await Promise.all([
    runEraConvert(),
    loadCrossSection(),
    loadPersonGraph(),
    timelineWikiApi.listPersons({ limit: 80 }).then((r) => (persons.value = r.data || [])).catch(() => {}),
    timelineWikiApi.listPolities({ limit: 80 }).then((r) => (polities.value = r.data || [])).catch(() => {}),
  ])
})
</script>

<style scoped>
.tl-tools-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-seg {
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  width: 100%;
}

.tl-seg__btn {
  flex: 1;
  border: none;
  border-right: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
  color: var(--a-color-muted);
  padding: 0.45rem 0.6rem;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
}

.tl-seg__btn:last-child {
  border-right: none;
}

.tl-seg__btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.tl-tools-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.tl-tools-grid--single {
  grid-template-columns: 1fr;
}

.tl-tool-card {
  padding: 1.05rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-tool-card__title { margin: 0; font-size: 0.96rem; font-weight: 600; }
.tl-tool-card__desc { margin: 0; font-size: 0.8rem; color: var(--a-color-muted); line-height: 1.5; }
.tl-tool-row { display: flex; gap: 0.5rem; align-items: center; }
.tl-tool-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; flex-wrap: wrap; }
.tl-tool-controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-person-select-wrap { min-width: 11rem; }
.tl-view-seg { display: inline-flex; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); overflow: hidden; }
.tl-view-seg__btn { border: none; background: var(--a-color-bg); color: var(--a-color-muted); padding: 0.4rem 0.7rem; font-size: 0.76rem; font-weight: 500; cursor: pointer; }
.tl-view-seg__btn.is-active { background: var(--a-color-fg); color: var(--a-color-bg); }
.tl-quick-tags, .tl-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.tl-chip { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.25rem 0.6rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: var(--a-color-bg); color: var(--a-color-fg); font-size: 0.78rem; text-decoration: none; cursor: pointer; }
.tl-chip:hover { border-color: var(--a-color-fg); }
.tl-result-list { display: flex; flex-direction: column; gap: 0.45rem; }
.tl-result-item { padding: 0.6rem 0.75rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.82rem; }
.tl-result-item--link { color: var(--a-color-fg); text-decoration: none; }
.tl-result-item--link:hover { border-color: var(--a-color-fg); }
.tl-result-item__head, .tl-cross-head { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-badge { font-size: 0.72rem; padding: 1px 6px; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); }
.tl-subsec { display: flex; flex-direction: column; gap: 0.4rem; margin-top: 0.45rem; }
.tl-subsec__title { font-size: 0.78rem; font-weight: 600; color: var(--a-color-fg); }
.tl-graph-grid { display: grid; grid-template-columns: 1fr 1.2fr; gap: 1rem; }
.tl-graph-col { display: flex; flex-direction: column; gap: 0.5rem; }
.tl-muted { color: var(--a-color-muted); font-size: 0.76rem; }
.tl-error { margin: 0; color: var(--a-color-danger); font-size: 0.8rem; }

@media (max-width: 900px) {
  .tl-tools-grid, .tl-graph-grid { grid-template-columns: 1fr; }
}
</style>
