<template>
  <section class="blog-reports" aria-labelledby="blog-reports-title">
    <div class="blog-reports__toolbar">
      <div>
        <h2 id="blog-reports-title">博客举报</h2>
        <p>{{ statusCountText }}</p>
      </div>
      <div class="blog-reports__controls">
        <div class="blog-reports__filters" role="group" aria-label="举报状态筛选">
          <button
            v-for="option in statusOptions"
            :key="option.value"
            type="button"
            class="blog-reports__filter"
            :class="{ 'is-active': filter === option.value }"
            :data-test="`blog-report-filter-${option.value}`"
            @click="filter = option.value"
          >
            {{ option.label }}
          </button>
        </div>
        <PButton variant="secondary" size="sm" :loading="loading" @click="loadReports()">刷新</PButton>
      </div>
    </div>

    <p v-if="error" class="blog-reports__error" role="alert">{{ error }}</p>
    <p v-if="feedback" class="blog-reports__feedback" role="status">{{ feedback }}</p>
    <div v-if="loading && !reports.length" class="blog-reports__state">加载中...</div>
    <div v-else-if="!filteredReports.length" class="blog-reports__state">{{ emptyText }}</div>
    <div v-else class="blog-reports__list" :aria-busy="loading">
      <article
        v-for="report in filteredReports"
        :key="report.id"
        class="blog-reports__item"
        :data-test="`blog-report-item-${report.id}`"
      >
        <header>
          <div class="blog-reports__meta">
            <strong>{{ reasonLabel(report.reason) }}</strong>
            <span class="blog-reports__status" :class="`is-${report.status}`">{{ statusLabel(report.status) }}</span>
            <time :datetime="report.created_at">{{ formatTime(report.created_at) }}</time>
          </div>
          <RouterLink :to="`/posts/post/${report.content_id}`">查看文章</RouterLink>
        </header>
        <p class="blog-reports__reason">{{ report.note || '未填写补充说明' }}</p>
        <p class="blog-reports__asset">文章 {{ report.content_id }}</p>
        <div class="blog-reports__actions">
          <PButton
            size="sm"
            :data-test="`blog-report-restore-${report.id}`"
            :loading="pendingId === report.id"
            :disabled="Boolean(pendingId) || report.status === 'upheld'"
            @click="moderate(report.id, 'restore')"
          >
            恢复公开
          </PButton>
          <PButton
            variant="danger"
            size="sm"
            :data-test="`blog-report-archive-${report.id}`"
            :loading="pendingId === report.id"
            :disabled="Boolean(pendingId)"
            @click="moderate(report.id, 'archive')"
          >
            归档隐藏
          </PButton>
          <PButton
            variant="secondary"
            size="sm"
            :data-test="`blog-report-reject-${report.id}`"
            :loading="pendingId === report.id"
            :disabled="Boolean(pendingId) || report.status === 'rejected'"
            @click="moderate(report.id, 'reject')"
          >
            驳回举报
          </PButton>
        </div>
      </article>
    </div>
    <PButton v-if="hasMore" variant="secondary" size="sm" data-test="blog-report-load-more" :loading="loading" @click="loadReports(true)">
      加载更多
    </PButton>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'

export interface BlogPostReportItem {
  id: string
  content_id: string
  reporter_id: string
  reason: string
  note?: string
  status: string
  reviewer_id?: string | null
  reviewed_at?: string | null
  created_at: string
}

type StatusFilter = 'pending' | 'reviewed' | 'all'

const api = useApi()
const authStore = useAuthStore()

const reports = ref<BlogPostReportItem[]>([])
const filter = ref<StatusFilter>('pending')
const loading = ref(false)
const error = ref('')
const feedback = ref('')
const pendingId = ref('')
const page = ref(1)
const hasMore = ref(false)
const PAGE_SIZE = 100
let requestSequence = 0

const statusOptions: Array<{ value: StatusFilter; label: string }> = [
  { value: 'pending', label: '待处理' },
  { value: 'reviewed', label: '已处理' },
  { value: 'all', label: '全部' },
]

const reasonNames: Record<string, string> = {
  spam: '垃圾信息',
  harassment: '骚扰或攻击',
  copyright: '版权或权利问题',
  misinformation: '内容不实',
  other: '其他',
}

const statusNames: Record<string, string> = {
  pending: '待处理',
  upheld: '已恢复公开',
  rejected: '已驳回举报',
}

const filteredReports = computed(() => {
  if (filter.value === 'all') return reports.value
  if (filter.value === 'pending') return reports.value.filter((item) => item.status === 'pending')
  return reports.value.filter((item) => item.status !== 'pending')
})

const pendingCount = computed(() => reports.value.filter((item) => item.status === 'pending').length)

const statusCountText = computed(() => {
  if (filter.value === 'pending') return `待处理 ${pendingCount.value} 条 · 共 ${reports.value.length} 条`
  if (filter.value === 'reviewed') return `已处理 ${filteredReports.value.length} 条 · 共 ${reports.value.length} 条`
  return `共 ${reports.value.length} 条 · 待处理 ${pendingCount.value} 条`
})

const emptyText = computed(() => {
  if (filter.value === 'pending') return '暂无待处理的博客举报'
  if (filter.value === 'reviewed') return '暂无已处理的博客举报'
  return '暂无博客举报记录'
})

function headers(json = false): HeadersInit {
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {}),
  }
}

function reasonLabel(reason: string) {
  return reasonNames[reason] ?? reason
}

function statusLabel(status: string) {
  return statusNames[status] ?? status
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('zh-CN')
}

async function loadReports(append = false) {
  const sequence = ++requestSequence
  const nextPage = append ? page.value + 1 : 1
  loading.value = true
  error.value = ''
  feedback.value = ''
  try {
    const res = await apiRequestResult<{ data?: BlogPostReportItem[] } | BlogPostReportItem[]>(
      nextPage > 1 ? `${api.blog.adminPostReports}?page=${nextPage}` : api.blog.adminPostReports,
      { headers: headers() },
    )
    if (sequence !== requestSequence) return
    if (!res.ok) {
      error.value = res.error?.message || '加载博客举报失败，请重试'
      return
    }
    const payload = res.data
    const items = Array.isArray(payload) ? payload : payload?.data
    const list = Array.isArray(items) ? items : []
    reports.value = append ? [...reports.value, ...list] : list
    page.value = nextPage
    hasMore.value = list.length >= PAGE_SIZE
  } catch {
    if (sequence === requestSequence) error.value = '加载博客举报失败，请重试'
  } finally {
    if (sequence === requestSequence) loading.value = false
  }
}

async function moderate(reportId: string, action: 'restore' | 'archive' | 'reject') {
  if (pendingId.value) return
  pendingId.value = reportId
  error.value = ''
  feedback.value = ''
  try {
    const res = await apiRequestResult(api.blog.adminPostReportModeration(reportId), {
      method: 'PUT',
      headers: headers(true),
      body: JSON.stringify({ action }),
    })
    if (!res.ok) {
      error.value = res.error?.message || '处理举报失败，请重试'
      return
    }
    const nextStatus = action === 'restore' ? 'upheld' : 'rejected'
    const reviewedAt = new Date().toISOString()
    reports.value = reports.value.map((item) =>
      item.id === reportId
        ? { ...item, status: nextStatus, reviewed_at: reviewedAt }
        : item,
    )
    feedback.value = action === 'restore'
      ? '已恢复文章公开'
      : action === 'archive'
        ? '已归档隐藏该文章'
        : '已驳回该举报'
  } catch {
    error.value = '处理举报失败，请重试'
  } finally {
    pendingId.value = ''
  }
}

onMounted(() => {
  void loadReports()
})
</script>

<style scoped>
.blog-reports { display: grid; gap: 1rem; min-width: 0; }
.blog-reports__toolbar, .blog-reports__item header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.blog-reports__toolbar h2, .blog-reports__toolbar p, .blog-reports__reason, .blog-reports__asset { margin: 0; }
.blog-reports__toolbar h2 { font-size: 1.1rem; }
.blog-reports__toolbar p, .blog-reports__asset, .blog-reports__meta time { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.blog-reports__controls { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.blog-reports__filters { display: inline-flex; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); overflow: hidden; }
.blog-reports__filter { padding: 0.35rem 0.75rem; border: 0; background: transparent; color: var(--a-color-text-secondary); font-size: var(--a-text-sm); cursor: pointer; }
.blog-reports__filter.is-active { background: var(--a-color-surface-muted); color: var(--a-color-text); font-weight: 600; }
.blog-reports__list { display: grid; border-top: 1px solid var(--a-color-border-soft); }
.blog-reports__item { display: grid; gap: 0.65rem; padding: 1rem 0; border-bottom: 1px solid var(--a-color-border-soft); }
.blog-reports__meta, .blog-reports__actions { display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
.blog-reports__status { padding: 0.15rem 0.5rem; border-radius: var(--a-radius-control); background: var(--a-color-surface-muted); color: var(--a-color-text-secondary); font-size: var(--a-text-xs); }
.blog-reports__status.is-upheld { color: var(--a-color-success, #15803d); }
.blog-reports__status.is-rejected { color: var(--a-color-text-secondary); }
.blog-reports__reason { overflow-wrap: anywhere; line-height: 1.6; }
.blog-reports__error { margin: 0; color: var(--a-color-danger); }
.blog-reports__feedback { margin: 0; color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.blog-reports__state { padding: 2rem 0; color: var(--a-color-text-secondary); text-align: center; }
</style>
