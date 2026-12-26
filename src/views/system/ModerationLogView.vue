<template>
  <main class="a-page-md moderation-log-page">
    <header>
      <h1>处置记录</h1>
      <RouterLink to="/guidelines">社区规范</RouterLink>
    </header>

    <p v-if="error" class="moderation-log-page__state" role="alert">{{ error }}</p>
    <ul v-if="items.length" class="moderation-log-page__list">
      <li v-for="(item, index) in items" :key="index" data-test="moderation-log-item">
        <span class="moderation-log-page__action">{{ ACTION_LABELS[item.action] ?? item.action }}</span>
        <span>{{ MODERATION_KIND_LABELS[item.target_type] ?? '内容' }}</span>
        <RouterLink v-if="item.guideline_slug" :to="`/guidelines/${item.guideline_slug}`">{{ item.guideline_slug }}</RouterLink>
        <time class="moderation-log-page__time" :datetime="item.created_at">{{ formatTime(item.created_at) }}</time>
      </li>
    </ul>
    <p v-else-if="!loading && !error" class="moderation-log-page__state">暂无记录</p>
    <PButton v-if="nextCursor" variant="secondary" :loading="loading" data-test="moderation-log-more" @click="load(nextCursor)">加载更多</PButton>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import { useApi } from '@/composables/useApi'
import { MODERATION_KIND_LABELS } from '@/utils/moderationQueue'

interface LogItem {
  target_type: string
  guideline_slug: string
  action: string
  created_at: string
}

const ACTION_LABELS: Record<string, string> = { uphold: '举报成立', hide: '已隐藏', remove: '已删除', restored: '已恢复' }

const api = useApi()
const items = ref<LogItem[]>([])
const nextCursor = ref('')
const loading = ref(false)
const error = ref('')
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN')

async function load(cursor = '') {
  loading.value = true
  error.value = ''
  try {
    const res = await apiRequestResult<{ data?: { items?: LogItem[]; next_cursor?: string } }>(api.guidelines.log(cursor))
    if (!res.ok) {
      error.value = '加载失败，请重试'
      return
    }
    items.value = cursor ? [...items.value, ...(res.data?.data?.items ?? [])] : (res.data?.data?.items ?? [])
    nextCursor.value = res.data?.data?.next_cursor ?? ''
  } catch {
    error.value = '加载失败，请重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.moderation-log-page { display: grid; gap: 1.25rem; padding-top: var(--a-page-start-space); }
.moderation-log-page header { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
.moderation-log-page h1 { margin: 0; }
.moderation-log-page__list { display: grid; margin: 0; padding: 0; list-style: none; }
.moderation-log-page__list li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.75rem; padding: 0.75rem 0; border-bottom: 1px solid var(--a-color-border-soft); }
.moderation-log-page__action { font-weight: 600; }
.moderation-log-page__time, .moderation-log-page__state { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.moderation-log-page__time { margin-left: auto; }
</style>
