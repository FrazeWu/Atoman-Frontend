<template>
  <section class="mod-summary" aria-labelledby="mod-summary-title" data-test="moderation-summary">
    <div class="mod-summary__heading">
      <h2 id="mod-summary-title">审核概览</h2>
      <a href="/site/setting#community" data-test="moderation-summary-link">去处理</a>
    </div>
    <p v-if="failed" class="mod-summary__state" role="alert">加载失败</p>
    <dl v-else class="mod-summary__grid">
      <div v-for="entry in entries" :key="entry.key" :data-test="`summary-${entry.key}`">
        <dt>{{ entry.label }}</dt>
        <dd>{{ entry.value }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { getActivePinia } from 'pinia'
import { computed, onMounted, ref } from 'vue'

import { apiRequestResult } from '@/api/client'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { formatHandlingTime, type ModerationStats } from '@/utils/moderationQueue'

const api = useApi()
const pinia = getActivePinia()
const authStore = pinia ? useAuthStore(pinia) : null
const reports = ref<number | null>(null)
const appeals = ref<number | null>(null)
const stats = ref<ModerationStats | null>(null)
const failed = ref(false)

const headers = (): Record<string, string> => (authStore?.token ? { Authorization: `Bearer ${authStore.token}` } : {})
const sum = (counts?: Record<string, number>) => Object.values(counts ?? {}).reduce((total, n) => total + n, 0)
const show = (value: number | null | undefined) => (value == null ? '—' : String(value))

const entries = computed(() => [
  { key: 'reports', label: '待处理举报', value: show(reports.value) },
  { key: 'appeals', label: '待处理申诉', value: show(appeals.value) },
  { key: 'today', label: '今日已处理', value: show(stats.value?.resolved_today) },
  { key: 'avg', label: '平均处理耗时', value: stats.value ? formatHandlingTime(stats.value.avg_handling_seconds) : '—' },
  { key: 'rules', label: '本周规则命中', value: show(stats.value?.rule_hits_week) },
])

async function load() {
  try {
    const [counts, appealCounts, summary] = await Promise.all([
      apiRequestResult<{ data?: { counts?: Record<string, number> } }>(api.admin.moderation.counts, { headers: headers() }),
      apiRequestResult<{ data?: { counts?: Record<string, number> } }>(api.admin.moderation.appealCounts, { headers: headers() }),
      apiRequestResult<{ data?: ModerationStats }>(api.admin.moderation.stats, { headers: headers() }),
    ])
    if (!counts.ok || !appealCounts.ok || !summary.ok) {
      failed.value = true
      return
    }
    reports.value = sum(counts.data?.data?.counts)
    appeals.value = sum(appealCounts.data?.data?.counts)
    stats.value = summary.data?.data ?? null
  } catch {
    failed.value = true
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.mod-summary { display: grid; gap: 0.75rem; }
.mod-summary__heading { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
.mod-summary__heading h2 { margin: 0; font-size: 1.05rem; font-weight: 500; }
.mod-summary__grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: 0.75rem; margin: 0; }
.mod-summary__grid > div { display: grid; gap: 0.25rem; padding: 0.75rem 1rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); }
.mod-summary__grid dt { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.mod-summary__grid dd { margin: 0; font-size: 1.25rem; font-variant-numeric: tabular-nums; }
.mod-summary__state { margin: 0; color: var(--a-color-text-secondary); }
</style>
