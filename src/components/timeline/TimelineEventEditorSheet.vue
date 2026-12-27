<template>
  <PSheet
    :show="show"
    mode="full"
    close-type="header"
    :title="isEditing ? `编辑事件 · ${editingEvent?.title || ''}` : '新增历史事件'"
    @close="!submitting && emit('close')"
  >
    <div class="tl-editor-sheet">
      <div v-if="isProtectedLocked" class="tl-editor-sheet__notice" role="status">
        该词条已开启保护，普通用户无法直接覆盖正文。请关闭编辑器并在事件详情页提交修订建议，等待核定。
      </div>

      <div class="tl-editor-grid">
        <!-- Left column: core historical fields -->
        <div class="tl-editor-col">
          <div class="tl-field">
            <label class="tl-field__label">事件标题 <span class="tl-req">*</span></label>
            <PInput
              v-model="draft.title"
              placeholder="如：城濮之战、三家分晋"
              @blur="checkDuplicates"
            />
          </div>

          <div v-if="duplicateHits.length" class="tl-dup-alert" role="status">
            <div class="tl-dup-alert__title">检测到相近年份的相似词条，建议优先协编完善而非重复创建：</div>
            <div class="tl-dup-alert__list">
              <span v-for="hit in duplicateHits" :key="hit.id" class="tl-dup-alert__item">
                {{ hit.title }}（{{ hit.date_display || hit.start_year }}）
              </span>
            </div>
          </div>

          <PHistoricalDateInput
            v-model="draft.start_date"
            v-model:alternatives="draft.alternative_dates"
            label="发生时间"
            required
            allow-alternatives
            test-id="event-start-date-input"
            @validation-change="(err) => (dateError = err)"
            @update:model-value="checkDuplicates"
          />

          <PHistoricalDateInput
            v-model="draft.end_historical"
            label="结束时间（选填，用于跨年事件）"
            test-id="event-end-date-input"
          />

          <div class="tl-field-row">
            <div class="tl-field">
              <label class="tl-field__label">一级分类 <span class="tl-req">*</span></label>
              <PSelect
                :model-value="draft.category"
                :options="categoryOptions"
                @update:model-value="(val) => (draft.category = String(val))"
              />
            </div>
            <div class="tl-field">
              <label class="tl-field__label">主要政权（选填）</label>
              <PSelect
                :model-value="draft.polity_id"
                :options="polityOptions"
                placeholder="不指定政权"
                @update:model-value="(val) => (draft.polity_id = String(val || ''))"
              />
            </div>
          </div>

          <div class="tl-field">
            <label class="tl-field__label">一句话摘要</label>
            <PTextarea v-model="draft.description" :rows="2" placeholder="简明概述事件经过与历史影响" />
          </div>

          <div class="tl-field">
            <label class="tl-field__label">详细记述（支持常用排版语法）</label>
            <PTextarea v-model="draft.content" :rows="6" placeholder="可分段落记录背景、过程与后续影响" />
          </div>

          <div class="tl-field">
            <label class="tl-field__label">标签（逗号分隔）</label>
            <PInput v-model="tagsText" placeholder="如：晋楚争霸, 退避三舍, 春秋五霸" />
          </div>
        </div>

        <!-- Right column: geography, participants, sources, reason -->
        <div class="tl-editor-col">
          <div class="tl-field">
            <label class="tl-field__label">关联古今地名（选填，选择后自动填入坐标）</label>
            <PSelect
              :model-value="draft.place_id"
              :options="placeOptions"
              placeholder="手动填写地点"
              @update:model-value="(val) => { draft.place_id = String(val || ''); onPlacePicked() }"
            />
          </div>

          <div class="tl-field">
            <label class="tl-field__label">地点描述 <span class="tl-req">*</span></label>
            <PInput v-model="draft.location" placeholder="如：城濮 · 今山东鄄城西南" />
          </div>

          <div class="tl-field-row">
            <div class="tl-field">
              <label class="tl-field__label">纬度</label>
              <PInput v-model="latText" type="number" placeholder="如 35.56" />
            </div>
            <div class="tl-field">
              <label class="tl-field__label">经度</label>
              <PInput v-model="lngText" type="number" placeholder="如 115.51" />
            </div>
          </div>

          <div class="tl-picker-box">
            <div class="tl-picker-box__head">
              <span>地图点选坐标</span>
              <PButton size="sm" variant="secondary" @click="showInlinePicker = !showInlinePicker">
                {{ showInlinePicker ? '收起地图' : '展开地图点选' }}
              </PButton>
            </div>
            <div v-if="showInlinePicker" class="tl-picker-box__map">
              <TimelineMapCanvas
                interaction-mode="pick-point"
                :picked-coordinate="pickedCoord"
                @pick-coordinate="onMapCoordinatePicked"
              />
            </div>
          </div>

          <!-- Participants -->
          <div class="tl-field">
            <div class="tl-field__head">
              <label class="tl-field__label">参与人物</label>
              <PButton size="sm" variant="secondary" @click="addParticipant">添加人物</PButton>
            </div>
            <div v-for="(pt, idx) in draft.participants" :key="idx" class="tl-participant-row">
              <div class="tl-participant-select">
                <PSelect
                  :model-value="pt.participant_id"
                  :options="personOptions"
                  placeholder="选择人物"
                  @update:model-value="(val) => (pt.participant_id = String(val || ''))"
                />
              </div>
              <input v-model="pt.role" type="text" class="tl-inline-input" placeholder="角色（如：主帅、倡议者）" />
              <button type="button" class="tl-remove-btn" @click="draft.participants.splice(idx, 1)">移除</button>
            </div>
          </div>

          <TimelineSourcesEditor v-model="draft.sources" required />

          <div v-if="isEditing" class="tl-field">
            <label class="tl-field__label">修改原因 <span class="tl-req">*</span></label>
            <PInput
              v-model="draft.change_summary"
              placeholder="请简要说明本次修订内容与核实依据"
            />
          </div>

          <p v-if="submitError" class="tl-editor-error" role="alert">{{ submitError }}</p>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="tl-editor-footer">
        <PButton variant="secondary" @click="emit('close')">取消</PButton>
        <PButton :disabled="submitting || isProtectedLocked" @click="handleSubmit">
          {{ submitting ? '保存中…' : isEditing ? '保存修订' : '发布词条' }}
        </PButton>
      </div>
    </template>
  </PSheet>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PHistoricalDateInput from '@/components/timeline/PHistoricalDateInput.vue'
import TimelineMapCanvas from '@/components/timeline/TimelineMapCanvas.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi, type EventMutationPayload } from '@/api/timeline/wiki'
import { useAuthStore } from '@/stores/auth'
import { isModeratorRole } from '@/utils/roles'
import type {
  TimelineAlternativeDate,
  TimelineEvent,
  TimelineEventParticipant,
  TimelineHistoricalDateInput,
  TimelinePerson,
  TimelinePlace,
  TimelinePolity,
  TimelineSourceItem,
} from '@/types/timeline'
import {
  TIMELINE_CATEGORIES,
  historicalDateToLegacyISO,
  parseLegacyISOToHistorical,
  resolveCategoryMeta,
} from '@/utils/historicalDate'

const props = withDefaults(
  defineProps<{
    show: boolean
    editingEvent?: TimelineEvent | null
    prefill?: {
      title?: string
      source_title?: string
      source_url?: string
      year?: number
    } | null
  }>(),
  {
    editingEvent: null,
    prefill: null,
  },
)

const emit = defineEmits<{
  close: []
  saved: [event: TimelineEvent]
}>()

const authStore = useAuthStore()
const isEditing = computed(() => Boolean(props.editingEvent))
const isProtectedLocked = computed(
  () =>
    props.editingEvent?.protection_level === 'protected' &&
    !isModeratorRole(authStore.user?.role),
)

const places = ref<TimelinePlace[]>([])
const polities = ref<TimelinePolity[]>([])
const persons = ref<TimelinePerson[]>([])
const duplicateHits = ref<TimelineEvent[]>([])
const showInlinePicker = ref(false)
const submitting = ref(false)
const submitError = ref('')
const dateError = ref('')

const draft = ref({
  title: '',
  description: '',
  content: '',
  start_date: null as TimelineHistoricalDateInput | null,
  end_historical: null as TimelineHistoricalDateInput | null,
  location: '',
  place_id: '',
  polity_id: '',
  category: 'politics',
  sources: [{ title: '', source_type: 'classical', volume: '', quote: '', url: '' }] as TimelineSourceItem[],
  alternative_dates: [] as TimelineAlternativeDate[],
  participants: [] as TimelineEventParticipant[],
  change_summary: '',
})
const tagsText = ref('')
const latText = ref('')
const lngText = ref('')

const pickedCoord = computed(() => {
  const lat = Number(latText.value)
  const lng = Number(lngText.value)
  if (latText.value !== '' && lngText.value !== '' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng }
  }
  return null
})

function resetDraft() {
  submitError.value = ''
  dateError.value = ''
  duplicateHits.value = []
  showInlinePicker.value = false

  if (props.editingEvent) {
    const ev = props.editingEvent
    const startHist: TimelineHistoricalDateInput | null =
      ev.start_year && ev.start_year !== 0
        ? {
            year: ev.start_year,
            month: ev.start_month ?? null,
            day: ev.start_day ?? null,
            season: ev.start_season || '',
            precision: ev.start_precision || 'year',
            circa: Boolean(ev.start_circa),
            calendar_text: ev.start_calendar_text || '',
          }
        : parseLegacyISOToHistorical(ev.event_date)
    const endHist: TimelineHistoricalDateInput | null =
      ev.end_year && ev.end_year !== 0
        ? {
            year: ev.end_year,
            month: ev.end_month ?? null,
            day: ev.end_day ?? null,
            season: ev.end_season || '',
            precision: ev.end_precision || 'year',
            circa: Boolean(ev.end_circa),
            calendar_text: ev.end_calendar_text || '',
          }
        : parseLegacyISOToHistorical(ev.end_date)
    const existingSources: TimelineSourceItem[] =
      ev.sources && ev.sources.length
        ? ev.sources.map((s) => ({ ...s }))
        : [{ title: ev.source || '', source_type: 'classical', volume: '', quote: '', url: '' }]

    draft.value = {
      title: ev.title,
      description: ev.description || '',
      content: ev.content || '',
      start_date: startHist,
      end_historical: endHist,
      location: ev.location || '',
      place_id: ev.place_id || '',
      polity_id: ev.polity_id || '',
      category: resolveCategoryMeta(ev.category).key,
      sources: existingSources,
      alternative_dates: (ev.alternative_dates || []).map((a) => ({ ...a })),
      participants: (ev.participants || [])
        .filter((p) => p.participant_kind === 'person')
        .map((p) => ({ ...p })),
      change_summary: '',
    }
    tagsText.value = (ev.tags || []).join(', ')
    latText.value = ev.latitude != null ? String(ev.latitude) : ''
    lngText.value = ev.longitude != null ? String(ev.longitude) : ''
    return
  }

  draft.value = {
    title: props.prefill?.title || '',
    description: '',
    content: '',
    start_date: props.prefill?.year ? { year: props.prefill.year, precision: 'year' } : null,
    end_historical: null,
    location: '',
    place_id: '',
    polity_id: '',
    category: 'politics',
    sources: [
      {
        title: props.prefill?.source_title || '',
        source_type: props.prefill?.source_url ? 'web' : 'classical',
        volume: '',
        quote: '',
        url: props.prefill?.source_url || '',
      },
    ],
    alternative_dates: [],
    participants: [],
    change_summary: '',
  }
  tagsText.value = ''
  latText.value = ''
  lngText.value = ''
}

watch(
  () => [props.show, props.editingEvent?.id, props.prefill],
  () => {
    if (props.show) resetDraft()
  },
  { immediate: true, deep: true },
)

onMounted(async () => {
  try {
    const [plRes, polRes, perRes] = await Promise.all([
      timelineWikiApi.listPlaces({ limit: 100 }),
      timelineWikiApi.listPolities({ limit: 100 }),
      timelineWikiApi.listPersons({ limit: 100 }),
    ])
    places.value = plRes.data || []
    polities.value = polRes.data || []
    persons.value = perRes.data || []
  } catch {
    // non-fatal lookup preload
  }
})

const categoryOptions = computed(() =>
  TIMELINE_CATEGORIES.map((cat) => ({ label: cat.label, value: cat.key })),
)
const polityOptions = computed(() => [
  { label: '不指定政权', value: '' },
  ...polities.value.map((pol) => ({ label: pol.name, value: pol.id })),
])
const placeOptions = computed(() => [
  { label: '手动填写地点', value: '' },
  ...places.value.map((pl) => ({ label: `${pl.canonical_name} · 今${pl.modern_name}`, value: pl.id })),
])
const personOptions = computed(() => [
  { label: '选择人物', value: '' },
  ...persons.value.map((p) => ({ label: p.name, value: p.id })),
])

function onPlacePicked() {
  const pl = places.value.find((item) => item.id === draft.value.place_id)
  if (!pl) return
  if (!draft.value.location.trim()) {
    draft.value.location = `${pl.canonical_name} · 今${pl.modern_name}`
  }
  latText.value = String(pl.latitude)
  lngText.value = String(pl.longitude)
}

function onMapCoordinatePicked(coord: { lat: number; lng: number }) {
  latText.value = String(coord.lat)
  lngText.value = String(coord.lng)
}

function addParticipant() {
  draft.value.participants.push({
    participant_kind: 'person',
    participant_id: '',
    role: '',
  })
}

async function checkDuplicates() {
  if (isEditing.value || draft.value.title.trim().length < 2) {
    duplicateHits.value = []
    return
  }
  try {
    const hits = await timelineWikiApi.checkDuplicates(
      draft.value.title.trim(),
      draft.value.start_date?.year ?? null,
    )
    duplicateHits.value = (hits || []).slice(0, 4)
  } catch {
    duplicateHits.value = []
  }
}

async function handleSubmit() {
  submitError.value = ''
  if (!draft.value.title.trim()) {
    submitError.value = '请填写事件标题。'
    return
  }
  if (dateError.value || !draft.value.start_date) {
    submitError.value = dateError.value || '请填写有效的事件发生时间。'
    return
  }
  if (!draft.value.location.trim() && !draft.value.place_id) {
    submitError.value = '请填写地点描述或关联已有古今地名。'
    return
  }
  const validSources = draft.value.sources.filter((s) => s.title.trim() !== '')
  if (!validSources.length) {
    submitError.value = '请至少填写一条史料出处。'
    return
  }
  if (isEditing.value && !draft.value.change_summary.trim()) {
    submitError.value = '修订已有词条时请填写修改原因。'
    return
  }

  const hasLat = latText.value.trim() !== ''
  const hasLng = lngText.value.trim() !== ''
  if (hasLat !== hasLng) {
    submitError.value = '经度与纬度需要同时填写，或同时留空。'
    return
  }
  const lat = hasLat ? Number(latText.value) : null
  const lng = hasLng ? Number(lngText.value) : null

  const payload: EventMutationPayload = {
    title: draft.value.title.trim(),
    description: draft.value.description.trim(),
    content: draft.value.content,
    event_date: historicalDateToLegacyISO(draft.value.start_date),
    end_date: draft.value.end_historical ? historicalDateToLegacyISO(draft.value.end_historical) : '',
    start_date: draft.value.start_date,
    end_historical: draft.value.end_historical,
    location: draft.value.location.trim(),
    place_id: draft.value.place_id || null,
    polity_id: draft.value.polity_id || null,
    latitude: lat,
    longitude: lng,
    source: validSources[0].title.trim(),
    sources: validSources,
    category: draft.value.category,
    tags: tagsText.value
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean),
    alternative_dates: draft.value.alternative_dates.filter(
      (a) => a.label.trim() !== '' && a.start_year !== 0,
    ),
    participants: draft.value.participants.filter((p) => p.participant_id !== ''),
    change_summary: draft.value.change_summary.trim(),
    is_public: true,
  }

  submitting.value = true
  try {
    const saved =
      isEditing.value && props.editingEvent
        ? await timelineWikiApi.updateEvent(props.editingEvent.id, payload)
        : await timelineWikiApi.createEvent(payload)
    emit('saved', saved)
    emit('close')
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : '保存失败，请检查填写内容后重试。'
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.tl-editor-sheet {
  padding: 1.25rem 1.5rem 2rem;
  background: #ffffff;
}

.tl-editor-sheet__notice {
  margin-bottom: 1rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--a-color-warning);
  border-radius: var(--a-radius-control);
  background: #fffbeb;
  color: #92400e;
  font-size: 0.82rem;
}

.tl-editor-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.5rem;
}

.tl-editor-col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.tl-field__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tl-field__label {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.tl-req {
  color: var(--a-color-danger);
}

.tl-field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.tl-select,
.tl-inline-input {
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.82rem;
}

.tl-dup-alert {
  padding: 0.65rem 0.85rem;
  border: 1px solid #b4842a;
  border-radius: var(--a-radius-control);
  background: #fdf8ec;
  font-size: 0.78rem;
}

.tl-dup-alert__title {
  font-weight: 500;
  color: #854d0e;
  margin-bottom: 0.35rem;
}

.tl-dup-alert__list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tl-dup-alert__item {
  padding: 2px 6px;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
}

.tl-picker-box {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tl-picker-box__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8rem;
  font-weight: 500;
}

.tl-picker-box__map {
  height: 15rem;
}

.tl-participant-row {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: 0.45rem;
  align-items: center;
}

.tl-remove-btn {
  border: none;
  background: transparent;
  color: var(--a-color-danger);
  font-size: 0.76rem;
  cursor: pointer;
}

.tl-editor-error {
  margin: 0;
  font-size: 0.8rem;
  color: var(--a-color-danger);
}

.tl-editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 0.85rem 1.5rem;
  border-top: 1px solid var(--a-color-border-soft);
  background: #ffffff;
}

@media (max-width: 960px) {
  .tl-editor-grid {
    grid-template-columns: 1fr;
  }
}
</style>
