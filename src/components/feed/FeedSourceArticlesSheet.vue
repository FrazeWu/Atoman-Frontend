<template>
  <PSheet
    :show="show"
    :title="sourceTitle ? `订阅源-${sourceTitle}` : '订阅源'"
    mode="full"
    :layer-index="layerIndex"
    :stack-size="stackSize"
    :is-shifted="isShifted"
    :is-top-layer="isTopLayer"
    close-type="header"
    reading-mode
    @close="$emit('close')"
    @activate="$emit('activate')"
  >
    <template #header>
      <div
        class="source-sheet-header"
        :style="{ '--feed-source-color': sourceColor }"
      >
        <div class="source-sheet-heading">
          <div
            class="source-sheet-avatar"
            data-test="feed-source-avatar"
            :style="{ '--feed-source-color': sourceColor }"
          >
            <img
              v-if="sourceAvatarImageURL"
              :src="sourceAvatarImageURL"
              :alt="sourceTitle"
              class="source-sheet-avatar-image"
              @error="advanceSourceAvatarImage"
            >
            <template v-else>{{ sourceAvatarLabel }}</template>
          </div>

          <div class="source-sheet-copy">
            <h2 data-test="feed-source-title">{{ sourceTitle }}</h2>
            <div class="source-sheet-meta">
              <span class="source-sheet-type">{{ sourceTypeLabel }}</span>
              <span v-if="sourceUrl" class="source-sheet-url" data-test="feed-source-url">{{ sourceUrl }}</span>
              <span v-if="sourceHealthLabel">{{ sourceHealthLabel }}</span>
              <span v-if="sourceItemCountLabel">{{ sourceItemCountLabel }}</span>
              <span v-if="sourceCadenceLabel">{{ sourceCadenceLabel }}</span>
              <span v-if="sourceCheckedAtLabel">{{ sourceCheckedAtLabel }}</span>
            </div>
          </div>

          <PButton
            v-if="source && showSubscribe"
            :label="source.subscribed ? '已订阅' : source.subscriptionStateKnown === false ? '确认订阅状态' : '订阅'"
            :variant="source.subscribed ? 'secondary' : 'primary'"
            :disabled="source.subscribed || subscribeBusy"
            :loading="subscribeBusy"
            loading-text="处理中..."
            data-test="feed-source-subscribe"
            @click="$emit('subscribe')"
          />
        </div>
      </div>
    </template>

    <div class="source-sheet-body">
      <div class="source-sheet-search">
        <input
          v-model="searchQuery"
          data-test="source-search-input"
          class="source-search-input"
          type="search"
          placeholder="搜索此来源内的文章"
          aria-label="搜索此来源内的文章"
        />
        <select
          v-model="sortMode"
          data-test="source-sort-select"
          class="source-sort-select"
          aria-label="来源文章排序"
        >
          <option value="newest">最新</option>
          <option value="oldest">最旧</option>
          <option value="title">标题</option>
        </select>
      </div>

      <div v-if="loading" class="source-sheet-loading">
        <div v-for="i in 4" :key="i" class="a-skeleton source-sheet-skeleton" />
      </div>

      <PEmpty
        v-else-if="!visibleItems.length"
        title="暂无文章"
        description="这个来源暂时没有可显示的内容"
      />

      <div v-else class="source-article-list">
        <template v-for="item in visibleItems" :key="itemKey(item)">
          <BlogItemCard
            v-if="item.type === 'post' && item.post"
            data-test="source-article-card"
            :item="item.post"
            type="post"
            :source-title="sourceTitle"
            :is-read="item.is_read"
            :show-actions="false"
            @click="emit('open-article', item)"
          />
          <BlogItemCard
            v-else-if="(item.type === 'feed_item' || item.type === 'project_update') && item.feed_item"
            data-test="source-article-card"
            :item="item.feed_item"
            type="feed_item"
            :source-title="sourceTitle"
            :is-read="item.is_read"
            :show-actions="false"
            @click="emit('open-article', item)"
          />
        </template>
      </div>

      <div v-if="hasMore" class="source-sheet-footer">
        <PButton
          variant="secondary"
          label="加载更多"
          :loading="loadingMore"
          loading-text="加载中..."
          data-test="source-load-more"
          @click="emit('load-more')"
        />
      </div>
    </div>
  </PSheet>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { FeedArticleSource, TimelineItem } from '@/types'
import BlogItemCard from '@/components/shared/BlogItemCard.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PButton from '@/components/ui/PButton.vue'
import PSheet from '@/components/ui/PSheet.vue'
import {
  buildSourceAvatarLabel,
  buildSourceColor,
  buildSourceFaviconURL,
  isMediaUrlFailed,
  markMediaUrlFailed,
} from '@/utils/feedSourcePresentation'
import { resolveMediaURL } from '@/utils/mediaUrl'

const props = withDefaults(defineProps<{
  show: boolean
  source: FeedArticleSource | null
  items: TimelineItem[]
  loading?: boolean
  loadingMore?: boolean
  hasMore?: boolean
  total?: number | null
  serverMode?: boolean
  subscribeBusy?: boolean
  showSubscribe?: boolean
  layerIndex?: number
  stackSize?: number
  isShifted?: boolean
  isTopLayer?: boolean
}>(), {
  loading: false,
  loadingMore: false,
  hasMore: false,
  total: null,
  serverMode: false,
  subscribeBusy: false,
  showSubscribe: true,
  layerIndex: 0,
  stackSize: 1,
  isShifted: false,
  isTopLayer: true,
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'activate'): void
  (e: 'subscribe'): void
  (e: 'open-article', item: TimelineItem): void
  (e: 'load-more'): void
  (e: 'search-change', query: string): void
  (e: 'sort-change', mode: 'newest' | 'oldest' | 'title'): void
}>()

const sourceTypeLabel = computed(() => {
  if (props.source?.platform === 'youtube') return 'YouTube 视频'
  if (props.source?.platform === 'bilibili') return 'Bilibili 视频'
  if (props.source?.platform === 'github' || props.source?.contentType === 'project_update') return 'GitHub 项目更新'
  if (props.source?.type === 'internal_channel') return '频道'
  if (props.source?.type === 'external_rss') return 'RSS 源'
  return '来源'
})

const sourceTitle = computed(() => props.source?.title?.trim() || '来源')

const sourceUrl = computed(() => props.source?.rssUrl || '')

const sourceAvatarLabel = computed(() => buildSourceAvatarLabel(sourceTitle.value))

const sourceAvatarImageCandidates = computed(() => {
  const candidates = [
    props.source?.imageUrl,
    buildSourceFaviconURL(props.source?.rssUrl),
  ].map((value) => value?.trim() || '')
  return [...new Set(candidates.filter((value) => Boolean(value) && !isMediaUrlFailed(value)))]
})
const sourceAvatarImageIndex = ref(0)
const sourceAvatarImageURL = computed(() => {
  const value = sourceAvatarImageCandidates.value[sourceAvatarImageIndex.value] || ''
  return value ? resolveMediaURL(value) : ''
})

function advanceSourceAvatarImage() {
  const failed = sourceAvatarImageCandidates.value[sourceAvatarImageIndex.value]
  if (failed) markMediaUrlFailed(failed)
  if (sourceAvatarImageURL.value) markMediaUrlFailed(sourceAvatarImageURL.value)
  sourceAvatarImageIndex.value += 1
}

watch(sourceAvatarImageCandidates, () => {
  sourceAvatarImageIndex.value = 0
})

const sourceColor = computed(() => buildSourceColor(props.source?.rssUrl || sourceTitle.value))
const searchQuery = ref('')
const sortMode = ref<'newest' | 'oldest' | 'title'>('newest')

watch(() => props.source?.id, () => {
  searchQuery.value = ''
  sortMode.value = 'newest'
})

watch(searchQuery, (value) => {
  if (props.serverMode) emit('search-change', value)
})

watch(sortMode, (value) => {
  if (props.serverMode) emit('sort-change', value)
})

const sourceHealthLabel = computed(() => {
  const status = props.source?.healthStatus
  if (status === 'healthy') return '状态正常'
  if (status === 'warning') return '状态警告'
  if (status === 'error') return '状态异常'
  return ''
})

const sourceCheckedAtLabel = computed(() => {
  const value = props.source?.lastCheckedAt
  if (!value) return ''
  return formatDateTime(value)
})

const sourceItemCountLabel = computed(() => {
  const count = typeof props.total === 'number' ? props.total : props.source?.itemCount
  if (typeof count !== 'number') return ''
  return `共 ${count} 篇`
})

const sourceCadenceLabel = computed(() => {
  const timestamps = props.items
    .map((item) => new Date(item.published_at || '').getTime())
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => b - a)

  if (timestamps.length < 2) return ''

  const intervals: number[] = []
  for (let i = 1; i < timestamps.length; i += 1) {
    const diff = timestamps[i - 1] - timestamps[i]
    if (diff > 0) intervals.push(diff)
  }

  if (!intervals.length) return ''

  const averageMs = intervals.reduce((sum, value) => sum + value, 0) / intervals.length
  const averageDays = averageMs / (1000 * 60 * 60 * 24)

  if (averageDays < 1.5) return '约每天更新一次'
  if (averageDays < 7) return `约每 ${Math.round(averageDays)} 天更新一次`
  const averageWeeks = Math.max(1, Math.round(averageDays / 7))
  return averageWeeks === 1 ? '约每周更新一次' : `约每 ${averageWeeks} 周更新一次`
})

const visibleItems = computed(() => {
  if (props.serverMode) return props.items
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const filteredItems = !query ? props.items : props.items.filter((item) => {
    const haystack = `${itemTitle(item)} ${itemSummary(item)}`.toLocaleLowerCase()
    return haystack.includes(query)
  })

  return [...filteredItems].sort((left, right) => compareItems(left, right, sortMode.value))
})

function itemKey(item: TimelineItem): string {
  if (item.type === 'post' && item.post) return `post-${item.post.id}`
  if ((item.type === 'feed_item' || item.type === 'project_update') && item.feed_item) return `feed-${item.feed_item.id}`
  return `${item.type}-${item.published_at}`
}

function itemTitle(item: TimelineItem): string {
  if (item.type === 'post' && item.post) return item.post.title
  if ((item.type === 'feed_item' || item.type === 'project_update') && item.feed_item) return item.feed_item.title
  return '未命名文章'
}

function itemSummary(item: TimelineItem): string {
  if (item.type === 'post' && item.post) return item.post.summary || stripText(item.post.content)
  if ((item.type === 'feed_item' || item.type === 'project_update') && item.feed_item) return stripText(item.feed_item.summary || '')
  return ''
}

function stripText(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

function formatDateTime(date?: string): string {
  if (!date) return ''
  const value = new Date(date)
  if (Number.isNaN(value.getTime())) return date
  const pad = (unit: number) => String(unit).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}`
}

function compareItems(left: TimelineItem, right: TimelineItem, mode: 'newest' | 'oldest' | 'title') {
  if (mode === 'title') {
    return itemTitle(left).localeCompare(itemTitle(right), 'zh-CN')
  }

  const leftTime = new Date(left.published_at || '').getTime()
  const rightTime = new Date(right.published_at || '').getTime()
  const safeLeft = Number.isNaN(leftTime) ? 0 : leftTime
  const safeRight = Number.isNaN(rightTime) ? 0 : rightTime

  if (mode === 'oldest') return safeLeft - safeRight
  return safeRight - safeLeft
}
</script>

<style scoped>
.source-sheet-header {
  display: grid;
  width: 100%;
  gap: 0.5rem;
  padding: 0.35rem 0 0.25rem;
}

.source-sheet-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-width: 0;
}

.source-sheet-copy {
  min-width: 0;
  flex: 1;
}

.source-sheet-avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 3.35rem;
  height: 3.35rem;
  border-radius: 4px;
  background: color-mix(in srgb, var(--feed-source-color) 18%, white);
  color: color-mix(in srgb, var(--feed-source-color) 74%, black);
  font-size: 1.2rem;
  font-weight: 500;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--feed-source-color) 24%, white);
  box-shadow: none;
}

.source-sheet-avatar-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.source-sheet-type {
  color: color-mix(in srgb, var(--feed-source-color) 72%, var(--a-color-fg));
  font-weight: 600;
}

.source-sheet-url {
  max-width: min(100%, 28rem);
  overflow: hidden;
  color: var(--a-color-muted);
  font-size: inherit;
  font-weight: inherit;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-sheet-copy h2 {
  margin: 0;
  color: var(--a-color-fg);
  font-size: 1.25rem;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.source-sheet-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 0.45rem;
  color: var(--a-color-muted);
  font-size: 0.78rem;
  font-weight: 500;
}

.source-sheet-body {
  display: grid;
  gap: 1rem;
  padding: 1.5rem 2.5rem 4rem;
}

.source-sheet-search {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.source-search-input {
  flex: 1;
  border: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  padding: 0.8rem 0.95rem;
  font-size: 0.9rem;
}

.source-sort-select {
  min-width: 8rem;
  border: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  padding: 0.8rem 0.95rem;
  font-size: 0.85rem;
}

.source-sheet-loading,
.source-article-list {
  display: grid;
  gap: 0;
}

.source-sheet-skeleton {
  height: 5.5rem;
}

.source-sheet-footer {
  display: flex;
  justify-content: center;
  padding-top: 1rem;
}

@media (max-width: 720px) {
  .source-sheet-header {
    gap: 0.85rem;
  }

  .source-sheet-heading {
    align-items: flex-start;
    justify-content: flex-start;
    flex-direction: column;
  }

  .source-sheet-avatar {
    width: 3rem;
    height: 3rem;
  }

  .source-sheet-body {
    padding: 1.25rem 1.25rem 3rem;
  }
}
</style>
