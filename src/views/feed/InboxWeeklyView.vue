<template>
  <div class="a-page-xl weekly-page">
    <div class="a-section-header">
      <div>
        <h1 class="a-title">每周汇总</h1>
        <p v-if="summary" class="a-muted" data-test="weekly-range">{{ rangeLabel }}</p>
      </div>
      <PButton variant="ghost" size="sm" label="返回通知" @click="router.push('/inbox')" />
    </div>

    <div v-if="summary" class="weekly-switcher" role="group" aria-label="切换周">
      <PButton variant="secondary" size="sm" label="上一周" data-test="weekly-prev" :disabled="!summary.prev_week || loading" @click="go(summary.prev_week)" />
      <PButton variant="secondary" size="sm" label="下一周" data-test="weekly-next" :disabled="!summary.next_week || loading" @click="go(summary.next_week)" />
    </div>

    <p v-if="error" class="a-muted" data-test="weekly-error">{{ error }}</p>
    <PEmpty v-else-if="summary?.empty" title="本周没有新进展" align="center" data-test="weekly-empty" />

    <template v-else-if="summary">
      <section v-if="summary.topics.length" class="weekly-section" data-test="weekly-topics">
        <h2 class="weekly-heading">关注的话题</h2>
        <RouterLink v-for="item in summary.topics" :key="item.topic_id" class="weekly-row" :to="modulePathUrl('forum', `/topic/${item.topic_id}`)">
          <span class="weekly-row-title">{{ item.title }}</span>
          <span class="a-muted">{{ item.new_replies }} 条新回复</span>
        </RouterLink>
      </section>

      <section v-if="summary.debates.length" class="weekly-section" data-test="weekly-debates">
        <h2 class="weekly-heading">关注的辩题</h2>
        <RouterLink v-for="item in summary.debates" :key="item.debate_id" class="weekly-row" :to="modulePathUrl('debate', `/${item.debate_id}`)">
          <span class="weekly-row-title">{{ item.title }}</span>
          <span class="a-muted">{{ debateSummary(item) }}</span>
        </RouterLink>
      </section>

      <section v-if="summary.mentions.count" class="weekly-section" data-test="weekly-mentions">
        <h2 class="weekly-heading">提到我 · {{ summary.mentions.count }}</h2>
        <RouterLink class="weekly-row" to="/inbox">
          <span class="weekly-row-title">在通知中查看全部提及</span>
        </RouterLink>
      </section>

      <section v-if="summary.citations.count" class="weekly-section" data-test="weekly-citations">
        <h2 class="weekly-heading">被引用 · {{ summary.citations.count }}</h2>
        <RouterLink v-for="item in summary.citations.items" :key="`${item.target_type}:${item.target_id}`" class="weekly-row" :to="citedPath(item)">
          <span class="weekly-row-title">{{ item.title || '内容' }}</span>
          <span class="a-muted">被 {{ item.count }} 处引用</span>
        </RouterLink>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import { apiRequestResult } from '@/api/client'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { modulePathUrl } from '@/router/siteUrls'
import type { WeeklyCitedContent, WeeklyDebateActivity, WeeklySummary } from '@/types/profile'

const router = useRouter()
const api = useApi()
const authStore = useAuthStore()
const summary = ref<WeeklySummary | null>(null)
const loading = ref(false)
const error = ref('')
let requestSeq = 0

const formatDay = (value: string) => {
  const d = new Date(value)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}
const rangeLabel = computed(() => {
  if (!summary.value) return ''
  // End is exclusive (next Monday 00:00), so show the previous day.
  const last = new Date(new Date(summary.value.end).getTime() - 1)
  return `${formatDay(summary.value.start)} - ${formatDay(last.toISOString())}`
})

function debateSummary(item: WeeklyDebateActivity) {
  const parts: string[] = []
  if (item.new_entries) parts.push(`${item.new_entries} 条新论点`)
  if (item.new_challenges) parts.push(`${item.new_challenges} 条质询`)
  if (item.conclusion_changed) parts.push(item.conclusion === 'no' ? '结论变为反对' : '结论变为支持')
  return parts.join('，')
}

function citedPath(item: WeeklyCitedContent) {
  const id = encodeURIComponent(item.target_id)
  switch (item.target_type) {
    case 'thread': return modulePathUrl('forum', `/topic/${id}`)
    case 'debate': return modulePathUrl('debate', `/${id}`)
    case 'short_note': return modulePathUrl('blog', `/notes/${id}`)
    default: return modulePathUrl('blog', `/post/${id}`)
  }
}

async function load(week?: string) {
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  const res = await apiRequestResult(api.notifications.weekly(week), {
    headers: { Authorization: `Bearer ${authStore.token}` },
  })
  if (seq !== requestSeq) return
  loading.value = false
  if (!res.ok) {
    error.value = '加载失败，请稍后重试'
    return
  }
  const data = res.data as { data?: WeeklySummary }
  summary.value = data.data ?? (res.data as unknown as WeeklySummary)
}

function go(week?: string) {
  if (week) void load(week)
}

onMounted(() => { void load() })
</script>

<style scoped>
.weekly-page { max-width: 48rem; }
.weekly-switcher { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
.weekly-section { margin-bottom: 1.5rem; }
.weekly-heading { font-size: 1rem; font-weight: 600; margin: 0 0 0.5rem; }
.weekly-row {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--a-color-border, #e5e5e5);
  color: inherit;
  text-decoration: none;
}
.weekly-row-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
