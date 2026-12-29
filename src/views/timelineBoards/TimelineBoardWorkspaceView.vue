<template>
  <div class="tbw-page">
    <div v-if="loading" class="tbw-state">加载中…</div>
    <PEmpty v-else-if="errorMessage && !detail" title="无法打开时间线" :description="errorMessage" align="center" />

    <template v-else-if="detail">
      <header class="tbw-head">
        <div class="tbw-head__left">
          <RouterLink to="/timeline" class="tbw-back">← 时间线</RouterLink>
          <div class="tbw-title-row">
            <h1 class="tbw-title">{{ detail.board.title }}</h1>
            <span class="tbw-summary">
              <i class="tbw-status-dot" aria-hidden="true" />
              {{ detail.lanes.length }} 条轨道 · {{ detail.nodes.length }} 个节点
            </span>
            <span class="tbw-chip">{{ axisModeLabel(detail.board.axis_mode) }}</span>
            <span v-if="detail.board.secondary_calendar === 'chinese'" class="tbw-chip tbw-chip--cn">中国纪年</span>
          </div>
          <p v-if="detail.board.description" class="tbw-desc">{{ detail.board.description }}</p>
        </div>

        <div class="tbw-head__actions">
          <select
            v-if="detail.is_owner"
            class="tbw-select"
            :value="detail.board.visibility"
            aria-label="可见范围"
            @change="updateVisibility"
          >
            <option v-for="opt in VISIBILITY_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
          <button
            v-if="detail.is_owner && detail.board.visibility === 'unlisted' && detail.board.share_token"
            type="button"
            class="tbw-btn"
            @click="copyShareLink"
          >
            复制链接
          </button>
          <button v-if="detail.is_owner" type="button" class="tbw-btn" @click="showQuickImport = true">文本快录</button>
          <button v-if="detail.is_owner" type="button" class="tbw-btn" @click="showCalendarModal = true">历法</button>
          <button type="button" class="tbw-btn" @click="handleExport('json')">导出 JSON</button>
          <button type="button" class="tbw-btn" @click="handleExport('markdown')">导出 MD</button>
          <button v-if="authStore.isAuthenticated" type="button" class="tbw-btn" @click="handleDuplicate">复制</button>
          <button v-if="detail.is_owner" type="button" class="tbw-btn tbw-btn--danger" @click="handleDeleteBoard">删除</button>
          <PButton v-if="detail.is_owner" size="sm" @click="openNewNode()">新建节点</PButton>
        </div>
      </header>

      <p v-if="statusNotice" class="tbw-notice">{{ statusNotice }}</p>

      <!-- Single Unified Control Bar -->
      <section class="tbw-ctrl-bar">
        <div class="tbw-seg" role="group" aria-label="视图切换">
          <button type="button" class="tbw-seg__btn" :class="{ 'is-active': viewMode === 'story' }" @click="viewMode = 'story'">时间轴</button>
          <button type="button" class="tbw-seg__btn" :class="{ 'is-active': viewMode === 'table' }" @click="viewMode = 'table'">表格</button>
          <button type="button" class="tbw-seg__btn" :class="{ 'is-active': viewMode === 'graph' }" @click="viewMode = 'graph'">脉络图</button>
        </div>

        <select
          class="tbw-select"
          :class="{ 'is-active-btn': isSecondaryView }"
          :value="isSecondaryView ? viewMode : ''"
          aria-label="更多视图"
          @change="onSelectMoreView"
        >
          <option value="" disabled>更多</option>
          <option v-for="opt in secondaryViews" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>

        <div class="tbw-seg" role="group" aria-label="排序方式">
          <button type="button" class="tbw-seg__btn" :class="{ 'is-active': orderMode === 'chronological' }" @click="orderMode = 'chronological'">时间序</button>
          <button type="button" class="tbw-seg__btn" :class="{ 'is-active': orderMode === 'narrative' }" @click="orderMode = 'narrative'">讲述序</button>
        </div>

        <input v-model="searchQuery" class="tbw-search" placeholder="筛选标题、正文或标签…" />

        <select v-model="laneFilter" class="tbw-select">
          <option value="">全部轨道</option>
          <option v-for="l in detail.lanes" :key="l.id" :value="l.id">{{ l.title }}</option>
        </select>

        <select v-if="allTags.length" v-model="tagFilter" class="tbw-select">
          <option value="">全部标签</option>
          <option v-for="t in allTags" :key="t" :value="t">{{ t }}</option>
        </select>

        <select v-model="relFilter" class="tbw-select">
          <option value="">全部关系</option>
          <option v-for="opt in RELATION_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>

        <button
          type="button"
          class="tbw-btn"
          :class="{ 'is-active-btn': showBacklog }"
          @click="showBacklog = !showBacklog"
        >
          暂存箱（{{ backlogNodes.length }}）
        </button>

        <button v-if="detail.is_owner" type="button" class="tbw-btn" @click="saveCurrentView">+ 存视图</button>
      </section>

      <section v-if="savedViews.length" class="tbw-saved-views" aria-label="已保存视图">
        <div v-for="sv in savedViews" :key="sv.id" class="tbw-sv-chip">
          <button type="button" class="tbw-sv-apply" @click="applySavedView(sv)">{{ sv.name }}</button>
          <button v-if="detail.is_owner" type="button" class="tbw-sv-del" @click="deleteSavedView(sv.id)">×</button>
        </div>
      </section>

      <div class="tbw-body" :class="{ 'has-backlog': showBacklog }">
        <main class="tbw-main">
          <TimelineBoardAxisView
            v-if="viewMode === 'story'"
            :board="detail.board"
            :lanes="detail.lanes"
            :nodes="filteredNodes"
            :edges="filteredEdges"
            :links="detail.links"
            :entities="detail.entities || []"
            :node-entities="detail.node_entities || []"
            :tag-colors="detail.board.tag_colors || {}"
            :order-mode="orderMode"
            :readonly="!detail.is_owner"
            @edit-node="openEditNode"
            @add-node="(lid) => openNewNode(lid, true)"
            @quick-create="(title, lid) => handleQuickCreateNode(title, lid, true)"
          />

          <TimelineBoardLanesView
            v-else-if="viewMode === 'lanes'"
            :lanes="detail.lanes"
            :nodes="filteredNodes"
            :edges="filteredEdges"
            :links="detail.links"
            :tag-colors="detail.board.tag_colors || {}"
            :readonly="!detail.is_owner"
            @edit-node="openEditNode"
            @add-node="(lid) => openNewNode(lid, true)"
            @drop-node-lane="handleDropNodeLane"
            @add-lane="handleAddLane"
            @rename-lane="handleRenameLane"
            @delete-lane="handleDeleteLane"
            @toggle-lane="handleToggleLane"
            @move-lane="handleMoveLane"
          />

          <TimelineBoardTableView
            v-else-if="viewMode === 'table'"
            :board="detail.board"
            :lanes="detail.lanes"
            :nodes="filteredNodes"
            :links="detail.links"
            :readonly="!detail.is_owner"
            @edit-node="openEditNode"
            @quick-update="handleQuickUpdateNode"
            @quick-create="handleQuickCreateNode"
          />

          <TimelineBoardGraphView
            v-else-if="viewMode === 'graph'"
            :lanes="detail.lanes"
            :nodes="filteredNodes"
            :edges="filteredEdges"
            :readonly="!detail.is_owner"
            @edit-node="openEditNode"
            @create-edge="handleCreateEdge"
            @delete-edge="handleDeleteEdge"
          />

          <TimelineBoardGridView
            v-else-if="viewMode === 'grid'"
            :board="detail.board"
            :lanes="detail.lanes"
            :nodes="filteredNodes"
            :readonly="!detail.is_owner"
            @edit-node="openEditNode"
            @add-node="(lid) => openNewNode(lid, true)"
          />

          <TimelineBoardMatrixView
            v-else
            :entities="detail.entities || []"
            :node-entities="detail.node_entities || []"
            :nodes="filteredNodes"
            :readonly="!detail.is_owner"
            @edit-node="openEditNode"
            @create-entity="handleCreateEntity"
            @delete-entity="handleDeleteEntity"
            @bind-entity="handleBindEntity"
            @unbind-entity="handleUnbindEntity"
          />
        </main>

        <!-- Unscheduled Backlog Tray -->
        <aside v-if="showBacklog" class="tbw-backlog" aria-label="暂存箱">
          <div class="tbw-backlog__head">
            <strong>暂存箱（{{ backlogNodes.length }}）</strong>
            <button v-if="detail.is_owner" type="button" class="tbw-mini-btn" @click="openNewNode('', false)">+ 记一条</button>
          </div>
          <div v-if="!backlogNodes.length" class="tbw-backlog__empty">暂无未排期卡片</div>
          <button
            v-for="node in backlogNodes"
            :key="node.id"
            type="button"
            class="tbw-backlog-card"
            @click="openEditNode(node)"
          >
            <strong>{{ node.title }}</strong>
            <span v-if="node.tags?.length">{{ node.tags.join(' · ') }}</span>
          </button>
        </aside>
      </div>

      <TimelineNodeDrawer
        :open="showNodeDrawer"
        :board="detail.board"
        :lanes="detail.lanes"
        :all-nodes="detail.nodes"
        :edges="detail.edges"
        :links="detail.links"
        :entities="detail.entities || []"
        :node-entities="detail.node_entities || []"
        :node="editingNode"
        :default-lane-id="drawerDefaultLaneId"
        :default-scheduled="drawerDefaultScheduled"
        :readonly="!detail.is_owner"
        :saving="savingNode"
        @close="showNodeDrawer = false"
        @save="handleSaveNode"
        @delete="handleDeleteNode"
        @create-link="handleCreateLink"
        @delete-link="handleDeleteLink"
        @create-edge="handleCreateEdge"
        @delete-edge="handleDeleteEdge"
        @bind-entity="handleBindEntityWithRole"
        @unbind-entity="handleUnbindEntity"
      />

      <TimelineQuickImportModal
        :open="showQuickImport"
        :saving="quickImporting"
        @close="showQuickImport = false"
        @submit="handleQuickImport"
      />

      <TimelineCalendarModal
        :open="showCalendarModal"
        :board="detail.board"
        :saving="savingCalendar"
        @close="showCalendarModal = false"
        @save="handleSaveCalendar"
      />

      <div v-if="pendingConfirm" class="tbw-confirm-backdrop" @click.self="pendingConfirm = null">
        <div class="tbw-confirm" role="alertdialog" aria-modal="true">
          <p>{{ pendingConfirm.message }}</p>
          <div class="tbw-confirm__actions">
            <button type="button" class="tbw-btn" @click="pendingConfirm = null">取消</button>
            <button type="button" class="tbw-btn tbw-btn--danger" @click="runPendingConfirm">确认删除</button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import TimelineBoardLanesView from '@/components/timelineBoards/TimelineBoardLanesView.vue'
import TimelineBoardTableView from '@/components/timelineBoards/TimelineBoardTableView.vue'
import TimelineBoardGraphView from '@/components/timelineBoards/TimelineBoardGraphView.vue'
import TimelineBoardAxisView from '@/components/timelineBoards/TimelineBoardAxisView.vue'
import TimelineBoardGridView from '@/components/timelineBoards/TimelineBoardGridView.vue'
import TimelineBoardMatrixView from '@/components/timelineBoards/TimelineBoardMatrixView.vue'
import TimelineQuickImportModal from '@/components/timelineBoards/TimelineQuickImportModal.vue'
import TimelineNodeDrawer from '@/components/timelineBoards/TimelineNodeDrawer.vue'
import TimelineCalendarModal from '@/components/timelineBoards/TimelineCalendarModal.vue'
import { timelineBoardsApi, type NodeMutationPayload } from '@/api/timelineBoards'
import { useAuthStore } from '@/stores/auth'
import type {
  CalendarConfig,
  TimelineAxisMode,
  TimelineBoardDetail,
  TimelineBoardLane,
  TimelineBoardNode,
  TimelineEntityKind,
  TimelineLinkKind,
  TimelineRelationType,
  TimelineSavedView,
  TimelineSecondaryCalendar,
  TimelineVisibility,
} from '@/types/timelineBoard'
import { RELATION_OPTIONS, VISIBILITY_OPTIONS, axisModeLabel } from '@/utils/timelineCalendar'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const boardId = computed(() => String(route.params.boardId || ''))
const shareToken = computed(() => String(route.query.share_token || ''))

const loading = ref(false)
const errorMessage = ref('')
const statusNotice = ref('')
const detail = ref<TimelineBoardDetail | null>(null)

const viewMode = ref<'lanes' | 'table' | 'graph' | 'story' | 'grid' | 'matrix'>('story')
const secondaryViews: Array<{ value: 'lanes' | 'matrix' | 'grid'; label: string }> = [
  { value: 'lanes', label: '对齐泳道' },
  { value: 'matrix', label: '矩阵' },
  { value: 'grid', label: '网格' },
]
const isSecondaryView = computed(() =>
  viewMode.value === 'lanes' || viewMode.value === 'matrix' || viewMode.value === 'grid',
)

function onSelectMoreView(ev: Event) {
  const value = (ev.target as HTMLSelectElement).value
  if (value === 'lanes' || value === 'matrix' || value === 'grid') {
    viewMode.value = value
  }
}
const orderMode = ref<'chronological' | 'narrative'>('chronological')
const searchQuery = ref('')
const laneFilter = ref('')
const tagFilter = ref('')
const relFilter = ref('')
const showBacklog = ref(false)
const showQuickImport = ref(false)
const quickImporting = ref(false)

const showNodeDrawer = ref(false)
const editingNode = ref<TimelineBoardNode | null>(null)
const drawerDefaultLaneId = ref('')
const drawerDefaultScheduled = ref(true)
const savingNode = ref(false)

const showCalendarModal = ref(false)
const savingCalendar = ref(false)
const pendingConfirm = ref<{ message: string; action: () => Promise<void> } | null>(null)

function askConfirm(message: string, action: () => Promise<void>) {
  pendingConfirm.value = { message, action }
}

async function runPendingConfirm() {
  const current = pendingConfirm.value
  pendingConfirm.value = null
  if (current) await current.action()
}

function flash(msg: string) {
  statusNotice.value = msg
  setTimeout(() => {
    if (statusNotice.value === msg) statusNotice.value = ''
  }, 2400)
}

async function loadBoard() {
  if (!boardId.value) return
  loading.value = true
  errorMessage.value = ''
  try {
    detail.value = await timelineBoardsApi.getBoard(boardId.value, shareToken.value || undefined)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '加载失败'
    detail.value = null
  } finally {
    loading.value = false
  }
}

watch([boardId, shareToken], () => {
  void loadBoard()
})

const allTags = computed(() => {
  const s = new Set<string>()
  for (const n of detail.value?.nodes ?? []) {
    for (const t of n.tags ?? []) s.add(t)
  }
  return Array.from(s)
})

const savedViews = computed<TimelineSavedView[]>(() => detail.value?.board.saved_views ?? [])

const filteredNodes = computed(() => {
  const list = detail.value?.nodes ?? []
  const q = searchQuery.value.trim().toLowerCase()
  const filtered = list.filter((n) => {
    if (laneFilter.value && n.lane_id !== laneFilter.value) return false
    if (tagFilter.value && !(n.tags || []).includes(tagFilter.value)) return false
    if (q) {
      const hay = `${n.title} ${n.body || ''} ${(n.tags || []).join(' ')}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
  if (orderMode.value === 'narrative') {
    return [...filtered].sort((a, b) => (a.narrative_order ?? a.sort_order) - (b.narrative_order ?? b.sort_order))
  }
  return filtered
})

const filteredEdges = computed(() => {
  const edges = detail.value?.edges ?? []
  if (!relFilter.value) return edges
  return edges.filter((e) => e.relation_type === relFilter.value)
})

const backlogNodes = computed(() => (detail.value?.nodes ?? []).filter((n) => !n.scheduled))

function openNewNode(laneId = '', scheduled = true) {
  editingNode.value = null
  drawerDefaultLaneId.value = laneId
  drawerDefaultScheduled.value = scheduled
  showNodeDrawer.value = true
}

function openEditNode(node: TimelineBoardNode) {
  editingNode.value = node
  showNodeDrawer.value = true
}

async function handleSaveNode(payload: NodeMutationPayload, nodeId: string | null) {
  if (!detail.value) return
  savingNode.value = true
  try {
    if (nodeId) {
      const updated = await timelineBoardsApi.updateNode(nodeId, payload)
      editingNode.value = updated
    } else {
      const created = await timelineBoardsApi.createNode(detail.value.board.id, payload)
      editingNode.value = created
    }
    await loadBoard()
    flash('已保存节点')
  } finally {
    savingNode.value = false
  }
}

async function handleQuickUpdateNode(nodeId: string, payload: NodeMutationPayload) {
  await timelineBoardsApi.updateNode(nodeId, payload)
  await loadBoard()
}

async function handleQuickCreateNode(title: string, laneId: string, forceScheduled = false) {
  if (!detail.value) return
  await timelineBoardsApi.createNode(detail.value.board.id, {
    title,
    lane_id: laneId || null,
    scheduled: forceScheduled || Boolean(laneId),
  })
  await loadBoard()
}

async function handleDropNodeLane(nodeId: string, laneId: string) {
  await timelineBoardsApi.updateNode(nodeId, { lane_id: laneId, scheduled: true })
  await loadBoard()
}

function handleDeleteNode(nodeId: string) {
  askConfirm('删除这个节点？', async () => {
    await timelineBoardsApi.deleteNode(nodeId)
    showNodeDrawer.value = false
    await loadBoard()
  })
}

async function handleAddLane(title: string) {
  if (!detail.value) return
  await timelineBoardsApi.createLane(detail.value.board.id, { title })
  await loadBoard()
}

async function handleRenameLane(laneId: string, title: string) {
  await timelineBoardsApi.updateLane(laneId, { title })
  await loadBoard()
}

function handleDeleteLane(laneId: string) {
  askConfirm('删除这条轨道？节点将保留为未分组。', async () => {
    await timelineBoardsApi.deleteLane(laneId)
    await loadBoard()
  })
}

async function handleToggleLane(lane: TimelineBoardLane) {
  await timelineBoardsApi.updateLane(lane.id, { collapsed: !lane.collapsed })
  await loadBoard()
}

async function handleMoveLane(idx: number, delta: number) {
  if (!detail.value) return
  const next = [...detail.value.lanes]
  const target = idx + delta
  if (target < 0 || target >= next.length) return
  const [moved] = next.splice(idx, 1)
  next.splice(target, 0, moved)
  await timelineBoardsApi.reorderLanes(detail.value.board.id, next.map((l) => l.id))
  await loadBoard()
}

async function handleCreateEdge(payload: { source_node_id: string; target_node_id: string; relation_type: TimelineRelationType }) {
  if (!detail.value) return
  await timelineBoardsApi.createEdge(detail.value.board.id, payload)
  await loadBoard()
}

async function handleDeleteEdge(edgeId: string) {
  await timelineBoardsApi.deleteEdge(edgeId)
  await loadBoard()
}

async function handleCreateLink(nodeId: string, payload: { target_kind: TimelineLinkKind; target_id?: string; title: string; subtitle?: string; url?: string }) {
  await timelineBoardsApi.createLink(nodeId, payload)
  await loadBoard()
}

async function handleDeleteLink(linkId: string) {
  await timelineBoardsApi.deleteLink(linkId)
  await loadBoard()
}

async function handleQuickImport(text: string) {
  if (!detail.value) return
  quickImporting.value = true
  try {
    const res = await timelineBoardsApi.quickImport(detail.value.board.id, text)
    showQuickImport.value = false
    await loadBoard()
    flash(`已导入 ${res.created_lanes} 条轨道、${res.created_nodes} 个节点`)
  } finally {
    quickImporting.value = false
  }
}

async function handleCreateEntity(payload: { kind: TimelineEntityKind; name: string }) {
  if (!detail.value) return
  await timelineBoardsApi.createEntity(detail.value.board.id, payload)
  await loadBoard()
}

async function handleDeleteEntity(entityId: string) {
  await timelineBoardsApi.deleteEntity(entityId)
  await loadBoard()
}

async function handleBindEntity(nodeId: string, entityId: string) {
  await timelineBoardsApi.bindNodeEntity(nodeId, { entity_id: entityId })
  await loadBoard()
}

async function handleBindEntityWithRole(nodeId: string, payload: { entity_id: string; role: string }) {
  await timelineBoardsApi.bindNodeEntity(nodeId, payload)
  await loadBoard()
}

async function handleUnbindEntity(bindingId: string) {
  await timelineBoardsApi.deleteNodeEntity(bindingId)
  await loadBoard()
}

const VIEW_LABELS: Record<'lanes' | 'table' | 'graph' | 'story' | 'grid' | 'matrix', string> = {
  story: '时间轴',
  table: '表格',
  graph: '脉络图',
  lanes: '对齐泳道',
  matrix: '矩阵',
  grid: '网格',
}

async function saveCurrentView() {
  if (!detail.value) return
  const next: TimelineSavedView = {
    id: `v-${Date.now()}`,
    name: `${VIEW_LABELS[viewMode.value]} · ${orderMode.value === 'narrative' ? '讲述序' : '时间序'}`,
    view_mode: viewMode.value,
    order_mode: orderMode.value,
    lane_filter: laneFilter.value,
    tag_filter: tagFilter.value,
    rel_filter: relFilter.value,
    search_query: searchQuery.value,
  }
  const views = [...savedViews.value, next]
  detail.value = await timelineBoardsApi.updateBoard(detail.value.board.id, { saved_views: views })
  flash('已保存视图')
}

function applySavedView(sv: TimelineSavedView) {
  viewMode.value = sv.view_mode
  orderMode.value = sv.order_mode || 'chronological'
  laneFilter.value = sv.lane_filter || ''
  tagFilter.value = sv.tag_filter || ''
  relFilter.value = sv.rel_filter || ''
  searchQuery.value = sv.search_query || ''
}

async function deleteSavedView(id: string) {
  if (!detail.value) return
  const views = savedViews.value.filter((v) => v.id !== id)
  detail.value = await timelineBoardsApi.updateBoard(detail.value.board.id, { saved_views: views })
}

async function handleSaveCalendar(payload: {
  axis_mode: TimelineAxisMode
  secondary_calendar: TimelineSecondaryCalendar
  timezone: string
  calendar_config: CalendarConfig
}) {
  if (!detail.value) return
  savingCalendar.value = true
  try {
    detail.value = await timelineBoardsApi.updateBoard(detail.value.board.id, payload)
    showCalendarModal.value = false
    flash('已更新历法设置')
  } finally {
    savingCalendar.value = false
  }
}

async function updateVisibility(ev: Event) {
  if (!detail.value) return
  const next = (ev.target as HTMLSelectElement).value as TimelineVisibility
  detail.value = await timelineBoardsApi.updateBoard(detail.value.board.id, { visibility: next })
  flash('已更新可见范围')
}

async function copyShareLink() {
  if (!detail.value?.board.share_token) return
  const url = `${window.location.origin}/timeline/${detail.value.board.id}?share_token=${detail.value.board.share_token}`
  await navigator.clipboard.writeText(url)
  flash('已复制分享链接')
}

async function handleExport(format: 'json' | 'markdown') {
  if (!detail.value) return
  const id = detail.value.board.id
  const token = shareToken.value || undefined
  const title = detail.value.board.title || 'timeline'
  const blob = format === 'json'
    ? new Blob([JSON.stringify(await timelineBoardsApi.exportBoardJSON(id, token), null, 2)], { type: 'application/json' })
    : new Blob([await timelineBoardsApi.exportBoardMarkdown(id, token)], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${title}.${format === 'json' ? 'json' : 'md'}`
  a.click()
  URL.revokeObjectURL(url)
}

async function handleDuplicate() {
  if (!detail.value) return
  const copied = await timelineBoardsApi.duplicateBoard(detail.value.board.id, shareToken.value || undefined)
  void router.push(`/timeline/${copied.board.id}`)
}

function handleDeleteBoard() {
  if (!detail.value) return
  const id = detail.value.board.id
  askConfirm('删除整张时间线？此操作不可撤销。', async () => {
    await timelineBoardsApi.deleteBoard(id)
    void router.push('/timeline')
  })
}

onMounted(() => {
  void loadBoard()
})
</script>

<style scoped>
.tbw-page {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.tbw-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.9rem;
  align-items: flex-start;
}

.tbw-back {
  font-size: 0.8rem;
  color: var(--a-color-muted);
  text-decoration: none;
}

.tbw-title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.tbw-title {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 500;
}

.tbw-desc {
  margin: 0.25rem 0 0;
  font-size: 0.86rem;
  color: var(--a-color-muted);
}

.tbw-head__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.tbw-ctrl-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.tbw-summary {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tbw-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--a-color-success);
  flex: 0 0 auto;
}

.tbw-seg {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.2rem;
  background: var(--a-color-surface-muted);
  border-radius: var(--a-radius-control, 4px);
}

.tbw-seg__btn {
  padding: 0.3rem 0.72rem;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control, 4px);
  background: transparent;
  color: var(--a-color-muted-soft);
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
}

.tbw-seg__btn:hover:not(.is-active) {
  color: var(--a-color-fg);
}

.tbw-seg__btn.is-active {
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  border-color: var(--a-color-border-soft);
}

.tbw-search {
  width: 220px;
  padding: 0.38rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.82rem;
}

.tbw-select,
.tbw-btn,
.tbw-mini-btn {
  padding: 0.36rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.8rem;
  cursor: pointer;
}

.tbw-btn.is-active-btn {
  border-color: var(--a-color-fg);
  background: var(--a-color-surface-muted, #f8fafc);
}

.tbw-btn--danger {
  color: #dc2626;
}

.tbw-chip {
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tbw-chip--cn {
  color: #7c3aed;
  border-color: #ddd6fe;
}

.tbw-notice {
  margin: 0;
  font-size: 0.8rem;
  color: var(--a-color-success);
}

.tbw-saved-views {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tbw-sv-chip {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  overflow: hidden;
  background: var(--a-color-bg, #fff);
}

.tbw-sv-apply,
.tbw-sv-del {
  border: 0;
  background: transparent;
  padding: 0.2rem 0.55rem;
  font-size: 0.75rem;
  cursor: pointer;
  color: var(--a-color-fg);
}

.tbw-sv-del {
  padding-left: 0.15rem;
  color: var(--a-color-muted);
}

.tbw-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.9rem;
}

.tbw-body.has-backlog {
  grid-template-columns: minmax(0, 1fr) 260px;
}

.tbw-backlog {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  height: fit-content;
}

.tbw-backlog__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.84rem;
}

.tbw-backlog__empty {
  font-size: 0.8rem;
  color: var(--a-color-muted);
}

.tbw-backlog-card {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-surface-muted, #f8fafc);
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
  font-size: 0.82rem;
}

.tbw-backlog-card span {
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tbw-state {
  padding: 2rem 0;
  color: var(--a-color-muted);
  font-size: 0.88rem;
}

.tbw-confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--a-z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.4);
  padding: 1rem;
}

.tbw-confirm {
  width: min(360px, 100%);
  padding: 1.15rem 1.25rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}

.tbw-confirm p {
  margin: 0 0 1rem;
  font-size: 0.9rem;
}

.tbw-confirm__actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

@media (max-width: 900px) {
  .tbw-body.has-backlog {
    grid-template-columns: 1fr;
  }
}
</style>
