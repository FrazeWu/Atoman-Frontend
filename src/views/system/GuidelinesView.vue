<template>
  <main class="a-page-md guidelines-page">
    <header>
      <h1>社区规范</h1>
      <RouterLink class="guidelines-page__log" to="/moderation-log">处置记录</RouterLink>
    </header>

    <p v-if="error" class="guidelines-page__state" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="guidelines-page__state">正在加载...</p>

    <template v-else-if="slug">
      <RouterLink class="guidelines-page__back" to="/guidelines">全部规范</RouterLink>
      <article v-if="detail" data-test="guideline-detail">
        <h2>{{ detail.title }}</h2>
        <p class="guidelines-page__meta">第 {{ detail.version }} 版 · {{ formatDate(detail.effective_at) }} 生效</p>
        <div class="guidelines-page__body" v-html="bodyHtml" />
        <nav v-if="detail.versions.length > 1" class="guidelines-page__versions" aria-label="历史版本">
          <RouterLink
            v-for="v in detail.versions"
            :key="v.version"
            :to="{ path: `/guidelines/${detail.slug}`, query: { version: String(v.version) } }"
          >第 {{ v.version }} 版</RouterLink>
        </nav>
      </article>
    </template>

    <ul v-else-if="items.length" class="guidelines-page__list">
      <li v-for="item in items" :key="item.slug">
        <RouterLink :to="`/guidelines/${item.slug}`" :data-test="`guideline-${item.slug}`">{{ item.title }}</RouterLink>
        <span class="guidelines-page__meta">{{ formatDate(item.effective_at) }}</span>
      </li>
    </ul>
    <p v-else class="guidelines-page__state">暂无内容</p>
  </main>
</template>

<script setup lang="ts">
import DOMPurify from 'dompurify'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { apiRequestResult } from '@/api/client'
import { useApi } from '@/composables/useApi'
import { useMarkdownRenderer } from '@/composables/useMarkdownRenderer'

interface Guideline {
  slug: string
  title: string
  body_md: string
  version: number
  effective_at: string
}
interface GuidelineDetail extends Guideline {
  versions: { version: number; effective_at: string }[]
}

const api = useApi()
const route = useRoute()
const { renderMarkdown } = useMarkdownRenderer()
const items = ref<Guideline[]>([])
const detail = ref<GuidelineDetail | null>(null)
const loading = ref(false)
const error = ref('')

const slug = computed(() => (typeof route.params.slug === 'string' ? route.params.slug : ''))
const version = computed(() => {
  const n = Number(route.query.version)
  return Number.isInteger(n) && n > 0 ? n : 0
})
const bodyHtml = computed(() => DOMPurify.sanitize(renderMarkdown(detail.value?.body_md ?? '')))
const formatDate = (value: string) => new Date(value).toLocaleDateString('zh-CN')

async function load() {
  loading.value = true
  error.value = ''
  detail.value = null
  try {
    if (slug.value) {
      const res = await apiRequestResult<{ data?: GuidelineDetail }>(api.guidelines.detail(slug.value, version.value))
      if (!res.ok || !res.data?.data) {
        error.value = '内容不存在'
        return
      }
      detail.value = res.data.data
    } else {
      const res = await apiRequestResult<{ data?: { items?: Guideline[] } }>(api.guidelines.list)
      if (!res.ok) {
        error.value = '加载失败，请重试'
        return
      }
      items.value = res.data?.data?.items ?? []
    }
  } catch {
    error.value = '加载失败，请重试'
  } finally {
    loading.value = false
  }
}

watch(() => [slug.value, version.value], () => { void load() }, { immediate: true })
</script>

<style scoped>
.guidelines-page { display: grid; gap: 1.25rem; padding-top: var(--a-page-start-space); }
.guidelines-page header { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
.guidelines-page h1, .guidelines-page h2 { margin: 0; }
.guidelines-page__list { display: grid; margin: 0; padding: 0; list-style: none; }
.guidelines-page__list li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.75rem 0; border-bottom: 1px solid var(--a-color-border-soft); }
.guidelines-page__meta, .guidelines-page__state { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.guidelines-page__versions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1rem; }
.guidelines-page__body { overflow-wrap: anywhere; }
</style>
