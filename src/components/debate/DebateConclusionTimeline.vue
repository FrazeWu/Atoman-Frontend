<template>
  <section v-if="items.length > 0" class="conclusion-timeline" aria-label="共识历史">
    <h2 class="conclusion-timeline__heading">共识记录</h2>
    <ol class="conclusion-timeline__list" role="list">
      <li
        v-for="(item, index) in items"
        :key="item.id"
        class="conclusion-timeline__item"
        :class="{ 'is-latest': index === 0 }"
      >
        <span
          class="conclusion-timeline__badge"
          :class="item.direction === 'yes' ? 'is-yes' : 'is-no'"
          aria-hidden="true"
        >
          {{ item.direction === 'yes' ? '是' : '否' }}
        </span>
        <div class="conclusion-timeline__body">
          <div class="conclusion-timeline__label">
            <span v-if="index === 0" class="conclusion-timeline__current">当前结论</span>
            <span v-else class="conclusion-timeline__past">历史结论</span>
            <span v-if="item.evidence_weak" class="conclusion-timeline__weak">证据薄弱</span>
          </div>
          <div class="conclusion-timeline__votes" aria-label="投票分布">
            <span>{{ item.yes_votes }} 是</span>
            <span class="conclusion-timeline__sep" aria-hidden="true">/</span>
            <span>{{ item.no_votes }} 否</span>
            <span class="conclusion-timeline__sep" aria-hidden="true">·</span>
            <span>{{ item.total_votes }} 人</span>
          </div>
          <div v-if="hasEvidenceSnapshot(item)" class="conclusion-timeline__evidence">
            <span>证据 {{ item.active_evidence_count ?? 0 }} 条</span>
            <template v-if="evidenceRatingTotal(item) > 0">
              <span class="conclusion-timeline__sep" aria-hidden="true">·</span>
              <span>充分 {{ item.evidence_sufficient ?? 0 }} / 部分 {{ item.evidence_partial ?? 0 }} / 不足 {{ item.evidence_insufficient ?? 0 }}</span>
            </template>
          </div>
          <time
            class="conclusion-timeline__time"
            :datetime="item.created_at"
            :title="formatDateFull(item.created_at)"
          >
            {{ formatDate(item.created_at) }}
          </time>
        </div>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import type { DebateConclusionEvent } from '@/types'

defineProps<{
  items: DebateConclusionEvent[]
}>()

function evidenceRatingTotal(item: DebateConclusionEvent) {
  return (item.evidence_sufficient ?? 0) + (item.evidence_partial ?? 0) + (item.evidence_insufficient ?? 0)
}

function hasEvidenceSnapshot(item: DebateConclusionEvent) {
  return item.active_evidence_count !== undefined
    || item.evidence_weak !== undefined
    || evidenceRatingTotal(item) > 0
}

function formatDate(isoString: string) {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}/${month}/${day}`
}

function formatDateFull(isoString: string) {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    }).format(new Date(isoString))
  } catch {
    return isoString
  }
}
</script>

<style scoped>
.conclusion-timeline {
  margin-top: 12px;
  padding: 20px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.conclusion-timeline__heading {
  margin: 0 0 14px;
  color: var(--a-color-text);
  font-size: 13px;
  font-weight: var(--a-font-weight-strong);
  letter-spacing: 0;
}

.conclusion-timeline__list {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.conclusion-timeline__item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.conclusion-timeline__badge {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control);
  font-size: 12px;
  font-weight: var(--a-font-weight-strong);
}

.conclusion-timeline__badge.is-yes {
  background: color-mix(in srgb, var(--a-color-success) 12%, var(--a-color-bg));
  color: var(--a-color-success);
}

.conclusion-timeline__badge.is-no {
  background: color-mix(in srgb, var(--a-color-danger) 12%, var(--a-color-bg));
  color: var(--a-color-danger);
}

.conclusion-timeline__body {
  display: grid;
  gap: 3px;
  min-width: 0;
  padding-top: 2px;
}

.conclusion-timeline__label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: var(--a-font-weight-strong);
}

.conclusion-timeline__weak {
  padding: 1px 6px;
  border: 1px solid color-mix(in srgb, var(--a-color-warning) 45%, var(--a-color-border-soft));
  border-radius: var(--a-radius-control);
  color: var(--a-color-warning);
  font-size: 11px;
  font-weight: 500;
}

.conclusion-timeline__evidence {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  color: var(--a-color-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.conclusion-timeline__current {
  color: var(--a-color-text);
}

.conclusion-timeline__past {
  color: var(--a-color-muted);
}

.conclusion-timeline__votes {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  color: var(--a-color-text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.conclusion-timeline__sep {
  color: var(--a-color-muted);
}

.conclusion-timeline__time {
  color: var(--a-color-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.conclusion-timeline__item.is-latest .conclusion-timeline__badge {
  border-color: currentColor;
}
</style>
