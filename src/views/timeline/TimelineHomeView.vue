<template>
  <div class="tl-page">
    <PPageHeader title="纪年" subtitle="按年代脉络对照列国大事、人物生平与因果演变，空间定位统一联动「地球」。" mb="1rem">
      <template #action>
        <div class="tl-page-actions">
          <PButton variant="secondary" size="sm" data-testid="open-compare-sheet-btn" @click="compareSheetOpen = true">
            对比池（{{ compareEvents.length }}）
          </PButton>
          <PButton variant="secondary" size="sm" @click="openToolsSheet({ tab: 'era' })">
            读史工具
          </PButton>
          <PButton v-if="canEditTimeline" variant="secondary" size="sm" @click="showPersonForm = true">
            新建人物
          </PButton>
          <PButton v-if="canEditTimeline" size="sm" @click="openWikiCreate">
            新建事件
          </PButton>
        </div>
      </template>
    </PPageHeader>

    <!-- Single Unified Control Bar -->
    <section class="tl-ctrl-bar" aria-label="纪年控制栏">
      <div class="tl-ctrl-bar__group">
        <div class="tl-seg" role="group" aria-label="内容范围">
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': scopeMode === 'curated' }"
            data-testid="chronicle-scope-curated"
            @click="scopeMode = 'curated'"
          >
            精选专题
          </button>
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': scopeMode === 'filter' }"
            data-testid="chronicle-scope-filter"
            @click="scopeMode = 'filter'"
          >
            自由通史筛选
          </button>
          <button
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': scopeMode === 'compare' }"
            data-testid="chronicle-scope-compare"
            @click="scopeMode = 'compare'"
          >
            对比池视图（{{ compareEvents.length }}）
          </button>
        </div>

        <RouterLink to="/timeline/map" class="tl-globe-link">前往地球查看空间格局 →</RouterLink>
      </div>

      <div class="tl-seg" role="group" aria-label="时间阅读视图">
        <button
          type="button"
          class="tl-seg__btn"
          :class="{ 'is-active': readingMode === 'lanes' }"
          @click="readingMode = 'lanes'"
        >
          多轨对照
        </button>
        <button
          type="button"
          class="tl-seg__btn"
          :class="{ 'is-active': readingMode === 'chronicle' }"
          @click="readingMode = 'chronicle'"
        >
          纪年长卷
        </button>
        <button
          type="button"
          class="tl-seg__btn"
          :class="{ 'is-active': readingMode === 'causal' }"
          @click="readingMode = 'causal'"
        >
          因果脉络
        </button>
      </div>
    </section>

    <!-- Optional Compact Filter Row when scope === 'filter' -->
    <section v-if="scopeMode === 'filter'" class="tl-filter-strip">
      <PInput v-model="yearStartInput" type="number" placeholder="起始年（前为负，如 -770）" />
      <PInput v-model="yearEndInput" type="number" placeholder="结束年（如 -403）" />
      <PSelect
        :model-value="filterCategory"
        :options="categoryOptions"
        placeholder="全部分类"
        @update:model-value="(val) => { filterCategory = String(val || ''); applyFilter() }"
      />
      <PButton size="sm" @click="applyFilter">筛选</PButton>
      <PButton size="sm" variant="secondary" @click="resetFilter">重置</PButton>
    </section>

    <!-- Curated Collection Scope -->
    <template v-if="scopeMode === 'curated'">
      <TimelineCuratedBoard
        :external-mode="readingMode"
        hide-mode-switch
        @collections-loaded="(n) => (curatedCount = n)"
        @open-event="openDetail"
      />
    </template>

    <!-- Event List / Swimlanes / Causal Fallback (for Filter, Compare, or when no curated collection is loaded) -->
    <template v-if="scopeMode !== 'curated' || curatedCount === 0">
      <div v-if="loading && displayedEvents.length === 0" class="tl-state-block">
        <p style="font-weight: 500;">加载中...</p>
      </div>

      <PEmpty
        v-else-if="!loading && error && displayedEvents.length === 0"
        title="加载失败"
        description="历史事件加载失败，请刷新页面或稍后重试。"
      />

      <PEmpty
        v-else-if="!loading && displayedEvents.length === 0"
        :title="scopeMode === 'compare' ? '对比池为空' : '未找到历史事件'"
        :description="scopeMode === 'compare' ? '先在「自由通史筛选」中选择若干事件加入对比池，即可并排对照。' : '请放宽年份或分类筛选条件，或右上角新建历史事件。'"
        align="center"
      />

      <!-- Swimlane View (Multi-track) -->
      <div v-else-if="readingMode === 'lanes' && scopeMode === 'compare'" class="a-card tl-lane-board">
        <div class="tl-lane-ruler">
          <div
            v-for="tick in laneTicks"
            :key="`${tick.label}-${tick.pct}`"
            class="tl-lane-ruler-tick"
            :style="{ left: tick.pct + '%' }"
          >
            <div class="tl-lane-ruler-line" />
            <span class="tl-lane-ruler-label">{{ tick.label }}</span>
          </div>
        </div>

        <article
          v-for="event in compareEvents"
          :key="event.id"
          class="tl-lane-row"
          :class="{ 'tl-lane-row-active': activeCompareId === event.id }"
        >
          <div class="tl-lane-info">
            <div class="tl-lane-info-top">
              <h3 class="tl-lane-title">{{ event.title }}</h3>
              <span class="tl-inline-chip">{{ getDurationLabel(event) }}</span>
            </div>
            <div class="tl-lane-range">{{ formatEventRange(event) }}</div>
            <div class="tl-lane-meta">
              <span v-if="event.category" class="tl-card-category">{{ resolveCategoryMeta(event.category).label }}</span>
              <span v-if="event.location" class="tl-card-loc">{{ event.location }}</span>
            </div>
            <div class="tl-lane-actions">
              <button type="button" class="tl-inline-link" @click="openDetail(event)">展开详情</button>
              <button v-if="canEdit(event)" type="button" class="tl-inline-link" @click="openEdit(event)">编辑</button>
              <button type="button" class="tl-inline-link danger" @click="removeCompareId(event.id)">移出</button>
            </div>
          </div>
          <div class="tl-lane-track" @click="setActiveCompare(event.id)">
            <div class="tl-lane-track-base" />
            <div
              class="tl-lane-bar-shell"
              :class="{ 'tl-lane-bar-shell-point': isInstantEvent(event) }"
              :style="getLaneStyle(event)"
            >
              <div class="tl-lane-bar" :class="{ 'tl-lane-bar-active': activeCompareId === event.id }" />
              <div class="tl-lane-bar-caption">{{ getDurationLabel(event) }}</div>
            </div>
          </div>
        </article>
      </div>

      <!-- Causal Graph View for Filtered Events -->
      <TimelineCausalGraph
        v-else-if="readingMode === 'causal'"
        :events="displayedEvents"
        :relations="causalRelations"
        @select-event="openDetail"
      />

      <!-- Chronological List View -->
      <div v-else class="tl-chronicle-cards">
        <article v-for="event in displayedEvents" :key="event.id" class="tl-event-card">
          <div class="tl-event-card__body" @click="openDetail(event)">
            <div class="tl-event-card__meta">
              <strong>{{ extractEventDisplayDate(event) }}</strong>
              <span
                class="tl-cat-badge"
                :style="{ color: resolveCategoryMeta(event.category).color, borderColor: resolveCategoryMeta(event.category).color }"
              >
                {{ event.category_label || resolveCategoryMeta(event.category).label }}
              </span>
              <span v-if="event.location" class="tl-muted">{{ event.location }}</span>
              <span class="tl-muted">{{ getDurationLabel(event) }}</span>
            </div>
            <h3 class="tl-event-card__title">{{ event.title }}</h3>
            <p v-if="event.description" class="tl-event-card__desc">{{ event.description }}</p>
          </div>

          <div class="tl-event-card__actions">
            <PButton size="sm" variant="secondary" @click="toggleCompareEvent(event)">
              {{ isCompared(event.id) ? '移出对比' : '加入对比' }}
            </PButton>
            <RouterLink
              v-if="canMapEvent(event)"
              :to="`/timeline/map?lat=${event.latitude}&lng=${event.longitude}&year=${event.start_year || ''}`"
            >
              <PButton size="sm" variant="secondary">地球定位 →</PButton>
            </RouterLink>
            <PButton size="sm" variant="secondary" @click="openDetail(event)">展开详情</PButton>
            <PButton v-if="canEdit(event)" size="sm" variant="secondary" @click="openWikiEdit(event)">编辑</PButton>
          </div>
        </article>
      </div>
    </template>

    <!-- Drawers & Modals -->
    <TimelineCompareSheet
      v-if="compareSheetOpen"
      :show="compareSheetOpen"
      :events="compareEvents"
      :active-compare-id="activeCompareId"
      :format-event-range="formatEventRange"
      :get-duration-label="getDurationLabel"
      @close="compareSheetOpen = false"
      @remove="removeCompareId"
      @clear="clearComparePool"
      @open-detail="(ev) => { compareSheetOpen = false; openDetail(ev) }"
      @focus-compare-scope="() => { compareSheetOpen = false; scopeMode = 'compare'; readingMode = 'lanes' }"
    />

    <TimelineEventDetailModal
      v-if="detailEvent"
      :event="detailEvent"
      :can-edit="canEdit(detailEvent)"
      :format-datetime="formatDatetime"
      @close="detailEvent = null"
      @edit="openWikiEdit(detailEvent!)"
      @history="openWikiHistory(detailEvent!)"
      @delete="confirmDelete(detailEvent!)"
      @decided="refreshDecidedEvent"
      @jump-event="jumpToDetailEvent"
    />

    <TimelineEventEditorSheet
      :show="wikiEditorOpen"
      :editing-event="wikiEditingEvent"
      :prefill="wikiPrefill"
      @close="wikiEditorOpen = false"
      @saved="onWikiEventSaved"
    />

    <TimelineEntityHistorySheet
      :show="Boolean(wikiHistoryEvent)"
      target-kind="event"
      :target-id="wikiHistoryEvent?.id || ''"
      :target-title="wikiHistoryEvent?.title || ''"
      @close="wikiHistoryEvent = null"
      @reverted="applyFilter"
    />

    <PModal v-if="showForm" size="lg" :title="editingEvent ? '编辑事件' : '新建事件'" @close="closeForm">
      <div class="a-modal-body">
        <TimelineEventFormSection v-model:form="form" v-model:tags-input="tagsInput" />
        <p class="tl-field-help">纬度范围 -90 到 90，经度范围 -180 到 180；不确定时可留空。</p>
        <p v-if="formError" class="tl-form-error">{{ formError }}</p>
      </div>
      <template #footer>
        <div class="a-modal-footer">
          <PButton variant="secondary" @click="closeForm">取消</PButton>
          <PButton :disabled="submitting" @click="submitForm">
            {{ submitting ? '保存中...' : (editingEvent ? '保存' : '创建') }}
          </PButton>
        </div>
      </template>
    </PModal>

    <PModal v-if="showPersonForm" size="md" title="新建人物" @close="showPersonForm = false">
      <div class="a-modal-body">
        <div class="form-group">
          <label class="form-label">姓名 *</label>
          <PInput v-model="personForm.name" placeholder="历史人物姓名" />
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:1">
            <label class="form-label">出生年份</label>
            <PInput v-model="personForm.birth_date" placeholder="yyyy/mm/dd" />
          </div>
          <div class="form-group" style="flex:1">
            <label class="form-label">去世年份</label>
            <PInput v-model="personForm.death_date" placeholder="yyyy/mm/dd" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">简介</label>
          <PTextarea v-model="personForm.bio" :rows="3" placeholder="人物生平简介" />
        </div>
        <div class="form-group">
          <label class="form-label">标签 (逗号分隔)</label>
          <PInput v-model="personTagsInput" placeholder="政治家, 军事家" />
        </div>
      </div>
      <template #footer>
        <div class="a-modal-footer">
          <PButton variant="secondary" @click="showPersonForm = false">取消</PButton>
          <PButton :disabled="personSubmitting" @click="submitPerson">
            {{ personSubmitting ? '创建中...' : '创建并添加轨迹' }}
          </PButton>
        </div>
      </template>
    </PModal>

    <p v-if="deleteError" class="tl-error" role="alert">{{ deleteError }}</p>
    <PConfirm
      :show="!!deletingEvent"
      title="删除事件"
      :message="deletingEvent ? `确定要删除「${deletingEvent.title}」吗？此操作不可撤销。` : ''"
      @confirm="doDelete"
      @cancel="deletingEvent = null"
    />

    <PModal v-if="historyEvent" :title="`历史版本 — ${historyEvent.title}`" @close="closeHistory">
      <div class="a-modal-body">
        <div v-if="loadingHistory" style="color:var(--a-color-muted);font-size:.85rem">加载中...</div>
        <div v-else-if="historyRevisions.length === 0" style="color:var(--a-color-muted);font-size:.85rem">无历史修订</div>
        <div v-else style="display:flex;flex-direction:column;gap:.75rem">
          <div
            v-for="rev in historyRevisions"
            :key="rev.id"
            style="border:var(--a-border);padding:.75rem;display:flex;flex-direction:column;gap:.25rem"
          >
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:.75rem;font-weight: 500">{{ rev.title }}</span>
              <span style="font-size:.65rem;color:var(--a-color-muted)">{{ formatDatetime(rev.created_at) }}</span>
            </div>
            <div style="font-size:.7rem;color:var(--a-color-muted)">编辑者: {{ rev.editor?.display_name || rev.editor?.username || '未知用户' }}</div>
            <div style="font-size:.7rem;color:var(--a-color-muted)">事件日期: {{ rev.event_date }}</div>
          </div>
        </div>
      </div>
    </PModal>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import { useTimelineStore } from '@/stores/timeline'
import { useAuthStore } from '@/stores/auth'
import { useSiteAccessStore } from '@/stores/siteAccess'
import { isAdminRole } from '@/utils/roles'
import type { TimelineEvent, TimelineEventRelation } from '@/types'
import PButton from '@/components/ui/PButton.vue'
import PModal from '@/components/ui/PModal.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import TimelineEventFormSection from '@/components/timeline/TimelineEventFormSection.vue'
import TimelineEventDetailModal from '@/components/timeline/TimelineEventDetailModal.vue'
import TimelineCuratedBoard from '@/components/timeline/TimelineCuratedBoard.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import { useTimelineComparison } from '@/composables/timeline/useTimelineComparison'
import { useTimelineEventEditor } from '@/composables/timeline/useTimelineEventEditor'
import { useTimelineHistory } from '@/composables/timeline/useTimelineHistory'
import { useTimelinePersonCreation } from '@/composables/timeline/useTimelinePersonCreation'
import { useTimelineToolsSheet } from '@/composables/timeline/useTimelineToolsSheet'
import {
  TIMELINE_CATEGORIES,
  extractEventDisplayDate,
  resolveCategoryMeta,
} from '@/utils/historicalDate'

const TimelineCompareSheet = defineAsyncComponent(() => import('@/components/timeline/TimelineCompareSheet.vue'))
const TimelineCausalGraph = defineAsyncComponent(() => import('@/components/timeline/TimelineCausalGraph.vue'))
const TimelineEventEditorSheet = defineAsyncComponent(() => import('@/components/timeline/TimelineEventEditorSheet.vue'))

const store = useTimelineStore()
const authStore = useAuthStore()
const siteAccessStore = useSiteAccessStore()
const canEditTimeline = computed(() =>
  authStore.isAuthenticated && siteAccessStore.isFeatureEnabled('timeline', 'timeline.edit'),
)
const route = useRoute()
const { openToolsSheet } = useTimelineToolsSheet()

const { events, loading, error } = storeToRefs(store)

const scopeMode = ref<'curated' | 'filter' | 'compare'>('curated')
const readingMode = ref<'lanes' | 'chronicle' | 'causal'>('lanes')
const curatedCount = ref(0)
const compareSheetOpen = ref(false)

const yearStartInput = ref('')
const yearEndInput = ref('')
const filterCategory = ref('')

const categoryOptions = computed(() => [
  { label: '全部分类', value: '' },
  ...TIMELINE_CATEGORIES.map((c) => ({ label: c.label, value: c.key })),
])

const sortedEvents = computed(() =>
  [...events.value].sort((a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime()),
)

const {
  compareIds,
  activeCompareId,
  compareEvents,
  laneTicks,
  formatDatetime,
  formatEventRange,
  getDurationLabel,
  getLaneStyle,
  isInstantEvent,
  canMapEvent,
  isCompared,
  setActiveCompare,
  upsertHydratedEvent,
  removeHydratedEvent,
  removeCompareId,
  toggleCompareEvent,
  clearComparePool,
  fetchEventById,
} = useTimelineComparison({ sortedEvents })

const displayedEvents = computed(() =>
  scopeMode.value === 'compare' ? compareEvents.value : sortedEvents.value,
)

const causalRelations = computed<TimelineEventRelation[]>(() => {
  const seen = new Set<string>()
  const collected: TimelineEventRelation[] = []
  for (const event of displayedEvents.value) {
    for (const rel of [...(event.outgoing_links ?? []), ...(event.incoming_links ?? [])]) {
      const key = rel.id || `${rel.source_event_id}:${rel.target_event_id}:${rel.relation_type}`
      if (seen.has(key)) continue
      seen.add(key)
      collected.push(rel)
    }
  }
  return collected
})

const {
  detailEvent,
  showForm,
  editingEvent,
  deletingEvent,
  submitting,
  formError,
  deleteError,
  form,
  tagsInput,
  openDetail,
  refreshDecidedEvent,
  openEdit,
  closeForm,
  submitForm,
  confirmDelete,
  doDelete,
} = useTimelineEventEditor({
  events,
  setActiveCompare,
  upsertHydratedEvent,
  removeHydratedEvent,
  removeCompareId,
  fetchEventById,
})

const {
  historyEvent,
  historyRevisions,
  loadingHistory,
  closeHistory,
} = useTimelineHistory()

const {
  showPersonForm,
  personSubmitting,
  personForm,
  personTagsInput,
  submitPerson,
} = useTimelinePersonCreation()

const canEdit = (event: TimelineEvent) =>
  canEditTimeline.value &&
  (event.user_id === authStore.user?.uuid || isAdminRole(authStore.user?.role))

onBeforeUnmount(() => store.cancelEventRequests())

const applyFilter = () => {
  const ys = yearStartInput.value.trim() ? Number(yearStartInput.value) : undefined
  const ye = yearEndInput.value.trim() ? Number(yearEndInput.value) : undefined
  store.fetchEvents({
    category: filterCategory.value || undefined,
    yearStart: Number.isFinite(ys) ? ys : undefined,
    yearEnd: Number.isFinite(ye) ? ye : undefined,
    limit: 200,
    includeRelations: true,
  })
}

const resetFilter = () => {
  yearStartInput.value = ''
  yearEndInput.value = ''
  filterCategory.value = ''
  store.fetchEvents({ limit: 200, includeRelations: true })
}

const wikiEditorOpen = ref(false)
const wikiEditingEvent = ref<TimelineEvent | null>(null)
const wikiHistoryEvent = ref<TimelineEvent | null>(null)
const wikiPrefill = ref<{ title?: string; source_title?: string; source_url?: string } | null>(null)

const openWikiCreate = () => {
  wikiEditingEvent.value = null
  wikiPrefill.value = null
  wikiEditorOpen.value = true
}

const openWikiEdit = (event: TimelineEvent) => {
  detailEvent.value = null
  wikiEditingEvent.value = event
  wikiPrefill.value = null
  wikiEditorOpen.value = true
}

const openWikiHistory = (event: TimelineEvent) => {
  detailEvent.value = null
  wikiHistoryEvent.value = event
}

const onWikiEventSaved = (saved: TimelineEvent) => {
  upsertHydratedEvent(saved)
  applyFilter()
}

const jumpToDetailEvent = async (eventId: string) => {
  const found = await fetchEventById(eventId)
  if (found) openDetail(found)
}

const applyRouteQuery = async () => {
  const eventId = typeof route.query.event === 'string' ? route.query.event : ''
  if (eventId) {
    const event = await fetchEventById(eventId)
    if (event) openDetail(event)
  } else if (route.query.create !== 'event') {
    detailEvent.value = null
  }

  if (route.query.create === 'event' && canEditTimeline.value) {
    wikiEditingEvent.value = null
    wikiPrefill.value = {
      title: typeof route.query.title === 'string' ? route.query.title : undefined,
      source_title: typeof route.query.source_title === 'string' ? route.query.source_title : undefined,
      source_url: typeof route.query.source_url === 'string' ? route.query.source_url : undefined,
    }
    wikiEditorOpen.value = true
  }
}

onMounted(() => {
  void store.fetchEvents({ limit: 200, includeRelations: true })
})

watch(
  () => [route.query.event, route.query.create] as const,
  () => { void applyRouteQuery() },
  { immediate: true },
)
</script>

<style scoped>
@import "./timelineHome.css";

.tl-page {
  padding-bottom: 4rem;
}

.tl-page-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.tl-ctrl-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.65rem 0.85rem;
  margin-bottom: 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
}

.tl-ctrl-bar__group {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.tl-seg {
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: var(--a-color-bg);
}

.tl-seg__btn {
  border: none;
  border-right: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
  color: var(--a-color-muted);
  padding: 0.42rem 0.75rem;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.tl-seg__btn:last-child {
  border-right: none;
}

.tl-seg__btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.tl-globe-link {
  display: inline-flex;
  align-items: center;
  padding: 0.35rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--a-color-fg);
  text-decoration: none;
}

.tl-filter-strip {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr auto auto;
  gap: 0.6rem;
  align-items: center;
  padding: 0.75rem 0.85rem;
  margin-bottom: 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.tl-chronicle-cards {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.tl-event-card {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 0.95rem 1.1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.tl-event-card:hover {
  border-color: var(--a-color-border);
}

.tl-event-card__body {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.tl-event-card__meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-size: 0.78rem;
  margin-bottom: 0.3rem;
}

.tl-cat-badge {
  font-size: 0.72rem;
  padding: 1px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
}

.tl-event-card__title {
  margin: 0 0 0.25rem;
  font-size: 1rem;
  font-weight: 600;
}

.tl-event-card__desc {
  margin: 0;
  font-size: 0.84rem;
  color: var(--a-color-muted);
  line-height: 1.55;
}

.tl-event-card__actions {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.tl-muted {
  color: var(--a-color-muted);
}

@media (max-width: 900px) {
  .tl-page-actions {
    width: 100%;
    justify-content: flex-start;
  }
  .tl-ctrl-bar {
    padding: 0.55rem 0.65rem;
    gap: 0.5rem;
  }
  .tl-ctrl-bar__group {
    width: 100%;
    gap: 0.5rem;
  }
  .tl-filter-strip {
    grid-template-columns: 1fr 1fr;
  }
  .tl-event-card {
    flex-direction: column;
  }
}
</style>
