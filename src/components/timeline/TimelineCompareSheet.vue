<template>
  <PSheet
    :show="show"
    mode="partial"
    partial-width="var(--a-comment-sheet-width)"
    close-type="header"
    :title="`对比池（${events.length} 条）`"
    @close="emit('close')"
  >
    <div class="tl-cmp-sheet" data-testid="timeline-compare-sheet">
      <p class="tl-cmp-sheet__hint">
        可随时从编年列表勾选或加入不同时期的历史事件。对比池平时收纳在右上角，点击下方按钮可一键生成并排对比轨道。
      </p>

      <PEmpty
        v-if="!events.length"
        compact
        title="对比池为空"
        description="在「编年长卷」中点击任意事件右侧的「+ 加入对比」，即可在此集中比对时间跨度与前因后果。"
        align="center"
      />

      <div v-else class="tl-cmp-sheet__list">
        <article
          v-for="(ev, idx) in events"
          :key="ev.id"
          class="tl-cmp-item"
          :class="{ 'is-active': activeCompareId === ev.id }"
        >
          <div class="tl-cmp-item__order">{{ idx + 1 }}</div>
          <div class="tl-cmp-item__body" @click="emit('open-detail', ev)">
            <div class="tl-cmp-item__meta">
              <strong>{{ formatEventRange(ev) }}</strong>
              <span class="tl-cmp-chip">{{ getDurationLabel(ev) }}</span>
            </div>
            <div class="tl-cmp-item__title">{{ ev.title }}</div>
            <div v-if="ev.location" class="tl-cmp-item__loc">{{ ev.location }}</div>
          </div>
          <div class="tl-cmp-item__actions">
            <PButton size="sm" variant="secondary" @click="emit('open-detail', ev)">详情</PButton>
            <PButton size="sm" variant="danger" @click="emit('remove', ev.id)">移出</PButton>
          </div>
        </article>
      </div>

      <div v-if="events.length" class="tl-cmp-sheet__footer">
        <PButton size="sm" variant="secondary" @click="emit('clear')">清空对比池</PButton>
        <PButton
          size="sm"
          data-testid="compare-generate-lanes-btn"
          @click="emit('focus-compare-scope')"
        >
          生成并排对比轨道 →
        </PButton>
      </div>
    </div>
  </PSheet>
</template>

<script setup lang="ts">
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSheet from '@/components/ui/PSheet.vue'
import type { TimelineEvent } from '@/types'

defineProps<{
  show: boolean
  events: TimelineEvent[]
  activeCompareId: string | null
  formatEventRange: (event: TimelineEvent) => string
  getDurationLabel: (event: TimelineEvent) => string
}>()

const emit = defineEmits<{
  close: []
  remove: [id: string]
  clear: []
  'open-detail': [event: TimelineEvent]
  'focus-compare-scope': []
}>()
</script>

<style scoped>
.tl-cmp-sheet {
  padding: 1rem 1.25rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-cmp-sheet__hint {
  margin: 0;
  font-size: 0.82rem;
  color: var(--a-color-muted);
  line-height: 1.55;
}

.tl-cmp-sheet__list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.tl-cmp-item {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.tl-cmp-item.is-active {
  border-color: var(--a-color-fg);
}

.tl-cmp-item__order {
  width: 1.5rem;
  height: 1.5rem;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted);
  font-size: 0.76rem;
  font-weight: 600;
}

.tl-cmp-item__body {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.tl-cmp-item__meta {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tl-cmp-chip {
  padding: 1px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
}

.tl-cmp-item__title {
  margin-top: 0.25rem;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--a-color-fg);
}

.tl-cmp-item__loc {
  margin-top: 0.15rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tl-cmp-item__actions {
  display: flex;
  gap: 0.4rem;
  flex-shrink: 0;
}

.tl-cmp-sheet__footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--a-color-border-soft);
}
</style>
