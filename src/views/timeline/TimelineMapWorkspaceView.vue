<template>
  <div class="tl-map-workspace">
    <!-- Top floating HUD -->
    <header class="tl-map-hud-top">
      <div class="tl-map-hud-top__left">
        <RouterLink to="/timeline" class="tl-map-hud__back">← 专题编年</RouterLink>
        <div class="tl-map-hud__year-badge">
          <span class="tl-map-hud__year-main">{{ snapshot?.year_label || formatHistoricalYear(year) }}</span>
          <span v-if="snapshot?.ganzhi" class="tl-map-hud__year-sub">{{ snapshot.ganzhi }}年</span>
        </div>
        <span v-if="snapshot?.regnal_notes?.length" class="tl-map-hud__regnal">
          {{ snapshot.regnal_notes.slice(0, 2).join(' · ') }}
        </span>
      </div>

      <div class="tl-map-hud-top__controls">
        <div class="tl-seg" role="group" aria-label="地图投影切换">
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': projectionMode === 'mercator' }"
            data-testid="map-proj-mercator"
            @click="projectionMode = 'mercator'"
          >
            平面地图
          </button>
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': projectionMode === 'globe' }"
            data-testid="map-proj-globe"
            @click="projectionMode = 'globe'"
          >
            三维地球
          </button>
        </div>

        <div class="tl-seg" role="group" aria-label="古今地名显示">
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': placeLabelMode === 'ancient' }"
            @click="placeLabelMode = 'ancient'"
          >
            古地名
          </button>
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': placeLabelMode === 'dual' }"
            @click="placeLabelMode = 'dual'"
          >
            古今对照
          </button>
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': placeLabelMode === 'modern' }"
            @click="placeLabelMode = 'modern'"
          >
            今地名
          </button>
        </div>

        <PButton size="sm" variant="secondary" @click="showLayerPanel = !showLayerPanel">
          图层与分析
        </PButton>
      </div>
    </header>

    <!-- Main Full-bleed Map -->
    <div class="tl-map-stage">
      <TimelineMapCanvas
        v-model:projection-mode="projectionMode"
        :place-label-mode="placeLabelMode"
        :interaction-mode="interactionMode"
        :show-relief="layerToggles.relief"
        :show-territories="layerToggles.territories"
        :show-waterways="layerToggles.waterways"
        :show-places="layerToggles.places"
        :show-events="layerToggles.events"
        :show-heatmap="showHeatmap"
        :territories="snapshot?.territories || []"
        :waterways="snapshot?.waterways || []"
        :places="snapshot?.places || []"
        :events="snapshot?.events || []"
        :trajectories="snapshot?.trajectories || []"
        :heatmap-points="heatmapData?.points || []"
        :selected-territory-id="selectedTerritory?.id || null"
        :editing-feature="selectedTerritory"
        :before-geo-json="diffPreview.before"
        :after-geo-json="diffPreview.after"
        @map-click="onEmptyMapClick"
        @select-territory="onSelectTerritory"
        @select-event="onSelectEvent"
        @select-place="onSelectPlace"
        @region-drawn="onRegionDrawn"
        @boundary-changed="onBoundaryDraftChanged"
      />

      <!-- Year Changes Floating Chip -->
      <div v-if="snapshot?.year_changes?.length" class="tl-map-changes-chip">
        <strong>当年变迁：</strong>
        <span>{{ snapshot.year_changes.slice(0, 2).join('；') }}</span>
      </div>

      <!-- Compact Layer & Spatial Analysis Dock -->
      <aside v-if="showLayerPanel" class="tl-map-dock">
        <div class="tl-map-dock__section">
          <div class="tl-map-dock__title">历史图层</div>
          <label class="tl-check"><input v-model="layerToggles.territories" type="checkbox" /> 诸侯疆域与三家分晋</label>
          <label class="tl-check"><input v-model="layerToggles.waterways" type="checkbox" /> 先秦古水系与禹河故道</label>
          <label class="tl-check"><input v-model="layerToggles.places" type="checkbox" /> 古今地名标点</label>
          <label class="tl-check"><input v-model="layerToggles.events" type="checkbox" /> 同期历史事件</label>
          <label class="tl-check"><input v-model="layerToggles.relief" type="checkbox" /> 自然地形底图</label>
        </div>

        <div class="tl-map-dock__section">
          <div class="tl-map-dock__title">空间叠加分析</div>
          <div class="tl-analysis-btns">
            <PButton size="sm" variant="secondary" @click="runHeatmapAnalysis">事件分布热力</PButton>
            <PButton
              size="sm"
              variant="secondary"
              :disabled="!selectedTerritory"
              @click="runPolityAnalysis"
            >
              疆域内事件与人物
            </PButton>
            <PButton size="sm" variant="secondary" @click="startRegionDraw">框选区域编年</PButton>
            <PButton size="sm" variant="secondary" @click="openEncountersDrawer">人物行迹交汇</PButton>
          </div>
          <div v-if="interactionMode === 'draw-region'" class="tl-dock-tip">
            请在地图上依次点击绘制封闭区域，双击完成自动统计。
            <button type="button" class="tl-text-btn" @click="interactionMode = 'browse'">取消绘制</button>
          </div>
        </div>

        <div class="tl-map-dock__section">
          <div class="tl-map-dock__title">叠加人物行迹</div>
          <div class="tl-person-chips">
            <button
              v-for="p in personOptions.slice(0, 8)"
              :key="p.id"
              type="button"
              class="tl-person-chip"
              :class="{ 'is-active': selectedPersonIds.includes(p.id) }"
              @click="togglePersonOverlay(p.id)"
            >
              {{ p.name }}
            </button>
          </div>
        </div>
      </aside>
    </div>

    <!-- Bottom Time Scrubber HUD (respects --a-content-bottom-offset) -->
    <footer class="tl-map-hud-bottom">
      <div class="tl-scrubber-controls">
        <PButton size="sm" variant="secondary" @click="stepYear(-10)">-10年</PButton>
        <PButton size="sm" variant="secondary" @click="stepYear(-1)">-1年</PButton>
        <PButton size="sm" @click="togglePlay">{{ isPlaying ? '暂停' : '演进播放' }}</PButton>
        <PButton size="sm" variant="secondary" @click="stepYear(1)">+1年</PButton>
        <PButton size="sm" variant="secondary" @click="stepYear(10)">+10年</PButton>
      </div>

      <input
        v-model.number="year"
        type="range"
        min="-770"
        max="-403"
        step="1"
        class="tl-scrubber-slider"
        aria-label="春秋年份轴"
        @change="loadSnapshot"
      />

      <div class="tl-scrubber-window">
        <div class="tl-seg" role="group" aria-label="事件时间窗">
          <button
            v-for="opt in windowYearOptions"
            :key="opt.value"
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': windowYears === opt.value }"
            @click="setWindowYears(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
        <PButton size="sm" variant="secondary" @click="jumpYear(-632)">前632 城濮</PButton>
        <PButton size="sm" variant="secondary" @click="jumpYear(-403)">前403 三家分晋</PButton>
      </div>
    </footer>

    <!-- Side Partial PSheet (42rem, allows map interaction) -->
    <PSheet
      :show="drawerOpen"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      allow-background-interaction
      :title="drawerTitle"
      @close="closeDrawer"
    >
      <div class="tl-map-drawer">
        <!-- Mode: Point Place Trace ("点地溯源") -->
        <template v-if="drawerMode === 'trace'">
          <div v-if="drawerLoading" class="tl-drawer-state">正在溯源该地历史沿革…</div>
          <template v-else-if="traceResult">
            <div class="tl-drawer-meta">
              坐标：{{ traceResult.latitude.toFixed(3) }}°N, {{ traceResult.longitude.toFixed(3) }}°E
            </div>
            <section class="tl-drawer-sec">
              <h3>历代归属沿革</h3>
              <PEmpty v-if="!traceResult.polity_history.length" title="该坐标暂未落入已录入政权版图" description="可点击任意诸侯疆域进行边界核校补充。" />
              <div v-else class="tl-drawer-list">
                <div v-for="item in traceResult.polity_history" :key="item.feature_id" class="tl-drawer-card">
                  <div class="tl-drawer-card__head">
                    <span class="tl-swatch" :style="{ background: item.color_hex }" />
                    <strong>{{ item.name }}</strong>
                    <span class="tl-muted">{{ formatHistoricalYear(item.valid_from_year) }} — {{ formatHistoricalYear(item.valid_to_year) }}</span>
                  </div>
                  <p v-if="item.change_note" class="tl-drawer-card__desc">{{ item.change_note }}</p>
                </div>
              </div>
            </section>
            <section v-if="traceResult.nearby_places.length" class="tl-drawer-sec">
              <h3>周边古今地名</h3>
              <div class="tl-drawer-list">
                <div v-for="pl in traceResult.nearby_places" :key="pl.id" class="tl-drawer-card">
                  <strong>{{ pl.canonical_name }}</strong> · 今{{ pl.modern_name }}
                  <span v-if="pl.modern_admin_path" class="tl-muted">（{{ pl.modern_admin_path }}）</span>
                </div>
              </div>
            </section>
            <section v-if="traceResult.nearby_events.length" class="tl-drawer-sec">
              <h3>附近历史事件</h3>
              <div class="tl-drawer-list">
                <div v-for="ev in traceResult.nearby_events" :key="ev.id" class="tl-drawer-card">
                  <strong>{{ ev.title }}</strong>
                  <span class="tl-muted">{{ ev.date_display || formatHistoricalYear(ev.start_year || 0) }}</span>
                </div>
              </div>
            </section>
            <section v-if="traceResult.passing_persons.length" class="tl-drawer-sec">
              <h3>曾行经此地的历史人物</h3>
              <div class="tl-drawer-list">
                <RouterLink
                  v-for="ps in traceResult.passing_persons"
                  :key="`${ps.person_id}-${ps.year}`"
                  :to="`/timeline/person/${ps.person_id}`"
                  class="tl-drawer-card tl-drawer-card--link"
                >
                  <strong>{{ ps.name }}</strong> · {{ ps.place_name }}（{{ ps.date_label }}）
                </RouterLink>
              </div>
            </section>
          </template>
        </template>

        <!-- Mode: Territory Inspector & Boundary Editor -->
        <template v-else-if="drawerMode === 'territory' && selectedTerritory">
          <div class="tl-drawer-meta">
            <span>有效时段：{{ formatHistoricalYear(selectedTerritory.valid_from_year) }} — {{ formatHistoricalYear(selectedTerritory.valid_to_year) }}</span>
            <span v-if="selectedTerritory.modern_name"> · 今{{ selectedTerritory.modern_name }}</span>
          </div>
          <p v-if="selectedTerritory.change_note" class="tl-drawer-desc">{{ selectedTerritory.change_note }}</p>

          <div class="tl-drawer-actions">
            <PButton size="sm" variant="secondary" @click="runPolityAnalysis">疆域内事件与人物</PButton>
            <PButton
              v-if="authStore.isAuthenticated && interactionMode !== 'edit-boundary'"
              size="sm"
              data-testid="map-edit-boundary-btn"
              @click="startBoundaryEdit"
            >
              修订疆域边界
            </PButton>
            <PButton size="sm" variant="secondary" @click="openTerritoryHistory">查看修订历史</PButton>
          </div>

          <div v-if="interactionMode === 'edit-boundary'" class="tl-boundary-form">
            <div class="tl-boundary-form__tip">
              在左侧平面地图中拖动多边形节点以调整疆界，完成后填写生效时段、史料出处与修改原因即可保存。
            </div>
            <div class="tl-field">
              <label class="tl-field__label">生效方式</label>
              <PSelect
                :model-value="boundaryForm.effective_mode"
                :options="boundaryEffectiveOptions"
                @update:model-value="(val) => (boundaryForm.effective_mode = String(val) as 'current' | 'split_from_year' | 'custom')"
              />
            </div>
            <div v-if="boundaryForm.effective_mode === 'custom'" class="tl-field-row">
              <PInput v-model="boundaryForm.valid_from_year" type="number" placeholder="起始年（前为负）" />
              <PInput v-model="boundaryForm.valid_to_year" type="number" placeholder="结束年（前为负）" />
            </div>
            <div class="tl-field">
              <label class="tl-field__label">变迁摘要（展示于地图顶部）</label>
              <PInput v-model="boundaryForm.change_note" placeholder="如：晋国迁都新田并拓晋北" />
            </div>
            <TimelineSourcesEditor v-model="boundaryForm.sources" required />
            <div class="tl-field">
              <label class="tl-field__label">修改原因 *</label>
              <PInput v-model="boundaryForm.change_summary" placeholder="请说明边界调整依据" />
            </div>
            <p v-if="boundaryError" class="tl-error">{{ boundaryError }}</p>
            <div class="tl-drawer-actions">
              <PButton variant="secondary" size="sm" @click="cancelBoundaryEdit">取消修订</PButton>
              <PButton size="sm" :disabled="boundarySaving" @click="saveBoundaryEdit">
                {{ boundarySaving ? '保存中…' : '保存疆域修订' }}
              </PButton>
            </div>
          </div>

          <div v-if="polityAnalysis" class="tl-drawer-sec">
            <h3>疆域内统计（{{ polityAnalysis.events_count }} 事件 · {{ polityAnalysis.places_count }} 城邑 · {{ polityAnalysis.persons_count }} 人物）</h3>
            <div class="tl-drawer-list">
              <div v-for="ev in polityAnalysis.events.slice(0, 12)" :key="ev.id" class="tl-drawer-card">
                <strong>{{ ev.title }}</strong>
                <span class="tl-muted">{{ ev.date_display }}</span>
              </div>
            </div>
          </div>
        </template>

        <!-- Mode: Heatmap Analysis -->
        <template v-else-if="drawerMode === 'heatmap'">
          <div v-if="drawerLoading" class="tl-drawer-state">正在统计事件分布热力…</div>
          <template v-else-if="heatmapData">
            <div class="tl-drawer-meta">
              统计范围：{{ formatHistoricalYear(heatmapData.range_start) }} — {{ formatHistoricalYear(heatmapData.range_end) }}，共 {{ heatmapData.total_events }} 条定位事件。
            </div>
            <div class="tl-drawer-list">
              <div v-for="cat in heatmapData.category_breakdown" :key="cat.category" class="tl-drawer-card">
                <div class="tl-drawer-card__head">
                  <span class="tl-swatch" :style="{ background: cat.color }" />
                  <strong>{{ cat.label }}</strong>
                  <span class="tl-muted">{{ cat.count }} 条</span>
                </div>
              </div>
            </div>
          </template>
        </template>

        <!-- Mode: Region Analysis -->
        <template v-else-if="drawerMode === 'region'">
          <div v-if="drawerLoading" class="tl-drawer-state">正在生成区域编年史…</div>
          <template v-else-if="regionAnalysis">
            <div class="tl-drawer-meta">
              框选区域内共检索到 {{ regionAnalysis.events_count }} 条事件、{{ regionAnalysis.places_count }} 处古今地名。
            </div>
            <div class="tl-drawer-list">
              <div v-for="ev in regionAnalysis.events" :key="ev.id" class="tl-drawer-card">
                <strong>{{ ev.title }}</strong>
                <span class="tl-muted">{{ ev.date_display }} · {{ ev.location }}</span>
              </div>
            </div>
          </template>
        </template>

        <!-- Mode: Encounters Analysis -->
        <template v-else-if="drawerMode === 'encounters'">
          <div class="tl-drawer-meta">选择两位及以上历史人物，探测他们在相近时间与地点内的行迹交汇。</div>
          <div class="tl-person-chips">
            <button
              v-for="p in personOptions"
              :key="p.id"
              type="button"
              class="tl-person-chip"
              :class="{ 'is-active': selectedPersonIds.includes(p.id) }"
              @click="togglePersonOverlay(p.id)"
            >
              {{ p.name }}
            </button>
          </div>
          <div class="tl-drawer-actions">
            <PButton size="sm" :disabled="selectedPersonIds.length < 2 || drawerLoading" @click="runEncountersAnalysis">
              {{ drawerLoading ? '测算中…' : '测算行迹交汇' }}
            </PButton>
          </div>
          <div v-if="encountersAnalysis" class="tl-drawer-sec">
            <PEmpty
              v-if="!encountersAnalysis.encounters.length"
              title="未发现时空交汇"
              description="当前所选人物在已录入轨迹点中暂无临近交汇记录。"
            />
            <div v-else class="tl-drawer-list">
              <div
                v-for="(hit, idx) in encountersAnalysis.encounters"
                :key="idx"
                class="tl-drawer-card"
              >
                <strong>{{ hit.person_a }} × {{ hit.person_b }}</strong>
                <div class="tl-muted">
                  {{ hit.place_a }}（{{ formatHistoricalYear(hit.year_a) }}）与 {{ hit.place_b }}（{{ formatHistoricalYear(hit.year_b) }}），相距约 {{ Math.round(hit.distance_km) }} 公里
                </div>
              </div>
            </div>
          </div>
        </template>

        <!-- Mode: Event Preview -->
        <template v-else-if="drawerMode === 'event' && selectedEvent">
          <div class="tl-drawer-meta">
            {{ selectedEvent.date_display || formatHistoricalYear(selectedEvent.start_year || 0) }} · {{ selectedEvent.location }}
          </div>
          <p class="tl-drawer-desc">{{ selectedEvent.description || selectedEvent.content }}</p>
          <RouterLink :to="`/timeline?event=${selectedEvent.id}`" class="tl-drawer-link">
            前往编年页查看完整词条 →
          </RouterLink>
        </template>
      </div>
    </PSheet>

    <TimelineEntityHistorySheet
      :show="showHistorySheet"
      target-kind="geo_feature"
      :target-id="selectedTerritory?.id || ''"
      :target-title="selectedTerritory?.name || ''"
      @close="showHistorySheet = false"
      @reverted="loadSnapshot"
      @preview-geo-diff="onPreviewGeoDiff"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PSheet from '@/components/ui/PSheet.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import TimelineMapCanvas, {
  type MapInteractionMode,
  type MapProjectionMode,
  type PlaceLabelMode,
} from '@/components/timeline/TimelineMapCanvas.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useAuthStore } from '@/stores/auth'
import type {
  TimelineAnalysisEncounters,
  TimelineAnalysisHeatmap,
  TimelineAnalysisPolity,
  TimelineAnalysisRegion,
  TimelineEvent,
  TimelineMapGeoFeature,
  TimelineMapPlaceItem,
  TimelineMapSnapshot,
  TimelinePerson,
  TimelinePlaceTraceResult,
  TimelineSourceItem,
} from '@/types/timeline'
import { formatHistoricalYear } from '@/utils/historicalDate'

const route = useRoute()
const authStore = useAuthStore()

const year = ref(-632)
const windowYears = ref(5)
const windowYearOptions = [
  { label: '仅当年', value: 0 },
  { label: '±5 年', value: 5 },
  { label: '±10 年', value: 10 },
  { label: '±30 年', value: 30 },
]
const boundaryEffectiveOptions = computed(() => [
  { label: '仅修正当前阶段轮廓', value: 'current' },
  { label: `从 ${formatHistoricalYear(year.value)} 起拆分新阶段`, value: 'split_from_year' },
  { label: '自定义起止年份', value: 'custom' },
])

function setWindowYears(val: number) {
  windowYears.value = val
  void loadSnapshot()
}
const projectionMode = ref<MapProjectionMode>('mercator')
const placeLabelMode = ref<PlaceLabelMode>('dual')
const interactionMode = ref<MapInteractionMode>('browse')
const showLayerPanel = ref(false)
const showHeatmap = ref(false)
const isPlaying = ref(false)
let playTimer: number | null = null

const layerToggles = ref({
  territories: true,
  waterways: true,
  places: true,
  events: true,
  relief: false,
})

const snapshot = ref<TimelineMapSnapshot | null>(null)
const personOptions = ref<TimelinePerson[]>([])
const selectedPersonIds = ref<string[]>([])

const drawerOpen = ref(false)
const drawerMode = ref<'trace' | 'territory' | 'heatmap' | 'region' | 'encounters' | 'event'>('trace')
const drawerLoading = ref(false)

const traceResult = ref<TimelinePlaceTraceResult | null>(null)
const selectedTerritory = ref<TimelineMapGeoFeature | null>(null)
const selectedEvent = ref<TimelineEvent | null>(null)
const polityAnalysis = ref<TimelineAnalysisPolity | null>(null)
const heatmapData = ref<TimelineAnalysisHeatmap | null>(null)
const regionAnalysis = ref<TimelineAnalysisRegion | null>(null)
const encountersAnalysis = ref<TimelineAnalysisEncounters | null>(null)
const diffPreview = ref({ before: '', after: '' })
const showHistorySheet = ref(false)

const boundaryDraftGeo = ref('')
const boundarySaving = ref(false)
const boundaryError = ref('')
const boundaryForm = ref({
  effective_mode: 'current' as 'current' | 'split_from_year' | 'custom',
  valid_from_year: '',
  valid_to_year: '',
  change_note: '',
  change_summary: '',
  sources: [{ title: '', source_type: 'atlas', volume: '', quote: '', url: '' }] as TimelineSourceItem[],
})

const drawerTitle = computed(() => {
  switch (drawerMode.value) {
    case 'trace':
      return '点地溯源'
    case 'territory':
      return selectedTerritory.value?.name || '疆域详情'
    case 'heatmap':
      return '事件分布热力'
    case 'region':
      return '框选区域编年'
    case 'encounters':
      return '人物行迹交汇'
    case 'event':
      return selectedEvent.value?.title || '事件详情'
    default:
      return '时空详情'
  }
})

async function loadSnapshot() {
  try {
    snapshot.value = await timelineWikiApi.getMapSnapshot({
      year: year.value,
      window: windowYears.value,
      person_ids: selectedPersonIds.value,
    })
  } catch {
    // keep previous snapshot on transient failure
  }
}

function stepYear(delta: number) {
  let next = year.value + delta
  if (next === 0) next = delta > 0 ? 1 : -1
  if (next < -770) next = -770
  if (next > -403) next = -403
  year.value = next
  void loadSnapshot()
}

function jumpYear(target: number) {
  year.value = target
  void loadSnapshot()
}

function togglePlay() {
  if (isPlaying.value) {
    isPlaying.value = false
    if (playTimer) window.clearInterval(playTimer)
    playTimer = null
    return
  }
  isPlaying.value = true
  playTimer = window.setInterval(() => {
    if (year.value >= -403) {
      togglePlay()
      return
    }
    stepYear(5)
  }, 1500)
}

function togglePersonOverlay(id: string) {
  if (selectedPersonIds.value.includes(id)) {
    selectedPersonIds.value = selectedPersonIds.value.filter((item) => item !== id)
  } else {
    selectedPersonIds.value = [...selectedPersonIds.value, id]
  }
  void loadSnapshot()
}

async function onEmptyMapClick(coord: { lat: number; lng: number }) {
  drawerMode.value = 'trace'
  drawerOpen.value = true
  drawerLoading.value = true
  traceResult.value = null
  try {
    traceResult.value = await timelineWikiApi.tracePlace(coord.lat, coord.lng, year.value)
  } catch {
    traceResult.value = null
  } finally {
    drawerLoading.value = false
  }
}

function onSelectTerritory(feat: TimelineMapGeoFeature) {
  selectedTerritory.value = feat
  polityAnalysis.value = null
  drawerMode.value = 'territory'
  drawerOpen.value = true
}

function onSelectEvent(ev: TimelineEvent) {
  selectedEvent.value = ev
  drawerMode.value = 'event'
  drawerOpen.value = true
}

function onSelectPlace(pl: TimelineMapPlaceItem) {
  void onEmptyMapClick({ lat: pl.latitude, lng: pl.longitude })
}

async function runHeatmapAnalysis() {
  showHeatmap.value = true
  drawerMode.value = 'heatmap'
  drawerOpen.value = true
  drawerLoading.value = true
  try {
    heatmapData.value = await timelineWikiApi.analyzeHeatmap(year.value, Math.max(windowYears.value, 30))
  } finally {
    drawerLoading.value = false
  }
}

async function runPolityAnalysis() {
  if (!selectedTerritory.value) return
  drawerMode.value = 'territory'
  drawerOpen.value = true
  drawerLoading.value = true
  try {
    polityAnalysis.value = await timelineWikiApi.analyzePolity(
      selectedTerritory.value.id,
      year.value,
      Math.max(windowYears.value, 15),
    )
  } finally {
    drawerLoading.value = false
  }
}

function startRegionDraw() {
  interactionMode.value = 'draw-region'
  showLayerPanel.value = false
}

async function onRegionDrawn(geojson: string) {
  interactionMode.value = 'browse'
  drawerMode.value = 'region'
  drawerOpen.value = true
  drawerLoading.value = true
  try {
    regionAnalysis.value = await timelineWikiApi.analyzeRegion({
      geojson,
      year_start: -770,
      year_end: -403,
    })
  } finally {
    drawerLoading.value = false
  }
}

function openEncountersDrawer() {
  drawerMode.value = 'encounters'
  drawerOpen.value = true
}

async function runEncountersAnalysis() {
  if (selectedPersonIds.value.length < 2) return
  drawerLoading.value = true
  try {
    encountersAnalysis.value = await timelineWikiApi.analyzeEncounters({
      person_ids: selectedPersonIds.value,
      radius_km: 120,
      year_tolerance: 30,
    })
  } finally {
    drawerLoading.value = false
  }
}

function startBoundaryEdit() {
  if (!selectedTerritory.value) return
  boundaryError.value = ''
  boundaryDraftGeo.value = JSON.stringify(selectedTerritory.value.geometry)
  boundaryForm.value = {
    effective_mode: 'current',
    valid_from_year: String(selectedTerritory.value.valid_from_year),
    valid_to_year: String(selectedTerritory.value.valid_to_year),
    change_note: selectedTerritory.value.change_note || '',
    change_summary: '',
    sources:
      selectedTerritory.value.sources?.length
        ? selectedTerritory.value.sources.map((s) => ({ ...s }))
        : [{ title: '', source_type: 'atlas', volume: '', quote: '', url: '' }],
  }
  interactionMode.value = 'edit-boundary'
}

function onBoundaryDraftChanged(geojson: string) {
  boundaryDraftGeo.value = geojson
  if (selectedTerritory.value) {
    diffPreview.value = {
      before: JSON.stringify(selectedTerritory.value.geometry),
      after: geojson,
    }
  }
}

function cancelBoundaryEdit() {
  interactionMode.value = 'browse'
  diffPreview.value = { before: '', after: '' }
}

async function saveBoundaryEdit() {
  if (!selectedTerritory.value) return
  boundaryError.value = ''
  const validSources = boundaryForm.value.sources.filter((s) => s.title.trim() !== '')
  if (!validSources.length) {
    boundaryError.value = '请至少填写一条史料或地图集出处。'
    return
  }
  if (!boundaryForm.value.change_summary.trim()) {
    boundaryError.value = '请填写边界修改原因。'
    return
  }
  boundarySaving.value = true
  try {
    await timelineWikiApi.updateGeoFeature(selectedTerritory.value.id, {
      geojson: boundaryDraftGeo.value,
      effective_mode: boundaryForm.value.effective_mode,
      split_year: boundaryForm.value.effective_mode === 'split_from_year' ? year.value : null,
      valid_from_year:
        boundaryForm.value.effective_mode === 'custom' ? Number(boundaryForm.value.valid_from_year) : null,
      valid_to_year:
        boundaryForm.value.effective_mode === 'custom' ? Number(boundaryForm.value.valid_to_year) : null,
      change_note: boundaryForm.value.change_note.trim(),
      change_summary: boundaryForm.value.change_summary.trim(),
      sources: validSources,
    })
    interactionMode.value = 'browse'
    diffPreview.value = { before: '', after: '' }
    await loadSnapshot()
  } catch (err) {
    boundaryError.value = err instanceof Error ? err.message : '保存边界失败，请检查轮廓是否自相交。'
  } finally {
    boundarySaving.value = false
  }
}

function openTerritoryHistory() {
  if (!selectedTerritory.value) return
  showHistorySheet.value = true
}

function onPreviewGeoDiff(payload: { before: string; after: string }) {
  diffPreview.value = payload
  showHistorySheet.value = false
}

function closeDrawer() {
  drawerOpen.value = false
  if (interactionMode.value === 'edit-boundary') cancelBoundaryEdit()
}

onMounted(async () => {
  const qYear = Number(route.query.year)
  if (Number.isFinite(qYear) && qYear !== 0) year.value = qYear
  if (typeof route.query.person_ids === 'string' && route.query.person_ids.trim()) {
    selectedPersonIds.value = route.query.person_ids.split(',').map((s) => s.trim()).filter(Boolean)
  }
  await Promise.all([
    loadSnapshot(),
    timelineWikiApi
      .listPersons({ limit: 30 })
      .then((res) => {
        personOptions.value = res.data || []
      })
      .catch(() => {}),
  ])
})

onBeforeUnmount(() => {
  if (playTimer) window.clearInterval(playTimer)
})
</script>

<style scoped>
.tl-map-workspace {
  position: relative;
  height: calc(100vh - var(--a-topbar-height, 3.5rem));
  display: flex;
  flex-direction: column;
  background: #f5f1e6;
  overflow: hidden;
}

.tl-map-hud-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.65rem 1rem;
  background: #ffffff;
  border-bottom: 1px solid var(--a-color-border-soft);
  z-index: 4;
}

.tl-map-hud-top__left,
.tl-map-hud-top__controls {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.tl-map-hud__back {
  font-size: 0.8rem;
  color: var(--a-color-muted);
  text-decoration: none;
}

.tl-map-hud__back:hover {
  color: var(--a-color-fg);
}

.tl-map-hud__year-badge {
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
  padding: 0.25rem 0.65rem;
  border: 1px solid var(--a-color-fg);
  border-radius: var(--a-radius-control);
  background: #faf8f2;
}

.tl-map-hud__year-main {
  font-size: 0.92rem;
  font-weight: 600;
}

.tl-map-hud__year-sub,
.tl-map-hud__regnal {
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tl-seg {
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: #ffffff;
}

.tl-seg__btn {
  border: none;
  background: transparent;
  color: var(--a-color-muted);
  padding: 0.38rem 0.65rem;
  font-size: 0.76rem;
  font-weight: 500;
  cursor: pointer;
}

.tl-seg__btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.tl-map-stage {
  position: relative;
  flex: 1;
  min-height: 0;
}

.tl-map-changes-chip {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  z-index: 4;
  max-width: min(30rem, calc(100% - 1.5rem));
  padding: 0.45rem 0.75rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  font-size: 0.78rem;
  color: var(--a-color-fg);
}

.tl-map-dock {
  position: absolute;
  top: 0.75rem;
  right: 3.25rem;
  z-index: 5;
  width: min(19rem, calc(100% - 1.5rem));
  max-height: calc(100% - 1.5rem);
  overflow-y: auto;
  padding: 0.85rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tl-map-dock__section {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.tl-map-dock__title {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--a-color-fg);
}

.tl-check {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.8rem;
  cursor: pointer;
}

.tl-analysis-btns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4rem;
}

.tl-dock-tip {
  font-size: 0.75rem;
  color: var(--a-color-muted);
}

.tl-text-btn {
  border: none;
  background: transparent;
  color: var(--a-color-danger);
  cursor: pointer;
  margin-left: 0.35rem;
}

.tl-person-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.tl-person-chip {
  padding: 0.25rem 0.55rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #ffffff;
  color: var(--a-color-fg);
  font-size: 0.75rem;
  cursor: pointer;
}

.tl-person-chip.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
  border-color: var(--a-color-fg);
}

.tl-map-hud-bottom {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.65rem 1rem calc(0.65rem + var(--a-content-bottom-offset, 0px));
  background: #ffffff;
  border-top: 1px solid var(--a-color-border-soft);
  z-index: 4;
}

.tl-scrubber-controls,
.tl-scrubber-window {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.tl-scrubber-slider {
  flex: 1 1 14rem;
  accent-color: var(--a-color-fg);
}

.tl-window-select,
.tl-select {
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #ffffff;
  font-size: 0.8rem;
}

.tl-map-drawer {
  padding: 1rem 1.25rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-drawer-state {
  padding: 2rem 0;
  text-align: center;
  color: var(--a-color-muted);
  font-size: 0.84rem;
}

.tl-drawer-meta {
  font-size: 0.8rem;
  color: var(--a-color-muted);
}

.tl-drawer-desc {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.65;
}

.tl-drawer-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.tl-drawer-sec {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tl-drawer-sec h3 {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
}

.tl-drawer-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.tl-drawer-card {
  padding: 0.65rem 0.8rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #ffffff;
  font-size: 0.82rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.tl-drawer-card--link {
  color: var(--a-color-fg);
  text-decoration: none;
}

.tl-drawer-card--link:hover {
  border-color: var(--a-color-fg);
}

.tl-drawer-card__head {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.tl-drawer-card__desc {
  margin: 0;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tl-drawer-link {
  color: var(--a-color-fg);
  font-size: 0.84rem;
  font-weight: 500;
  text-decoration: underline;
}

.tl-swatch {
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 2px;
  display: inline-block;
}

.tl-boundary-form {
  padding: 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: #faf9f6;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-boundary-form__tip {
  font-size: 0.78rem;
  color: var(--a-color-muted);
  line-height: 1.5;
}

.tl-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.tl-field__label {
  font-size: 0.78rem;
  font-weight: 500;
}

.tl-field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.tl-muted {
  color: var(--a-color-muted);
  font-size: 0.76rem;
}

.tl-error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: 0.78rem;
}
</style>
