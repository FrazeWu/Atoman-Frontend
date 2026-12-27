<template>
  <div class="tbs-wrap">
    <nav v-if="nodes.length > 1" class="tbs-rail" aria-label="时间跳转">
      <button
        v-for="node in nodes"
        :key="`rail-${node.id}`"
        type="button"
        class="tbs-rail__item"
        :class="{ 'is-active': activeId === node.id }"
        @click="jumpTo(node.id)"
      >
        <span class="tbs-rail__date">{{ node.start_display || '未排期' }}</span>
        <span class="tbs-rail__title">{{ node.title }}</span>
      </button>
    </nav>

    <div class="tbs-stream">
      <div v-if="!nodes.length" class="tbs-empty">暂无节点</div>
      <article
        v-for="node in nodes"
        :id="`story-node-${node.id}`"
        :key="node.id"
        class="tbs-card"
        :style="{ borderLeftColor: node.color || laneColor(node.lane_id) }"
        @click="emit('edit-node', node)"
      >
        <div class="tbs-card__meta">
          <strong>{{ node.start_display || '未定时间' }}<template v-if="node.end_display"> – {{ node.end_display }}</template></strong>
          <span v-if="node.chinese_label" class="tbs-cn">{{ node.chinese_label }}</span>
          <span v-if="laneTitle(node.lane_id)" class="tbs-chip">{{ laneTitle(node.lane_id) }}</span>
        </div>
        <h3 class="tbs-card__title">{{ node.title }}</h3>
        <img v-if="safeHref(node.cover_url)" :src="safeHref(node.cover_url)" :alt="node.title" class="tbs-cover" loading="lazy" />
        <p v-if="node.body" class="tbs-card__body">{{ node.body }}</p>

        <div v-if="node.sources?.length || linksFor(node.id).length || (node.tags?.length)" class="tbs-card__foot">
          <span v-for="t in node.tags || []" :key="t" class="tbs-chip">{{ t }}</span>
          <a
            v-for="(s, idx) in node.sources || []"
            :key="`s-${idx}`"
            :href="safeHref(s.url) || undefined"
            target="_blank"
            rel="noopener noreferrer"
            class="tbs-link"
            @click.stop
          >
            {{ s.title }}
          </a>
          <a
            v-for="lk in linksFor(node.id)"
            :key="lk.id"
            :href="safeHref(lk.url) || undefined"
            target="_blank"
            rel="noopener noreferrer"
            class="tbs-link tbs-link--entity"
            @click.stop
          >
            {{ linkKindLabel(lk.target_kind) }} · {{ lk.title }}
          </a>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TimelineBoardLane, TimelineBoardLink, TimelineBoardNode } from '@/types/timelineBoard'
import { linkKindLabel, safeHref } from '@/utils/timelineCalendar'

const props = defineProps<{
  lanes: TimelineBoardLane[]
  nodes: TimelineBoardNode[]
  links: TimelineBoardLink[]
}>()

const emit = defineEmits<{
  'edit-node': [node: TimelineBoardNode]
}>()

const activeId = ref('')
const laneMap = computed(() => new Map(props.lanes.map((l) => [l.id, l])))

function laneTitle(id?: string | null) {
  return (id && laneMap.value.get(id)?.title) || ''
}

function laneColor(id?: string | null) {
  return (id && laneMap.value.get(id)?.color) || '#2563eb'
}

function linksFor(nodeId: string) {
  return props.links.filter((l) => l.node_id === nodeId)
}

function jumpTo(id: string) {
  activeId.value = id
  const el = document.getElementById(`story-node-${id}`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
</script>

<style scoped>
.tbs-wrap {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

.tbs-rail {
  position: sticky;
  top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  max-height: calc(100vh - 8rem);
  overflow-y: auto;
  padding-right: 0.35rem;
}

.tbs-rail__item {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding: 0.42rem 0.6rem;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control, 4px);
  background: transparent;
  color: var(--a-color-muted);
  text-align: left;
  cursor: pointer;
}

.tbs-rail__item:hover,
.tbs-rail__item.is-active {
  background: var(--a-color-surface-muted, #f8fafc);
  border-color: var(--a-color-border-soft);
  color: var(--a-color-fg);
}

.tbs-rail__date {
  font-size: 0.72rem;
}

.tbs-rail__title {
  font-size: 0.8rem;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tbs-stream {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tbs-card {
  padding: 1rem 1.15rem;
  border: 1px solid var(--a-color-border-soft);
  border-left: 4px solid #2563eb;
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  cursor: pointer;
}

.tbs-card:hover {
  border-color: var(--a-color-fg);
}

.tbs-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tbs-cn {
  color: #7c3aed;
}

.tbs-card__title {
  margin: 0.35rem 0 0;
  font-size: 1.05rem;
  font-weight: 600;
}

.tbs-cover {
  margin-top: 0.65rem;
  max-height: 240px;
  border-radius: var(--a-radius-control, 4px);
  object-fit: cover;
}

.tbs-card__body {
  margin: 0.55rem 0 0;
  font-size: 0.88rem;
  line-height: 1.65;
  white-space: pre-wrap;
  color: var(--a-color-text-secondary, #334155);
}

.tbs-card__foot {
  margin-top: 0.7rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tbs-chip,
.tbs-link {
  padding: 0.1rem 0.48rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.73rem;
  color: var(--a-color-muted);
  text-decoration: none;
}

.tbs-link--entity {
  color: #2563eb;
  border-color: #bfdbfe;
}

.tbs-empty {
  padding: 2rem;
  text-align: center;
  color: var(--a-color-muted);
}

@media (max-width: 780px) {
  .tbs-wrap {
    grid-template-columns: 1fr;
  }
  .tbs-rail {
    position: static;
    max-height: 160px;
  }
}
</style>
