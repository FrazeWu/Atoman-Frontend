<template>
  <div class="a-page-xl tl-person-archive">
    <div class="tl-person-top-nav">
      <RouterLink to="/timeline/persons" class="back-link">← 返回人物志</RouterLink>
    </div>

    <div v-if="loading && !person" class="tl-loading">
      <PSkeleton :rows="6" />
    </div>

    <PEmpty
      v-else-if="!person"
      title="未找到该历史人物"
      description="该人物档案可能已移除或合并。"
    />

    <template v-else>
      <PPageHeader :title="person.name" mb="1.25rem">
        <template #action>
          <div class="tl-person-actions">
            <RouterLink :to="`/timeline/map?person_ids=${person.id}`">
              <PButton size="sm" data-testid="person-open-globe-btn">
                在地球展开生平行迹（{{ fusedStops.length }} 站）→
              </PButton>
            </RouterLink>
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="openAddStop">
              + 添加行迹节点
            </PButton>
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="showPersonEditor = true">
              编辑人物
            </PButton>
            <PButton size="sm" variant="secondary" @click="showHistorySheet = true">历史版本</PButton>
            <button v-if="canDelete" type="button" class="danger-btn" @click="confirmDeletePerson">
              删除
            </button>
          </div>
        </template>
      </PPageHeader>

      <!-- Desktop Two-Column (70% Archive + 20rem Context Column) -->
      <div class="tl-archive-grid">
        <div class="person-panel">
          <div class="tl-person-meta-card">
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
          </div>

          <section class="tl-stops-sec">
            <div class="tl-sec-head">
              <h2>生平大事与行迹年表（{{ fusedStops.length }} 处）</h2>
            </div>

            <PEmpty
              v-if="!fusedStops.length"
              compact
              title="尚未录入生平行迹"
              description="点击右上角「添加行迹节点」或在地球工作台落针标注，即可自动生成行迹路线。"
            />

            <div v-else class="stops-list">
              <article
                v-for="(stop, idx) in fusedStops"
                :key="stop.id"
                class="stop-item"
                :class="{ 'is-active': selectedStopId === stop.id }"
                @click="selectedStopId = stop.id"
              >
                <div class="stop-item__top">
                  <span class="stop-idx">第 {{ idx + 1 }} 站</span>
                  <strong class="stop-date">{{ stop.date_display }}</strong>
                  <span v-if="stop.age_at_stop != null" class="stop-age">{{ stop.age_at_stop }}岁</span>
                  <span class="stop-kind">{{ stop.source_kind === 'event' ? '事件自动关联' : '手动行迹' }}</span>
                </div>
                <div class="stop-place">{{ stop.place_name }}</div>
                <div v-if="stop.title" class="stop-note">{{ stop.title }}</div>
                <div v-if="stop.note" class="stop-note">{{ stop.note }}</div>
                <div v-if="stop.source" class="stop-source">出处：{{ stop.source }}</div>
                <div class="stop-actions">
                  <RouterLink
                    :to="`/timeline/map?lat=${stop.latitude}&lng=${stop.longitude}&year=${stop.start_year || ''}&person_ids=${person.id}`"
                    class="tl-globe-jump"
                  >
                    地球定位 →
                  </RouterLink>
                  <button
                    v-if="stop.source_kind === 'manual' && authStore.isAuthenticated"
                    type="button"
                    class="danger-btn"
                    @click.stop="requestDeleteStop(stop.id)"
                  >
                    移除
                  </button>
                </div>
              </article>
            </div>
          </section>

          <TimelineRevisionProposal
            target-kind="person"
            :target-id="person.id"
            :target-owner-id="person.user_id"
            @decided="loadPerson"
          />
        </div>

        <!-- Standard 20rem Side Context Column -->
        <aside class="tl-archive-side">
          <section class="tl-side-card">
            <h3>参与历史事件（{{ person.participated_events?.length || 0 }}）</h3>
            <PEmpty
              v-if="!person.participated_events?.length"
              compact
              title="暂无关联事件"
              description="在事件词条中关联此人物后将自动汇入生平年表。"
            />
            <div v-else class="tl-side-list">
              <RouterLink
                v-for="ev in person.participated_events.slice(0, 12)"
                :key="ev.id"
                :to="`/timeline?event=${ev.id}`"
                class="tl-side-link-card"
              >
                <strong>{{ ev.title }}</strong>
                <span>{{ ev.date_display || (ev.start_year ? formatHistoricalYear(ev.start_year) : '') }}</span>
              </RouterLink>
            </div>
          </section>

          <section class="tl-side-card">
            <h3>空间行迹提示</h3>
            <p class="tl-side-hint">
              全站统一使用「地球」工作台呈现三维山川地形、历史人物行迹轨迹与交汇分析，不再在档案页重复嵌入小地图。
            </p>
            <RouterLink :to="`/timeline/map?person_ids=${person.id}`">
              <PButton size="sm" variant="secondary">前往地球叠加分析</PButton>
            </RouterLink>
          </section>
        </aside>
      </div>
    </template>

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
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PHistoricalDateInput from '@/components/timeline/PHistoricalDateInput.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import TimelinePersonEditorSheet from '@/components/timeline/TimelinePersonEditorSheet.vue'
import TimelineRevisionProposal from '@/components/timeline/TimelineRevisionProposal.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { buildCanonicalUrl, buildMetaDescription, usePageMeta } from '@/composables/usePageMeta'
import { isModeratorRole } from '@/utils/roles'
import type {
  TimelineFusedTrajectoryStop,
  TimelineHistoricalDateInput,
  TimelinePerson,
  TimelineSourceItem,
} from '@/types/timeline'
import { formatHistoricalYear, historicalDateToLegacyISO } from '@/utils/historicalDate'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const toast = useToast()
const { setPageMeta, restorePageMeta } = usePageMeta()

const person = ref<TimelinePerson | null>(null)

watch(
  person,
  (current) => {
    if (!current) {
      restorePageMeta()
      return
    }
    setPageMeta({
      title: `${current.name} - 人物行迹`,
      description: buildMetaDescription(current.bio, current.name),
      canonical: buildCanonicalUrl(`/timeline/person/${encodeURIComponent(String(current.id))}`),
      ogType: 'profile',
      schemaType: 'Person',
    })
  },
  { immediate: true },
)
const loading = ref(false)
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
  loading.value = true
  try {
    person.value = await timelineWikiApi.getPerson(id)
  } catch {
    person.value = null
  } finally {
    loading.value = false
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
.tl-person-archive {
  padding-bottom: 4rem;
}

.tl-person-top-nav {
  margin-bottom: 0.5rem;
}

.back-link {
  font-size: 0.82rem;
  color: var(--a-color-muted);
  text-decoration: none;
}

.back-link:hover {
  color: var(--a-color-fg);
}

.tl-person-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}

.danger-btn {
  border: none;
  background: transparent;
  color: var(--a-color-danger);
  font-size: 0.78rem;
  cursor: pointer;
}

.tl-archive-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--a-recommendation-width, 20rem);
  gap: var(--a-content-column-gap, 2rem);
  align-items: start;
}

.person-panel {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  min-width: 0;
}

.tl-person-meta-card {
  padding: 1.05rem 1.2rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.person-aliases,
.person-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.person-alias-chip {
  font-size: 0.74rem;
  padding: 1px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-muted);
}

.person-years {
  font-size: 0.82rem;
  color: var(--a-color-muted);
  font-weight: 500;
}

.person-bio {
  margin: 0;
  font-size: 0.9rem;
  color: var(--a-color-fg);
  line-height: 1.65;
}

.tl-stops-sec {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-sec-head h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.stops-list {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.stop-item {
  padding: 0.85rem 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.stop-item.is-active {
  border-color: var(--a-color-fg);
}

.stop-item__top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.stop-idx {
  padding: 1px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  color: var(--a-color-fg);
  font-weight: 600;
}

.stop-date {
  color: var(--a-color-fg);
}

.stop-kind {
  margin-left: auto;
  font-size: 0.72rem;
}

.stop-place {
  font-size: 0.96rem;
  font-weight: 600;
}

.stop-note,
.stop-source {
  font-size: 0.82rem;
  color: var(--a-color-muted);
  line-height: 1.5;
}

.stop-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding-top: 0.25rem;
}

.tl-globe-jump {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--a-color-fg);
  text-decoration: underline;
}

.tl-archive-side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-side-card {
  padding: 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.tl-side-card h3 {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 600;
}

.tl-side-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.tl-side-link-card {
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  text-decoration: none;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.8rem;
}

.tl-side-link-card:hover {
  border-color: var(--a-color-fg);
}

.tl-side-link-card span,
.tl-side-hint {
  margin: 0;
  font-size: 0.76rem;
  color: var(--a-color-muted);
  line-height: 1.55;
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

@media (max-width: 960px) {
  .tl-archive-grid {
    grid-template-columns: 1fr;
    gap: 1.25rem;
  }
}
</style>
