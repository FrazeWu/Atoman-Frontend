<template>
  <div class="person-map-page">
    <!-- Left Panel: Person Bio, Aliases & Fused Trajectory -->
    <aside class="person-panel">
      <div class="panel-header">
        <RouterLink to="/timeline/persons" class="back-link">← 返回人物志</RouterLink>

        <template v-if="person">
          <h1 class="person-name">{{ person.name }}</h1>
          <div v-if="person.aliases?.length" class="person-aliases">
            <span v-for="al in person.aliases" :key="al.alias" class="person-alias-chip">
              {{ aliasTypeLabel(al.alias_type) }}：{{ al.alias }}
            </span>
          </div>
          <div v-if="lifespanText" class="person-years">{{ lifespanText }}</div>
          <p v-if="person.bio" class="person-bio">{{ person.bio }}</p>

          <div v-if="person.tags?.length" class="person-tags">
            <span v-for="tag in person.tags" :key="tag" class="a-badge">{{ tag }}</span>
          </div>

          <div class="person-actions">
            <RouterLink :to="`/timeline/map?person_ids=${person.id}`">
              <PButton size="sm" variant="secondary">在时空地图中叠加对比</PButton>
            </RouterLink>
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="showPersonEditor = true">
              编辑人物
            </PButton>
            <PButton size="sm" variant="secondary" @click="showHistorySheet = true">历史版本</PButton>
            <button v-if="canDelete" type="button" class="danger-btn" @click="confirmDeletePerson">
              删除
            </button>
          </div>
        </template>
      </div>

      <section class="locations-section">
        <div class="locations-header">
          <span class="locations-title">生平行迹（{{ fusedStops.length }} 处）</span>
          <PButton v-if="authStore.isAuthenticated" size="sm" @click="openAddStop">添加行迹</PButton>
        </div>

        <div v-if="!fusedStops.length" class="empty-stops">
          尚未录入该人物的地理行迹，点击上方“添加行迹”或将其关联至历史事件即可自动成图。
        </div>
        <div v-else class="stops-list">
          <article
            v-for="(stop, idx) in fusedStops"
            :key="stop.id"
            class="stop-item"
            :class="{ 'is-active': selectedStopId === stop.id }"
            @click="selectedStopId = stop.id"
          >
            <div class="stop-item__top">
              <span class="stop-idx">{{ idx + 1 }}</span>
              <span class="stop-date">{{ stop.date_display }}</span>
              <span v-if="stop.age_at_stop != null" class="stop-age">{{ stop.age_at_stop }}岁</span>
              <span class="stop-kind">{{ stop.source_kind === 'event' ? '事件自动关联' : '手动行迹' }}</span>
            </div>
            <div class="stop-place">{{ stop.place_name }}</div>
            <div v-if="stop.title" class="stop-note">{{ stop.title }}</div>
            <div v-if="stop.note" class="stop-note">{{ stop.note }}</div>
            <div v-if="stop.source" class="stop-source">出处：{{ stop.source }}</div>
            <div v-if="stop.source_kind === 'manual' && authStore.isAuthenticated" class="stop-actions">
              <button type="button" class="danger-btn" @click.stop="requestDeleteStop(stop.id)">移除</button>
            </div>
          </article>
        </div>
      </section>
    </aside>

    <!-- Right Map Area -->
    <div class="person-map-stage">
      <TimelineMapCanvas
        :projection-mode="projectionMode"
        :trajectories="trajectoryOverlay"
        :events="person?.participated_events || []"
        :show-territories="false"
        :show-waterways="false"
        :show-places="false"
        :show-events="true"
        @update:projection-mode="(m) => (projectionMode = m)"
      />
      <div class="person-map-proj">
        <button
          type="button"
          class="proj-btn"
          :class="{ 'is-active': projectionMode === 'mercator' }"
          @click="projectionMode = 'mercator'"
        >
          平面地图
        </button>
        <button
          type="button"
          class="proj-btn"
          :class="{ 'is-active': projectionMode === 'globe' }"
          @click="projectionMode = 'globe'"
        >
          三维地球
        </button>
      </div>
    </div>

    <!-- Add Location Stop Sheet -->
    <PSheet
      :show="showStopSheet"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      title="添加人物行迹"
      @close="showStopSheet = false"
    >
      <div class="stop-form">
        <PHistoricalDateInput v-model="stopForm.start_historical" label="抵达时间" required />
        <PInput v-model="stopForm.place_name" label="地点名称 *" placeholder="如：曲沃、齐临淄" />
        <div class="stop-row-2">
          <PInput v-model="stopForm.latitude" type="number" label="纬度 *" placeholder="35.35" />
          <PInput v-model="stopForm.longitude" type="number" label="经度 *" placeholder="111.21" />
        </div>
        <PTextarea v-model="stopForm.note" :rows="3" label="事迹说明" placeholder="简述在该地的活动与经历" />
        <TimelineSourcesEditor v-model="stopForm.sources" required />
        <p v-if="stopError" class="stop-error">{{ stopError }}</p>
        <div class="stop-form-actions">
          <PButton variant="secondary" @click="showStopSheet = false">取消</PButton>
          <PButton :disabled="stopSaving" @click="submitStop">{{ stopSaving ? '保存中…' : '保存行迹' }}</PButton>
        </div>
      </div>
    </PSheet>

    <TimelinePersonEditorSheet
      :show="showPersonEditor"
      :editing-person="person"
      @close="showPersonEditor = false"
      @saved="loadPerson"
    />

    <TimelineEntityHistorySheet
      :show="showHistorySheet"
      target-kind="person"
      :target-id="person?.id || ''"
      :target-title="person?.name || ''"
      @close="showHistorySheet = false"
      @reverted="loadPerson"
    />

    <PConfirm
      :show="Boolean(pendingStopDeleteId)"
      title="移除行迹记录"
      message="确认移除这条手动录入的行迹记录吗？"
      confirm-text="确认移除"
      danger
      :loading="deletingStop"
      loading-text="移除中…"
      :error="confirmError"
      @confirm="executeDeleteStop"
      @cancel="cancelConfirm"
    />

    <PConfirm
      :show="showDeletePersonConfirm"
      title="删除历史人物"
      :message="person ? `确认删除「${person.name}」吗？` : ''"
      confirm-text="确认删除"
      danger
      :loading="deletingPerson"
      loading-text="删除中…"
      :error="confirmError"
      @confirm="executeDeletePerson"
      @cancel="cancelConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PInput from '@/components/ui/PInput.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PHistoricalDateInput from '@/components/timeline/PHistoricalDateInput.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import TimelineMapCanvas, { type MapProjectionMode } from '@/components/timeline/TimelineMapCanvas.vue'
import TimelinePersonEditorSheet from '@/components/timeline/TimelinePersonEditorSheet.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { isModeratorRole } from '@/utils/roles'
import type {
  TimelineFusedTrajectoryStop,
  TimelineHistoricalDateInput,
  TimelineMapTrajectoryOverlay,
  TimelinePerson,
  TimelineSourceItem,
} from '@/types/timeline'
import { formatHistoricalYear, historicalDateToLegacyISO } from '@/utils/historicalDate'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const toast = useToast()

const person = ref<TimelinePerson | null>(null)
const projectionMode = ref<MapProjectionMode>('mercator')
const selectedStopId = ref('')
const showPersonEditor = ref(false)
const showHistorySheet = ref(false)
const showStopSheet = ref(false)
const stopSaving = ref(false)
const stopError = ref('')

const stopForm = ref({
  start_historical: null as TimelineHistoricalDateInput | null,
  place_name: '',
  latitude: '',
  longitude: '',
  note: '',
  sources: [{ title: '', source_type: 'classical' }] as TimelineSourceItem[],
})

const canDelete = computed(() =>
  Boolean(person.value && (isModeratorRole(authStore.user?.role) || person.value.user_id === authStore.user?.uuid)),
)

const lifespanText = computed(() => {
  if (!person.value) return ''
  const b = person.value.birth_year ? formatHistoricalYear(person.value.birth_year, Boolean(person.value.birth_circa)) : ''
  const d = person.value.death_year ? formatHistoricalYear(person.value.death_year, Boolean(person.value.death_circa)) : ''
  if (b && d) return `${b} — ${d}`
  return b || d || ''
})

const fusedStops = computed<TimelineFusedTrajectoryStop[]>(() => {
  if (!person.value) return []
  if (person.value.trajectory?.length) return person.value.trajectory
  return (person.value.locations || []).map((loc) => ({
    id: loc.id,
    source_kind: 'manual',
    place_name: loc.place_name,
    start_year: loc.start_year || 0,
    start_sort_key: loc.start_sort_key || 0,
    date_display: loc.start_year ? formatHistoricalYear(loc.start_year) : loc.date.slice(0, 10),
    latitude: loc.latitude,
    longitude: loc.longitude,
    source: loc.source,
    note: loc.note,
  }))
})

const trajectoryOverlay = computed<TimelineMapTrajectoryOverlay[]>(() => {
  if (!person.value || !fusedStops.value.length) return []
  return [
    {
      person_id: person.value.id,
      name: person.value.name,
      color_hex: '#7a3e65',
      stops: fusedStops.value,
    },
  ]
})

function aliasTypeLabel(type: string) {
  switch (type) {
    case 'given':
      return '名'
    case 'courtesy':
      return '字'
    case 'posthumous':
      return '谥'
    case 'title':
      return '称'
    default:
      return '别称'
  }
}

async function loadPerson() {
  const id = String(route.params.id || '')
  if (!id) return
  try {
    person.value = await timelineWikiApi.getPerson(id)
  } catch {
    person.value = null
  }
}

function openAddStop() {
  stopError.value = ''
  stopForm.value = {
    start_historical: null,
    place_name: '',
    latitude: '',
    longitude: '',
    note: '',
    sources: [{ title: '', source_type: 'classical' }],
  }
  showStopSheet.value = true
}

async function submitStop() {
  if (!person.value) return
  stopError.value = ''
  if (!stopForm.value.start_historical) {
    stopError.value = '请填写有效的历史时间。'
    return
  }
  const validSources = stopForm.value.sources.filter((s) => s.title.trim())
  if (!validSources.length) {
    stopError.value = '请至少填写一条史料出处。'
    return
  }
  stopSaving.value = true
  try {
    await timelineWikiApi.addPersonLocation(person.value.id, {
      date: historicalDateToLegacyISO(stopForm.value.start_historical),
      start_historical: stopForm.value.start_historical,
      place_name: stopForm.value.place_name.trim(),
      latitude: Number(stopForm.value.latitude),
      longitude: Number(stopForm.value.longitude),
      note: stopForm.value.note.trim(),
      sources: validSources,
      source: validSources[0].title.trim(),
    })
    showStopSheet.value = false
    await loadPerson()
  } catch (err) {
    stopError.value = err instanceof Error ? err.message : '保存行迹失败。'
  } finally {
    stopSaving.value = false
  }
}

const pendingStopDeleteId = ref('')
const deletingStop = ref(false)
const showDeletePersonConfirm = ref(false)
const deletingPerson = ref(false)
const confirmError = ref('')

function cancelConfirm() {
  if (deletingStop.value || deletingPerson.value) return
  pendingStopDeleteId.value = ''
  showDeletePersonConfirm.value = false
  confirmError.value = ''
}

function requestDeleteStop(id: string) {
  pendingStopDeleteId.value = id
  confirmError.value = ''
}

async function executeDeleteStop() {
  if (!pendingStopDeleteId.value) return
  deletingStop.value = true
  confirmError.value = ''
  try {
    await timelineWikiApi.deletePersonLocation(pendingStopDeleteId.value)
    pendingStopDeleteId.value = ''
    toast.success('已移除该行迹记录。')
    await loadPerson()
  } catch (err) {
    confirmError.value = err instanceof Error ? err.message : '移除行迹失败。'
  } finally {
    deletingStop.value = false
  }
}

function confirmDeletePerson() {
  if (!person.value) return
  showDeletePersonConfirm.value = true
  confirmError.value = ''
}

async function executeDeletePerson() {
  if (!person.value) return
  deletingPerson.value = true
  confirmError.value = ''
  try {
    await timelineWikiApi.deletePerson(person.value.id)
    showDeletePersonConfirm.value = false
    toast.success('已删除该历史人物词条。')
    void router.push('/timeline/persons')
  } catch (err) {
    confirmError.value = err instanceof Error ? err.message : '删除失败。'
  } finally {
    deletingPerson.value = false
  }
}

watch(() => route.params.id, () => void loadPerson())
onMounted(() => void loadPerson())
</script>

<style scoped>
.person-map-page {
  display: flex;
  height: calc(100vh - 8rem);
  min-height: 34rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  overflow: hidden;
  background: var(--a-color-bg);
}

.person-panel {
  width: 22rem;
  flex-shrink: 0;
  border-right: 1px solid var(--a-color-border-soft);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-header {
  padding: 1rem 1.15rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.back-link {
  font-size: 0.78rem;
  color: var(--a-color-muted);
  text-decoration: none;
}

.person-name {
  margin: 0;
  font-size: 1.35rem;
  font-weight: 500;
}

.person-aliases {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.person-alias-chip {
  font-size: 0.72rem;
  padding: 1px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  color: var(--a-color-muted);
}

.person-years {
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.person-bio {
  margin: 0;
  font-size: 0.82rem;
  color: var(--a-color-muted);
  line-height: 1.55;
}

.person-tags,
.person-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
}

.danger-btn {
  border: none;
  background: transparent;
  color: var(--a-color-danger);
  font-size: 0.76rem;
  cursor: pointer;
}

.locations-section {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.locations-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1.15rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.locations-title {
  font-size: 0.8rem;
  font-weight: 600;
}

.empty-stops {
  padding: 1.25rem;
  font-size: 0.8rem;
  color: var(--a-color-muted);
  line-height: 1.55;
}

.stops-list {
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.stop-item {
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.stop-item.is-active {
  border-color: var(--a-color-fg);
  background: var(--a-color-surface-muted, #faf9f6);
}

.stop-item__top {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.74rem;
  color: var(--a-color-muted);
}

.stop-idx {
  font-weight: 600;
  color: var(--a-color-fg);
}

.stop-kind {
  margin-left: auto;
  font-size: 0.7rem;
}

.stop-place {
  font-size: 0.88rem;
  font-weight: 500;
}

.stop-note,
.stop-source {
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.person-map-stage {
  position: relative;
  flex: 1;
  min-width: 0;
}

.person-map-proj {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  z-index: 4;
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: #ffffff;
}

.proj-btn {
  border: none;
  background: transparent;
  padding: 0.35rem 0.65rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
  cursor: pointer;
}

.proj-btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.stop-form {
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.stop-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.65rem;
}

.stop-form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
}

.stop-error {
  margin: 0;
  font-size: 0.8rem;
  color: var(--a-color-danger);
}

@media (max-width: 900px) {
  .person-map-page {
    flex-direction: column;
    height: auto;
  }
  .person-panel {
    width: 100%;
    border-right: none;
    border-bottom: 1px solid var(--a-color-border-soft);
  }
  .person-map-stage {
    height: 24rem;
  }
}
</style>
