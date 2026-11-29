<template>
  <div class="tl-person-graph" data-testid="timeline-person-graph">
    <div v-if="loading" class="tl-person-graph__state">正在梳理人物交游脉络…</div>
    <VueFlow
      v-else
      :nodes="flowNodes"
      :edges="flowEdges"
      :nodes-draggable="true"
      :nodes-connectable="false"
      :elements-selectable="true"
      :zoom-on-double-click="false"
      :min-zoom="0.55"
      :max-zoom="1.6"
      fit-view-on-init
      class="tl-person-graph__flow"
      aria-label="历史人物交集关系图谱"
      @node-click="onNodeClick"
    >
      <Background pattern-color="var(--a-color-border-soft)" :gap="20" :size="1" />
      <Controls :show-interactive="false" position="bottom-right" />
      <template #node-default="{ data }">
        <div
          class="tl-person-node"
          :class="{ 'is-center': data.isCenter }"
          :style="{ borderLeftColor: data.accentColor }"
        >
          <div class="tl-person-node__head">
            <span class="tl-person-node__name">{{ data.name }}</span>
            <RouterLink
              :to="`/timeline/person/${data.id}`"
              class="tl-person-node__link"
              @click.stop
            >
              档案 →
            </RouterLink>
          </div>
          <div class="tl-person-node__meta">
            <span v-if="data.polityName">{{ data.polityName }}</span>
            <span v-if="data.polityName && data.lifespan"> · </span>
            <span v-if="data.lifespan">{{ data.lifespan }}</span>
          </div>
          <div v-if="data.isCenter" class="tl-person-node__tag">当前聚焦</div>
        </div>
      </template>
    </VueFlow>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { VueFlow, type Edge, type Node } from '@vue-flow/core'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/controls/dist/style.css'
import dagre from '@dagrejs/dagre'
import type { TimelinePersonGraph, TimelinePolity } from '@/types/timeline'
import { formatHistoricalYear } from '@/utils/historicalDate'

const props = withDefaults(
  defineProps<{
    graph: TimelinePersonGraph
    centerPersonId?: string
    polities?: TimelinePolity[]
    loading?: boolean
  }>(),
  {
    centerPersonId: '',
    polities: () => [],
    loading: false,
  },
)

const emit = defineEmits<{
  'focus-person': [personId: string]
}>()

const polityMap = computed(() => {
  const map = new Map<string, { name: string; color: string }>()
  const palette = ['#7a3e65', '#2b5b84', '#a64438', '#2f7671', '#8a6d3b', '#334155', '#5b4b8a']
  props.polities.forEach((p, idx) => {
    map.set(p.id, {
      name: p.name,
      color: palette[idx % palette.length],
    })
  })
  return map
})

function formatLifespan(birth?: number | null, death?: number | null) {
  if (birth && death) {
    return `${formatHistoricalYear(birth)} — ${formatHistoricalYear(death)}`
  }
  if (birth) {
    return `生于 ${formatHistoricalYear(birth)}`
  }
  if (death) {
    return `卒于 ${formatHistoricalYear(death)}`
  }
  return '生卒待考'
}

const layouted = computed(() => {
  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({ rankdir: 'LR', nodesep: 42, ranksep: 96 })

  for (const n of props.graph.nodes) {
    g.setNode(n.id, { width: 208, height: 80 })
  }

  const validIds = new Set(props.graph.nodes.map((n) => n.id))
  const validEdges = props.graph.edges.filter(
    (e) => validIds.has(e.source) && validIds.has(e.target),
  )

  for (const e of validEdges) {
    g.setEdge(e.source, e.target)
  }

  dagre.layout(g)

  const flowNodes: Node[] = props.graph.nodes.map((n) => {
    const pos = g.node(n.id) || { x: 0, y: 0 }
    const pol = n.polity_id ? polityMap.value.get(n.polity_id) : undefined
    return {
      id: n.id,
      position: { x: pos.x - 104, y: pos.y - 40 },
      data: {
        id: n.id,
        name: n.name,
        polityName: pol?.name || '',
        accentColor: pol?.color || '#475569',
        lifespan: formatLifespan(n.birth_year, n.death_year),
        isCenter: Boolean(props.centerPersonId && props.centerPersonId === n.id),
      },
    }
  })

  const flowEdges: Edge[] = validEdges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.label,
    animated: e.relation_by === 'event',
  }))

  return { flowNodes, flowEdges }
})

const flowNodes = computed(() => layouted.value.flowNodes)
const flowEdges = computed(() => layouted.value.flowEdges)

function onNodeClick(payload: { node: Node }) {
  if (payload.node?.id) {
    emit('focus-person', payload.node.id)
  }
}
</script>

<style scoped>
.tl-person-graph {
  width: 100%;
  height: 29rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: #faf9f6;
  overflow: hidden;
}

.tl-person-graph__state {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--a-color-muted);
  font-size: 0.85rem;
}

.tl-person-graph__flow {
  width: 100%;
  height: 100%;
}

.tl-person-node {
  width: 196px;
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-left-width: 4px;
  border-radius: var(--a-radius-control);
  background: #ffffff;
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
}

.tl-person-node.is-center {
  border-color: var(--a-color-fg);
}

.tl-person-node__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.4rem;
}

.tl-person-node__name {
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.35;
}

.tl-person-node__link {
  font-size: 0.72rem;
  color: var(--a-color-muted);
  text-decoration: none;
  flex-shrink: 0;
}

.tl-person-node__link:hover {
  color: var(--a-color-fg);
  text-decoration: underline;
}

.tl-person-node__meta {
  margin-top: 3px;
  font-size: 0.72rem;
  color: var(--a-color-muted);
  line-height: 1.4;
}

.tl-person-node__tag {
  display: inline-block;
  margin-top: 4px;
  padding: 1px 5px;
  font-size: 0.68rem;
  font-weight: 500;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  color: var(--a-color-fg);
}
</style>
