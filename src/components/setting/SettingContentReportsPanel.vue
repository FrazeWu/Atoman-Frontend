<template>
  <section class="content-reports" aria-labelledby="content-reports-title">
    <div class="content-reports__toolbar">
      <div>
        <h2 id="content-reports-title">内容举报</h2>
        <p>处理用户针对辩题、视频、播客与音乐提交的举报。</p>
      </div>
      <div class="content-reports__controls">
        <div class="content-reports__filters" role="group" aria-label="举报状态筛选">
          <button
            v-for="item in statusFilters"
            :key="item.value"
            type="button"
            class="content-reports__filter"
            :class="{ 'is-active': status === item.value }"
            :data-test="`content-report-status-${item.value}`"
            @click="setStatus(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
        <PSelect
          v-model="targetType"
          size="sm"
          placeholder="全部类型"
          :options="targetTypeOptions"
          @update:model-value="onTypeChange"
        />
        <PButton variant="secondary" size="sm" :disabled="loading" @click="loadReports">
          刷新
        </PButton>
      </div>
    </div>

    <p v-if="error" class="content-reports__error" role="alert">{{ error }}</p>
    <p v-if="feedback" class="content-reports__feedback" role="status">{{ feedback }}</p>

    <div v-if="loading && !reports.length" class="content-reports__state" role="status">正在加载内容举报...</div>
    <div v-else-if="!reports.length" class="content-reports__state">{{ emptyText }}</div>
    <div v-else class="content-reports__list">
      <article
        v-for="report in reports"
        :key="report.id"
        class="content-reports__item"
        :data-test="`content-report-${report.id}`"
      >
        <header>
          <div class="content-reports__meta">
            <span class="content-reports__badge">{{ targetLabel(report.target_type) }}</span>
            <span class="content-reports__status" :class="`is-${report.status}`">
              {{ statusLabel(report.status) }}
            </span>
            <time :datetime="report.created_at">{{ formatTime(report.created_at) }}</time>
          </div>
          <RouterLink
            v-if="targetLink(report)"
            :to="targetLink(report)"
            class="content-reports__link"
          >
            查看目标
          </RouterLink>
        </header>

        <p class="content-reports__reason">
          <strong>原因：{{ reasonLabel(report.reason) }}</strong>
          <template v-if="report.note"> · {{ report.note }}</template>
        </p>
        <p class="content-reports__asset">目标 ID：{{ report.target_id }} · 举报人：{{ report.reporter_id }}</p>
        <p v-if="report.resolution_note" class="content-reports__asset">
          处理结果：{{ report.resolution_note }}
        </p>

        <div v-if="report.status === 'pending'" class="content-reports__actions">
          <PInput
            v-model="resolutionNotes[report.id]"
            size="sm"
            placeholder="处理说明（可选）"
            :disabled="Boolean(pendingId)"
          />
          <PButton
            size="sm"
            variant="danger"
            :disabled="Boolean(pendingId)"
            :loading="pendingId === report.id"
            data-test="content-report-uphold"
            @click="resolve(report.id, 'upheld')"
          >
            支持举报
          </PButton>
          <PButton
            size="sm"
            variant="secondary"
            :disabled="Boolean(pendingId)"
            data-test="content-report-reject"
            @click="resolve(report.id, 'rejected')"
          >
            驳回举报
          </PButton>
        </div>
      </article>
    </div>

    <div v-if="reports.length && (page > 1 || hasMore)" class="content-reports__pagination">
      <PButton size="sm" variant="secondary" :disabled="loading || page <= 1" @click="changePage(-1)">
        上一页
      </PButton>
      <span>第 {{ page }} 页</span>
      <PButton size="sm" variant="secondary" :disabled="loading || !hasMore" @click="changePage(1)">
        下一页
      </PButton>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  CONTENT_REPORT_REASON_LABELS,
  CONTENT_REPORT_TARGET_LABELS,
  listAdminContentReports,
  resolveAdminContentReport,
  type ContentReport,
  type ContentReportDecision,
  type ContentReportReason,
  type ContentReportTargetType,
} from '@/api/reports'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import { useAuthStore } from '@/stores/auth'

type FilterStatus = 'pending' | 'upheld' | 'rejected' | 'all'

const authStore = useAuthStore()
const reports = ref<ContentReport[]>([])
const loading = ref(false)
const error = ref('')
const feedback = ref('')
const status = ref<FilterStatus>('pending')
const targetType = ref<ContentReportTargetType | ''>('')
const page = ref(1)
const hasMore = ref(false)
const pendingId = ref('')
const resolutionNotes = reactive<Record<string, string>>({})
let requestSequence = 0

const statusFilters: Array<{ value: FilterStatus; label: string }> = [
  { value: 'pending', label: '待处理' },
  { value: 'upheld', label: '已支持' },
  { value: 'rejected', label: '已驳回' },
  { value: 'all', label: '全部' },
]

const targetTypeOptions: Array<{ value: ContentReportTargetType | ''; label: string }> = [
  { value: '', label: '全部类型' },
  { value: 'debate_topic', label: '辩题' },
  { value: 'debate_entry', label: '论点' },
  { value: 'video', label: '视频' },
  { value: 'podcast_episode', label: '播客单集' },
  { value: 'music_album', label: '专辑' },
  { value: 'music_song', label: '歌曲' },
  { value: 'music_playlist', label: '歌单' },
]

const emptyText = computed(() => {
  if (status.value === 'pending') return '暂无待处理的内容举报'
  if (status.value === 'upheld') return '暂无已支持的内容举报'
  if (status.value === 'rejected') return '暂无已驳回的内容举报'
  return '暂无内容举报记录'
})

function targetLabel(value: string) {
  return CONTENT_REPORT_TARGET_LABELS[value as ContentReportTargetType] ?? value
}

function reasonLabel(value: string) {
  return CONTENT_REPORT_REASON_LABELS[value as ContentReportReason] ?? value
}

function statusLabel(value: string) {
  if (value === 'pending') return '待处理'
  if (value === 'upheld') return '已支持'
  if (value === 'rejected') return '已驳回'
  return value
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-CN')
}

function targetLink(report: ContentReport): string {
  switch (report.target_type) {
    case 'debate_topic':
      return `/debate/${report.target_id}`
    case 'video':
      return `/videos/watch/${report.target_id}`
    case 'podcast_episode':
      return `/podcasts/episode/${report.target_id}`
    case 'music_album':
      return `/music/album/${report.target_id}`
    case 'music_song':
      return `/music/song/${report.target_id}`
    case 'music_playlist':
      return `/music/playlist/${report.target_id}`
    default:
      return ''
  }
}

async function loadReports() {
  const sequence = ++requestSequence
  loading.value = true
  error.value = ''
  feedback.value = ''
  try {
    const res = await listAdminContentReports(
      {
        status: status.value,
        target_type: targetType.value,
        page: page.value,
        page_size: 20,
      },
      authStore.token ?? undefined,
    )
    if (sequence !== requestSequence) return
    reports.value = Array.isArray(res.data) ? res.data : []
    hasMore.value = Boolean(res.meta?.has_more)
  } catch (err) {
    if (sequence !== requestSequence) return
    error.value = err instanceof Error && err.message ? err.message : '加载内容举报失败，请重试'
  } finally {
    if (sequence === requestSequence) loading.value = false
  }
}

function setStatus(next: FilterStatus) {
  status.value = next
  page.value = 1
  void loadReports()
}

function onTypeChange() {
  page.value = 1
  void loadReports()
}

function changePage(delta: number) {
  const nextPage = page.value + delta
  if (nextPage < 1) return
  page.value = nextPage
  void loadReports()
}

async function resolve(reportId: string, decision: ContentReportDecision) {
  if (pendingId.value) return
  pendingId.value = reportId
  error.value = ''
  feedback.value = ''
  try {
    const updated = await resolveAdminContentReport(
      reportId,
      {
        decision,
        resolution_note: resolutionNotes[reportId]?.trim() || undefined,
      },
      authStore.token ?? undefined,
    )
    reports.value = reports.value.map((item) => (item.id === reportId ? updated : item))
    feedback.value = decision === 'upheld' ? '已支持该举报' : '已驳回该举报'
  } catch (err) {
    error.value = err instanceof Error && err.message ? err.message : '处理举报失败，请重试'
  } finally {
    pendingId.value = ''
  }
}

onMounted(() => {
  void loadReports()
})
</script>

<style scoped>
.content-reports { display: grid; gap: 1rem; min-width: 0; }
.content-reports__toolbar, .content-reports__item header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.content-reports__toolbar h2, .content-reports__toolbar p, .content-reports__reason, .content-reports__asset { margin: 0; }
.content-reports__toolbar h2 { font-size: 1.1rem; }
.content-reports__toolbar p, .content-reports__asset, .content-reports__meta time { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.content-reports__controls { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.content-reports__filters { display: inline-flex; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); overflow: hidden; }
.content-reports__filter { padding: 0.35rem 0.75rem; border: 0; background: transparent; color: var(--a-color-text-secondary); font-size: var(--a-text-sm); cursor: pointer; }
.content-reports__filter.is-active { background: var(--a-color-surface-muted); color: var(--a-color-text); font-weight: 600; }
.content-reports__list { display: grid; border-top: 1px solid var(--a-color-border-soft); }
.content-reports__item { display: grid; gap: 0.65rem; padding: 1rem 0; border-bottom: 1px solid var(--a-color-border-soft); }
.content-reports__meta, .content-reports__actions, .content-reports__pagination { display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
.content-reports__badge, .content-reports__status { padding: 0.15rem 0.5rem; border-radius: var(--a-radius-control); background: var(--a-color-surface-muted); color: var(--a-color-text-secondary); font-size: var(--a-text-xs); }
.content-reports__status.is-upheld { color: var(--a-color-success, #15803d); }
.content-reports__link { color: var(--a-color-accent); font-size: var(--a-text-sm); text-decoration: none; }
.content-reports__link:hover { text-decoration: underline; }
.content-reports__reason { overflow-wrap: anywhere; line-height: 1.6; }
.content-reports__error { margin: 0; color: var(--a-color-danger); }
.content-reports__feedback { margin: 0; color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.content-reports__state { padding: 2rem 0; color: var(--a-color-text-secondary); text-align: center; }
</style>
