<template>
  <div class="tbt-wrap">
    <table class="tbt-table">
      <thead>
        <tr>
          <th style="min-width: 200px">标题</th>
          <th style="width: 96px">形态</th>
          <th style="min-width: 150px">时间</th>
          <th v-if="showChinese" style="min-width: 140px">中国纪年</th>
          <th style="min-width: 130px">轨道</th>
          <th style="min-width: 120px">标签</th>
          <th style="width: 72px">来源</th>
          <th style="width: 72px">关联</th>
          <th style="width: 82px">状态</th>
          <th style="width: 76px" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="node in nodes" :key="node.id">
          <td>
            <div :style="node.parent_node_id ? { paddingLeft: '1.15rem' } : undefined">
              <input
                v-if="!readonly"
                class="tbt-cell-input"
                :value="node.title"
                @change="onTitleChange(node, $event)"
              />
              <span v-else>{{ node.title }}</span>
            </div>
          </td>
          <td>
            <select
              v-if="!readonly"
              class="tbt-cell-select"
              :value="node.node_kind"
              @change="onKindChange(node, $event)"
            >
              <option v-for="opt in NODE_KIND_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
            <span v-else>{{ nodeKindLabel(node.node_kind) }}</span>
          </td>
          <td>
            <span class="tbt-date-cell">{{ node.start_display || '—' }}<template v-if="node.end_display"> – {{ node.end_display }}</template></span>
          </td>
          <td v-if="showChinese">
            <span class="tbt-cn-cell">{{ node.chinese_label || '—' }}</span>
          </td>
          <td>
            <select
              v-if="!readonly"
              class="tbt-cell-select"
              :value="node.lane_id ?? ''"
              @change="onLaneChange(node, $event)"
            >
              <option value="">未分组</option>
              <option v-for="l in lanes" :key="l.id" :value="l.id">{{ l.title }}</option>
            </select>
            <span v-else>{{ laneTitle(node.lane_id) }}</span>
          </td>
          <td>
            <span class="tbt-muted">{{ (node.tags || []).join('、') || '—' }}</span>
          </td>
          <td>{{ node.sources?.length || 0 }}</td>
          <td>{{ linksCount(node.id) }}</td>
          <td>
            <button
              v-if="!readonly"
              type="button"
              class="tbt-status-btn"
              :class="{ 'is-scheduled': node.scheduled }"
              @click="emit('quick-update', node.id, { scheduled: !node.scheduled })"
            >
              {{ node.scheduled ? '已排期' : '暂存' }}
            </button>
            <span v-else>{{ node.scheduled ? '已排期' : '暂存' }}</span>
          </td>
          <td>
            <button type="button" class="tbt-op-btn" @click="emit('edit-node', node)">
              {{ readonly ? '查看' : '详情' }}
            </button>
          </td>
        </tr>

        <tr v-if="!readonly" class="tbt-new-row">
          <td :colspan="showChinese ? 10 : 9">
            <div class="tbt-quick-add">
              <input
                v-model="quickTitle"
                class="tbt-cell-input"
                placeholder="+ 快速新增节点标题，回车保存…"
                @keyup.enter="submitQuickAdd"
              />
              <select v-model="quickLaneId" class="tbt-cell-select tbt-quick-lane">
                <option value="">暂存箱</option>
                <option v-for="l in lanes" :key="l.id" :value="l.id">{{ l.title }}</option>
              </select>
              <button type="button" class="tbt-op-btn" :disabled="!quickTitle.trim()" @click="submitQuickAdd">添加</button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { NodeMutationPayload } from '@/api/timelineBoards'
import type {
  TimelineBoard,
  TimelineBoardLane,
  TimelineBoardLink,
  TimelineBoardNode,
  TimelineNodeKind,
} from '@/types/timelineBoard'
import { NODE_KIND_OPTIONS, nodeKindLabel } from '@/utils/timelineCalendar'

const props = defineProps<{
  board: TimelineBoard
  lanes: TimelineBoardLane[]
  nodes: TimelineBoardNode[]
  links: TimelineBoardLink[]
  readonly?: boolean
}>()

const emit = defineEmits<{
  'edit-node': [node: TimelineBoardNode]
  'quick-update': [nodeId: string, payload: NodeMutationPayload]
  'quick-create': [title: string, laneId: string]
}>()

const quickTitle = ref('')
const quickLaneId = ref('')
const showChinese = computed(() => props.board.secondary_calendar === 'chinese')

const laneMap = computed(() => new Map(props.lanes.map((l) => [l.id, l.title])))

function laneTitle(id?: string | null) {
  return (id && laneMap.value.get(id)) || '未分组'
}

function linksCount(nodeId: string) {
  return props.links.filter((l) => l.node_id === nodeId).length
}

function onTitleChange(node: TimelineBoardNode, ev: Event) {
  const val = (ev.target as HTMLInputElement).value.trim()
  if (val && val !== node.title) {
    emit('quick-update', node.id, { title: val })
  }
}

function onKindChange(node: TimelineBoardNode, ev: Event) {
  const val = (ev.target as HTMLSelectElement).value as TimelineNodeKind
  if (val !== node.node_kind) {
    emit('quick-update', node.id, { node_kind: val })
  }
}

function onLaneChange(node: TimelineBoardNode, ev: Event) {
  const val = (ev.target as HTMLSelectElement).value
  emit('quick-update', node.id, { lane_id: val || null, clear_lane: !val })
}

function submitQuickAdd() {
  const title = quickTitle.value.trim()
  if (!title) return
  emit('quick-create', title, quickLaneId.value)
  quickTitle.value = ''
}
</script>

<style scoped>
.tbt-wrap {
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  overflow-x: auto;
  background: var(--a-color-bg, #fff);
}

.tbt-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.84rem;
}

.tbt-table th,
.tbt-table td {
  padding: 0.5rem 0.65rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  text-align: left;
  vertical-align: middle;
}

.tbt-table th {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--a-color-muted);
  background: var(--a-color-surface-muted, #f8fafc);
}

.tbt-cell-input,
.tbt-cell-select {
  width: 100%;
  padding: 0.28rem 0.45rem;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--a-color-fg);
  font-size: 0.84rem;
}

.tbt-cell-input:hover,
.tbt-cell-input:focus,
.tbt-cell-select:hover,
.tbt-cell-select:focus {
  border-color: var(--a-color-border-soft);
  background: var(--a-color-bg, #fff);
  outline: none;
}

.tbt-date-cell {
  font-size: 0.8rem;
}

.tbt-cn-cell {
  font-size: 0.78rem;
  color: #7c3aed;
}

.tbt-muted {
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tbt-status-btn,
.tbt-op-btn {
  padding: 0.2rem 0.5rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 5px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-muted);
  font-size: 0.75rem;
  cursor: pointer;
  white-space: nowrap;
}

.tbt-status-btn.is-scheduled {
  color: var(--a-color-success);
  border-color: #a7f3d0;
}

.tbt-quick-add {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.tbt-quick-lane {
  width: 150px;
  border-color: var(--a-color-border-soft);
}
</style>
