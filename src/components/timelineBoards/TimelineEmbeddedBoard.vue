<template>
  <section class="tbe-card" aria-label="嵌入时间线">
    <div v-if="loading" class="tbe-state">加载时间线…</div>
    <div v-else-if="error" class="tbe-state">{{ error }}</div>
    <template v-else-if="detail">
      <header class="tbe-head">
        <div>
          <strong>{{ detail.board.title }}</strong>
          <span v-if="detail.board.description" class="tbe-sub">{{ detail.board.description }}</span>
        </div>
        <div class="tbe-actions">
          <button
            v-for="m in modes"
            :key="m.value"
            type="button"
            class="tbe-tab"
            :class="{ 'is-active': mode === m.value }"
            @click="mode = m.value"
          >
            {{ m.label }}
          </button>
          <a :href="fullHref" class="tbe-open" target="_blank" rel="noopener noreferrer">展开 →</a>
        </div>
      </header>
      <div class="tbe-body">
        <TimelineBoardAxisView
          v-if="mode === 'story'"
          :board="detail.board"
          :lanes="detail.lanes"
          :nodes="detail.nodes"
          :edges="detail.edges"
          :links="detail.links"
          :entities="detail.entities || []"
          :node-entities="detail.node_entities || []"
          :tag-colors="detail.board.tag_colors || {}"
          readonly
        />
        <TimelineBoardTableView
          v-else-if="mode === 'table'"
          :board="detail.board"
          :lanes="detail.lanes"
          :nodes="detail.nodes"
          :links="detail.links"
          readonly
        />
        <TimelineBoardLanesView
          v-else
          :lanes="detail.lanes"
          :nodes="detail.nodes"
          :edges="detail.edges"
          :links="detail.links"
          :tag-colors="detail.board.tag_colors || {}"
          readonly
        />
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { timelineBoardsApi } from '@/api/timelineBoards'
import type { TimelineBoardDetail } from '@/types/timelineBoard'
import TimelineBoardAxisView from './TimelineBoardAxisView.vue'
import TimelineBoardLanesView from './TimelineBoardLanesView.vue'
import TimelineBoardTableView from './TimelineBoardTableView.vue'

const props = defineProps<{
  boardId: string
  view?: 'lanes' | 'table' | 'story'
  shareToken?: string
}>()

const modes: Array<{ value: 'lanes' | 'table' | 'story'; label: string }> = [
  { value: 'story', label: '时间轴' },
  { value: 'table', label: '表格' },
  { value: 'lanes', label: '对齐泳道' },
]

const mode = ref<'lanes' | 'table' | 'story'>(props.view || 'story')
const loading = ref(false)
const error = ref('')
const detail = ref<TimelineBoardDetail | null>(null)

const fullHref = computed(() =>
  props.shareToken
    ? `/timeline/${props.boardId}?share_token=${encodeURIComponent(props.shareToken)}`
    : `/timeline/${props.boardId}`,
)

onMounted(async () => {
  loading.value = true
  try {
    detail.value = await timelineBoardsApi.getBoard(props.boardId, props.shareToken)
  } catch {
    error.value = '暂无法加载嵌入时间线'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.tbe-card {
  margin: 1.25rem 0;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  overflow: hidden;
}

.tbe-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem;
  padding: 0.65rem 0.9rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  background: var(--a-color-surface-muted, #f8fafc);
}

.tbe-sub {
  margin-left: 0.5rem;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tbe-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.tbe-tab {
  padding: 0.2rem 0.55rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 5px;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-muted);
  font-size: 0.74rem;
  cursor: pointer;
}

.tbe-tab.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg, #fff);
  border-color: var(--a-color-fg);
}

.tbe-open {
  margin-left: 0.25rem;
  font-size: 0.76rem;
  color: #2563eb;
  text-decoration: none;
}

.tbe-body {
  padding: 0.85rem;
  max-height: 520px;
  overflow: auto;
}

.tbe-state {
  padding: 1rem;
  font-size: 0.82rem;
  color: var(--a-color-muted);
}
</style>
