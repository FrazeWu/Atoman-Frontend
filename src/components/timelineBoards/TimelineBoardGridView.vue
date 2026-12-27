<template>
  <div class="tbgr-wrap">
    <table class="tbgr-table">
      <thead>
        <tr>
          <th class="tbgr-sticky">轨道 \ 阶段</th>
          <th v-for="col in columns" :key="col.key">{{ col.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="lane in lanes" :key="lane.id">
          <th class="tbgr-sticky" :style="{ borderLeft: `4px solid ${lane.color}` }">{{ lane.title }}</th>
          <td v-for="col in columns" :key="`${lane.id}-${col.key}`" class="tbgr-cell">
            <button
              v-for="node in cellNodes(lane.id, col.key)"
              :key="node.id"
              type="button"
              class="tbgr-card"
              :style="{ borderTopColor: node.color || lane.color }"
              @click="emit('edit-node', node)"
            >
              <strong>{{ node.title }}</strong>
              <span v-if="node.start_display">{{ node.start_display }}</span>
            </button>
            <button
              v-if="!readonly"
              type="button"
              class="tbgr-add"
              title="在此格添加节点"
              @click="emit('add-node', lane.id)"
            >
              +
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TimelineBoard, TimelineBoardLane, TimelineBoardNode } from '@/types/timelineBoard'

const props = defineProps<{
  board: TimelineBoard
  lanes: TimelineBoardLane[]
  nodes: TimelineBoardNode[]
  readonly?: boolean
}>()

const emit = defineEmits<{
  'edit-node': [node: TimelineBoardNode]
  'add-node': [laneId: string]
}>()

function columnBucket(node: TimelineBoardNode): { key: string; label: string; order: number } {
  if (!node.scheduled) return { key: '__backlog', label: '未排期', order: Number.MAX_SAFE_INTEGER }
  if (props.board.axis_mode === 'sequence') {
    const label = node.start_value?.label?.trim() || node.start_display || `第 ${node.sort_order} 步`
    return { key: `seq:${label}`, label, order: node.start_sort_key ?? node.sort_order }
  }
  const y = node.start_value?.year
  if (typeof y === 'number' && Number.isFinite(y)) {
    const label = y < 0 ? `前${Math.abs(y)}` : `${y}`
    return { key: `yr:${y}`, label, order: y }
  }
  return { key: '__other', label: '其他', order: Number.MAX_SAFE_INTEGER - 1 }
}

const columns = computed(() => {
  const seen = new Map<string, { key: string; label: string; order: number }>()
  for (const n of props.nodes) {
    const b = columnBucket(n)
    if (!seen.has(b.key)) seen.set(b.key, b)
  }
  const arr = Array.from(seen.values()).sort((a, b) => a.order - b.order)
  return arr.length ? arr : [{ key: '__empty', label: '阶段 1', order: 1 }]
})

function cellNodes(laneId: string, colKey: string) {
  return props.nodes.filter((n) => n.lane_id === laneId && columnBucket(n).key === colKey)
}
</script>

<style scoped>
.tbgr-wrap {
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  overflow-x: auto;
  background: var(--a-color-bg, #fff);
}

.tbgr-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

.tbgr-table th,
.tbgr-table td {
  min-width: 150px;
  padding: 0.55rem;
  border-right: 1px solid var(--a-color-border-soft);
  border-bottom: 1px solid var(--a-color-border-soft);
  vertical-align: top;
  text-align: left;
}

.tbgr-table thead th {
  background: var(--a-color-surface-muted, #f8fafc);
  font-weight: 600;
  color: var(--a-color-muted);
}

.tbgr-sticky {
  position: sticky;
  left: 0;
  z-index: 1;
  background: var(--a-color-bg, #fff);
  min-width: 132px;
  font-weight: 600;
}

.tbgr-cell {
  display: table-cell;
}

.tbgr-card {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin-bottom: 0.4rem;
  padding: 0.45rem 0.55rem;
  border: 1px solid var(--a-color-border-soft);
  border-top: 3px solid #2563eb;
  border-radius: 5px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
}

.tbgr-card span {
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tbgr-add {
  width: 100%;
  padding: 0.2rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 5px;
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
}

.tbgr-add:hover {
  border-color: var(--a-color-fg);
  color: var(--a-color-fg);
}
</style>
