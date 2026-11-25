<template>
  <div class="tl-causal-graph" data-testid="timeline-causal-graph">
    <div v-if="!nodes.length" class="tl-causal-graph__empty">
      当前专题尚无已建立的因果连线事件，可在事件详情或编辑页补充前因与后续关联。
    </div>
    <VueFlow
      v-else
      :nodes="flowNodes"
      :edges="flowEdges"
      fit-view-on-init
      class="tl-causal-flow"
      @node-click="onNodeClick"
    >
      <template #node-default="{ data }">
        <div
          class="tl-causal-node"
          :style="{ borderLeftColor: data.color }"
        >
          <div class="tl-causal-node__year">{{ data.yearLabel }}</div>
          <div class="tl-causal-node__title">{{ data.label }}</div>
          <div v-if="data.location" class="tl-causal-node__loc">{{ data.location }}</div>
        </div>
      </template>
    </VueFlow>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { VueFlow, type Edge, type Node } from '@vue-flow/core'
import '@vue-flow/core/dist/style.css'
import dagre from '@dagrejs/dagre'
import type { TimelineEvent, TimelineEventRelation } from '@/types/timeline'
import { extractEventDisplayDate, resolveCategoryMeta } from '@/utils/historicalDate'

const props = defineProps<{
  events: TimelineEvent[]
  relations: TimelineEventRelation[]
}>()

const emit = defineEmits<{
  'select-event': [event: TimelineEvent]
}>()

const eventMap = computed(() => new Map(props.events.map((e) => [e.id, e] as const)))

const nodes = computed(() => {
  const involved = new Set<string>()
  for (const r of props.relations) {
    if (eventMap.value.has(r.source_event_id) && eventMap.value.has(r.target_event_id)) {
      involved.add(r.source_event_id)
      involved.add(r.target_event_id)
    }
  }
  if (!involved.size) {
    return props.events.slice(0, 18)
  }
  return Array.from(involved)
    .map((id) => eventMap.value.get(id)!)
    .filter(Boolean)
})

const layouted = computed(() => {
  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({ rankdir: 'LR', nodesep: 36, ranksep: 72 })

  for (const ev of nodes.value) {
    g.setNode(ev.id, { width: 210, height: 78 })
  }
  const validIds = new Set(nodes.value.map((e) => e.id))
  const validEdges = props.relations.filter(
    (r) => validIds.has(r.source_event_id) && validIds.has(r.target_event_id),
  )
  for (const r of validEdges) {
    g.setEdge(r.source_event_id, r.target_event_id)
  }
  dagre.layout(g)

  const flowNodes: Node[] = nodes.value.map((ev) => {
    const pos = g.node(ev.id) || { x: 0, y: 0 }
    const cat = resolveCategoryMeta(ev.category)
    return {
      id: ev.id,
      position: { x: pos.x - 105, y: pos.y - 39 },
      data: {
        label: ev.title,
        yearLabel: extractEventDisplayDate(ev),
        location: ev.location,
        color: cat.color,
      },
    }
  })

  const relationLabels: Record<string, string> = {
    causes: '导致',
    triggers: '触发',
    precedes: '先导',
    relates_to: '关联',
  }

  const flowEdges: Edge[] = validEdges.map((r) => ({
    id: r.id,
    source: r.source_event_id,
    target: r.target_event_id,
    label: relationLabels[r.relation_type] || '关联',
    animated: r.relation_type === 'triggers',
  }))

  return { flowNodes, flowEdges }
})

const flowNodes = computed(() => layouted.value.flowNodes)
const flowEdges = computed(() => layouted.value.flowEdges)

function onNodeClick(payload: { node: Node }) {
  const ev = eventMap.value.get(payload.node.id)
  if (ev) emit('select-event', ev)
}
</script>

<style scoped>
.tl-causal-graph {
  width: 100%;
  height: 32rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: #faf9f6;
  overflow: hidden;
}

.tl-causal-graph__empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  color: var(--a-color-muted);
  font-size: 0.85rem;
}

.tl-causal-flow {
  width: 100%;
  height: 100%;
}

.tl-causal-node {
  width: 200px;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-left-width: 4px;
  border-radius: var(--a-radius-control);
  background: #ffffff;
  color: var(--a-color-fg);
  text-align: left;
}

.tl-causal-node__year {
  font-size: 0.7rem;
  color: var(--a-color-muted);
  margin-bottom: 2px;
}

.tl-causal-node__title {
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1.35;
}

.tl-causal-node__loc {
  font-size: 0.7rem;
  color: var(--a-color-muted);
  margin-top: 2px;
}
</style>
