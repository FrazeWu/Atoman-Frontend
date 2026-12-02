<template>
  <div ref="graphRootEl" class="tl-causal-graph" data-testid="timeline-causal-graph">
    <div v-if="!nodes.length" class="tl-causal-graph__empty">
      当前视图尚无事件节点，可调整筛选范围或在事件详情中补充前因与后续关联。
    </div>
    <template v-else>
      <div v-if="!flowEdges.length" class="tl-causal-graph__hint" role="status">
        当前范围暂无已建立的因果连线，已按网格排布事件节点；切换「精选专题」可查看完整因果脉络。
      </div>
      <div class="tl-causal-graph__toolbar" aria-label="图谱缩放控制">
        <button type="button" class="tl-causal-tool-btn" title="放大" @click="handleZoomIn">+</button>
        <button type="button" class="tl-causal-tool-btn" title="缩小" @click="handleZoomOut">−</button>
        <button type="button" class="tl-causal-tool-btn" title="适应画布" @click="handleFitView">适应</button>
      </div>
      <VueFlow
        :id="flowId"
        :nodes="flowNodes"
        :edges="flowEdges"
        :min-zoom="0.35"
        :max-zoom="1.8"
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
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { VueFlow, useVueFlow, type Edge, type Node } from '@vue-flow/core'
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

const flowId = `tl-causal-${Math.random().toString(36).slice(2, 8)}`
const graphRootEl = ref<HTMLElement | null>(null)
const { fitView, zoomIn, zoomOut } = useVueFlow({ id: flowId })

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
  const validIds = new Set(nodes.value.map((e) => e.id))
  const validEdges = props.relations.filter(
    (r) => validIds.has(r.source_event_id) && validIds.has(r.target_event_id),
  )

  const nodeW = 216
  const nodeH = 84
  let flowNodes: Node[]

  if (!validEdges.length) {
    // Arrange isolated filtered events in a clean 3-column chronological grid instead of a tall 1-column strip.
    const cols = 3
    const colGap = 248
    const rowGap = 108
    flowNodes = nodes.value.map((ev, idx) => {
      const cat = resolveCategoryMeta(ev.category)
      return {
        id: ev.id,
        position: {
          x: (idx % cols) * colGap,
          y: Math.floor(idx / cols) * rowGap,
        },
        data: {
          label: ev.title,
          yearLabel: extractEventDisplayDate(ev),
          location: ev.location,
          color: cat.color,
        },
      }
    })
  } else {
    const g = new dagre.graphlib.Graph()
    g.setDefaultEdgeLabel(() => ({}))
    g.setGraph({ rankdir: 'LR', nodesep: 38, ranksep: 80 })

    for (const ev of nodes.value) {
      g.setNode(ev.id, { width: nodeW, height: nodeH })
    }
    for (const r of validEdges) {
      g.setEdge(r.source_event_id, r.target_event_id)
    }
    dagre.layout(g)

    flowNodes = nodes.value.map((ev) => {
      const pos = g.node(ev.id) || { x: 0, y: 0 }
      const cat = resolveCategoryMeta(ev.category)
      return {
        id: ev.id,
        position: { x: pos.x - nodeW / 2, y: pos.y - nodeH / 2 },
        data: {
          label: ev.title,
          yearLabel: extractEventDisplayDate(ev),
          location: ev.location,
          color: cat.color,
        },
      }
    })
  }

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

let fitTimer: ReturnType<typeof setTimeout> | null = null
function scheduleFitView() {
  if (fitTimer) clearTimeout(fitTimer)
  fitTimer = setTimeout(() => {
    void nextTick(() => {
      void fitView({ padding: 0.14, duration: 180 })
    })
  }, 60)
}

function handleZoomIn() {
  void zoomIn({ duration: 160 })
}

function handleZoomOut() {
  void zoomOut({ duration: 160 })
}

function handleFitView() {
  void fitView({ padding: 0.14, duration: 180 })
}

watch(
  () => [flowNodes.value.length, flowEdges.value.length],
  () => scheduleFitView(),
)

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  scheduleFitView()
  if (typeof ResizeObserver !== 'undefined' && graphRootEl.value) {
    resizeObserver = new ResizeObserver(() => {
      if (nodes.value.length) scheduleFitView()
    })
    resizeObserver.observe(graphRootEl.value)
  }
})

onBeforeUnmount(() => {
  if (fitTimer) clearTimeout(fitTimer)
  resizeObserver?.disconnect()
  resizeObserver = null
})

function onNodeClick(payload: { node: Node }) {
  const ev = eventMap.value.get(payload.node.id)
  if (ev) emit('select-event', ev)
}
</script>

<style scoped>
.tl-causal-graph {
  position: relative;
  width: 100%;
  height: 32rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: #faf9f6;
  overflow: hidden;
}

.tl-causal-graph__hint {
  position: absolute;
  top: 0.6rem;
  left: 0.7rem;
  right: 8.5rem;
  z-index: 4;
  padding: 0.35rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #ffffff;
  color: var(--a-color-muted);
  font-size: 0.74rem;
}

.tl-causal-graph__toolbar {
  position: absolute;
  top: 0.6rem;
  right: 0.7rem;
  z-index: 5;
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: #ffffff;
}

.tl-causal-tool-btn {
  border: none;
  border-right: 1px solid var(--a-color-border-soft);
  background: #ffffff;
  color: var(--a-color-fg);
  padding: 0.3rem 0.55rem;
  font-size: 0.76rem;
  font-weight: 500;
  cursor: pointer;
}

.tl-causal-tool-btn:last-child {
  border-right: none;
}

.tl-causal-tool-btn:hover {
  background: var(--a-color-surface);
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
  width: 216px;
  padding: 0.55rem 0.72rem;
  border: 1px solid var(--a-color-border-soft);
  border-left-width: 4px;
  border-radius: var(--a-radius-control);
  background: #ffffff;
  color: var(--a-color-fg);
  text-align: left;
}

.tl-causal-node__year {
  font-size: 0.72rem;
  color: var(--a-color-muted);
  margin-bottom: 2px;
}

.tl-causal-node__title {
  font-size: 0.86rem;
  font-weight: 500;
  line-height: 1.35;
}

.tl-causal-node__loc {
  font-size: 0.72rem;
  color: var(--a-color-muted);
  margin-top: 2px;
}
</style>
