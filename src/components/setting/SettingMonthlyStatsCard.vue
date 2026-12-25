<template>
  <section class="monthly-stats" aria-labelledby="monthly-stats-title" data-test="monthly-stats">
    <div class="monthly-stats__head">
      <h3 id="monthly-stats-title">月度统计</h3>
      <PButton variant="secondary" size="sm" :loading="loading" @click="load">刷新</PButton>
    </div>

    <p v-if="error" class="monthly-stats__error" role="alert">{{ error }}</p>
    <div v-else-if="!rows.length" class="monthly-stats__state" data-test="monthly-empty">
      {{ loading ? '正在加载...' : '暂无统计' }}
    </div>
    <div v-else class="monthly-stats__wrap">
      <table class="monthly-stats__table">
        <thead>
          <tr>
            <th>月份</th>
            <th>新账号</th>
            <th>活跃发帖</th>
            <th>文章带引用</th>
            <th>回复带引用</th>
            <th>短话带引用</th>
            <th>论点带引用</th>
            <th>新订阅</th>
            <th>订阅源正常</th>
            <th>前端异常</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.month" data-test="monthly-row">
            <td>{{ row.month }}<span v-if="!row.complete" class="monthly-stats__live">进行中</span></td>
            <td>{{ row.new_accounts }}</td>
            <td>{{ row.active_posters }}</td>
            <td v-for="kind in citationKinds" :key="kind.key" :data-test="`monthly-${kind.key}`">
              {{ percent(row[kind.key].citation_rate) }}
              <small class="monthly-stats__count">{{ row[kind.key].with_citation }}/{{ row[kind.key].count }}</small>
              <small v-if="delta(row, kind.key) !== null" class="monthly-stats__delta" :class="deltaClass(delta(row, kind.key))">
                {{ formatDelta(delta(row, kind.key)) }}
              </small>
            </td>
            <td>{{ row.new_subscriptions }}</td>
            <td>{{ row.source_count ? percent(row.source_health) : '—' }}</td>
            <td>{{ row.client_errors.total }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'

interface ContentStat { count: number; with_citation: number; citation_rate: number }
type CitationKey = 'posts' | 'replies' | 'short_notes' | 'debate_entries'
interface MonthlyStats extends Record<CitationKey, ContentStat> {
  month: string
  complete: boolean
  new_accounts: number
  active_posters: number
  new_subscriptions: number
  source_health: number
  source_count: number
  client_errors: { total: number }
}

const citationKinds: { key: CitationKey }[] = [
  { key: 'posts' }, { key: 'replies' }, { key: 'short_notes' }, { key: 'debate_entries' },
]

const api = useApi()
const authStore = useAuthStore()
const rows = ref<MonthlyStats[]>([])
const loading = ref(false)
const error = ref('')
let sequence = 0

const percent = (value: number) => `${(value * 100).toFixed(1)}%`

// Month-over-month change in percentage points; rows are newest first.
const indexByMonth = computed(() => new Map(rows.value.map((row, index) => [row.month, index])))
function delta(row: MonthlyStats, key: CitationKey): number | null {
  const index = indexByMonth.value.get(row.month)
  const previous = index === undefined ? undefined : rows.value[index + 1]
  if (!previous || !previous[key].count || !row[key].count) return null
  return (row[key].citation_rate - previous[key].citation_rate) * 100
}
const formatDelta = (value: number | null) => (value === null ? '' : `${value > 0 ? '+' : ''}${value.toFixed(1)}pt`)
const deltaClass = (value: number | null) => (value === null || value === 0 ? '' : value > 0 ? 'is-up' : 'is-down')

async function load() {
  const current = ++sequence
  loading.value = true
  error.value = ''
  try {
    const res = await apiRequestResult<{ data?: { items?: MonthlyStats[] } }>(api.admin.monthlyStats(6), {
      headers: authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {},
    })
    if (current !== sequence) return
    if (!res.ok) {
      error.value = '加载月度统计失败，请重试'
      return
    }
    rows.value = res.data?.data?.items ?? []
  } catch {
    if (current === sequence) error.value = '加载月度统计失败，请重试'
  } finally {
    if (current === sequence) loading.value = false
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.monthly-stats { display: grid; gap: 0.75rem; min-width: 0; }
.monthly-stats__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.monthly-stats__head h3 { margin: 0; font-size: 1.05rem; font-weight: 500; }
.monthly-stats__wrap { overflow-x: auto; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); }
.monthly-stats__table { width: 100%; border-collapse: collapse; font-size: var(--a-text-sm); font-variant-numeric: tabular-nums; }
.monthly-stats__table th, .monthly-stats__table td { padding: 0.6rem 0.75rem; border-bottom: 1px solid var(--a-color-border-soft); text-align: left; white-space: nowrap; }
.monthly-stats__table tbody tr:last-child td { border-bottom: 0; }
.monthly-stats__live, .monthly-stats__count, .monthly-stats__delta { margin-left: 0.4rem; color: var(--a-color-text-secondary); font-size: var(--a-text-xs); }
.monthly-stats__delta.is-up { color: var(--a-color-success, #1a7f37); }
.monthly-stats__delta.is-down { color: var(--a-color-danger); }
.monthly-stats__state { padding: 1.25rem 0; color: var(--a-color-text-secondary); text-align: center; }
.monthly-stats__error { margin: 0; color: var(--a-color-danger); font-size: var(--a-text-sm); }
</style>
