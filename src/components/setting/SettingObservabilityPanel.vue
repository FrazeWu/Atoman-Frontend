<template>
  <section class="observability-panel" aria-labelledby="observability-panel-title">
    <div class="observability-panel__head">
      <div>
        <h2 id="observability-panel-title">运行监控</h2>
        <p>查看前端异常聚合汇总并按需更新信誉快照。</p>
      </div>
      <PButton variant="secondary" size="sm" :loading="loading" @click="loadSummary">刷新</PButton>
    </div>

    <form class="observability-panel__filters" @submit.prevent="loadSummary">
      <PInput
        id="obs-from"
        v-model="fromDate"
        data-test="obs-from-input"
        type="date"
        label="起始日期"
      />
      <PInput
        id="obs-to"
        v-model="toDate"
        data-test="obs-to-input"
        type="date"
        label="结束日期"
      />
      <PInput
        id="obs-release"
        v-model="releaseFilter"
        data-test="obs-release-input"
        label="版本"
        placeholder="例如 v0.4.0"
      />
      <PInput
        id="obs-route"
        v-model="routeFilter"
        data-test="obs-route-input"
        label="路由"
        placeholder="例如 /blog/:id"
      />
      <div class="observability-panel__filter-submit">
        <PButton type="submit" size="sm" data-test="obs-query-btn" :loading="loading">查询</PButton>
      </div>
    </form>

    <div class="observability-panel__stats">
      <div class="observability-panel__stat">
        <span>异常总计</span>
        <strong data-test="obs-total-count">{{ totalErrors }}</strong>
      </div>
      <div class="observability-panel__stat">
        <span>涉及路由</span>
        <strong data-test="obs-route-count">{{ distinctRoutes }}</strong>
      </div>
      <div class="observability-panel__stat">
        <span>涉及版本</span>
        <strong data-test="obs-release-count">{{ distinctReleases }}</strong>
      </div>
      <div class="observability-panel__stat">
        <span>统计窗口</span>
        <strong>{{ windowText }}</strong>
      </div>
    </div>

    <p v-if="error" class="observability-panel__error" role="alert">{{ error }}</p>
    <div v-if="loading && !groups.length" class="observability-panel__state">正在加载监控汇总...</div>
    <div v-else-if="!groups.length" class="observability-panel__state" data-test="obs-empty">
      所选时间范围内暂无前端错误记录
    </div>
    <div v-else class="observability-panel__table-wrap">
      <table class="observability-panel__table">
        <thead>
          <tr>
            <th>版本</th>
            <th>路由</th>
            <th>次数</th>
            <th>类型分布</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="group in groups" :key="`${group.release}:${group.route}`" data-test="obs-group-row">
            <td><code>{{ group.release || '—' }}</code></td>
            <td><code>{{ group.route || '—' }}</code></td>
            <td><strong>{{ group.count }}</strong></td>
            <td class="observability-panel__kinds">
              <span v-for="(count, kind) in group.kinds" :key="kind" class="observability-panel__kind-badge">
                {{ kind }}: {{ count }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <SettingMonthlyStatsCard />

    <div class="observability-panel__reputation">
      <div>
        <h3>信誉与内容质量快照</h3>
        <p>手动触发一次全站用户信誉分与文章质量分聚合计算。</p>
      </div>
      <div class="observability-panel__reputation-actions">
        <PButton
          size="sm"
          variant="secondary"
          data-test="run-reputation-shadow"
          :loading="runningReputation"
          @click="triggerReputationRun"
        >
          更新信誉快照
        </PButton>
        <p v-if="reputationMessage" class="observability-panel__reputation-msg" role="status">{{ reputationMessage }}</p>
        <p v-if="reputationError" class="observability-panel__error" role="alert">{{ reputationError }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import SettingMonthlyStatsCard from '@/components/setting/SettingMonthlyStatsCard.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'

interface ClientErrorGroup {
  release: string
  route: string
  count: number
  kinds: Record<string, number>
}

interface ClientErrorSummaryPayload {
  from: string
  to: string
  groups: ClientErrorGroup[]
}

const api = useApi()
const authStore = useAuthStore()

function defaultDateRange(): { from: string; to: string } {
  const now = new Date()
  const end = now.toISOString().slice(0, 10)
  const startDate = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000)
  return { from: startDate.toISOString().slice(0, 10), to: end }
}

const initialRange = defaultDateRange()
const fromDate = ref(initialRange.from)
const toDate = ref(initialRange.to)
const releaseFilter = ref('')
const routeFilter = ref('')

const loading = ref(false)
const error = ref('')
const groups = ref<ClientErrorGroup[]>([])
const resolvedWindow = ref<{ from: string; to: string }>({ from: initialRange.from, to: initialRange.to })

const runningReputation = ref(false)
const reputationMessage = ref('')
const reputationError = ref('')
let requestSequence = 0

const totalErrors = computed(() => groups.value.reduce((sum, item) => sum + (item.count || 0), 0))
const distinctRoutes = computed(() => new Set(groups.value.map((item) => item.route).filter(Boolean)).size)
const distinctReleases = computed(() => new Set(groups.value.map((item) => item.release).filter(Boolean)).size)
const windowText = computed(() => `${resolvedWindow.value.from} ~ ${resolvedWindow.value.to}`)

function headers(): HeadersInit {
  return authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {}
}

async function loadSummary() {
  const sequence = ++requestSequence
  loading.value = true
  error.value = ''
  try {
    const params = new URLSearchParams()
    if (fromDate.value) params.set('from', fromDate.value)
    if (toDate.value) params.set('to', toDate.value)
    if (releaseFilter.value.trim()) params.set('release', releaseFilter.value.trim())
    if (routeFilter.value.trim()) params.set('route', routeFilter.value.trim())
    const query = params.toString()
    const url = query ? `${api.admin.clientErrorsSummary}?${query}` : api.admin.clientErrorsSummary
    const res = await apiRequestResult<{ data?: ClientErrorSummaryPayload } | ClientErrorSummaryPayload>(url, {
      headers: headers(),
    })
    if (sequence !== requestSequence) return
    if (!res.ok) {
      error.value = res.error?.message || '加载错误汇总失败，请检查日期范围或重试'
      return
    }
    const raw = res.data as { data?: ClientErrorSummaryPayload } & Partial<ClientErrorSummaryPayload>
    const payload = raw?.data ?? raw
    groups.value = Array.isArray(payload?.groups) ? payload.groups : []
    if (payload?.from && payload?.to) {
      resolvedWindow.value = { from: payload.from, to: payload.to }
    }
  } catch {
    if (sequence === requestSequence) error.value = '加载错误汇总失败，请重试'
  } finally {
    if (sequence === requestSequence) loading.value = false
  }
}

async function triggerReputationRun() {
  if (runningReputation.value) return
  runningReputation.value = true
  reputationMessage.value = ''
  reputationError.value = ''
  try {
    const res = await apiRequestResult<{ data?: { run_id?: string; status?: string }; run_id?: string }>(api.reputation.runs, {
      method: 'POST',
      headers: headers(),
    })
    if (!res.ok) {
      reputationError.value = res.status === 409
        ? '已有计算任务正在进行，请稍后重试'
        : res.error?.message || '触发信誉计算失败，请重试'
      return
    }
    const payload = res.data as { data?: { run_id?: string }; run_id?: string } | undefined
    const runId = payload?.data?.run_id ?? payload?.run_id
    reputationMessage.value = runId ? `已更新信誉快照（${runId}）` : '已更新信誉快照'
  } catch {
    reputationError.value = '触发信誉计算失败，请重试'
  } finally {
    runningReputation.value = false
  }
}

onMounted(() => {
  void loadSummary()
})
</script>

<style scoped>
.observability-panel { display: grid; gap: 1rem; min-width: 0; }
.observability-panel__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.observability-panel__head h2, .observability-panel__head p, .observability-panel__reputation h3, .observability-panel__reputation p { margin: 0; }
.observability-panel__head h2, .observability-panel__reputation h3 { font-size: 1.05rem; font-weight: 500; }
.observability-panel__head p, .observability-panel__reputation p { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.observability-panel__filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.75rem; align-items: end; }
.observability-panel__filter-submit { display: flex; align-items: flex-end; padding-bottom: 0.15rem; }
.observability-panel__stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.75rem; }
.observability-panel__stat { display: grid; gap: 0.2rem; padding: 0.75rem 0.9rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: var(--a-color-bg); }
.observability-panel__stat span { color: var(--a-color-text-secondary); font-size: var(--a-text-xs); }
.observability-panel__stat strong { font-size: 1.05rem; font-variant-numeric: tabular-nums; }
.observability-panel__table-wrap { overflow-x: auto; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); }
.observability-panel__table { width: 100%; border-collapse: collapse; font-size: var(--a-text-sm); }
.observability-panel__table th, .observability-panel__table td { padding: 0.65rem 0.85rem; border-bottom: 1px solid var(--a-color-border-soft); text-align: left; }
.observability-panel__table tbody tr:last-child td { border-bottom: 0; }
.observability-panel__kinds { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.observability-panel__kind-badge { padding: 0.12rem 0.45rem; border-radius: var(--a-radius-control); background: var(--a-color-surface-muted); color: var(--a-color-text-secondary); font-size: var(--a-text-xs); }
.observability-panel__state { padding: 1.75rem 0; color: var(--a-color-text-secondary); text-align: center; }
.observability-panel__error { margin: 0; color: var(--a-color-danger); font-size: var(--a-text-sm); }
.observability-panel__reputation { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; padding: 1rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-bg); }
.observability-panel__reputation-actions { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.observability-panel__reputation-msg { margin: 0; color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
</style>
