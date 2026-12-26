<template>
  <section class="mod-queue" aria-labelledby="mod-queue-title" data-test="moderation-queue">
    <div class="mod-queue__toolbar">
      <h2 id="mod-queue-title">待处理</h2>
      <PButton variant="secondary" size="sm" :loading="loading" @click="reload">刷新</PButton>
    </div>

    <div class="mod-queue__filters" role="group" aria-label="切换列表">
      <button type="button" class="mod-queue__filter" :class="{ 'is-active': mode === 'reports' }" data-test="mod-mode-reports" @click="mode = 'reports'">举报</button>
      <button type="button" class="mod-queue__filter" :class="{ 'is-active': mode === 'appeals' }" data-test="mod-mode-appeals" @click="mode = 'appeals'">
        申诉<span class="mod-queue__count">{{ appealTotal }}</span>
      </button>
    </div>

    <SettingModerationAppealsPanel v-if="mode === 'appeals'" @changed="loadAppealCounts" />

    <template v-else>
    <div class="mod-queue__filters" role="group" aria-label="按类型筛选">
      <button
        v-for="f in filters"
        :key="f.value"
        type="button"
        class="mod-queue__filter"
        :class="{ 'is-active': kind === f.value }"
        :data-test="`mod-filter-${f.value || 'all'}`"
        @click="setKind(f.value)"
      >
        {{ f.label }}<span class="mod-queue__count">{{ f.count }}</span>
      </button>
    </div>

    <p v-if="error" class="mod-queue__error" role="alert">{{ error }}</p>
    <p v-if="feedback" class="mod-queue__feedback" role="status">{{ feedback }}</p>

    <div v-if="items.length" class="mod-queue__batch" data-test="mod-batch-bar">
      <PCheckbox :model-value="allSelected" label="全选本页" data-test="mod-select-all" @update:model-value="toggleAll" />
      <template v-if="chosen.length">
        <span class="mod-queue__meta" data-test="mod-batch-count">已选 {{ chosen.length }} 项</span>
        <PInput v-model="batchReason" id="mod-batch-reason" label="备注" placeholder="备注（可选）" />
        <PButton
          v-for="action in batchActions"
          :key="action"
          size="sm"
          :variant="action === 'remove' || action === 'hide' ? 'danger' : action === 'reject' ? 'secondary' : 'primary'"
          :disabled="batching"
          :loading="batching"
          :data-test="`mod-batch-${action}`"
          @click="runBatch(action)"
        >
          批量{{ MODERATION_ACTION_LABELS[action] }}
        </PButton>
        <span v-if="!batchActions.length" class="mod-queue__meta">所选类型没有共同的操作</span>
      </template>
    </div>

    <div v-if="!items.length" class="mod-queue__state">{{ loading ? '正在加载...' : '暂无待处理' }}</div>
    <ul v-else class="mod-queue__list">
      <li
        v-for="(item, index) in items"
        :key="`${item.kind}-${item.report_id}`"
        class="mod-queue__item"
        :class="{ 'is-selected': index === selected }"
        :data-test="`mod-item-${item.report_id}`"
        @click="selected = index"
      >
        <header>
          <PCheckbox
            :model-value="isChosen(item)"
            :aria-label="`选择 ${item.target_title || kindLabel(item.kind)}`"
            :data-test="`mod-select-${item.report_id}`"
            @click.stop
            @update:model-value="toggleOne(item, $event)"
          />
          <span class="mod-queue__badge">{{ kindLabel(item.kind) }}</span>
          <strong v-if="item.target_title">{{ item.target_title }}</strong>
          <span class="mod-queue__meta">{{ item.reporter_count }} 人举报 · {{ item.top_reason || '未填原因' }} · {{ formatTime(item.last_reported_at) }}</span>
        </header>
        <p v-if="item.target_excerpt" class="mod-queue__excerpt">{{ item.target_excerpt }}</p>
        <div class="mod-queue__actions">
          <PInput v-model="reasons[item.report_id]" :id="`mod-reason-${item.report_id}`" label="备注" placeholder="备注（可选）" />
          <PButton
            v-for="action in actionsForKind(item.kind)"
            :key="action"
            size="sm"
            :variant="action === 'remove' || action === 'hide' ? 'danger' : action === 'reject' ? 'secondary' : 'primary'"
            :disabled="!!pendingId"
            :loading="pendingId === item.report_id"
            :data-test="`mod-${action}-${item.report_id}`"
            @click.stop="resolve(item, action)"
          >
            {{ MODERATION_ACTION_LABELS[action] }}
          </PButton>
          <PButton v-if="item.author_id" size="sm" variant="secondary" :data-test="`mod-user-${item.report_id}`" @click.stop="footprintUser = item.author_id">查看用户</PButton>
          <a v-if="linkFor(item)" :href="linkFor(item)" target="_blank" rel="noopener" data-test="mod-open">查看原文</a>
        </div>
      </li>
    </ul>

    <ModerationFootprintSheet v-if="footprintUser" :user-id="footprintUser" @close="footprintUser = ''" @changed="reload" />

    <PButton v-if="nextCursor" variant="secondary" size="sm" :loading="loading" @click="loadMore">加载更多</PButton>
    <p class="mod-queue__hint">快捷键：j / k 切换，u 成立，r 驳回</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import PInput from '@/components/ui/PInput.vue'
import ModerationFootprintSheet from '@/components/setting/ModerationFootprintSheet.vue'
import SettingModerationAppealsPanel from '@/components/setting/SettingModerationAppealsPanel.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import {
  MODERATION_ACTION_LABELS,
  MODERATION_KIND_LABELS,
  actionsForKind,
  commonActions,
  moderationTargetLink,
  shouldIgnoreShortcut,
  type BatchResult,
  type ModerationAction,
  type ModerationQueueItem,
} from '@/utils/moderationQueue'

const api = useApi()
const authStore = useAuthStore()
const router = useRouter()

const items = ref<ModerationQueueItem[]>([])
const counts = ref<Record<string, number>>({})
const kind = ref('')
const mode = ref<'reports' | 'appeals'>('reports')
const appealTotal = ref(0)
const nextCursor = ref('')
const loading = ref(false)
const pendingId = ref('')
const selected = ref(0)
const error = ref('')
const feedback = ref('')
const reasons = reactive<Record<string, string>>({})
const chosenKeys = ref<Set<string>>(new Set())
const batchReason = ref('')
const batching = ref(false)
const footprintUser = ref('')
let sequence = 0
const itemKey = (item: ModerationQueueItem) => `${item.kind}:${item.report_id}`
const isChosen = (item: ModerationQueueItem) => chosenKeys.value.has(itemKey(item))
const chosen = computed(() => items.value.filter(isChosen))
const allSelected = computed(() => items.value.length > 0 && chosen.value.length === items.value.length)
const batchActions = computed(() => commonActions(chosen.value))
function toggleOne(item: ModerationQueueItem, on: boolean) {
  const next = new Set(chosenKeys.value)
  if (on) next.add(itemKey(item))
  else next.delete(itemKey(item))
  chosenKeys.value = next
}
function toggleAll(on: boolean) {
  chosenKeys.value = on ? new Set(items.value.map(itemKey)) : new Set()
}

const authHeaders = (): Record<string, string> => (authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {})
const kindLabel = (value: string) => MODERATION_KIND_LABELS[value] ?? value
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN')
const linkFor = (item: ModerationQueueItem) => {
  const path = moderationTargetLink(item)
  return path ? router.resolve(path).href : ''
}

const filters = computed(() => {
  const total = Object.values(counts.value).reduce((sum, n) => sum + n, 0)
  return [
    { value: '', label: '全部', count: total },
    ...Object.entries(MODERATION_KIND_LABELS).map(([value, label]) => ({ value, label, count: counts.value[value] ?? 0 })),
  ]
})

async function loadCounts() {
  const res = await apiRequestResult<{ data?: { counts?: Record<string, number> } }>(api.admin.moderation.counts, { headers: authHeaders() })
  if (res.ok) counts.value = res.data?.data?.counts ?? {}
}

async function loadPage(append: boolean) {
  const current = ++sequence
  loading.value = true
  error.value = ''
  try {
    const res = await apiRequestResult<{ data?: { items?: ModerationQueueItem[]; next_cursor?: string } }>(
      api.admin.moderation.queue({ kind: kind.value, cursor: append ? nextCursor.value : '' }),
      { headers: authHeaders() },
    )
    if (current !== sequence) return
    if (!res.ok) {
      error.value = '加载失败，请重试'
      return
    }
    const page = res.data?.data
    items.value = append ? [...items.value, ...(page?.items ?? [])] : (page?.items ?? [])
    nextCursor.value = page?.next_cursor ?? ''
    if (!append) {
      selected.value = 0
      chosenKeys.value = new Set()
    }
  } catch {
    if (current === sequence) error.value = '加载失败，请重试'
  } finally {
    if (current === sequence) loading.value = false
  }
}

async function loadAppealCounts() {
  try {
    const res = await apiRequestResult<{ data?: { counts?: Record<string, number> } }>(api.admin.moderation.appealCounts, { headers: authHeaders() })
    if (res.ok) appealTotal.value = Object.values(res.data?.data?.counts ?? {}).reduce((sum, n) => sum + n, 0)
  } catch {
    appealTotal.value = 0
  }
}

async function reload() {
  await Promise.all([loadCounts(), loadPage(false), loadAppealCounts()])
}
const loadMore = () => loadPage(true)
function setKind(value: string) {
  if (kind.value === value) return
  kind.value = value
  void loadPage(false)
}

async function runBatch(action: ModerationAction) {
  if (batching.value || !chosen.value.length || !batchActions.value.includes(action)) return
  batching.value = true
  error.value = ''
  feedback.value = ''
  const selectedItems = chosen.value.slice(0, 50)
  try {
    const res = await apiRequestResult<{ data?: { results?: BatchResult[] } }>(api.admin.moderation.batch, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({
        items: selectedItems.map((item) => ({ kind: item.kind, report_id: item.report_id })),
        action,
        reason: batchReason.value.trim(),
      }),
    })
    if (!res.ok) {
      error.value = '处理失败，请重试'
      return
    }
    const results = res.data?.data?.results ?? []
    const done = new Set(results.filter((r) => r.ok).map((r) => `${r.kind}:${r.report_id}`))
    items.value = items.value.filter((item) => !done.has(itemKey(item)))
    chosenKeys.value = new Set([...chosenKeys.value].filter((key) => !done.has(key)))
    selected.value = Math.min(selected.value, Math.max(items.value.length - 1, 0))
    const failed = results.length - done.size
    feedback.value = `已${MODERATION_ACTION_LABELS[action]} ${done.size} 项${failed ? `，${failed} 项失败` : ''}`
    if (!failed) batchReason.value = ''
    void loadCounts()
  } catch {
    error.value = '处理失败，请重试'
  } finally {
    batching.value = false
  }
}

async function resolve(item: ModerationQueueItem, action: ModerationAction) {
  if (pendingId.value || !actionsForKind(item.kind).includes(action)) return
  pendingId.value = item.report_id
  error.value = ''
  feedback.value = ''
  try {
    const res = await apiRequestResult(api.admin.moderation.resolve(item.kind, item.report_id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ action, reason: reasons[item.report_id]?.trim() ?? '' }),
    })
    if (!res.ok) {
      error.value = '处理失败，请重试'
      return
    }
    const index = items.value.findIndex((entry) => entry.report_id === item.report_id && entry.kind === item.kind)
    if (index >= 0) items.value.splice(index, 1)
    selected.value = Math.min(selected.value, Math.max(items.value.length - 1, 0))
    delete reasons[item.report_id]
    feedback.value = `已${MODERATION_ACTION_LABELS[action]}`
    void loadCounts()
  } catch {
    error.value = '处理失败，请重试'
  } finally {
    pendingId.value = ''
  }
}

function onKeydown(event: KeyboardEvent) {
  if (mode.value !== 'reports' || event.metaKey || event.ctrlKey || event.altKey || shouldIgnoreShortcut(event.target)) return
  if (event.key === 'j') selected.value = Math.min(selected.value + 1, items.value.length - 1)
  else if (event.key === 'k') selected.value = Math.max(selected.value - 1, 0)
  else if (event.key === 'u' || event.key === 'r') {
    const item = items.value[selected.value]
    if (item) void resolve(item, event.key === 'u' ? 'uphold' : 'reject')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  void reload()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.mod-queue { display: grid; gap: 1rem; min-width: 0; }
.mod-queue__toolbar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.mod-queue__toolbar h2 { margin: 0; font-size: 1.1rem; }
.mod-queue__filters { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.mod-queue__filter { padding: 0.35rem 0.75rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: transparent; color: var(--a-color-text-secondary); font-size: var(--a-text-sm); cursor: pointer; }
.mod-queue__filter.is-active { border-color: var(--a-color-primary); color: var(--a-color-text); font-weight: 600; }
.mod-queue__count { margin-left: 0.35rem; font-variant-numeric: tabular-nums; }
.mod-queue__list { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.mod-queue__item { display: grid; gap: 0.5rem; padding: 1rem 0.75rem; border-bottom: 1px solid var(--a-color-border-soft); border-left: 2px solid transparent; }
.mod-queue__item.is-selected { border-left-color: var(--a-color-primary); background: var(--a-color-surface-muted, transparent); }
.mod-queue__item header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem; }
.mod-queue__badge { padding: 0 0.5rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); font-size: var(--a-text-xs); }
.mod-queue__meta, .mod-queue__hint { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.mod-queue__excerpt { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.mod-queue__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.mod-queue__actions :deep(.p-field) { flex: 1; min-width: 12rem; }
.mod-queue__state { padding: 1.25rem 0; color: var(--a-color-text-secondary); text-align: center; }
.mod-queue__error { margin: 0; color: var(--a-color-danger); }
.mod-queue__feedback { margin: 0; color: var(--a-color-text-secondary); }
.mod-queue__hint { margin: 0; }
.mod-queue__batch { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; padding: 0.5rem 0.75rem; border-bottom: 1px solid var(--a-color-border-soft); }
.mod-queue__batch :deep(.p-field) { flex: 1; min-width: 12rem; }
</style>
