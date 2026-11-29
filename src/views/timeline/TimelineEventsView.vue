<template>
  <div class="a-page-xl tl-events-page">
    <PPageHeader title="历史事件库" subtitle="支持按公元前/后年份区间、分类、政权与关键词检索，所有人均可协编完善。">
      <template #actions>
        <PButton v-if="authStore.isAuthenticated" @click="openCreate">新增历史事件</PButton>
      </template>
    </PPageHeader>

    <section class="tl-filter-bar">
      <PInput v-model="filters.search" placeholder="搜索标题、地点或内容…" @keydown.enter="reloadPage(1)" />
      <PSelect
        :model-value="filters.category"
        :options="categoryOptions"
        placeholder="全部分类"
        @update:model-value="(val) => { filters.category = String(val || ''); reloadPage(1) }"
      />
      <PSelect
        :model-value="filters.polity_id"
        :options="polityOptions"
        placeholder="全部政权"
        @update:model-value="(val) => { filters.polity_id = String(val || ''); reloadPage(1) }"
      />
      <PInput v-model="filters.year_start" type="number" placeholder="起始年（如 -770）" />
      <PInput v-model="filters.year_end" type="number" placeholder="结束年（如 -403）" />
      <PButton variant="secondary" size="sm" @click="reloadPage(1)">筛选</PButton>
      <PButton variant="secondary" size="sm" @click="resetFilters">重置</PButton>
    </section>

    <div v-if="loading" class="tl-loading">
      <PSkeleton :rows="5" />
    </div>
    <PEmpty
      v-else-if="!events.length"
      title="未找到符合条件的历史事件"
      description="可放宽年份或分类条件，或点击右上角补充新的历史事件词条。"
    />
    <div v-else class="tl-events-list">
      <article v-for="ev in events" :key="ev.id" class="tl-event-row">
        <div class="tl-event-row__main" @click="openDetail(ev)">
          <div class="tl-event-row__top">
            <span class="tl-event-row__date">{{ extractEventDisplayDate(ev) }}</span>
            <span
              class="tl-cat-tag"
              :style="{
                color: resolveCategoryMeta(ev.category).color,
                borderColor: resolveCategoryMeta(ev.category).color,
              }"
            >
              {{ ev.category_label || resolveCategoryMeta(ev.category).label }}
            </span>
            <span v-if="ev.location" class="tl-event-row__loc">{{ ev.location }}</span>
          </div>
          <h3 class="tl-event-row__title">{{ ev.title }}</h3>
          <p v-if="ev.description" class="tl-event-row__desc">{{ ev.description }}</p>
        </div>
        <div class="tl-event-row__actions">
          <PButton size="sm" variant="secondary" @click="openDetail(ev)">详情</PButton>
          <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="openEdit(ev)">编辑</PButton>
          <PButton size="sm" variant="secondary" @click="openHistory(ev)">版本</PButton>
        </div>
      </article>
    </div>

    <div v-if="total > pageSize" class="tl-pagination">
      <PButton size="sm" variant="secondary" :disabled="page <= 1" @click="reloadPage(page - 1)">上一页</PButton>
      <span class="tl-pagination__info">第 {{ page }} / {{ totalPages }} 页（共 {{ total }} 条）</span>
      <PButton size="sm" variant="secondary" :disabled="page >= totalPages" @click="reloadPage(page + 1)">下一页</PButton>
    </div>

    <TimelineEventDetailModal
      v-if="detailEvent"
      :event="detailEvent"
      :can-edit="canDeleteEvent(detailEvent)"
      :format-datetime="(v) => extractEventDisplayDate({ event_date: v })"
      @close="detailEvent = null"
      @edit="openEdit(detailEvent!)"
      @history="openHistory(detailEvent!)"
      @delete="deleteEvent(detailEvent!)"
      @decided="reloadPage(page)"
      @jump-event="jumpToEvent"
    />

    <TimelineEventEditorSheet
      :show="editorOpen"
      :editing-event="editingEvent"
      @close="editorOpen = false"
      @saved="reloadPage(page)"
    />

    <TimelineEntityHistorySheet
      :show="Boolean(historyEvent)"
      target-kind="event"
      :target-id="historyEvent?.id || ''"
      :target-title="historyEvent?.title || ''"
      @close="historyEvent = null"
      @reverted="reloadPage(page)"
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
      @cancel="cancelDeleteEvent"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import TimelineEventDetailModal from '@/components/timeline/TimelineEventDetailModal.vue'
import TimelineEventEditorSheet from '@/components/timeline/TimelineEventEditorSheet.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { isModeratorRole } from '@/utils/roles'
import type { TimelineEvent, TimelinePolity } from '@/types/timeline'
import { TIMELINE_CATEGORIES, extractEventDisplayDate, resolveCategoryMeta } from '@/utils/historicalDate'

const authStore = useAuthStore()
const toast = useToast()
const loading = ref(false)
const events = ref<TimelineEvent[]>([])
const polities = ref<TimelinePolity[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 20

const filters = ref({
  search: '',
  category: '',
  polity_id: '',
  year_start: '',
  year_end: '',
})

const categoryOptions = computed(() => [
  { label: '全部分类', value: '' },
  ...TIMELINE_CATEGORIES.map((cat) => ({ label: cat.label, value: cat.key })),
])

const polityOptions = computed(() => [
  { label: '全部政权', value: '' },
  ...polities.value.map((pol) => ({ label: pol.name, value: pol.id })),
])

const detailEvent = ref<TimelineEvent | null>(null)
const editorOpen = ref(false)
const editingEvent = ref<TimelineEvent | null>(null)
const historyEvent = ref<TimelineEvent | null>(null)
const pendingDeleteEvent = ref<TimelineEvent | null>(null)
const deletingEvent = ref(false)
const deleteError = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

function canDeleteEvent(ev: TimelineEvent) {
  return isModeratorRole(authStore.user?.role) || ev.user_id === authStore.user?.uuid
}

async function reloadPage(targetPage = 1) {
  page.value = targetPage
  loading.value = true
  try {
    const res = await timelineWikiApi.listEvents({
      page: targetPage,
      limit: pageSize,
      search: filters.value.search,
      category: filters.value.category,
      polity_id: filters.value.polity_id,
      year_start: filters.value.year_start ? Number(filters.value.year_start) : null,
      year_end: filters.value.year_end ? Number(filters.value.year_end) : null,
    })
    events.value = res.data || []
    total.value = res.total || 0
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  filters.value = { search: '', category: '', polity_id: '', year_start: '', year_end: '' }
  void reloadPage(1)
}

async function openDetail(ev: TimelineEvent) {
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

function openCreate() {
  editingEvent.value = null
  editorOpen.value = true
}

function openEdit(ev: TimelineEvent) {
  detailEvent.value = null
  editingEvent.value = ev
  editorOpen.value = true
}

function openHistory(ev: TimelineEvent) {
  detailEvent.value = null
  historyEvent.value = ev
}

function deleteEvent(ev: TimelineEvent) {
  pendingDeleteEvent.value = ev
  deleteError.value = ''
}

function cancelDeleteEvent() {
  if (deletingEvent.value) return
  pendingDeleteEvent.value = null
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
    await reloadPage(page.value)
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : '删除失败，请稍后重试。'
  } finally {
    deletingEvent.value = false
  }
}

onMounted(async () => {
  await Promise.all([
    reloadPage(1),
    timelineWikiApi.listPolities({ limit: 100 }).then((r) => (polities.value = r.data || [])).catch(() => {}),
  ])
})
</script>

<style scoped>
.tl-events-page {
  padding-bottom: 4rem;
}

.tl-filter-bar {
  display: grid;
  grid-template-columns: 1.5fr 1fr 1fr 0.8fr 0.8fr auto auto;
  gap: 0.6rem;
  align-items: center;
  margin-bottom: 1.25rem;
  padding: 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.tl-select {
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.82rem;
}

.tl-events-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.tl-event-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 1rem 1.15rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.tl-event-row__main {
  flex: 1;
  cursor: pointer;
}

.tl-event-row__top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 0.3rem;
}

.tl-event-row__date {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--a-color-fg);
}

.tl-cat-tag {
  font-size: 0.7rem;
  padding: 1px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
}

.tl-event-row__loc {
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tl-event-row__title {
  margin: 0 0 0.25rem;
  font-size: 1rem;
  font-weight: 500;
}

.tl-event-row__desc {
  margin: 0;
  font-size: 0.84rem;
  color: var(--a-color-muted);
  line-height: 1.55;
}

.tl-event-row__actions {
  display: flex;
  gap: 0.4rem;
  flex-shrink: 0;
}

.tl-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.85rem;
  margin-top: 1.5rem;
}

.tl-pagination__info {
  font-size: 0.8rem;
  color: var(--a-color-muted);
}

@media (max-width: 960px) {
  .tl-filter-bar {
    grid-template-columns: 1fr 1fr;
  }
  .tl-event-row {
    flex-direction: column;
  }
}
</style>
