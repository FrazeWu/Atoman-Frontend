<template>
  <CatalogRouteSheet
    :title="sheetTitle"
    :reading-mode="isReaderView"
    @close="close"
  >
    <div v-if="!isReaderView" class="book-route-sheet__container">
      <component :is="views[view]" :key="route.path" />
    </div>
    <component v-else :is="views[view]" :key="route.path" />
  </CatalogRouteSheet>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CatalogRouteSheet from '@/components/shared/CatalogRouteSheet.vue'
import { canBackOutOfOverlay } from '@/router/overlayHistory'

const props = defineProps<{ view: 'create' | 'work' | 'edition' | 'author' | 'reader' | 'private-reader' | 'public-reader' }>()

const views = {
  create: defineAsyncComponent(() => import('./BookCreateView.vue')),
  work: defineAsyncComponent(() => import('./BookCatalogWorkView.vue')),
  edition: defineAsyncComponent(() => import('./BookCatalogEditionView.vue')),
  author: defineAsyncComponent(() => import('./BookAuthorView.vue')),
  reader: defineAsyncComponent(() => import('./BookRevisionReaderView.vue')),
  'private-reader': defineAsyncComponent(() => import('./BookReaderView.vue')),
  'public-reader': defineAsyncComponent(() => import('@/components/books/BookPublicReaderView.vue')),
}

const isReaderView = computed(() => ['reader', 'private-reader', 'public-reader'].includes(props.view))

const sheetTitle = computed(() => {
  if (props.view === 'create') return '添加图书'
  if (props.view === 'edition') return '图书版本'
  if (props.view === 'author') return '作者主页'
  if (isReaderView.value) return '在线阅读'
  return '图书详情'
})

const route = useRoute()
const router = useRouter()
onMounted(() => {
  if (isReaderView.value) {
    document.documentElement.classList.add('is-book-reader-open')
    document.body.classList.add('is-book-reader-open')
    window.scrollTo(0, 0)
  }
})

onBeforeUnmount(() => {
  document.documentElement.classList.remove('is-book-reader-open')
  document.body.classList.remove('is-book-reader-open')
})

const BOOK_TOP_LEVEL_BLOCKED_BACK = [
  /^\/books\/(?:work|edition|author|read|public-read|import)\//,
  /^\/books\/new(?:$|\/)/,
]

const BOOK_READER_BLOCKED_BACK = [
  /^\/books\/(?:read|public-read|import)\//,
  /^\/books\/new(?:$|\/)/,
]

function safeBookReturn(raw: unknown): string | undefined {
  const candidate = Array.isArray(raw) ? raw[0] : raw
  if (typeof candidate !== 'string') return undefined
  const trimmed = candidate.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return undefined
  return /^\/books(?:$|[/?#])/.test(trimmed) ? trimmed : undefined
}

function close() {
  const fromPath = safeBookReturn(route.query.from)
  if (fromPath) {
    void router.replace(fromPath)
    return
  }
  // 作品主页、添加图书、独立作者页关闭时直接返回图书发现主页或非叠加历史上一页
  if (props.view === 'work' || props.view === 'create' || props.view === 'author') {
    if (canBackOutOfOverlay(BOOK_TOP_LEVEL_BLOCKED_BACK)) {
      router.back()
      return
    }
    const { from: _, ...restQuery } = route.query
    void router.replace({ path: '/books', query: restQuery })
    return
  }
  if (canBackOutOfOverlay(BOOK_READER_BLOCKED_BACK)) {
    router.back()
    return
  }
  if (['edition', 'reader', 'private-reader', 'public-reader'].includes(props.view) && (route.query.work || route.params.workId)) {
    void router.replace(`/books/work/${route.query.work || route.params.workId}`)
    return
  }
  const { from: _, ...restQuery } = route.query
  void router.replace({ path: '/books', query: restQuery })
}
</script>
