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

    <!-- Swimlanes -->
    <div class="tbl-lanes">
      <section
        v-for="(lane, idx) in lanes"
        :key="lane.id"
        class="tbl-lane"
        :class="{ 'is-drag-over': dragOverLaneId === lane.id }"
        @dragover.prevent="onDragOverLane(lane.id)"
        @dragleave="onDragLeaveLane(lane.id)"
        @drop.prevent="onDropOnLane(lane.id)"
      >
        <header class="tbl-lane__head" :style="{ borderLeftColor: lane.color }">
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

          <div v-if="!readonly" class="tbl-lane__actions">
            <button type="button" class="tbl-mini-btn" title="上移" :disabled="idx === 0" @click="emit('move-lane', idx, -1)">↑</button>
            <button type="button" class="tbl-mini-btn" title="下移" :disabled="idx === lanes.length - 1" @click="emit('move-lane', idx, 1)">↓</button>
            <button type="button" class="tbl-mini-btn" title="重命名" @click="promptRenameLane(lane)">改</button>
            <button type="button" class="tbl-mini-btn is-danger" title="删除轨道" @click="emit('delete-lane', lane.id)">删</button>
            <button type="button" class="tbl-mini-btn tbl-mini-btn--add" @click="emit('add-node', lane.id)">+ 节点</button>
          </div>
        </header>

        <div v-if="!lane.collapsed" class="tbl-lane__track">
          <button
            v-for="node in nodesForLane(lane.id)"
            :key="node.id"
            type="button"
            class="tbl-card"
            :class="{
              'is-milestone': node.node_kind === 'milestone',
              'is-span': node.node_kind === 'span',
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
              <span class="tbl-card__date">
                {{ node.start_display || '未定时间' }}
                <template v-if="node.end_display"> – {{ node.end_display }}</template>
              </span>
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

          <div v-if="!nodesForLane(lane.id).length" class="tbl-lane__empty">
            {{ readonly ? '暂无节点' : '拖入节点或点击「+ 节点」' }}
          </div>
        </div>
      </section>

      <!-- Unassigned scheduled nodes -->
      <section v-if="unassignedNodes.length" class="tbl-lane">
        <header class="tbl-lane__head" style="border-left-color: #94a3b8">
          <span class="tbl-lane__title">跨轨 / 未分组</span>
          <span class="tbl-lane__count">{{ unassignedNodes.length }}</span>
        </header>
        <div class="tbl-lane__track">
          <button
            v-for="node in unassignedNodes"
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
            <div v-if="node.chinese_label" class="tbl-card__cn">{{ node.chinese_label }}</div>
            <div class="tbl-card__title">
              <span v-if="node.parent_node_id" class="tbl-sub-badge">子</span>{{ node.title }}
            </div>
          </button>
        </div>
      </section>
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
const unassignedNodes = computed(() =>
  scheduledNodes.value.filter((n) => n.node_kind !== 'era_band' && (!n.lane_id || !laneIds.value.has(n.lane_id))),
)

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
  return scheduledNodes.value.filter((n) => n.node_kind !== 'era_band' && n.lane_id === laneId)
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
  gap: 0.9rem;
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
  padding: 0.4rem 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-left: 4px solid #7c3aed;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.8rem;
  color: var(--a-color-fg);
}

.tbl-era-band__title {
  font-weight: 600;
}

.tbl-era-band__range {
  color: var(--a-color-muted);
  font-size: 0.76rem;
}

.tbl-lanes {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tbl-lane {
  border: 1px solid var(--a-color-border-soft);
  border-radius: 8px;
  background: var(--a-color-bg, #fff);
  overflow: hidden;
}

.tbl-lane.is-drag-over {
  outline: 2px solid var(--a-color-accent, #2563eb);
  outline-offset: -2px;
}

.tbl-lane__head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.8rem;
  border-left: 4px solid #2563eb;
  border-bottom: 1px solid var(--a-color-border-soft);
  background: var(--a-color-surface-muted, #f8fafc);
}

.tbl-lane__toggle {
  border: 0;
  background: transparent;
  cursor: pointer;
  color: var(--a-color-muted);
  padding: 0 0.15rem;
}

.tbl-lane__title {
  font-weight: 600;
  font-size: 0.88rem;
}

.tbl-rename-input {
  width: 180px;
  padding: 0.15rem 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 4px;
  font-size: 0.85rem;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}

.tbl-lane__count {
  font-size: 0.75rem;
  color: var(--a-color-muted);
}

.tbl-lane__actions {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  margin-left: auto;
}

.tbl-lane__track {
  display: flex;
  gap: 0.65rem;
  padding: 0.75rem;
  overflow-x: auto;
  min-height: 92px;
  align-items: stretch;
}

.tbl-lane__empty {
  display: flex;
  align-items: center;
  color: var(--a-color-muted);
  font-size: 0.8rem;
  padding: 0 0.5rem;
}

.tbl-card {
  flex: 0 0 218px;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-top: 3px solid #2563eb;
  border-radius: 6px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.tbl-card.is-span {
  flex: 0 0 272px;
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
  gap: 0.4rem;
  font-size: 0.74rem;
  color: var(--a-color-muted);
}

.tbl-kind-dot {
  color: #d97706;
}

.tbl-card__cn {
  font-size: 0.72rem;
  color: #7c3aed;
}

.tbl-card__title {
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.4;
}

.tbl-sub-badge {
  display: inline-block;
  margin-right: 0.3rem;
  padding: 0 0.28rem;
  border-radius: 3px;
  font-size: 0.68rem;
  font-weight: 500;
  color: var(--a-color-muted);
  border: 1px solid var(--a-color-border-soft);
}

.tbl-card__foot {
  margin-top: auto;
  padding-top: 0.25rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.tbl-tag,
.tbl-meta-badge {
  font-size: 0.7rem;
  padding: 0.05rem 0.4rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 999px;
  color: var(--a-color-muted);
}

.tbl-mini-btn {
  padding: 0.2rem 0.48rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 5px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.75rem;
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
  border-radius: 6px;
  font-size: 0.84rem;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}
</style>
