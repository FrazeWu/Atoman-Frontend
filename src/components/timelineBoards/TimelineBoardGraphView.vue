<template>
  <div class="tbg-wrap">
    <div v-if="!readonly" class="tbg-bar">
      <span class="tbg-bar__label">连线类型：</span>
      <select v-model="connectRelType" class="tbg-select">
        <option v-for="opt in RELATION_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
      </select>
      <span class="tbg-bar__hint">从节点右侧拖到另一节点左侧即可连线；点击连线可移除。</span>
      <div v-if="pendingDeleteEdgeId" class="tbg-confirm">
        <span>删除这条关系连线？</span>
        <button type="button" class="tbg-btn tbg-btn--danger" @click="confirmDeleteEdge">删除</button>
        <button type="button" class="tbg-btn" @click="pendingDeleteEdgeId = null">取消</button>
      </div>
      <div v-else class="tbg-legend">
        <span
          v-for="(meta, key) in RELATION_META"
          :key="key"
          class="tbg-legend__item"
          :style="{ color: meta.color }"
        >
          ● {{ meta.label }}
        </span>
      </div>
    </div>

    <div v-if="!nodes.length" class="tbg-empty">暂无节点</div>

    <div v-else class="tbg-canvas">
      <VueFlow
        :id="flowId"
        :nodes="flowNodes"
        :edges="flowEdges"
        :min-zoom="0.3"
        :max-zoom="1.8"
        fit-view-on-init
        @node-click="onNodeClick"
        @edge-click="onEdgeClick"
        @connect="onConnect"
      >
        <template #node-default="{ data }">
          <div class="tbg-node" :style="{ borderLeftColor: data.color }">
            <div class="tbg-node__date">{{ data.dateLabel }}</div>
            <div class="tbg-node__title">{{ data.label }}</div>
          </div>
        </template>
      </VueFlow>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { VueFlow, type Connection, type Edge, type EdgeMouseEvent, type Node, type NodeMouseEvent } from '@vue-flow/core'
import '@vue-flow/core/dist/style.css'
import dagre from '@dagrejs/dagre'
import type {
  TimelineBoardEdge,
  TimelineBoardLane,
  TimelineBoardNode,
  TimelineRelationType,
} from '@/types/timelineBoard'
import { RELATION_META, RELATION_OPTIONS } from '@/utils/timelineCalendar'

const props = defineProps<{
  lanes: TimelineBoardLane[]
  nodes: TimelineBoardNode[]
  edges: TimelineBoardEdge[]
  readonly?: boolean
}>()

const emit = defineEmits<{
  'edit-node': [node: TimelineBoardNode]
  'create-edge': [payload: { source_node_id: string; target_node_id: string; relation_type: TimelineRelationType }]
  'delete-edge': [edgeId: string]
}>()

const flowId = `tbg-${Math.random().toString(36).slice(2, 8)}`
const connectRelType = ref<TimelineRelationType>('causes')
const pendingDeleteEdgeId = ref<string | null>(null)

const laneColorMap = computed(() => new Map(props.lanes.map((l) => [l.id, l.color])))
const nodeMap = computed(() => new Map(props.nodes.map((n) => [n.id, n])))

const layout = computed(() => {
  const validIds = new Set(props.nodes.map((n) => n.id))
  const validEdges = props.edges.filter((e) => validIds.has(e.source_node_id) && validIds.has(e.target_node_id))

  const nodeW = 216
  const nodeH = 74
  let flowNodes: Node[]

  if (!validEdges.length) {
    const cols = 3
    flowNodes = props.nodes.map((n, i) => ({
      id: n.id,
      position: { x: (i % cols) * 252, y: Math.floor(i / cols) * 104 },
      data: {
        label: n.title,
        dateLabel: n.start_display || (n.scheduled ? '已排期' : '暂存'),
        color: n.color || (n.lane_id && laneColorMap.value.get(n.lane_id)) || '#2563eb',
      },
    }))
  } else {
    const g = new dagre.graphlib.Graph()
    g.setDefaultEdgeLabel(() => ({}))
    g.setGraph({ rankdir: 'LR', nodesep: 42, ranksep: 88 })
    for (const n of props.nodes) {
      g.setNode(n.id, { width: nodeW, height: nodeH })
    }
    for (const e of validEdges) {
      g.setEdge(e.source_node_id, e.target_node_id)
    }
    dagre.layout(g)
    flowNodes = props.nodes.map((n) => {
      const pos = g.node(n.id) || { x: 0, y: 0 }
      return {
        id: n.id,
        position: { x: pos.x - nodeW / 2, y: pos.y - nodeH / 2 },
        data: {
          label: n.title,
          dateLabel: n.start_display || (n.scheduled ? '已排期' : '暂存'),
          color: n.color || (n.lane_id && laneColorMap.value.get(n.lane_id)) || '#2563eb',
        },
      }
    })
  }

  const flowEdges: Edge[] = validEdges.map((e) => {
    const meta = RELATION_META[e.relation_type] || RELATION_META.relates_to
    return {
      id: e.id,
      source: e.source_node_id,
      target: e.target_node_id,
      label: e.label || meta.label,
      style: {
        stroke: meta.color,
        strokeWidth: 2,
        ...(meta.strokeDasharray ? { strokeDasharray: meta.strokeDasharray } : {}),
      },
      labelStyle: { fill: meta.color, fontSize: 11, fontWeight: 600 },
    }
  })

  return { flowNodes, flowEdges }
})

const flowNodes = computed(() => layout.value.flowNodes)
const flowEdges = computed(() => layout.value.flowEdges)

function onNodeClick(ev: NodeMouseEvent) {
  const n = nodeMap.value.get(ev.node.id)
  if (n) emit('edit-node', n)
}

function onEdgeClick(ev: EdgeMouseEvent) {
  if (props.readonly) return
  pendingDeleteEdgeId.value = ev.edge.id
}

function confirmDeleteEdge() {
  if (!pendingDeleteEdgeId.value) return
  emit('delete-edge', pendingDeleteEdgeId.value)
  pendingDeleteEdgeId.value = null
}

function onConnect(conn: Connection) {
  if (props.readonly || !conn.source || !conn.target || conn.source === conn.target) return
  emit('create-edge', {
    source_node_id: conn.source,
    target_node_id: conn.target,
    relation_type: connectRelType.value,
  })
}
</script>

<style scoped>
.tbg-wrap {
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  overflow: hidden;
}

.tbg-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0.85rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  background: var(--a-color-surface-muted, #f8fafc);
  font-size: 0.78rem;
}

.tbg-bar__label,
.tbg-bar__hint {
  color: var(--a-color-muted);
}

.tbg-select {
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 5px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.78rem;
}

.tbg-legend,
.tbg-confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-left: auto;
}

.tbg-btn {
  padding: 0.18rem 0.5rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 5px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.74rem;
  cursor: pointer;
}

.tbg-btn--danger {
  color: #dc2626;
  border-color: #fecaca;
}

.tbg-legend__item {
  font-size: 0.74rem;
}

.tbg-canvas {
  height: 540px;
}

.tbg-empty {
  padding: 3rem 1rem;
  text-align: center;
  color: var(--a-color-muted);
  font-size: 0.88rem;
}

.tbg-node {
  width: 216px;
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-left: 4px solid #2563eb;
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}

.tbg-node__date {
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tbg-node__title {
  margin-top: 0.15rem;
  font-size: 0.84rem;
  font-weight: 600;
  line-height: 1.35;
}
</style>
