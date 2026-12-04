<template>
  <div class="a-page-xl tl-wiki-hub">
    <PPageHeader title="史料库" subtitle="统一检索与协编历史事件、古今地名及历史政权词条，支持批量导入导出与一键地球定位。">
      <template #action>
        <div class="tl-hub-actions">
          <PButton variant="secondary" size="sm" data-testid="wiki-import-export-btn" @click="importExportOpen = true">
            导入导出
          </PButton>
          <PButton v-if="authStore.isAuthenticated" size="sm" data-testid="wiki-create-entry-btn" @click="openActiveCreate">
            {{ createButtonLabel }}
          </PButton>
        </div>
      </template>
    </PPageHeader>

    <!-- Unified 3-in-1 Tabs & Search/Filter Bar -->
    <section class="tl-hub-bar">
      <div class="tl-seg" role="tablist" aria-label="史料库分类切换">
        <button
          type="button"
          role="tab"
          class="tl-seg__btn"
          :class="{ 'is-active': activeTab === 'events' }"
          :aria-selected="activeTab === 'events'"
          data-testid="wiki-tab-events"
          @click="switchTab('events')"
        >
          历史事件（{{ eventTotal || events.length }}）
        </button>
        <button
          type="button"
          role="tab"
          class="tl-seg__btn"
          :class="{ 'is-active': activeTab === 'places' }"
          :aria-selected="activeTab === 'places'"
          data-testid="wiki-tab-places"
          @click="switchTab('places')"
        >
          古今地名（{{ places.length }}）
        </button>
        <button
          type="button"
          role="tab"
          class="tl-seg__btn"
          :class="{ 'is-active': activeTab === 'polities' }"
          :aria-selected="activeTab === 'polities'"
          data-testid="wiki-tab-polities"
          @click="switchTab('polities')"
        >
          历史政权（{{ polities.length }}）
        </button>
      </div>

      <div class="tl-hub-search">
        <PInput v-model="searchQuery" class="tl-hub-search__kw" placeholder="检索词条或古今地名…" @keydown.enter="runQuery" />
        <template v-if="activeTab === 'events'">
          <PSelect
            class="tl-hub-search__cat"
            :model-value="eventFilters.category"
            :options="categoryOptions"
            placeholder="全部分类"
            @update:model-value="(val) => { eventFilters.category = String(val || ''); void loadEvents(1) }"
          />
          <PInput v-model="eventFilters.year_start" class="tl-hub-search__yr" type="number" placeholder="起始年" />
          <PInput v-model="eventFilters.year_end" class="tl-hub-search__yr" type="number" placeholder="结束年" />
        </template>
        <PButton size="sm" variant="secondary" @click="runQuery">查询</PButton>
        <PButton v-if="hasFilters" size="sm" variant="secondary" @click="resetQuery">重置</PButton>
      </div>
    </section>

    <div v-if="loading"><PSkeleton :rows="6" /></div>

    <!-- Tab 1: Historical Events -->
    <template v-else-if="activeTab === 'events'">
      <PEmpty
        v-if="!events.length"
        title="未找到符合条件的历史事件"
        description="可放宽关键词或年份区间，或点击右上角新增历史事件。"
      />
      <div v-else class="tl-events-list">
        <article v-for="ev in events" :key="ev.id" class="tl-event-row">
          <div class="tl-event-row__main" @click="openEventDetail(ev)">
            <div class="tl-event-row__top">
              <span class="tl-event-row__date">{{ extractEventDisplayDate(ev) }}</span>
              <span
                class="tl-cat-tag"
                :style="{ color: resolveCategoryMeta(ev.category).color, borderColor: resolveCategoryMeta(ev.category).color }"
              >
                {{ ev.category_label || resolveCategoryMeta(ev.category).label }}
              </span>
              <span v-if="ev.location" class="tl-event-row__loc">{{ ev.location }}</span>
            </div>
            <h3 class="tl-event-row__title">{{ ev.title }}</h3>
            <p v-if="ev.description" class="tl-event-row__desc">{{ ev.description }}</p>
          </div>
          <div class="tl-event-row__actions">
            <RouterLink
              v-if="typeof ev.latitude === 'number' && typeof ev.longitude === 'number'"
              :to="`/timeline/map?lat=${ev.latitude}&lng=${ev.longitude}&year=${ev.start_year || ''}`"
            >
              <PButton size="sm" variant="secondary">地球定位 →</PButton>
            </RouterLink>
            <PButton size="sm" variant="secondary" @click="openEventDetail(ev)">详情</PButton>
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="openEditEvent(ev)">编辑</PButton>
            <PButton size="sm" variant="secondary" @click="openHistory('event', ev.id, ev.title)">版本</PButton>
          </div>
        </article>
      </div>

      <div v-if="eventTotal > eventPageSize" class="tl-pagination">
        <PButton size="sm" variant="secondary" :disabled="eventPage <= 1" @click="loadEvents(eventPage - 1)">上一页</PButton>
        <span class="tl-muted">第 {{ eventPage }} / {{ eventTotalPages }} 页（共 {{ eventTotal }} 条）</span>
        <PButton size="sm" variant="secondary" :disabled="eventPage >= eventTotalPages" @click="loadEvents(eventPage + 1)">下一页</PButton>
      </div>
    </template>

    <!-- Tab 2: Ancient & Modern Places -->
    <template v-else-if="activeTab === 'places'">
      <PEmpty v-if="!places.length" title="未检索到对应地名" description="可调整关键词或在三维地球直接选点新增古今地名。" />
      <div v-else class="tl-gaz-grid">
        <article v-for="pl in places" :key="pl.id" class="tl-gaz-card">
          <div class="tl-gaz-card__head">
            <h3>{{ pl.canonical_name }}</h3>
            <span class="tl-badge">今{{ pl.modern_name }}</span>
          </div>
          <div class="tl-gaz-card__meta">
            <span>{{ pl.modern_admin_path || '政区待补充' }}</span>
            <span>{{ pl.latitude.toFixed(3) }}°N, {{ pl.longitude.toFixed(3) }}°E</span>
          </div>
          <p v-if="pl.description" class="tl-gaz-card__desc">{{ pl.description }}</p>
          <div class="tl-gaz-card__actions">
            <RouterLink :to="`/timeline/map?lat=${pl.latitude}&lng=${pl.longitude}`" class="tl-link">
              地球定位 →
            </RouterLink>
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="openEditPlace(pl)">编辑</PButton>
            <PButton size="sm" variant="secondary" @click="openHistory('place', pl.id, pl.canonical_name)">版本</PButton>
          </div>
        </article>
      </div>
    </template>

    <!-- Tab 3: Historical Polities -->
    <template v-else>
      <PEmpty v-if="!polities.length" title="未检索到对应政权" description="可调整关键词或新建历史政权条目。" />
      <div v-else class="tl-gaz-grid">
        <article v-for="pol in polities" :key="pol.id" class="tl-gaz-card">
          <div class="tl-gaz-card__head">
            <span class="tl-swatch" :style="{ background: pol.color_hex }" />
            <h3>{{ pol.name }}</h3>
            <span class="tl-badge">{{ formatHistoricalYear(pol.start_year) }} — {{ formatHistoricalYear(pol.end_year) }}</span>
          </div>
          <p v-if="pol.description" class="tl-gaz-card__desc">{{ pol.description }}</p>
          <div class="tl-gaz-card__actions">
            <RouterLink :to="`/timeline/map?year=${pol.start_year}`" class="tl-link">地球定位 →</RouterLink>
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="openEditPolity(pol)">编辑</PButton>
            <PButton size="sm" variant="secondary" @click="openHistory('polity', pol.id, pol.name)">版本</PButton>
          </div>
        </article>
      </div>
    </template>

    <!-- Event Modals & Editors -->
    <TimelineEventDetailModal
      v-if="detailEvent"
      :event="detailEvent"
      :can-edit="canDeleteEvent(detailEvent)"
      :format-datetime="(v) => extractEventDisplayDate({ event_date: v })"
      @close="detailEvent = null"
      @edit="openEditEvent(detailEvent!)"
      @history="openHistory('event', detailEvent!.id, detailEvent!.title)"
      @delete="requestDeleteEvent(detailEvent!)"
      @decided="loadEvents(eventPage)"
      @jump-event="jumpToEvent"
    />

    <TimelineEventEditorSheet
      :show="eventEditorOpen"
      :editing-event="editingEvent"
      @close="eventEditorOpen = false"
      @saved="loadEvents(eventPage)"
    />

    <!-- Place / Polity Create & Edit Sheet -->
    <PSheet
      :show="gazEditorOpen"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      :title="gazEditorTitle"
      @close="gazEditorOpen = false"
    >
      <div class="tl-gaz-form">
        <template v-if="activeTab === 'places'">
          <PInput v-model="placeForm.canonical_name" label="历史常用古地名 *" placeholder="如：新田、洛邑" />
          <PInput v-model="placeForm.modern_name" label="对应今地名 *" placeholder="如：侯马、洛阳" />
          <PInput v-model="placeForm.modern_admin_path" label="现代政区" placeholder="如：山西省临汾市侯马市" />
          <div class="tl-row-2">
            <PInput v-model="placeForm.latitude" type="number" label="纬度 *" placeholder="35.62" />
            <PInput v-model="placeForm.longitude" type="number" label="经度 *" placeholder="111.37" />
          </div>
          <PTextarea v-model="placeForm.description" :rows="3" label="沿革简介" placeholder="简述该地历代建制与重要地位" />
          <TimelineSourcesEditor v-model="placeForm.sources" required />
          <PInput v-if="editingId" v-model="placeForm.change_summary" label="修改原因 *" placeholder="说明本次修订依据" />
        </template>

        <template v-else>
          <PInput v-model="polityForm.name" label="政权名称 *" placeholder="如：晋国、楚国" />
          <div class="tl-row-2">
            <PInput v-model="polityForm.start_year" type="number" label="起始年份（前为负）*" placeholder="-770" />
            <PInput v-model="polityForm.end_year" type="number" label="结束年份（前为负）*" placeholder="-376" />
          </div>
          <PInput v-model="polityForm.color_hex" label="地图标识色" placeholder="#7a3e65" />
          <PTextarea v-model="polityForm.description" :rows="3" label="政权简介" placeholder="简述国姓、疆域与兴衰脉络" />
          <TimelineSourcesEditor v-model="polityForm.sources" required />
          <PInput v-if="editingId" v-model="polityForm.change_summary" label="修改原因 *" placeholder="说明本次修订依据" />
        </template>

        <p v-if="formError" class="tl-error">{{ formError }}</p>
        <div class="tl-form-actions">
          <PButton variant="secondary" @click="gazEditorOpen = false">取消</PButton>
          <PButton :disabled="saving" @click="saveGazEntry">{{ saving ? '保存中…' : '保存' }}</PButton>
        </div>
      </div>
    </PSheet>

    <TimelineImportExportSheet
      :show="importExportOpen"
      @close="importExportOpen = false"
      @imported="refreshAllTabs"
    />

    <TimelineEntityHistorySheet
      :show="Boolean(historyTarget)"
      :target-kind="historyTarget?.kind || 'event'"
      :target-id="historyTarget?.id || ''"
      :target-title="historyTarget?.title || ''"
      @close="historyTarget = null"
      @reverted="refreshAllTabs"
    />

    <PConfirm
      :show="Boolean(pendingDeleteEvent)"
      title="删除历史事件"
      :message="pendingDeleteEvent ? `确认删除「${pendingDeleteEvent.title}」吗？` : ''"
      confirm-text="确认删除"
      danger
      :loading="deletingEvent"
      loading-text="删除中…"
      :error="deleteError"
      @confirm="confirmDeleteEvent"
      @cancel="pendingDeleteEvent = null"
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
import PSelect from '@/components/ui/PSelect.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import TimelineEventDetailModal from '@/components/timeline/TimelineEventDetailModal.vue'
import TimelineEventEditorSheet from '@/components/timeline/TimelineEventEditorSheet.vue'
import TimelineImportExportSheet from '@/components/timeline/TimelineImportExportSheet.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import type { TimelineEvent, TimelinePlace, TimelinePolity, TimelineSourceItem } from '@/types/timeline'
import {
  TIMELINE_CATEGORIES,
  extractEventDisplayDate,
  formatHistoricalYear,
  resolveCategoryMeta,
} from '@/utils/historicalDate'
import { isModeratorRole } from '@/utils/roles'

type WikiTab = 'events' | 'places' | 'polities'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const toast = useToast()

const activeTab = ref<WikiTab>('events')
const searchQuery = ref('')
const loading = ref(false)
const importExportOpen = ref(false)

const events = ref<TimelineEvent[]>([])
const eventTotal = ref(0)
const eventPage = ref(1)
const eventPageSize = 20
const eventFilters = ref({ category: '', year_start: '', year_end: '' })

const places = ref<TimelinePlace[]>([])
const polities = ref<TimelinePolity[]>([])

const detailEvent = ref<TimelineEvent | null>(null)
const eventEditorOpen = ref(false)
const editingEvent = ref<TimelineEvent | null>(null)
const pendingDeleteEvent = ref<TimelineEvent | null>(null)
const deletingEvent = ref(false)
const deleteError = ref('')

const gazEditorOpen = ref(false)
const editingId = ref('')
const saving = ref(false)
const formError = ref('')
const historyTarget = ref<{ kind: 'event' | 'place' | 'polity'; id: string; title: string } | null>(null)

const placeForm = ref({
  canonical_name: '',
  modern_name: '',
  modern_admin_path: '',
  latitude: '',
  longitude: '',
  description: '',
  sources: [{ title: '', source_type: 'atlas' }] as TimelineSourceItem[],
  change_summary: '',
})

const polityForm = ref({
  name: '',
  start_year: '-770',
  end_year: '-403',
  color_hex: '#7a3e65',
  description: '',
  sources: [{ title: '', source_type: 'classical' }] as TimelineSourceItem[],
  change_summary: '',
})

const categoryOptions = computed(() => [
  { label: '全部分类', value: '' },
  ...TIMELINE_CATEGORIES.map((cat) => ({ label: cat.label, value: cat.key })),
])

const eventTotalPages = computed(() => Math.max(1, Math.ceil(eventTotal.value / eventPageSize)))

const hasFilters = computed(() =>
  Boolean(
    searchQuery.value.trim() ||
      eventFilters.value.category ||
      eventFilters.value.year_start ||
      eventFilters.value.year_end,
  ),
)

const createButtonLabel = computed(() => {
  if (activeTab.value === 'events') return '新建历史事件'
  if (activeTab.value === 'places') return '新建古今地名'
  return '新建历史政权'
})

const gazEditorTitle = computed(() => {
  if (activeTab.value === 'places') return editingId.value ? '编辑古今地名' : '新增古今地名'
  return editingId.value ? '编辑历史政权' : '新增历史政权'
})

function canDeleteEvent(ev: TimelineEvent) {
  return isModeratorRole(authStore.user?.role) || ev.user_id === authStore.user?.uuid
}

function switchTab(tab: WikiTab) {
  activeTab.value = tab
  void router.replace({ query: { ...route.query, tab } })
}

async function loadEvents(targetPage = 1) {
  eventPage.value = targetPage
  loading.value = true
  try {
    const res = await timelineWikiApi.listEvents({
      page: targetPage,
      limit: eventPageSize,
      search: searchQuery.value,
      category: eventFilters.value.category,
      year_start: eventFilters.value.year_start ? Number(eventFilters.value.year_start) : null,
      year_end: eventFilters.value.year_end ? Number(eventFilters.value.year_end) : null,
    })
    events.value = res.data || []
    eventTotal.value = res.total || 0
  } finally {
    loading.value = false
  }
}

async function loadGazetteer() {
  loading.value = true
  try {
    const [plRes, polRes] = await Promise.all([
      timelineWikiApi.listPlaces({ search: searchQuery.value, limit: 120 }),
      timelineWikiApi.listPolities({ search: searchQuery.value, limit: 120 }),
    ])
    places.value = plRes.data || []
    polities.value = polRes.data || []
  } finally {
    loading.value = false
  }
}

async function refreshAllTabs() {
  await Promise.all([loadEvents(1), loadGazetteer()])
}

function runQuery() {
  if (activeTab.value === 'events') void loadEvents(1)
  else void loadGazetteer()
}

function resetQuery() {
  searchQuery.value = ''
  eventFilters.value = { category: '', year_start: '', year_end: '' }
  void refreshAllTabs()
}

function openActiveCreate() {
  if (activeTab.value === 'events') {
    editingEvent.value = null
    eventEditorOpen.value = true
    return
  }
  editingId.value = ''
  formError.value = ''
  placeForm.value = {
    canonical_name: '',
    modern_name: '',
    modern_admin_path: '',
    latitude: '',
    longitude: '',
    description: '',
    sources: [{ title: '', source_type: 'atlas' }],
    change_summary: '',
  }
  polityForm.value = {
    name: '',
    start_year: '-770',
    end_year: '-403',
    color_hex: '#7a3e65',
    description: '',
    sources: [{ title: '', source_type: 'classical' }],
    change_summary: '',
  }
  gazEditorOpen.value = true
}

async function openEventDetail(ev: TimelineEvent) {
  try {
    detailEvent.value = await timelineWikiApi.getEvent(ev.id)
  } catch {
    detailEvent.value = ev
  }
}

async function jumpToEvent(id: string) {
  try {
    detailEvent.value = await timelineWikiApi.getEvent(id)
  } catch {
    // ignore
  }
}

function openEditEvent(ev: TimelineEvent) {
  detailEvent.value = null
  editingEvent.value = ev
  eventEditorOpen.value = true
}

function openEditPlace(pl: TimelinePlace) {
  activeTab.value = 'places'
  editingId.value = pl.id
  formError.value = ''
  placeForm.value = {
    canonical_name: pl.canonical_name,
    modern_name: pl.modern_name,
    modern_admin_path: pl.modern_admin_path || '',
    latitude: String(pl.latitude),
    longitude: String(pl.longitude),
    description: pl.description || '',
    sources: pl.sources?.length ? pl.sources.map((s) => ({ ...s })) : [{ title: '', source_type: 'atlas' }],
    change_summary: '',
  }
  gazEditorOpen.value = true
}

function openEditPolity(pol: TimelinePolity) {
  activeTab.value = 'polities'
  editingId.value = pol.id
  formError.value = ''
  polityForm.value = {
    name: pol.name,
    start_year: String(pol.start_year),
    end_year: String(pol.end_year),
    color_hex: pol.color_hex || '#7a3e65',
    description: pol.description || '',
    sources: pol.sources?.length ? pol.sources.map((s) => ({ ...s })) : [{ title: '', source_type: 'classical' }],
    change_summary: '',
  }
  gazEditorOpen.value = true
}

function openHistory(kind: 'event' | 'place' | 'polity', id: string, title: string) {
  detailEvent.value = null
  historyTarget.value = { kind, id, title }
}

function requestDeleteEvent(ev: TimelineEvent) {
  pendingDeleteEvent.value = ev
  deleteError.value = ''
}

async function confirmDeleteEvent() {
  if (!pendingDeleteEvent.value) return
  deletingEvent.value = true
  deleteError.value = ''
  try {
    await timelineWikiApi.deleteEvent(pendingDeleteEvent.value.id)
    pendingDeleteEvent.value = null
    detailEvent.value = null
    toast.success('已删除该历史事件词条。')
    await loadEvents(eventPage.value)
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : '删除失败，请稍后重试。'
  } finally {
    deletingEvent.value = false
  }
}

async function saveGazEntry() {
  formError.value = ''
  saving.value = true
  try {
    if (activeTab.value === 'places') {
      const validSources = placeForm.value.sources.filter((s) => s.title.trim())
      if (!validSources.length) throw new Error('请至少填写一条史料出处。')
      const payload = {
        canonical_name: placeForm.value.canonical_name.trim(),
        modern_name: placeForm.value.modern_name.trim(),
        modern_admin_path: placeForm.value.modern_admin_path.trim(),
        latitude: Number(placeForm.value.latitude),
        longitude: Number(placeForm.value.longitude),
        description: placeForm.value.description.trim(),
        sources: validSources,
        change_summary: placeForm.value.change_summary.trim(),
      }
      if (editingId.value) await timelineWikiApi.updatePlace(editingId.value, payload)
      else await timelineWikiApi.createPlace(payload)
    } else {
      const validSources = polityForm.value.sources.filter((s) => s.title.trim())
      if (!validSources.length) throw new Error('请至少填写一条史料出处。')
      const payload = {
        name: polityForm.value.name.trim(),
        start_year: Number(polityForm.value.start_year),
        end_year: Number(polityForm.value.end_year),
        color_hex: polityForm.value.color_hex.trim() || '#7a3e65',
        description: polityForm.value.description.trim(),
        sources: validSources,
        change_summary: polityForm.value.change_summary.trim(),
      }
      if (editingId.value) await timelineWikiApi.updatePolity(editingId.value, payload)
      else await timelineWikiApi.createPolity(payload)
    }
    gazEditorOpen.value = false
    await loadGazetteer()
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存失败，请检查填写内容。'
  } finally {
    saving.value = false
  }
}

function syncFromRouteQuery() {
  const qTab = route.query.tab
  if (qTab === 'places' || qTab === 'polities' || qTab === 'events') {
    activeTab.value = qTab
  } else if (route.query.polity) {
    activeTab.value = 'polities'
  } else if (route.query.place) {
    activeTab.value = 'places'
  }
  if (route.query.import === '1') {
    importExportOpen.value = true
  }
}

watch(() => route.query, syncFromRouteQuery, { immediate: true })
onMounted(() => {
  void refreshAllTabs()
})
</script>

<style scoped>
.tl-wiki-hub { padding-bottom: 4rem; }
.tl-hub-actions { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }

.tl-hub-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.7rem 0.85rem;
  margin-bottom: 1.25rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
}

.tl-seg { display: inline-flex; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); overflow: hidden; background: var(--a-color-bg); }
.tl-seg__btn { border: none; border-right: 1px solid var(--a-color-border-soft); background: var(--a-color-bg); color: var(--a-color-muted); padding: 0.44rem 0.85rem; font-size: 0.8rem; font-weight: 500; cursor: pointer; white-space: nowrap; }
.tl-seg__btn:last-child { border-right: none; }
.tl-seg__btn.is-active { background: var(--a-color-fg); color: var(--a-color-bg); }

.tl-hub-search { display: flex; align-items: center; gap: 0.45rem; flex-wrap: nowrap; flex: 1 1 auto; justify-content: flex-end; min-width: 0; }
.tl-hub-search__kw { flex: 0 1 11.5rem; width: 11.5rem; min-width: 8.5rem; }
.tl-hub-search__cat { flex: 0 0 8.8rem; width: 8.8rem; }
.tl-hub-search__yr { flex: 0 0 5.2rem; width: 5.2rem; }
.tl-hub-search :deep(.p-field),
.tl-hub-search :deep(.p-input-wrap) { margin-bottom: 0; width: 100%; }

.tl-events-list { display: flex; flex-direction: column; gap: 0.65rem; }
.tl-event-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; padding: 1rem 1.15rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-bg); }
.tl-event-row__main { flex: 1; cursor: pointer; }
.tl-event-row__top { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.3rem; }
.tl-event-row__date { font-size: 0.78rem; font-weight: 600; color: var(--a-color-fg); }
.tl-cat-tag { font-size: 0.7rem; padding: 1px 6px; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); }
.tl-event-row__loc { font-size: 0.76rem; color: var(--a-color-muted); }
.tl-event-row__title { margin: 0 0 0.25rem; font-size: 1rem; font-weight: 600; }
.tl-event-row__desc { margin: 0; font-size: 0.84rem; color: var(--a-color-muted); line-height: 1.55; }
.tl-event-row__actions { display: flex; gap: 0.4rem; flex-shrink: 0; flex-wrap: wrap; }

.tl-gaz-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr)); gap: 0.85rem; }
.tl-gaz-card { padding: 1rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-bg); display: flex; flex-direction: column; gap: 0.45rem; }
.tl-gaz-card__head { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-gaz-card__head h3 { margin: 0; font-size: 0.98rem; font-weight: 600; }
.tl-badge { font-size: 0.72rem; padding: 1px 6px; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); color: var(--a-color-muted); }
.tl-swatch { width: 0.65rem; height: 0.65rem; border-radius: 2px; }
.tl-gaz-card__meta { display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--a-color-muted); gap: 0.5rem; }
.tl-gaz-card__desc { margin: 0; font-size: 0.82rem; color: var(--a-color-muted); line-height: 1.55; flex: 1; }
.tl-gaz-card__actions { display: flex; align-items: center; gap: 0.5rem; padding-top: 0.25rem; }
.tl-link { font-size: 0.78rem; color: var(--a-color-fg); text-decoration: underline; margin-right: auto; font-weight: 500; }
.tl-pagination { display: flex; align-items: center; justify-content: center; gap: 0.85rem; margin-top: 1.5rem; }
.tl-muted { font-size: 0.8rem; color: var(--a-color-muted); }

.tl-gaz-form { padding: 1.25rem; display: flex; flex-direction: column; gap: 0.85rem; }
.tl-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.65rem; }
.tl-form-actions { display: flex; justify-content: flex-end; gap: 0.6rem; padding-top: 0.5rem; }
.tl-error { margin: 0; color: var(--a-color-danger); font-size: 0.8rem; }

@media (max-width: 900px) {
  .tl-hub-search { justify-content: flex-start; flex-wrap: wrap; width: 100%; }
  .tl-hub-search__kw { flex: 1 1 100%; width: 100%; }
  .tl-hub-search__cat { flex: 1 1 8rem; width: auto; }
  .tl-hub-search__yr { flex: 1 1 5rem; width: auto; }
  .tl-event-row { flex-direction: column; }
}

@media (max-width: 640px) {
  .tl-seg {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .tl-seg__btn {
    padding: 0.44rem 0.2rem;
    font-size: 0.74rem;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
