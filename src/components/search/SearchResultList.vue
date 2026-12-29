<template>
  <ul class="search-results">
    <li v-for="item in items" :key="item.key" class="search-result-item">
      <RouterLink :to="safeSearchHref(item.href)" class="search-result-link">
        <div class="result-header">
          <span class="result-title"><PHighlightText :text="item.title" :query="query" /></span>
          <span v-if="item.module && showModuleTag" class="result-module-tag">
            <span class="result-module-dot" aria-hidden="true" />
            <span>{{ getModuleLabel(item.module) }}</span>
          </span>
        </div>
        <span v-if="item.subtitle" class="result-subtitle"><PHighlightText :text="item.subtitle" :query="query" /></span>
        <span v-if="item.snippet" class="result-snippet"><PHighlightText :text="item.snippet" :query="query" /></span>
      </RouterLink>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { SearchHit } from '@/api/search'
import { safeSearchHref } from '@/utils/searchUrl'
import PHighlightText from '@/components/ui/PHighlightText.vue'

withDefaults(defineProps<{
  items: SearchHit[]
  query?: string
  showModuleTag?: boolean
}>(), {
  query: '',
  showModuleTag: true,
})

const MODULE_LABELS: Record<string, string> = {
  books: '图书',
  movies: '影视',
  music: '音乐',
  blog: '博客',
  forum: '论坛',
  debate: '辩题',
  video: '视频',
  podcast: '播客',
  timeline: '纪年',
  timelines: '时间线',
  feed: '动态',
  oracle: '甲骨文',
}

function getModuleLabel(mod: string): string {
  return MODULE_LABELS[mod] || mod
}
</script>

<style scoped>
.search-results {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--a-color-border-soft);
}

.search-result-item {
  background-color: var(--a-color-bg);
  border: none;
  border-bottom: 1px solid var(--a-color-border-soft);
  box-shadow: none !important;
  transition: background-color 0.15s ease;
}

.search-result-item:hover {
  background-color: var(--a-color-surface, #f8fafc);
}

.search-result-link {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 14px 8px;
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.search-result-link:focus-visible {
  outline: 2px solid var(--a-color-primary, #2563eb);
  outline-offset: -2px;
  border-radius: var(--a-radius-control, 4px);
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.result-title {
  font-size: 15px;
  font-weight: 500;
  line-height: 1.45;
  color: var(--a-color-fg, #0f172a);
}

.result-module-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--a-color-muted, #5a6779);
  background: transparent;
  border: none;
  padding: 0;
  flex-shrink: 0;
}

.result-module-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: var(--a-color-success, #0b8177);
  flex-shrink: 0;
}

.result-subtitle {
  font-size: 13px;
  color: var(--a-color-text-secondary, #334155);
  line-height: 1.45;
}

.result-snippet {
  font-size: 13px;
  color: var(--a-color-muted, #5a6779);
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
