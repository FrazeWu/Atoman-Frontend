<template>
  <div class="tl-annotate-pane" data-testid="globe-annotate-pane">
    <!-- Coordinate & Reverse-Geocode Confirmation Card -->
    <section class="tl-coord-card">
      <div class="tl-coord-card__head">
        <div>
          <div class="tl-coord-card__main">{{ formatLatLngCN(coordinate.lat, coordinate.lng, 5) }}</div>
          <div class="tl-coord-card__sub">{{ formatLatLngDMS(coordinate.lat, coordinate.lng) }}</div>
        </div>
        <PButton size="sm" variant="secondary" @click="applyManualCoordAndFly">
          飞跃居中
        </PButton>
      </div>

      <div class="tl-coord-card__inputs">
        <PInput
          v-model="latText"
          type="number"
          label="纬度（-90 ~ 90）"
          placeholder="34.6836"
          @blur="applyManualCoordOnly"
          @keydown.enter.prevent="applyManualCoordAndFly"
        />
        <PInput
          v-model="lngText"
          type="number"
          label="经度（-180 ~ 180）"
          placeholder="112.4536"
          @blur="applyManualCoordOnly"
          @keydown.enter.prevent="applyManualCoordAndFly"
        />
      </div>

      <div v-if="reverseLoading" class="tl-coord-card__ref">正在识别该坐标所在现代行政区与邻近古地名…</div>
      <div v-else-if="reverseInfo" class="tl-coord-card__ref-list">
        <div v-if="reverseInfo.admin_path || reverseInfo.modern_name" class="tl-coord-card__ref">
          <span>现代位置参照：</span>
          <strong>{{ reverseInfo.admin_path || reverseInfo.modern_name }}</strong>
        </div>
        <div v-if="reverseInfo.nearest_place" class="tl-coord-card__ref tl-coord-card__ref--row">
          <span>
            邻近古地名：<strong>{{ reverseInfo.nearest_place.canonical_name }}</strong>
            （今{{ reverseInfo.nearest_place.modern_name }}，距此 {{ reverseInfo.nearest_place.distance_km }} 公里）
          </span>
          <button type="button" class="tl-inline-btn" @click="bindNearestAncientPlace">
            关联此地名
          </button>
        </div>
      </div>

      <p class="tl-coord-card__tip">
        可直接拖动地球上的落针微调位置，或在上方输入精确经纬度数值。
      </p>
    </section>

    <!-- Annotation Kind Tabs -->
    <div class="tl-kind-tabs" role="tablist" aria-label="选择时间与地点标注类型">
      <button
        type="button"
        role="tab"
        class="tl-kind-tabs__btn"
        :class="{ 'is-active': activeTab === 'event' }"
        :aria-selected="activeTab === 'event'"
        data-testid="annotate-tab-event"
        @click="activeTab = 'event'"
      >
        历史事件标注
      </button>
      <button
        type="button"
        role="tab"
        class="tl-kind-tabs__btn"
        :class="{ 'is-active': activeTab === 'trajectory' }"
        :aria-selected="activeTab === 'trajectory'"
        data-testid="annotate-tab-trajectory"
        @click="activeTab = 'trajectory'"
      >
        人物行迹节点
      </button>
      <button
        type="button"
        role="tab"
        class="tl-kind-tabs__btn"
        :class="{ 'is-active': activeTab === 'place' }"
        :aria-selected="activeTab === 'place'"
        data-testid="annotate-tab-place"
        @click="activeTab = 'place'"
      >
        古今地名坐标
      </button>
    </div>

    <div v-if="!isAuthenticated" class="tl-auth-notice">
      <span>当前未登录，可自由检索地点与预览球面坐标；登录后即可保存公开标注。</span>
      <RouterLink to="/login" class="tl-auth-notice__link">前往登录 →</RouterLink>
    </div>

    <!-- Tab 1: Historical Event Annotation -->
    <form v-if="activeTab === 'event'" class="tl-annotate-form" @submit.prevent="submitEvent">
      <PInput
        v-model="eventForm.title"
        label="事件标题 *"
        placeholder="如：周平王东迁洛邑、城濮之战"
        data-testid="annotate-event-title"
      />

      <PHistoricalDateInput
        v-model="eventForm.start_date"
        label="发生时间"
        required
        test-id="annotate-event-start-date"
      />

      <div class="tl-row-2">
        <div class="tl-field">
          <label class="tl-field__label">事件分类</label>
          <PSelect
            :model-value="eventForm.category"
            :options="categoryOptions"
            @update:model-value="(v) => (eventForm.category = String(v))"
          />
        </div>
        <PInput
          v-model="eventForm.location"
          label="地点名称 *"
          placeholder="如：洛邑（今河南洛阳）"
          data-testid="annotate-event-location"
        />
      </div>

      <PTextarea
        v-model="eventForm.description"
        :rows="3"
        label="事件纪要"
        placeholder="简述该时间与地点发生的历史过程、背景与影响"
      />

      <TimelineSourcesEditor v-model="eventForm.sources" required />

      <p v-if="formError" class="tl-form-error" role="alert">{{ formError }}</p>

      <div class="tl-form-actions">
        <PButton variant="secondary" type="button" @click="emit('cancel')">取消</PButton>
        <PButton
          type="submit"
          :disabled="!isAuthenticated || saving"
          data-testid="annotate-submit-btn"
        >
          {{ saving ? '保存中…' : '确认定标并保存事件' }}
        </PButton>
      </div>
    </form>

    <!-- Tab 2: Person Trajectory Node Annotation -->
    <form v-else-if="activeTab === 'trajectory'" class="tl-annotate-form" @submit.prevent="submitTrajectory">
      <div class="tl-field">
        <div class="tl-field__head">
          <label class="tl-field__label">关联历史人物 *</label>
          <button
            type="button"
            class="tl-inline-btn"
            @click="createNewPersonInline = !createNewPersonInline"
          >
            {{ createNewPersonInline ? '从已有人物中选择' : '新建人物并添加行迹' }}
          </button>
        </div>

        <template v-if="!createNewPersonInline">
          <PSelect
            :model-value="trajectoryForm.person_id"
            :options="personSelectOptions"
            placeholder="请选择历史人物"
            @update:model-value="(v) => (trajectoryForm.person_id = String(v))"
          />
        </template>
        <div v-else class="tl-inline-person-box">
          <PInput
            v-model="trajectoryForm.new_person_name"
            label="新人物姓名 *"
            placeholder="如：重耳、孔子、张骞"
          />
          <PInput
            v-model="trajectoryForm.new_person_bio"
            label="人物简介（选填）"
            placeholder="一句话简述身份与生平"
          />
        </div>
      </div>

      <PHistoricalDateInput
        v-model="trajectoryForm.start_historical"
        label="抵达或途经时间"
        required
        test-id="annotate-traj-start-date"
      />

      <PHistoricalDateInput
        v-model="trajectoryForm.end_historical"
        label="离开时间（选填）"
        test-id="annotate-traj-end-date"
      />

      <PInput
        v-model="trajectoryForm.place_name"
        label="节点地点名称 *"
        placeholder="如：卫国五鹿、齐国临淄"
        data-testid="annotate-traj-place"
      />

      <PTextarea
        v-model="trajectoryForm.note"
        :rows="3"
        label="行迹事由"
        placeholder="记录该人物在此时间、此地点的活动与经历，保存后将自动连成球面轨迹"
      />

      <TimelineSourcesEditor v-model="trajectoryForm.sources" required />

      <p v-if="formError" class="tl-form-error" role="alert">{{ formError }}</p>

      <div class="tl-form-actions">
        <PButton variant="secondary" type="button" @click="emit('cancel')">取消</PButton>
        <PButton
          type="submit"
          :disabled="!isAuthenticated || saving"
          data-testid="annotate-submit-btn"
        >
          {{ saving ? '保存中…' : '保存行迹并在地球连线' }}
        </PButton>
      </div>
    </form>

    <!-- Tab 3: Ancient & Modern Place Coordinate -->
    <form v-else class="tl-annotate-form" @submit.prevent="submitPlace">
      <div class="tl-row-2">
        <PInput
          v-model="placeForm.canonical_name"
          label="标准古地名 *"
          placeholder="如：虎牢、牧野、长安"
          data-testid="annotate-place-ancient"
        />
        <PInput
          v-model="placeForm.modern_name"
          label="现代对应地名 *"
          placeholder="如：荥阳市汜水镇"
          data-testid="annotate-place-modern"
        />
      </div>

      <div class="tl-row-2">
        <PInput
          v-model="placeForm.modern_admin_path"
          label="现代行政区划"
          placeholder="如：河南省 · 郑州市 · 荥阳市"
        />
        <div class="tl-field">
          <label class="tl-field__label">地理类型</label>
          <PSelect
            :model-value="placeForm.place_type"
            :options="placeTypeOptions"
            @update:model-value="(v) => (placeForm.place_type = String(v))"
          />
        </div>
      </div>

      <div class="tl-row-3">
        <PInput
          v-model="placeForm.era_label"
          label="沿用时期称谓（选填）"
          placeholder="如：东周、秦汉"
        />
        <PInput
          v-model="placeForm.valid_from_year"
          type="number"
          label="起始年（前为负）"
          placeholder="-770"
        />
        <PInput
          v-model="placeForm.valid_to_year"
          type="number"
          label="结束年（前为负）"
          placeholder="-221"
        />
      </div>

      <PTextarea
        v-model="placeForm.description"
        :rows="2"
        label="地理方位与沿革考证"
        placeholder="简述山形水势、城址遗存或古今治所变迁"
      />

      <TimelineSourcesEditor v-model="placeForm.sources" required />

      <p v-if="formError" class="tl-form-error" role="alert">{{ formError }}</p>

      <div class="tl-form-actions">
        <PButton variant="secondary" type="button" @click="emit('cancel')">取消</PButton>
        <PButton
          type="submit"
          :disabled="!isAuthenticated || saving"
          data-testid="annotate-submit-btn"
        >
          {{ saving ? '保存中…' : '保存古今地名坐标' }}
        </PButton>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PHistoricalDateInput from '@/components/timeline/PHistoricalDateInput.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import type {
  TimelineEvent,
  TimelineHistoricalDateInput,
  TimelinePerson,
  TimelinePlace,
  TimelineReverseGeocodeResult,
  TimelineSourceItem,
} from '@/types/timeline'
import { TIMELINE_CATEGORIES, historicalDateToLegacyISO } from '@/utils/historicalDate'
import { formatLatLngCN, formatLatLngDMS } from '@/utils/mapCoordinates'

export type GlobeAnnotateKind = 'event' | 'trajectory' | 'place'

const props = defineProps<{
  coordinate: { lat: number; lng: number }
  defaultYear: number
  isAuthenticated: boolean
  personOptions: TimelinePerson[]
  reverseInfo: TimelineReverseGeocodeResult | null
  reverseLoading: boolean
  initialPlaceHint?: {
    placeId?: string | null
    ancientName?: string
    modernName?: string
    adminPath?: string
  } | null
}>()

const emit = defineEmits<{
  'update-coordinate': [coord: { lat: number; lng: number; fly?: boolean }]
  'created-event': [payload: { event: TimelineEvent; year: number }]
  'created-trajectory': [payload: { person: TimelinePerson | null; personId: string; year: number }]
  'created-place': [payload: { place: TimelinePlace }]
  cancel: []
}>()

const activeTab = ref<GlobeAnnotateKind>('event')
const saving = ref(false)
const formError = ref('')
const createNewPersonInline = ref(false)

const latText = ref(String(props.coordinate.lat))
const lngText = ref(String(props.coordinate.lng))
const linkedPlaceId = ref<string | null>(props.initialPlaceHint?.placeId || null)

const categoryOptions = TIMELINE_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))
const placeTypeOptions = [
  { value: 'capital', label: '古都邑' },
  { value: 'settlement', label: '城邑聚落' },
  { value: 'pass', label: '关隘要冲' },
  { value: 'battlefield', label: '古战场' },
  { value: 'mountain', label: '名山地形' },
  { value: 'river', label: '河流津渡' },
]

const personSelectOptions = computed(() =>
  props.personOptions.map((p) => ({
    value: p.id,
    label: p.name,
  })),
)

function makeDefaultDate(yearVal: number): TimelineHistoricalDateInput {
  const safeYear = yearVal === 0 ? -632 : yearVal
  return {
    year: safeYear,
    month: null,
    day: null,
    precision: 'year',
  }
}

const eventForm = ref({
  title: '',
  start_date: makeDefaultDate(props.defaultYear) as TimelineHistoricalDateInput | null,
  category: 'military',
  location: '',
  description: '',
  sources: [{ title: '', source_type: 'classical', volume: '', quote: '', url: '' }] as TimelineSourceItem[],
})

const trajectoryForm = ref({
  person_id: props.personOptions[0]?.id || '',
  new_person_name: '',
  new_person_bio: '',
  start_historical: makeDefaultDate(props.defaultYear) as TimelineHistoricalDateInput | null,
  end_historical: null as TimelineHistoricalDateInput | null,
  place_name: '',
  note: '',
  sources: [{ title: '', source_type: 'classical', volume: '', quote: '', url: '' }] as TimelineSourceItem[],
})

const placeForm = ref({
  canonical_name: '',
  modern_name: '',
  modern_admin_path: '',
  place_type: 'settlement',
  era_label: '',
  valid_from_year: '',
  valid_to_year: '',
  description: '',
  sources: [{ title: '', source_type: 'atlas', volume: '', quote: '', url: '' }] as TimelineSourceItem[],
})

function syncSuggestedPlaceFields() {
  const hint = props.initialPlaceHint
  if (hint) {
    linkedPlaceId.value = hint.placeId || null
    const displayLoc =
      hint.ancientName && hint.modernName && hint.ancientName !== hint.modernName
        ? `${hint.ancientName}（今${hint.modernName}）`
        : hint.ancientName || hint.modernName || ''
    if (displayLoc) {
      eventForm.value.location = displayLoc
      trajectoryForm.value.place_name = displayLoc
    }
    if (hint.ancientName) placeForm.value.canonical_name = hint.ancientName
    if (hint.modernName) placeForm.value.modern_name = hint.modernName
    if (hint.adminPath) placeForm.value.modern_admin_path = hint.adminPath
  }
}

watch(
  () => props.coordinate,
  (coord) => {
    latText.value = String(coord.lat)
    lngText.value = String(coord.lng)
  },
  { deep: true },
)

watch(
  () => props.initialPlaceHint,
  () => syncSuggestedPlaceFields(),
  { immediate: true, deep: true },
)

watch(
  () => props.personOptions,
  (list) => {
    if (!trajectoryForm.value.person_id && list.length) {
      trajectoryForm.value.person_id = list[0].id
    }
    if (!list.length) {
      createNewPersonInline.value = true
    }
  },
  { immediate: true },
)

watch(
  () => props.reverseInfo,
  (rev) => {
    if (!rev) return
    const mod = rev.modern_name || ''
    const adm = rev.admin_path || ''
    if (!eventForm.value.location.trim() && mod) {
      eventForm.value.location = mod
    }
    if (!trajectoryForm.value.place_name.trim() && mod) {
      trajectoryForm.value.place_name = mod
    }
    if (!placeForm.value.modern_name.trim() && mod) {
      placeForm.value.modern_name = mod
    }
    if (!placeForm.value.modern_admin_path.trim() && adm) {
      placeForm.value.modern_admin_path = adm
    }
  },
  { immediate: true },
)

function bindNearestAncientPlace() {
  const near = props.reverseInfo?.nearest_place
  if (!near) return
  linkedPlaceId.value = near.id
  const combined =
    near.modern_name && near.modern_name !== near.canonical_name
      ? `${near.canonical_name}（今${near.modern_name}）`
      : near.canonical_name
  eventForm.value.location = combined
  trajectoryForm.value.place_name = combined
  if (!placeForm.value.canonical_name.trim()) {
    placeForm.value.canonical_name = near.canonical_name
  }
  if (!placeForm.value.modern_name.trim()) {
    placeForm.value.modern_name = near.modern_name
  }
}

function parseManualInputs(): { lat: number; lng: number } | null {
  const lat = Number(latText.value)
  const lng = Number(lngText.value)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    formError.value = '纬度须在 -90 到 90 之间，经度须在 -180 到 180 之间。'
    return null
  }
  formError.value = ''
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  }
}

function applyManualCoordOnly() {
  const parsed = parseManualInputs()
  if (!parsed) return
  if (parsed.lat !== props.coordinate.lat || parsed.lng !== props.coordinate.lng) {
    emit('update-coordinate', { ...parsed, fly: false })
  }
}

function applyManualCoordAndFly() {
  const parsed = parseManualInputs()
  if (!parsed) return
  emit('update-coordinate', { ...parsed, fly: true })
}

async function submitEvent() {
  formError.value = ''
  const coord = parseManualInputs()
  if (!coord) return
  if (!eventForm.value.title.trim()) {
    formError.value = '请填写事件标题。'
    return
  }
  if (!eventForm.value.start_date?.year) {
    formError.value = '请填写事件发生的历史时间。'
    return
  }
  if (!eventForm.value.location.trim()) {
    formError.value = '请填写地点名称。'
    return
  }
  const validSources = eventForm.value.sources.filter((s) => s.title.trim() !== '')
  if (!validSources.length) {
    formError.value = '请至少填写一条史料或研究出处。'
    return
  }

  saving.value = true
  try {
    const created = await timelineWikiApi.createEvent({
      title: eventForm.value.title.trim(),
      description: eventForm.value.description.trim(),
      content: eventForm.value.description.trim(),
      start_date: eventForm.value.start_date,
      event_date: historicalDateToLegacyISO(eventForm.value.start_date),
      location: eventForm.value.location.trim(),
      place_id: linkedPlaceId.value,
      latitude: coord.lat,
      longitude: coord.lng,
      category: eventForm.value.category,
      sources: validSources,
      is_public: true,
    })
    emit('created-event', { event: created, year: eventForm.value.start_date.year })
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存事件标注失败，请检查输入后重试。'
  } finally {
    saving.value = false
  }
}

async function submitTrajectory() {
  formError.value = ''
  const coord = parseManualInputs()
  if (!coord) return
  if (!trajectoryForm.value.start_historical?.year) {
    formError.value = '请填写抵达或途经该地点的历史时间。'
    return
  }
  if (!trajectoryForm.value.place_name.trim()) {
    formError.value = '请填写节点地点名称。'
    return
  }
  const validSources = trajectoryForm.value.sources.filter((s) => s.title.trim() !== '')
  if (!validSources.length) {
    formError.value = '请至少填写一条史料出处。'
    return
  }

  let targetPersonId = trajectoryForm.value.person_id
  let createdPerson: TimelinePerson | null = null

  if (createNewPersonInline.value) {
    if (!trajectoryForm.value.new_person_name.trim()) {
      formError.value = '请填写新人物姓名。'
      return
    }
  } else if (!targetPersonId) {
    formError.value = '请选择要添加行迹的历史人物，或点击右上角新建人物。'
    return
  }

  saving.value = true
  try {
    if (createNewPersonInline.value) {
      createdPerson = await timelineWikiApi.createPerson({
        name: trajectoryForm.value.new_person_name.trim(),
        bio: trajectoryForm.value.new_person_bio.trim(),
        sources: validSources,
        is_public: true,
      })
      targetPersonId = createdPerson.id
    }

    await timelineWikiApi.addPersonLocation(targetPersonId, {
      start_historical: trajectoryForm.value.start_historical,
      date: historicalDateToLegacyISO(trajectoryForm.value.start_historical),
      end_historical: trajectoryForm.value.end_historical,
      end_date: trajectoryForm.value.end_historical
        ? historicalDateToLegacyISO(trajectoryForm.value.end_historical)
        : undefined,
      place_name: trajectoryForm.value.place_name.trim(),
      place_id: linkedPlaceId.value,
      latitude: coord.lat,
      longitude: coord.lng,
      note: trajectoryForm.value.note.trim(),
      sources: validSources,
    })

    emit('created-trajectory', {
      person: createdPerson,
      personId: targetPersonId,
      year: trajectoryForm.value.start_historical.year,
    })
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存人物行迹节点失败，请稍后重试。'
  } finally {
    saving.value = false
  }
}

async function submitPlace() {
  formError.value = ''
  const coord = parseManualInputs()
  if (!coord) return
  if (!placeForm.value.canonical_name.trim()) {
    formError.value = '请填写标准古地名。'
    return
  }
  if (!placeForm.value.modern_name.trim()) {
    formError.value = '请填写现代对应地名。'
    return
  }
  const validSources = placeForm.value.sources.filter((s) => s.title.trim() !== '')
  if (!validSources.length) {
    formError.value = '请至少填写一条历史地图集或文献出处。'
    return
  }

  const fromY = placeForm.value.valid_from_year.trim() ? Number(placeForm.value.valid_from_year) : null
  const toY = placeForm.value.valid_to_year.trim() ? Number(placeForm.value.valid_to_year) : null
  if (fromY === 0 || toY === 0) {
    formError.value = '历史纪年不存在公元 0 年，请使用负数表示公元前年份。'
    return
  }

  const periodNames =
    placeForm.value.era_label.trim() || fromY !== null || toY !== null
      ? [
          {
            name: placeForm.value.canonical_name.trim(),
            era_label: placeForm.value.era_label.trim(),
            valid_from_year: fromY,
            valid_to_year: toY,
            is_modern: false,
          },
        ]
      : undefined

  saving.value = true
  try {
    const created = await timelineWikiApi.createPlace({
      canonical_name: placeForm.value.canonical_name.trim(),
      modern_name: placeForm.value.modern_name.trim(),
      modern_admin_path: placeForm.value.modern_admin_path.trim(),
      place_type: placeForm.value.place_type,
      latitude: coord.lat,
      longitude: coord.lng,
      description: placeForm.value.description.trim(),
      names: periodNames,
      sources: validSources,
    })
    emit('created-place', { place: created })
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存古今地名坐标失败，请检查输入后重试。'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.tl-annotate-pane {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-coord-card {
  padding: 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: #faf9f6;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.tl-coord-card__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.65rem;
}

.tl-coord-card__main {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--a-color-fg);
  font-variant-numeric: tabular-nums;
}

.tl-coord-card__sub {
  margin-top: 0.15rem;
  font-size: 0.75rem;
  color: var(--a-color-muted);
  font-variant-numeric: tabular-nums;
}

.tl-coord-card__inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.tl-coord-card__ref-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.tl-coord-card__ref {
  font-size: 0.78rem;
  color: var(--a-color-fg);
  line-height: 1.45;
}

.tl-coord-card__ref--row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.tl-coord-card__tip {
  margin: 0;
  font-size: 0.74rem;
  color: var(--a-color-muted);
}

.tl-kind-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: #ffffff;
}

.tl-kind-tabs__btn {
  border: none;
  border-right: 1px solid var(--a-color-border-soft);
  background: #ffffff;
  color: var(--a-color-muted);
  padding: 0.52rem 0.5rem;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
}

.tl-kind-tabs__btn:last-child {
  border-right: none;
}

.tl-kind-tabs__btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.tl-auth-notice {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #faf8f2;
  font-size: 0.78rem;
}

.tl-auth-notice__link {
  color: var(--a-color-fg);
  font-weight: 600;
  text-decoration: underline;
}

.tl-annotate-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tl-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.6rem;
}

.tl-row-3 {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr;
  gap: 0.5rem;
}

.tl-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.tl-field__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.tl-field__label {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.tl-inline-btn {
  border: none;
  background: transparent;
  color: var(--a-color-fg);
  font-size: 0.76rem;
  font-weight: 500;
  text-decoration: underline;
  cursor: pointer;
  padding: 0;
}

.tl-inline-person-box {
  padding: 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #faf9f6;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.tl-form-error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: 0.8rem;
}

.tl-form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

@media (max-width: 640px) {
  .tl-row-2,
  .tl-row-3,
  .tl-coord-card__inputs {
    grid-template-columns: 1fr;
  }
}
</style>
