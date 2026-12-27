<template>
  <div class="tbl-wrap">
    <!-- Era Bands strip -->
    <div v-if="eraBands.length" class="tbl-era-strip" aria-label="时期带">
      <button
        v-for="band in eraBands"
        :key="band.id"
        type="button"
        class="tbl-era-band"
        :style="{ borderLeftColor: band.color || '#7c3aed', background: bandBg(band.color) }"
        @click="emit('edit-node', band)"
      >
        <span class="tbl-era-band__title">{{ band.title }}</span>
        <span class="tbl-era-band__range">
          {{ band.start_display || '—' }}<template v-if="band.end_display"> – {{ band.end_display }}</template>
        </span>
      </button>
    </div>

    <!-- Time-Aligned Swimlanes Table -->
    <div class="tbl-scroll">
      <table class="tbl-matrix">
        <thead>
          <tr>
            <th class="tbl-sticky tbl-corner">轨道 \ 时间轴</th>
            <th v-for="col in timeColumns" :key="col.key" class="tbl-time-col">
              {{ col.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(lane, idx) in lanes"
            :key="lane.id"
            class="tbl-lane-row"
            :class="{ 'is-drag-over': dragOverLaneId === lane.id }"
            @dragover.prevent="onDragOverLane(lane.id)"
            @dragleave="onDragLeaveLane(lane.id)"
            @drop.prevent="onDropOnLane(lane.id)"
          >
            <th class="tbl-sticky tbl-lane-cell" :style="{ borderLeftColor: lane.color }">
              <div class="tbl-lane-head-top">
                <button
                  type="button"
                  class="tbl-lane__toggle"
                  :aria-label="lane.collapsed ? '展开轨道' : '折叠轨道'"
                  @click="emit('toggle-lane', lane)"
                >
                  {{ lane.collapsed ? '▸' : '▾' }}
                </button>
                <input
                  v-if="renamingLaneId === lane.id"
                  v-model="renamingLaneTitle"
                  class="tbl-rename-input"
                  @keyup.enter="commitRenameLane(lane)"
                  @keyup.escape="renamingLaneId = null"
                  @blur="commitRenameLane(lane)"
                />
                <span v-else class="tbl-lane__title">{{ lane.title }}</span>
                <span class="tbl-lane__count">{{ nodesForLane(lane.id).length }}</span>
              </div>

              <div v-if="!readonly" class="tbl-lane__actions">
                <button type="button" class="tbl-mini-btn" title="上移" :disabled="idx === 0" @click="emit('move-lane', idx, -1)">↑</button>
                <button type="button" class="tbl-mini-btn" title="下移" :disabled="idx === lanes.length - 1" @click="emit('move-lane', idx, 1)">↓</button>
                <button type="button" class="tbl-mini-btn" title="重命名" @click="promptRenameLane(lane)">改</button>
                <button type="button" class="tbl-mini-btn is-danger" title="删除轨道" @click="emit('delete-lane', lane.id)">删</button>
                <button type="button" class="tbl-mini-btn tbl-mini-btn--add" @click="emit('add-node', lane.id)">+ 节点</button>
              </div>
            </th>

            <template v-if="!lane.collapsed">
              <td v-for="col in timeColumns" :key="`${lane.id}-${col.key}`" class="tbl-slot">
                <button
                  v-for="node in nodesForCell(lane.id, col.key)"
                  :key="node.id"
                  type="button"
                  class="tbl-card"
                  :class="{
                    'is-hovered': hoveredId === node.id,
                    'is-related': relatedIds.has(node.id),
                  }"
                  :style="{ borderTopColor: node.color || lane.color }"
                  :draggable="!readonly"
                  @dragstart="onDragStart(node.id)"
                  @dragend="onDragEnd"
                  @mouseenter="hoveredId = node.id"
                  @mouseleave="hoveredId = null"
                  @click="emit('edit-node', node)"
                >
                  <div class="tbl-card__top">
                    <span class="tbl-card__date">{{ node.start_display || '未定时间' }}</span>
                    <span v-if="node.node_kind === 'milestone'" class="tbl-kind-dot" title="里程碑">◆</span>
                  </div>
                  <div v-if="node.chinese_label" class="tbl-card__cn">{{ node.chinese_label }}</div>
                  <div class="tbl-card__title">
                    <span v-if="node.parent_node_id" class="tbl-sub-badge">子</span>{{ node.title }}
                  </div>
                  <div v-if="node.tags?.length || metaCount(node.id).sources || metaCount(node.id).links" class="tbl-card__foot">
                    <span v-for="tag in (node.tags || []).slice(0, 2)" :key="tag" class="tbl-tag" :style="tagStyle(tag)">{{ tag }}</span>
                    <span v-if="metaCount(node.id).sources" class="tbl-meta-badge">来源 {{ metaCount(node.id).sources }}</span>
                    <span v-if="metaCount(node.id).links" class="tbl-meta-badge">关联 {{ metaCount(node.id).links }}</span>
                  </div>
                </button>
              </td>
            </template>
            <td v-else :colspan="timeColumns.length" class="tbl-collapsed-cell">
              已折叠（{{ nodesForLane(lane.id).length }} 个节点）
            </td>
          </tr>

          <tr v-if="unassignedNodes.length" class="tbl-lane-row">
            <th class="tbl-sticky tbl-lane-cell" style="border-left-color: #94a3b8">
              <div class="tbl-lane-head-top">
                <span class="tbl-lane__title">跨轨 / 未分组</span>
                <span class="tbl-lane__count">{{ unassignedNodes.length }}</span>
              </div>
            </th>
            <td v-for="col in timeColumns" :key="`unassigned-${col.key}`" class="tbl-slot">
              <button
                v-for="node in unassignedNodes.filter((n) => timeBucket(n).key === col.key)"
                :key="node.id"
                type="button"
                class="tbl-card"
                :draggable="!readonly"
                @dragstart="onDragStart(node.id)"
                @dragend="onDragEnd"
                @click="emit('edit-node', node)"
              >
                <div class="tbl-card__top">
                  <span class="tbl-card__date">{{ node.start_display || '未定时间' }}</span>
                </div>
                <div class="tbl-card__title">{{ node.title }}</div>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="!readonly" class="tbl-add-lane">
      <input
        v-model="newLaneTitle"
        class="tbl-add-lane__input"
        placeholder="新轨道名称…"
        @keyup.enter="submitNewLane"
      />
      <button type="button" class="tbl-mini-btn tbl-mini-btn--add" :disabled="!newLaneTitle.trim()" @click="submitNewLane">
        + 添加轨道
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type {
  TimelineBoardEdge,
  TimelineBoardLane,
  TimelineBoardLink,
  TimelineBoardNode,
} from '@/types/timelineBoard'

const props = defineProps<{
  lanes: TimelineBoardLane[]
  nodes: TimelineBoardNode[]
  edges: TimelineBoardEdge[]
  links: TimelineBoardLink[]
  tagColors: Record<string, string>
  readonly?: boolean
}>()

const emit = defineEmits<{
  'edit-node': [node: TimelineBoardNode]
  'add-node': [laneId: string]
  'drop-node-lane': [nodeId: string, laneId: string]
  'add-lane': [title: string]
  'rename-lane': [laneId: string, title: string]
  'delete-lane': [laneId: string]
  'toggle-lane': [lane: TimelineBoardLane]
  'move-lane': [index: number, delta: number]
}>()

const hoveredId = ref<string | null>(null)
const draggingNodeId = ref<string | null>(null)
const dragOverLaneId = ref<string | null>(null)
const newLaneTitle = ref('')
const renamingLaneId = ref<string | null>(null)
const renamingLaneTitle = ref('')

const scheduledNodes = computed(() => props.nodes.filter((n) => n.scheduled))
const eraBands = computed(() => scheduledNodes.value.filter((n) => n.node_kind === 'era_band'))
const laneIds = computed(() => new Set(props.lanes.map((l) => l.id)))
const regularNodes = computed(() => scheduledNodes.value.filter((n) => n.node_kind !== 'era_band'))
const unassignedNodes = computed(() =>
  regularNodes.value.filter((n) => !n.lane_id || !laneIds.value.has(n.lane_id)),
)

function timeBucket(node: TimelineBoardNode): { key: string; label: string; order: number } {
  if (typeof node.start_value?.year === 'number' && Number.isFinite(node.start_value.year)) {
    const y = node.start_value.year
    return {
      key: `yr:${y}`,
      label: y < 0 ? `公元前 ${Math.abs(y)} 年` : `${y}年`,
      order: y,
    }
  }
  if (node.start_value?.label?.trim()) {
    const label = node.start_value.label.trim()
    return {
      key: `lb:${label}`,
      label,
      order: node.start_sort_key ?? node.sort_order,
    }
  }
  if (node.start_display?.trim()) {
    return {
      key: `ds:${node.start_display}`,
      label: node.start_display,
      order: node.start_sort_key ?? node.sort_order,
    }
  }
  return { key: '__other', label: '未定时间', order: Number.MAX_SAFE_INTEGER }
}

const timeColumns = computed(() => {
  const seen = new Map<string, { key: string; label: string; order: number }>()
  for (const n of regularNodes.value) {
    const b = timeBucket(n)
    if (!seen.has(b.key)) seen.set(b.key, b)
  }
  const cols = Array.from(seen.values()).sort((a, b) => a.order - b.order)
  return cols.length ? cols : [{ key: '__empty', label: '时间列', order: 0 }]
})

const relatedIds = computed(() => {
  const s = new Set<string>()
  if (!hoveredId.value) return s
  for (const e of props.edges) {
    if (e.source_node_id === hoveredId.value) s.add(e.target_node_id)
    if (e.target_node_id === hoveredId.value) s.add(e.source_node_id)
  }
  return s
})

const linksCountByNode = computed(() => {
  const map = new Map<string, number>()
  for (const l of props.links) map.set(l.node_id, (map.get(l.node_id) ?? 0) + 1)
  return map
})

function nodesForLane(laneId: string) {
  return regularNodes.value.filter((n) => n.lane_id === laneId)
}

function nodesForCell(laneId: string, colKey: string) {
  return regularNodes.value.filter((n) => n.lane_id === laneId && timeBucket(n).key === colKey)
}

function metaCount(nodeId: string) {
  const node = props.nodes.find((n) => n.id === nodeId)
  return {
    sources: node?.sources?.length ?? 0,
    links: linksCountByNode.value.get(nodeId) ?? 0,
  }
}

function tagStyle(tag: string) {
  const color = props.tagColors?.[tag]
  if (!color) return {}
  return { borderColor: color, color }
}

function bandBg(color?: string) {
  const c = color || '#7c3aed'
  return `color-mix(in srgb, ${c} 10%, transparent)`
}

function onDragStart(nodeId: string) {
  draggingNodeId.value = nodeId
}

function onDragEnd() {
  draggingNodeId.value = null
  dragOverLaneId.value = null
}

function onDragOverLane(laneId: string) {
  if (!props.readonly && draggingNodeId.value) dragOverLaneId.value = laneId
}

function onDragLeaveLane(laneId: string) {
  if (dragOverLaneId.value === laneId) dragOverLaneId.value = null
}

function onDropOnLane(laneId: string) {
  const nid = draggingNodeId.value
  draggingNodeId.value = null
  dragOverLaneId.value = null
  if (nid && !props.readonly) {
    emit('drop-node-lane', nid, laneId)
  }
}

function promptRenameLane(lane: TimelineBoardLane) {
  renamingLaneId.value = lane.id
  renamingLaneTitle.value = lane.title
}

function commitRenameLane(lane: TimelineBoardLane) {
  if (renamingLaneId.value !== lane.id) return
  const next = renamingLaneTitle.value.trim()
  renamingLaneId.value = null
  if (next && next !== lane.title) {
    emit('rename-lane', lane.id, next)
  }
}

function submitNewLane() {
  const title = newLaneTitle.value.trim()
  if (!title) return
  emit('add-lane', title)
  newLaneTitle.value = ''
}
</script>

<style scoped>
.tbl-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tbl-era-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.tbl-era-band {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.36rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-left: 4px solid #7c3aed;
  border-radius: var(--a-radius-control, 4px);
  cursor: pointer;
  font-size: 0.8rem;
  color: var(--a-color-fg);
}

.tbl-era-band__title {
  font-weight: 600;
}

.tbl-era-band__range {
  color: var(--a-color-muted);
  font-size: 0.75rem;
}

.tbl-scroll {
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  overflow-x: auto;
  background: var(--a-color-bg, #fff);
}

.tbl-matrix {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

.tbl-matrix th,
.tbl-matrix td {
  border-right: 1px solid var(--a-color-border-soft);
  border-bottom: 1px solid var(--a-color-border-soft);
  vertical-align: top;
  text-align: left;
}

.tbl-corner,
.tbl-time-col {
  padding: 0.55rem 0.7rem;
  background: var(--a-color-surface-muted, #f8fafc);
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--a-color-muted);
  white-space: nowrap;
}

.tbl-time-col {
  min-width: 184px;
}

.tbl-sticky {
  position: sticky;
  left: 0;
  z-index: 2;
  background: var(--a-color-bg, #fff);
}

.tbl-lane-cell {
  min-width: 186px;
  max-width: 210px;
  padding: 0.6rem 0.65rem;
  border-left: 4px solid #2563eb;
  background: var(--a-color-surface-muted, #f8fafc);
}

.tbl-lane-row.is-drag-over .tbl-lane-cell,
.tbl-lane-row.is-drag-over .tbl-slot {
  background: color-mix(in srgb, #2563eb 6%, var(--a-color-bg, #fff));
}

.tbl-lane-head-top {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.tbl-lane__toggle {
  border: 0;
  background: transparent;
  cursor: pointer;
  color: var(--a-color-muted);
  padding: 0;
}

.tbl-lane__title {
  font-weight: 600;
  font-size: 0.85rem;
  color: var(--a-color-fg);
}

.tbl-rename-input {
  width: 118px;
  padding: 0.12rem 0.35rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 4px;
  font-size: 0.82rem;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}

.tbl-lane__count {
  margin-left: auto;
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tbl-lane__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.45rem;
}

.tbl-slot {
  min-width: 184px;
  padding: 0.5rem;
}

.tbl-collapsed-cell {
  padding: 0.65rem 0.8rem;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tbl-card {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
  margin-bottom: 0.45rem;
  padding: 0.52rem 0.62rem;
  border: 1px solid var(--a-color-border-soft);
  border-top: 3px solid #2563eb;
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.tbl-card:last-child {
  margin-bottom: 0;
}

.tbl-card.is-hovered,
.tbl-card:hover {
  border-color: var(--a-color-fg);
}

.tbl-card.is-related {
  background: color-mix(in srgb, #2563eb 7%, var(--a-color-bg, #fff));
  border-color: #2563eb;
}

.tbl-card__top {
  display: flex;
  justify-content: space-between;
  gap: 0.3rem;
  font-size: 0.7rem;
  color: var(--a-color-muted);
}

.tbl-kind-dot {
  color: var(--a-color-warning);
}

.tbl-card__cn {
  font-size: 0.7rem;
  color: #7c3aed;
}

.tbl-card__title {
  font-size: 0.83rem;
  font-weight: 600;
  line-height: 1.38;
}

.tbl-sub-badge {
  display: inline-block;
  margin-right: 0.25rem;
  padding: 0 0.24rem;
  border-radius: 3px;
  font-size: 0.66rem;
  font-weight: 500;
  color: var(--a-color-muted);
  border: 1px solid var(--a-color-border-soft);
}

.tbl-card__foot {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding-top: 0.15rem;
}

.tbl-tag,
.tbl-meta-badge {
  font-size: 0.68rem;
  padding: 0.04rem 0.35rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  color: var(--a-color-muted);
}

.tbl-mini-btn {
  padding: 0.15rem 0.42rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 4px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.72rem;
  cursor: pointer;
}

.tbl-mini-btn--add {
  border-color: var(--a-color-fg);
}

.tbl-mini-btn.is-danger {
  color: #dc2626;
}

.tbl-add-lane {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.tbl-add-lane__input {
  width: 240px;
  padding: 0.4rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.84rem;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}
</style>
