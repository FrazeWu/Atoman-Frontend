<template>
  <div class="tbm-wrap">
    <div v-if="!readonly" class="tbm-bar">
      <select v-model="newKind" class="tbm-select">
        <option value="person">人物</option>
        <option value="org">组织</option>
        <option value="place">地点</option>
        <option value="object">物件</option>
        <option value="concept">概念</option>
      </select>
      <input v-model="newName" class="tbm-input" placeholder="新实体名称…" @keyup.enter="submitEntity" />
      <button type="button" class="tbm-btn" :disabled="!newName.trim()" @click="submitEntity">+ 添加实体</button>
    </div>

    <div v-if="!entities.length" class="tbm-empty">暂无实体，先在上方添加一个人物、组织或概念。</div>

    <div v-else class="tbm-table-scroll">
      <table class="tbm-table">
        <thead>
          <tr>
            <th class="tbm-sticky">实体 \ 节点</th>
            <th v-for="node in nodes" :key="node.id" class="tbm-col-head">
              <button type="button" class="tbm-node-btn" @click="emit('edit-node', node)">
                <span>{{ node.title }}</span>
                <small>{{ node.start_display || '暂存' }}</small>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="ent in entities" :key="ent.id">
            <th class="tbm-sticky">
              <div class="tbm-ent">
                <span class="tbm-dot" :style="{ background: ent.color }" />
                <div>
                  <strong>{{ ent.name }}</strong>
                  <small>{{ kindText(ent.kind) }}</small>
                </div>
                <button v-if="!readonly" type="button" class="tbm-del" @click="emit('delete-entity', ent.id)">×</button>
              </div>
            </th>
            <td v-for="node in nodes" :key="`${ent.id}-${node.id}`" class="tbm-cell">
              <button
                type="button"
                class="tbm-mark"
                :class="{ 'is-bound': Boolean(bindingFor(node.id, ent.id)) }"
                :disabled="readonly"
                @click="toggleCell(node.id, ent.id)"
              >
                {{ bindingFor(node.id, ent.id)?.role || (bindingFor(node.id, ent.id) ? '●' : '') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type {
  TimelineBoardEntity,
  TimelineBoardNode,
  TimelineBoardNodeEntity,
  TimelineEntityKind,
} from '@/types/timelineBoard'

const props = defineProps<{
  entities: TimelineBoardEntity[]
  nodeEntities: TimelineBoardNodeEntity[]
  nodes: TimelineBoardNode[]
  readonly?: boolean
}>()

const emit = defineEmits<{
  'edit-node': [node: TimelineBoardNode]
  'create-entity': [payload: { kind: TimelineEntityKind; name: string }]
  'delete-entity': [entityId: string]
  'bind-entity': [nodeId: string, entityId: string]
  'unbind-entity': [bindingId: string]
}>()

const newKind = ref<TimelineEntityKind>('person')
const newName = ref('')

function kindText(kind: TimelineEntityKind) {
  switch (kind) {
    case 'person': return '人物'
    case 'org': return '组织'
    case 'place': return '地点'
    case 'object': return '物件'
    default: return '概念'
  }
}

function bindingFor(nodeId: string, entityId: string) {
  return props.nodeEntities.find((b) => b.node_id === nodeId && b.entity_id === entityId)
}

function toggleCell(nodeId: string, entityId: string) {
  if (props.readonly) return
  const existing = bindingFor(nodeId, entityId)
  if (existing) {
    emit('unbind-entity', existing.id)
  } else {
    emit('bind-entity', nodeId, entityId)
  }
}

function submitEntity() {
  const name = newName.value.trim()
  if (!name) return
  emit('create-entity', { kind: newKind.value, name })
  newName.value = ''
}
</script>

<style scoped>
.tbm-wrap {
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  overflow: hidden;
}

.tbm-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.6rem 0.85rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  background: var(--a-color-surface-muted, #f8fafc);
}

.tbm-select,
.tbm-input,
.tbm-btn {
  padding: 0.34rem 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.8rem;
}

.tbm-input {
  width: 200px;
}

.tbm-table-scroll {
  overflow-x: auto;
}

.tbm-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8rem;
}

.tbm-table th,
.tbm-table td {
  border-right: 1px solid var(--a-color-border-soft);
  border-bottom: 1px solid var(--a-color-border-soft);
  padding: 0.4rem 0.5rem;
}

.tbm-sticky {
  position: sticky;
  left: 0;
  background: var(--a-color-bg, #fff);
  min-width: 170px;
  text-align: left;
}

.tbm-ent {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.tbm-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: 0 0 auto;
}

.tbm-ent small {
  display: block;
  color: var(--a-color-muted);
  font-weight: 400;
  font-size: 0.72rem;
}

.tbm-del {
  margin-left: auto;
  border: 0;
  background: transparent;
  color: #dc2626;
  cursor: pointer;
}

.tbm-col-head {
  min-width: 118px;
  vertical-align: bottom;
}

.tbm-node-btn {
  border: 0;
  background: transparent;
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
  padding: 0;
}

.tbm-node-btn span {
  display: block;
  font-weight: 600;
  font-size: 0.78rem;
}

.tbm-node-btn small {
  color: var(--a-color-muted);
  font-weight: 400;
  font-size: 0.7rem;
}

.tbm-cell {
  text-align: center;
}

.tbm-mark {
  width: 100%;
  min-height: 30px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  font-size: 0.74rem;
}

.tbm-mark.is-bound {
  background: color-mix(in srgb, #2563eb 12%, transparent);
  color: #2563eb;
  font-weight: 600;
}

.tbm-empty {
  padding: 2rem;
  text-align: center;
  color: var(--a-color-muted);
  font-size: 0.85rem;
}
</style>
