<script setup lang="ts">
import '@/assets/editor.css'
import { reportError } from '@/utils/logger'
import { apiRequestResult } from '@/api/client'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowDownToLine, ArrowUpToLine, Bookmark, Check, Clock, Pencil, MessageSquare, ListTree, Share2 } from 'lucide-vue-next'

import PButton from '@/components/ui/PButton.vue'
import PDropdown from '@/components/ui/PDropdown.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PDiscussionFAB from '@/components/ui/PDiscussionFAB.vue'
import PAvatar from '@/components/ui/PAvatar.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import PToast from '@/components/ui/PToast.vue'
import PDirectoryNav from '@/components/ui/PDirectoryNav.vue'
import CommentSideSheet from '@/components/comment/CommentSideSheet.vue'
import PostRatingControl from '@/components/blog/PostRatingControl.vue'
import BlogPostUpdateNotice from '@/components/blog/BlogPostUpdateNotice.vue'
import BlogRelatedPosts, { type BlogRelatedPost } from '@/components/blog/BlogRelatedPosts.vue'
import BlogMediaContent from '@/components/blog/BlogMediaContent.vue'
import PReferenceCardList from '@/components/shared/PReferenceCardList.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { useFeedStore } from '@/stores/feed'
import { useBlogSheets } from '@/composables/useBlogSheets'
import { useMarkdownRenderer } from '@/composables/useMarkdownRenderer'
import { applyResolvedReferences } from '@/composables/useReferenceRendering'
import { useBlogMediaEmbeds } from '@/composables/useBlogMediaEmbeds'
import { usePageMeta } from '@/composables/usePageMeta'
import { useInteractions } from '@/composables/useInteractions'
import { isAdminRole } from '@/utils/roles'
import { createContentConsumptionTracker, useContentLifecycle } from '@/composables/useContentLifecycle'
import type { Post } from '@/types'
import { resolveMediaImageURL, resolveMediaURL } from '@/utils/mediaUrl'
import {
  measureAndPaginateAcademicContent,
  paginateAcademicContentFallback,
  type AcademicPage,
} from '@/utils/paginateAcademicPages'

type Presentation = 'page' | 'sheet'

type PostDetailResponse = Post & {
  liked?: boolean
  is_liked?: boolean
  like_count?: number
  comment_count?: number
}

const props = withDefaults(defineProps<{
  postId: string
  presentation?: Presentation
  layerKey?: string
  layerIndex?: number
  stackSize?: number
  collectionId?: string
  post?: Post | null
}>(), {
  presentation: 'page',
  layerKey: '',
  layerIndex: 0,
  stackSize: 1,
  collectionId: undefined,
  post: null,
})

const isSheet = computed(() => props.presentation === 'sheet')
const route = useRoute()
const router = useRouter()
const api = useApi()
const authStore = useAuthStore()
const { requireLogin } = useLoginRedirect()
const feedStore = useFeedStore()
const sheets = useBlogSheets()
const { setPageMeta, restorePageMeta } = usePageMeta()
const { renderMarkdown, runtimeState: markdownRuntimeState } = useMarkdownRenderer()
const { postEmbeds, musicEmbeds, videoEmbeds, load: loadMediaEmbeds } = useBlogMediaEmbeds()
const lifecycle = useContentLifecycle()
const postId = computed(() => props.postId)
const interactions = useInteractions('blog', 'post', postId)

const post = ref<Post | null>(props.post || null)
const loading = ref(!props.post)
const errorStatus = ref<number | null>(null)
const errorMessage = ref('')
const readingMode = ref<'single' | 'double'>('single')
const bookmarked = ref(false)
const ratingLoading = ref(false)
const ratingError = ref('')
const channelSubscribed = ref(false)
const channelSubscriptionBusy = ref(false)
const relatedPosts = ref<BlogRelatedPost[]>([])
const commentsOpen = ref(false)
const commentSheetMode = ref<'full' | 'partial'>('partial')
const commentCount = ref<number | undefined>(undefined)
const postContentAnchor = ref<HTMLElement | null>(null)
const shareToastVisible = ref(false)
const shareToastMessage = ref('')
const shareToastType = ref<'success' | 'warning'>('success')
const bookmarkFolders = ref<Array<{ id: string; name: string }>>([])
const bookmarkFoldersLoading = ref(false)
const newBookmarkFolderName = ref('')
const creatingBookmarkFolder = ref(false)
const bookmarkFolderError = ref('')
const publicTagInput = ref('')
const publicTagLoading = ref(false)
const publicTagError = ref('')
const showAddTagInput = ref(false)

async function handleAddTagSubmit() {
  await addPublicTag()
  if (!publicTagError.value) {
    showAddTagInput.value = false
  }
}
const reportOpen = ref(false)
const reportReason = ref('spam')
const reportNote = ref('')
const reportLoading = ref(false)
const reportMessage = ref('')
const appealOpen = ref(false)
const appealReason = ref('')
const appealLoading = ref(false)
const appealMessage = ref('')
const appealError = ref('')

const outlineOpen = ref(false)
const directoryCollapsed = ref(typeof window !== 'undefined' ? window.innerWidth < 1320 : false)
const mobileDirectoryOpen = ref(false)
const activeHeadingId = ref<string>('')
let headingObserver: IntersectionObserver | null = null

type HeadingItem = {
  id: string
  level: number
  text: string
}

const normalizeTitleText = (text: string) => text.trim().replace(/\s+/g, ' ')

const outlineHeadings = computed<HeadingItem[]>(() => {
  const content = post.value?.content
  if (!content) return []
  const title = normalizeTitleText(post.value?.title || '')
  const matches = Array.from(content.matchAll(/^#{1,4}\s+(.+)$/gm))
  return matches
    .map(m => {
      const rawText = m[1].trim()
      const id = rawText
        .toLowerCase()
        .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
        .replace(/^-|-$/g, '')
      const levelMatch = m[0].match(/^(#{1,4})/)
      return {
        id,
        level: levelMatch ? levelMatch[1].length : 2,
        text: rawText,
      }
    })
    .filter((h, idx) => {
      // 排除与整篇长文主标题完全重复的标题项，避免目录第一项冗余
      if (idx === 0 && h.level === 1) return false
      if (normalizeTitleText(h.text) === title) return false
      return true
    })
})

const directoryItems = computed(() =>
  outlineHeadings.value.map(h => ({
    id: h.id,
    label: h.text,
    level: h.level,
  }))
)

const displayPublicTags = computed(() => {
  if (!Array.isArray(post.value?.public_tags)) return []
  return post.value.public_tags.filter((t): t is NonNullable<Post['public_tags']>[number] =>
    Boolean(t && typeof t === 'object' && typeof t.name === 'string' && t.name.trim().length > 0)
  )
})

function getScrollTarget(): HTMLElement | Window {
  if (isSheet.value && postContentAnchor.value) {
    const sheetContent = postContentAnchor.value.closest<HTMLElement>('.sheet-content')
    if (sheetContent) return sheetContent
  }
  return window
}

function updateActiveHeadingOnScroll() {
  if (!outlineHeadings.value.length) return
  const root = postContentAnchor.value
  if (!root) return
  const headings = root.querySelectorAll<HTMLElement>('.prose-blog h1[id], .prose-blog h2[id], .prose-blog h3[id], .prose-blog h4[id]')
  if (!headings.length) return

  const offset = 140
  let currentId = headings[0].id
  for (let i = 0; i < headings.length; i++) {
    const el = headings[i]
    const rect = el.getBoundingClientRect()
    if (rect.top <= offset) {
      currentId = el.id
    } else {
      break
    }
  }
  if (currentId) {
    activeHeadingId.value = currentId
  }
}

const readerCanScroll = ref(false)
const readerAtTop = ref(true)
const readerAtBottom = ref(false)

function updateReaderScrollState() {
  if (typeof window === 'undefined') return
  const target = getScrollTarget()
  const isElement = target instanceof HTMLElement
  const scrollTop = isElement ? target.scrollTop : window.scrollY
  const clientHeight = isElement ? target.clientHeight : window.innerHeight
  const scrollHeight = isElement ? target.scrollHeight : document.documentElement.scrollHeight
  const maxScroll = Math.max(0, scrollHeight - clientHeight)
  readerCanScroll.value = maxScroll > 80
  readerAtTop.value = scrollTop <= 40
  readerAtBottom.value = scrollTop >= maxScroll - 40
}

function scrollReaderToEdge(edge: 'top' | 'bottom') {
  if (typeof window === 'undefined') return
  const target = getScrollTarget()
  if (target instanceof HTMLElement) {
    const maxTop = Math.max(0, target.scrollHeight - target.clientHeight)
    target.scrollTo({ top: edge === 'top' ? 0 : maxTop, behavior: 'smooth' })
    return
  }
  const maxTop = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  window.scrollTo({ top: edge === 'top' ? 0 : maxTop, behavior: 'smooth' })
}

let attachedScrollTarget: HTMLElement | Window | null = null

function attachScrollListener() {
  detachScrollListener()
  const target = getScrollTarget()
  attachedScrollTarget = target
  target.addEventListener('scroll', updateActiveHeadingOnScroll, { passive: true })
  target.addEventListener('scroll', updateReaderScrollState, { passive: true })
  window.addEventListener('resize', updateReaderScrollState, { passive: true })
  if (!isSheet.value && target === window) {
    window.addEventListener('scroll', trackReadingProgress, { passive: true })
  }
  updateReaderScrollState()
}

function detachScrollListener() {
  if (attachedScrollTarget) {
    attachedScrollTarget.removeEventListener('scroll', updateActiveHeadingOnScroll)
    attachedScrollTarget.removeEventListener('scroll', updateReaderScrollState)
    window.removeEventListener('resize', updateReaderScrollState)
    if (attachedScrollTarget === window) {
      window.removeEventListener('scroll', trackReadingProgress)
    }
    attachedScrollTarget = null
  }
}

function setupHeadingObserver() {
  if (headingObserver) {
    headingObserver.disconnect()
    headingObserver = null
  }

  if (outlineHeadings.value.length > 0 && !activeHeadingId.value) {
    activeHeadingId.value = outlineHeadings.value[0].id
  }

  if (typeof IntersectionObserver === 'undefined') return

  const root = postContentAnchor.value
  if (!root) return

  const headings = root.querySelectorAll<HTMLElement>('.prose-blog h1[id], .prose-blog h2[id], .prose-blog h3[id], .prose-blog h4[id]')
  if (!headings.length) return

  headingObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((e) => e.isIntersecting)
      if (visible.length > 0) {
        const topMost = visible.reduce((prev, curr) =>
          prev.boundingClientRect.top < curr.boundingClientRect.top ? prev : curr
        )
        if (topMost.target.id) {
          activeHeadingId.value = topMost.target.id
        }
      }
    },
    {
      rootMargin: '-80px 0px -60% 0px',
      threshold: 0,
    }
  )

  headings.forEach((h) => headingObserver!.observe(h))
}

function scrollToHeading(id: string) {
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    activeHeadingId.value = id
    mobileDirectoryOpen.value = false
    outlineOpen.value = false
  }
}

let loadSequence = 0
let ratingOperationSequence = 0
let bookmarkOperationSequence = 0
let relatedRequestSequence = 0
let consumptionTracker: ReturnType<typeof createContentConsumptionTracker> | null = null

const isAcademic = computed(() => readingMode.value === 'double')
const isOwner = computed(() => authStore.user?.uuid === post.value?.user_id)
const isModeratedHidden = computed(() => String(post.value?.status || '') === 'moderated_hidden')
const canDeleteAllComments = computed(() => Boolean(isOwner.value || isAdminRole(authStore.user?.role)))
const commentsBlockParent = computed(() => isSheet.value && commentsOpen.value && commentSheetMode.value === 'full')
const commentSheetTitle = computed(() => `博客文章评论-${post.value?.title || '未命名'}`)
const authorName = computed(() => post.value?.user?.display_name || post.value?.user?.username || '未知作者')
const authorHandle = computed(() => post.value?.user?.username ? `@${post.value.user.username}` : '')
const isInReadingList = computed(() => Boolean(post.value?.id && feedStore.readingListItemIds.has(post.value.id)))
const activeCommentCount = computed(() => commentCount.value ?? interactions.commentCount.value)
const readingModeOptions = computed(() => [
  { label: '单栏', value: 'single' as const, test: 'post-reading-single' },
  { label: isSheet.value ? '双栏' : '学术双栏', value: 'double' as const, test: 'post-reading-double' },
])

const isActiveSheet = computed(() => !isSheet.value || !props.layerKey || sheets.layers.value.length === 0 || sheets.isActive(props.layerKey))

function stripLeadingDuplicateHeading(content: string, title: string) {
  const lines = content.split('\n')
  const firstLine = lines[0]?.trim() || ''
  const match = firstLine.match(/^#{1,6}\s+(.+)$/)
  if (!match || normalizeTitleText(match[1]) !== normalizeTitleText(title)) return content
  let startIndex = 1
  while (startIndex < lines.length && lines[startIndex].trim() === '') startIndex++
  return lines.slice(startIndex).join('\n')
}

const renderedContent = computed(() => {
  if (markdownRuntimeState) void markdownRuntimeState.value
  const content = post.value?.content ?? ''
  const title = post.value?.title ?? ''
  const referencedContent = applyResolvedReferences(content, post.value?.references)
  return renderMarkdown(stripLeadingDuplicateHeading(referencedContent, title), {
    postEmbeds: postEmbeds.value,
    musicEmbeds: musicEmbeds.value,
    videoEmbeds: videoEmbeds.value,
    interactiveMedia: true,
  })
})

const ACADEMIC_PAGE_COL_CHARS = 900
const academicReaderRef = ref<HTMLElement | null>(null)
const academicMastheadRef = ref<HTMLElement | HTMLElement[] | null>(null)
const academicPages = ref<AcademicPage[]>([])
let academicResizeObserver: ResizeObserver | null = null
let academicMeasureRaf = 0

function resolveMastheadElement(): HTMLElement | null {
  const value = academicMastheadRef.value
  if (Array.isArray(value)) return value[0] ?? null
  return value
}

function recomputeAcademicPages() {
  if (!isAcademic.value) {
    academicPages.value = []
    return
  }
  const html = renderedContent.value
  if (!html) {
    academicPages.value = []
    return
  }
  const container = academicReaderRef.value
  if (container) {
    const mastheadEl = resolveMastheadElement()
    const mastheadStyle = mastheadEl && typeof window !== 'undefined' ? window.getComputedStyle(mastheadEl) : null
    const mastheadHeight = mastheadEl
      ? mastheadEl.getBoundingClientRect().height
        + (mastheadStyle ? (Number.parseFloat(mastheadStyle.marginTop) || 0) + (Number.parseFloat(mastheadStyle.marginBottom) || 0) : 0)
      : 0
    const measured = measureAndPaginateAcademicContent(html, container, mastheadHeight)
    if (measured) {
      academicPages.value = measured
      return
    }
  }
  academicPages.value = paginateAcademicContentFallback(html, ACADEMIC_PAGE_COL_CHARS)
}

function scheduleRecomputeAcademicPages() {
  if (!isAcademic.value) return
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    recomputeAcademicPages()
    return
  }
  if (academicMeasureRaf) window.cancelAnimationFrame(academicMeasureRaf)
  academicMeasureRaf = window.requestAnimationFrame(() => {
    academicMeasureRaf = 0
    recomputeAcademicPages()
  })
}

function bindAcademicObservers() {
  academicResizeObserver?.disconnect()
  academicResizeObserver = null
  const container = academicReaderRef.value
  if (!container || typeof ResizeObserver === 'undefined') return
  academicResizeObserver = new ResizeObserver(() => {
    scheduleRecomputeAcademicPages()
  })
  academicResizeObserver.observe(container)
  container.querySelectorAll('img').forEach((img) => {
    if (!img.complete) {
      img.addEventListener('load', scheduleRecomputeAcademicPages, { once: true })
      img.addEventListener('error', scheduleRecomputeAcademicPages, { once: true })
    }
  })
}

watch(
  [isAcademic, renderedContent],
  async ([active]) => {
    if (!active) {
      academicPages.value = []
      academicResizeObserver?.disconnect()
      academicResizeObserver = null
      return
    }
    if (!academicPages.value.length && renderedContent.value) {
      academicPages.value = paginateAcademicContentFallback(renderedContent.value, ACADEMIC_PAGE_COL_CHARS)
    }
    await nextTick()
    recomputeAcademicPages()
    await nextTick()
    bindAcademicObservers()
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => scheduleRecomputeAcademicPages())
    }
  },
  { immediate: true },
)

watch(academicReaderRef, () => {
  if (isAcademic.value) {
    recomputeAcademicPages()
    bindAcademicObservers()
  }
})

onUnmounted(() => {
  academicResizeObserver?.disconnect()
  if (academicMeasureRaf && typeof window !== 'undefined') {
    window.cancelAnimationFrame(academicMeasureRaf)
  }
})

const readingTime = computed(() => {
  const plainText = (post.value?.content || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_>#~=-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `约 ${Math.max(1, Math.ceil(plainText.length / 400))} 分钟阅读`
})

const publicationDate = computed(() => post.value?.published_at || post.value?.created_at || '')

const formattedPublicationDate = computed(() => {
  if (!publicationDate.value) return ''
  const d = new Date(publicationDate.value)
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('zh-CN')
})

const formattedUpdatedDate = computed(() => {
  if (!post.value?.updated_at) return ''
  const d = new Date(post.value.updated_at)
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('zh-CN')
})

const showUpdatedDateInByline = computed(() => {
  if (!formattedUpdatedDate.value) return false
  if (!formattedPublicationDate.value) return true
  if (formattedUpdatedDate.value === formattedPublicationDate.value) return false
  const pubMs = Date.parse(publicationDate.value)
  const updMs = Date.parse(post.value?.updated_at || '')
  if (Number.isFinite(pubMs) && Number.isFinite(updMs) && updMs < pubMs) return false
  return true
})

function formatAcademicDate(value?: string) {
  if (!value) return ''
  const d = new Date(value)
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('zh-CN')
}

const authHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {}
  if (authStore.token) headers.Authorization = `Bearer ${authStore.token}`
  return headers
}
const currentLoad = (sequence: number, requestedId: string) => sequence === loadSequence && requestedId === postId.value
const readingSource = () => isSheet.value ? 'blog_sheet' : (typeof route.query.source === 'string' ? route.query.source : 'direct')

function trackReadingProgress() {
  if (isSheet.value || !post.value || !consumptionTracker) return
  const scrollable = document.documentElement.scrollHeight - window.innerHeight
  const progress = scrollable > 0 ? window.scrollY / scrollable : 1
  consumptionTracker.update(progress)
}

async function recordLifecycleEvent(
  contentId: string,
  event: 'open' | 'engaged' | 'complete',
  source: string,
) {
  try {
    await lifecycle.recordEvent({ module: 'blog', content_id: contentId, event, source })
    if (event === 'open' && authStore.isAuthenticated) {
      await feedStore.fetchSubscriptionHubTree()
    }
  } catch {
    // 阅读事件失败不应影响文章阅读。
  }
}

function startReadingTracking(contentId: string, source: string) {
  consumptionTracker = createContentConsumptionTracker({
    onEvent: event => void recordLifecycleEvent(contentId, event, source),
    onProgress: progress => {
      if (!authStore.token) return
      void lifecycle.saveProgress({
        module: 'blog', content_id: contentId, position_sec: 0, duration_sec: 0,
        progress, completed: progress >= 0.95, source,
      }).catch(() => undefined)
    },
  })
  consumptionTracker.open()
  trackReadingProgress()
}

async function fetchPost() {
  const requestedId = postId.value
  const sequence = ++loadSequence
  ratingOperationSequence += 1
  bookmarkOperationSequence += 1
  loading.value = true
  errorStatus.value = null
  errorMessage.value = ''
  post.value = null
  relatedPosts.value = []
  commentsOpen.value = false
  commentSheetMode.value = 'partial'
  commentCount.value = undefined
  readingMode.value = 'single'
  bookmarked.value = false
  channelSubscribed.value = false
  channelSubscriptionBusy.value = false
  ratingLoading.value = false
  ratingError.value = ''
  relatedRequestSequence += 1
  postEmbeds.value = {}
  musicEmbeds.value = {}
  videoEmbeds.value = {}
  interactions.liked.value = false
  interactions.likeCount.value = 0
  interactions.commentCount.value = 0
  consumptionTracker = null
  if (!isSheet.value) restorePageMeta()

  try {
    if (!requestedId) {
      errorStatus.value = 404
      errorMessage.value = '文章不存在'
      return
    }
    const response = await apiRequestResult(api.blog.post(requestedId), { headers: authHeaders() })
    if (!currentLoad(sequence, requestedId)) return
    if (!response.ok) {
      errorStatus.value = response.status
      errorMessage.value = response.status === 403 ? '该文章尚未发布，请登录后查看或编辑' : '文章暂时无法加载，请稍后重试。'
      if (!isSheet.value) restorePageMeta()
      return
    }

    const payload = await Promise.resolve(response.data)
    if (!currentLoad(sequence, requestedId)) return
    const detail = (payload.data || payload) as PostDetailResponse
  post.value = detail
    void loadPublicTags(requestedId)
    commentCount.value = detail.comments_count ?? detail.comment_count ?? 0
    interactions.liked.value = detail.liked ?? detail.is_liked ?? false
    interactions.likeCount.value = detail.likes_count ?? detail.like_count ?? 0
    interactions.commentCount.value = commentCount.value

    if (isSheet.value) {
      void recordLifecycleEvent(detail.id, 'open', 'blog_sheet')
    } else {
      startReadingTracking(detail.id, readingSource())
      const description = detail.summary?.trim() || detail.content.replace(/[#*`>~_\[\]()]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160)
      setPageMeta({
        title: detail.title,
        description,
        canonical: `${window.location.origin}/posts/post/${encodeURIComponent(detail.id)}`,
        image: detail.cover_url || `${window.location.origin}/favicon.png`,
        author: detail.user?.display_name || detail.user?.username,
        publishedAt: detail.published_at || detail.created_at,
        updatedAt: detail.updated_at,
      })
      if (detail.channel_id) {
        void apiRequestResult(`${api.url}/feed/events/read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ source_type: 'internal_channel', source_id: detail.channel_id, event_type: 'detail_open' }),
        }).catch(() => {})
      }
    }

    void fetchRelatedPosts(detail.id)
    void loadMediaEmbeds(detail.content, authStore.token ?? undefined).catch((error) => {
      reportError(error, 'Failed to load blog media embeds:')
    })

    if (authStore.isAuthenticated && detail.channel_id) {
      void feedStore.isSubscribedToChannel(detail.channel_id).then((subscribed) => {
        if (currentLoad(sequence, requestedId)) channelSubscribed.value = subscribed
      })
    }

    if (authStore.isAuthenticated) {
      const bookmarkOperation = bookmarkOperationSequence
      void fetchBookmarkState(detail.id).then((state) => {
        if (currentLoad(sequence, requestedId) && bookmarkOperation === bookmarkOperationSequence && state !== null) bookmarked.value = state
      })
      void feedStore.fetchReadingListIds()
    }
  } catch (error) {
    if (!currentLoad(sequence, requestedId)) return
    reportError(error)
    errorStatus.value = 500
    errorMessage.value = '文章暂时无法加载，请稍后重试。'
    if (!isSheet.value) restorePageMeta()
  } finally {
    if (currentLoad(sequence, requestedId)) loading.value = false
  }
}

async function fetchRelatedPosts(contentId: string) {
  const sequence = ++relatedRequestSequence
  try {
    const response = await apiRequestResult(`${api.blog.relatedPosts(contentId)}?limit=6`, { headers: authHeaders() })
    if (sequence !== relatedRequestSequence || contentId !== postId.value || !response.ok) return
    const payload = await Promise.resolve(response.data) as unknown
    const items = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
        ? (payload as { data: unknown[] }).data
        : []
    relatedPosts.value = items.filter((item): item is BlogRelatedPost => {
      if (!item || typeof item !== 'object') return false
      const candidate = item as Partial<BlogRelatedPost>
      return typeof candidate.id === 'string' && typeof candidate.title === 'string' && typeof candidate.target_path === 'string'
    })
  } catch (error) {
    if (sequence === relatedRequestSequence && contentId === postId.value) {
      reportError(error)
      relatedPosts.value = []
    }
  }
}

function openRelatedPost(item: BlogRelatedPost) {
  if (isSheet.value) {
    sheets.openPost(item.id, item.title, props.collectionId)
    return
  }
  void router.push({ path: item.target_path, query: { source: 'related' } })
}

async function fetchBookmarkState(contentId: string): Promise<boolean | null> {
  try {
    const response = await apiRequestResult(api.blog.bookmarks, { headers: authHeaders() })
    if (!response.ok) return null
    const payload = await Promise.resolve(response.data)
    const items = payload.data || []
    return items.some((item: { content_id?: string; post_id?: string }) => (item.content_id || item.post_id) === contentId)
  } catch (error) {
    reportError(error)
    return null
  }
}

async function toggleBookmark() {
  if (!post.value || !authStore.isAuthenticated) return
  const requestedId = post.value.id
  const sequence = loadSequence
  const operation = ++bookmarkOperationSequence
  const nextState = await feedStore.togglePostBookmark(requestedId)
  if (sequence === loadSequence && operation === bookmarkOperationSequence && postId.value === requestedId && nextState !== null) bookmarked.value = nextState
}

async function toggleReadingList() {
  if (!post.value || !authStore.isAuthenticated) return
  await feedStore.toggleReadingListItem(post.value.id)
}

function ratingFailureMessage(error?: { code?: string; message?: string }) {
  const message = error?.message?.trim()
  if (message && error?.code !== 'system.internal_error') return message
  return '评分未保存，请重试'
}

async function ratePost(score: number) {
  if (!post.value || !requireLogin() || ratingLoading.value) return
  const requestedId = post.value.id
  const sequence = loadSequence
  const operation = ++ratingOperationSequence
  ratingError.value = ''
  ratingLoading.value = true
  try {
    const response = await apiRequestResult(api.blog.postRating(requestedId), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ score }),
    })
    if (sequence !== loadSequence || operation !== ratingOperationSequence || postId.value !== requestedId) return
    if (!response.ok) {
      ratingError.value = ratingFailureMessage(response.error)
      return
    }
    const payload = await Promise.resolve(response.data)
    const summary = payload.data || payload
    post.value.rating_score = Number(summary.rating_score ?? post.value.rating_score ?? 0)
    post.value.rating_count = Number(summary.rating_count ?? post.value.rating_count ?? 0)
    post.value.viewer_rating = Number(summary.viewer_rating ?? score)
  } catch (error) {
    if (sequence === loadSequence && operation === ratingOperationSequence) ratingError.value = ratingFailureMessage(error as { code?: string; message?: string })
  } finally {
    if (sequence === loadSequence && operation === ratingOperationSequence) ratingLoading.value = false
  }
}

async function clearPostRating() {
  if (!post.value || !requireLogin() || ratingLoading.value) return
  const requestedId = post.value.id
  const sequence = loadSequence
  const operation = ++ratingOperationSequence
  ratingError.value = ''
  ratingLoading.value = true
  try {
    const response = await apiRequestResult(api.blog.postRating(requestedId), { method: 'DELETE', headers: authHeaders() })
    if (sequence !== loadSequence || operation !== ratingOperationSequence || postId.value !== requestedId) return
    if (!response.ok) {
      ratingError.value = '评分未清除，请重试'
      return
    }
    const payload = await Promise.resolve(response.data)
    const summary = payload.data || payload
    post.value.rating_score = Number(summary.rating_score ?? 0)
    post.value.rating_count = Number(summary.rating_count ?? 0)
    post.value.viewer_rating = undefined
  } catch {
    if (sequence === loadSequence && operation === ratingOperationSequence) ratingError.value = '评分未清除，请重试'
  } finally {
    if (sequence === loadSequence && operation === ratingOperationSequence) ratingLoading.value = false
  }
}

async function toggleChannelSubscription() {
  if (!post.value?.channel_id || !authStore.isAuthenticated || channelSubscriptionBusy.value) return
  channelSubscriptionBusy.value = true
  try {
    const success = channelSubscribed.value
      ? await feedStore.unsubscribeFromChannel(post.value.channel_id)
      : await feedStore.subscribeToChannel(post.value.channel_id)
    if (success) channelSubscribed.value = !channelSubscribed.value
  } finally {
    channelSubscriptionBusy.value = false
  }
}

function showShareFeedback(message: string, type: 'success' | 'warning' = 'success') {
  shareToastVisible.value = false
  shareToastMessage.value = message
  shareToastType.value = type
  window.setTimeout(() => { shareToastVisible.value = true }, 0)
}

async function sharePost() {
  if (!post.value) return
  const url = `${window.location.origin}/posts/post/${encodeURIComponent(post.value.id)}`
  const share = navigator.share?.bind(navigator)
  if (share) {
    try {
      await share({ title: post.value.title || document.title, text: post.value.summary || '', url })
      showShareFeedback('已分享')
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(url)
    showShareFeedback('链接已复制')
  } catch {
    showShareFeedback('分享失败，请手动复制链接', 'warning')
  }
}

async function loadBookmarkFolders() {
  if (!authStore.isAuthenticated || bookmarkFoldersLoading.value) return
  bookmarkFolderError.value = ''
  bookmarkFoldersLoading.value = true
  try {
    const response = await apiRequestResult(`${api.url}/blog/bookmark-folders`, { headers: authHeaders() })
    if (response.ok) {
      const payload = response.data as { data?: Array<{ id: string; name: string }> }
      bookmarkFolders.value = payload.data || []
    } else {
      bookmarkFolderError.value = response.error?.message || '收藏夹加载失败，请重试'
    }
  } catch {
    bookmarkFolderError.value = '收藏夹加载失败，请重试'
  } finally {
    bookmarkFoldersLoading.value = false
  }
}

async function addBookmark(folderId: string) {
  if (!post.value) return false
  try {
    const response = await apiRequestResult(`${api.url}/blog/bookmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ content_id: post.value.id, bookmark_folder_id: folderId }),
    })
    if (!response.ok) {
      bookmarkFolderError.value = response.error?.message || '收藏失败，请重试'
      return false
    }
    feedStore.bookmarkedPostIds = new Set([...feedStore.bookmarkedPostIds, post.value.id])
    bookmarked.value = true
    return true
  } catch {
    bookmarkFolderError.value = '收藏失败，请重试'
    return false
  }
}

async function createBookmarkFolder(close: () => void) {
  const name = newBookmarkFolderName.value.trim()
  if (!name || creatingBookmarkFolder.value) return
  bookmarkFolderError.value = ''
  creatingBookmarkFolder.value = true
  try {
    const response = await apiRequestResult(`${api.url}/blog/bookmark-folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ name }),
    })
    const payload = response.data as { data?: { id: string; name: string } }
    if (!response.ok || !payload.data) {
      bookmarkFolderError.value = response.error?.message || '收藏夹创建失败，请重试'
      return
    }

    bookmarkFolders.value = [...bookmarkFolders.value, payload.data]
    newBookmarkFolderName.value = ''
    if (await addBookmark(payload.data.id)) {
      close()
    } else {
      bookmarkFolderError.value = '收藏夹已创建，但文章收藏失败，请重试'
    }
  } catch {
    bookmarkFolderError.value = '收藏夹创建失败，请重试'
  } finally {
    creatingBookmarkFolder.value = false
  }
}

function editPost() {
  if (!post.value) return
  const query = new URLSearchParams()
  if (post.value.channel_id) query.set('channel', post.value.channel_id)
  if (props.collectionId) query.set('collection', props.collectionId)
  const suffix = query.size ? `?${query.toString()}` : ''
  void router.push(`/studio/blog/${post.value.id}/edit${suffix}`)
}

function openTag(tag: string) {
  void router.push({ path: '/posts', query: { tag } })
}

async function loadPublicTags(id: string) {
  const response = await apiRequestResult(api.blog.postPublicTags(id), { headers: authHeaders() })
  if (!response.ok) return
  const payload = await Promise.resolve(response.data)
  const tagList = Array.isArray(payload) ? payload : (Array.isArray(payload?.data) ? payload.data : [])
  if (post.value && id === post.value.id) post.value.public_tags = tagList as Post['public_tags']
}

async function addPublicTag() {
  if (!post.value || !authStore.isAuthenticated || publicTagLoading.value) return
  const name = publicTagInput.value.trim()
  if (!name) return
  publicTagLoading.value = true
  publicTagError.value = ''
  try {
    const response = await apiRequestResult(api.blog.postPublicTags(post.value.id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ name }),
    })
    if (!response.ok) {
      publicTagError.value = response.error?.message || '添加标签失败'
      return
    }
    publicTagInput.value = ''
    await loadPublicTags(post.value.id)
  } finally {
    publicTagLoading.value = false
  }
}

async function removePublicTag(tag: NonNullable<Post['public_tags']>[number]) {
  if (!post.value || !authStore.isAuthenticated || publicTagLoading.value) return
  publicTagLoading.value = true
  publicTagError.value = ''
  try {
    const response = await apiRequestResult(api.blog.postPublicTag(post.value.id, tag.id), { method: 'DELETE', headers: authHeaders() })
    if (!response.ok) {
      publicTagError.value = response.error?.message || '移除标签失败'
      return
    }
    await loadPublicTags(post.value.id)
  } finally {
    publicTagLoading.value = false
  }
}

async function reportPost() {
  if (!post.value || !authStore.isAuthenticated || reportLoading.value) return
  reportLoading.value = true
  reportMessage.value = ''
  try {
    const response = await apiRequestResult(api.blog.postReports(post.value.id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ reason: reportReason.value, note: reportNote.value.trim() }),
    })
    if (!response.ok) {
      reportMessage.value = response.error?.message || '举报失败'
      return
    }
    reportOpen.value = false
    reportNote.value = ''
    reportMessage.value = '举报已提交，感谢你的反馈'
  } finally {
    reportLoading.value = false
  }
}

async function submitAppeal() {
  if (!post.value || !authStore.isAuthenticated || appealLoading.value) return
  const reason = appealReason.value.trim()
  if (!reason) return
  appealLoading.value = true
  appealMessage.value = ''
  appealError.value = ''
  try {
    const response = await apiRequestResult(api.blog.postAppeals(post.value.id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ reason }),
    })
    if (!response.ok) {
      if (response.status === 409) {
        appealOpen.value = false
        appealMessage.value = '已提交过申诉，请等待处理'
        return
      }
      appealError.value = response.error?.message || '提交申诉失败，请重试'
      return
    }
    appealOpen.value = false
    appealReason.value = ''
    appealMessage.value = '申诉已提交，请等待处理'
  } finally {
    appealLoading.value = false
  }
}

function openComments() {
  commentSheetMode.value = 'partial'
  commentsOpen.value = true
}

function closeComments() {
  commentsOpen.value = false
  commentSheetMode.value = 'partial'
}

const lastClickedFootnoteRef = new Map<string, string>()

function handleRenderedContentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null

  const footnoteLink = target?.closest<HTMLAnchorElement>('a[data-footnote-ref], a[data-footnote-backref]')
  if (footnoteLink) {
    const href = footnoteLink.getAttribute('href')
    if (href && href.startsWith('#')) {
      const rawId = href.slice(1)
      let id = rawId
      if (footnoteLink.hasAttribute('data-footnote-ref') && footnoteLink.id) {
        lastClickedFootnoteRef.set(rawId, footnoteLink.id)
      } else if (footnoteLink.hasAttribute('data-footnote-backref') && !footnoteLink.closest('.footnote-backrefs-list')) {
        const footnoteItem = footnoteLink.closest<HTMLLIElement>('li[id]')
        const recorded = footnoteItem?.id ? lastClickedFootnoteRef.get(footnoteItem.id) : undefined
        if (recorded) id = recorded
      }
      const scope = event.currentTarget instanceof Element ? event.currentTarget : document
      const findById = (value: string) => scope instanceof Document
        ? scope.getElementById(value)
        : scope.querySelector<HTMLElement>(`#${CSS.escape(value)}`)
      const targetEl = findById(id) || findById(decodeURIComponent(id)) || findById(rawId)
      if (targetEl) {
        event.preventDefault()
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
        targetEl.classList.add('footnote-target-highlight')
        setTimeout(() => {
          targetEl.classList.remove('footnote-target-highlight')
        }, 1500)
      }
    }
    return
  }

  const link = target?.closest<HTMLAnchorElement>('a[data-atoman-embed]')
  const href = link?.getAttribute('href')
  if (!link || !href || href.startsWith('#')) return
  event.preventDefault()
  void router.push(href)
}

watch(() => props.postId, () => { lastClickedFootnoteRef.clear(); void fetchPost() }, { immediate: true })

watch(academicPages, () => {
  nextTick(() => {
    updateReaderScrollState()
  })
})

watch(renderedContent, () => {
  nextTick(() => {
    attachScrollListener()
    setupHeadingObserver()
    updateActiveHeadingOnScroll()
    updateReaderScrollState()
  })
})

onMounted(() => {
  nextTick(() => {
    attachScrollListener()
    setupHeadingObserver()
    updateActiveHeadingOnScroll()
    updateReaderScrollState()
  })
})

onUnmounted(() => {
  detachScrollListener()
  if (headingObserver) {
    headingObserver.disconnect()
    headingObserver = null
  }
  if (!isSheet.value) restorePageMeta()
})

defineExpose({
  post,
  loading,
  errorStatus,
  isAcademic,
  readingMode,
  bookmarked,
  postEmbeds,
  musicEmbeds,
  videoEmbeds,
  commentsBlockParent,
  fetchPost,
})
</script>

<template>
  <div class="blog-post-reader" :class="`blog-post-reader--${presentation}`">
    <PToast v-model="shareToastVisible" :message="shareToastMessage" :type="shareToastType" />
    <div v-if="loading" class="post-reader-loading" aria-label="正在加载文章">
      <div class="a-skeleton post-reader-title-skeleton" />
      <div v-for="index in 6" :key="index" class="a-skeleton post-reader-line-skeleton" />
    </div>
    <PEmpty v-else-if="isSheet && errorMessage" kicker="" title="加载失败" :description="errorMessage">
      <template #action><PButton variant="secondary" size="sm" @click="fetchPost">重试</PButton></template>
    </PEmpty>
    <div v-else-if="!isSheet && errorStatus === 404" class="post-reader-error">
      <p class="post-reader-error__title">文章不存在或已下架</p>
      <p class="a-muted">该内容可能已被删除或移动</p>
      <div class="post-reader-error__actions"><RouterLink to="/posts" class="a-link">返回文章列表</RouterLink></div>
    </div>
    <div v-else-if="!isSheet && errorStatus === 403" class="post-reader-error">
      <p class="post-reader-error__title">该文章尚未发布</p>
      <p class="a-muted">当前内容仅作者或拥有权限的用户可见</p>
      <div class="post-reader-error__actions">
        <RouterLink v-if="authStore.isAuthenticated" :to="`/studio/blog/${postId}/edit`" class="a-link">去编辑 →</RouterLink>
        <RouterLink to="/posts" class="a-link">返回文章列表</RouterLink>
      </div>
    </div>
    <div v-else-if="!isSheet && errorStatus" class="post-reader-error">
      <p class="post-reader-error__title">文章暂时无法加载</p>
      <p class="a-muted">请稍后重试，或返回文章列表。</p>
      <div class="post-reader-error__actions"><PButton variant="secondary" size="sm" @click="fetchPost">重试</PButton><RouterLink to="/posts" class="a-link">返回文章</RouterLink></div>
    </div>
    <div v-else-if="post" class="post-reader-frame" :class="{ 'post-reader-frame--academic': isAcademic }">
      <article ref="postContentAnchor" class="post-reader-article" @click="handleRenderedContentClick">
        <div class="post-reader-top-nav">
          <nav class="post-reader-breadcrumbs" aria-label="文章位置导航">
            <RouterLink v-if="!isSheet" to="/posts" class="post-reader-breadcrumb-item">文章</RouterLink>
            <template v-if="post.channel">
              <span v-if="!isSheet" class="post-reader-breadcrumb-sep">/</span>
              <RouterLink :to="`/posts/channel/${post.channel.slug}`" class="post-reader-breadcrumb-item post-reader-breadcrumb-channel">
                {{ post.channel.name }}
              </RouterLink>
            </template>
            <template v-if="post.collection">
              <span class="post-reader-breadcrumb-sep">/</span>
              <RouterLink :to="`/posts/collection/${post.collection.id}`" class="post-reader-breadcrumb-item post-reader-breadcrumb-collection">
                {{ post.collection.name }}
              </RouterLink>
            </template>
          </nav>
          <div v-if="isOwner" class="post-sheet-actions">
            <RouterLink v-if="!isSheet" :to="`/studio/blog/${post.id}/edit`" class="a-btn a-btn--sm a-btn--secondary">编辑</RouterLink>
            <PButton v-else variant="secondary" size="sm" @click="editPost"><Pencil :size="15" aria-hidden="true" />编辑</PButton>
          </div>
        </div>
        <div
          v-if="isOwner && isModeratedHidden"
          class="post-appeal-banner"
          data-test="post-hidden-appeal-banner"
          role="region"
          aria-label="文章隐藏提示"
        >
          <div class="post-appeal-banner__row">
            <span>该文章因举报已暂时隐藏</span>
            <PButton size="sm" variant="secondary" data-test="post-appeal-toggle" @click="appealOpen = !appealOpen">
              {{ appealOpen ? '收起' : '提交申诉' }}
            </PButton>
          </div>
          <form v-if="appealOpen" class="post-appeal-form" data-test="post-appeal-form" @submit.prevent="submitAppeal">
            <textarea
              v-model="appealReason"
              data-test="post-appeal-reason"
              rows="3"
              maxlength="1000"
              placeholder="说明希望恢复公开的原因"
              aria-label="申诉说明"
            />
            <div class="post-appeal-form__actions">
              <PButton type="submit" size="sm" data-test="post-appeal-submit" :loading="appealLoading" :disabled="!appealReason.trim() || appealLoading">
                提交申诉
              </PButton>
            </div>
          </form>
          <p v-if="appealMessage" class="post-appeal-message" data-test="post-appeal-message" role="status">{{ appealMessage }}</p>
          <p v-if="appealError" class="post-appeal-error" data-test="post-appeal-error" role="alert">{{ appealError }}</p>
        </div>
        <div v-if="!isAcademic" class="article-eyebrow post-sheet-byline">
          <div class="post-sheet-byline-left">
            <RouterLink
              v-if="post.user?.username"
              :to="`/u/${post.user.username}`"
              class="post-sheet-author-link"
              :aria-label="`查看 ${authorName} 的个人主页`"
            >
              <PAvatar class="post-sheet-author-avatar" :src="post.user?.avatar_url" :name="authorName" :alt="`${authorName} 的头像`" size="sm" />
            </RouterLink>
            <PAvatar v-else class="post-sheet-author-avatar" :src="post.user?.avatar_url" :name="authorName" :alt="`${authorName} 的头像`" size="sm" />
            <div class="post-sheet-author-info">
              <div class="post-sheet-author-row">
                <RouterLink
                  v-if="post.user?.username"
                  :to="`/u/${post.user.username}`"
                  class="post-sheet-author post-sheet-author--interactive"
                >
                  {{ authorName }}
                </RouterLink>
                <span v-else class="post-sheet-author">{{ authorName }}</span>
                <span v-if="authorHandle" class="post-sheet-author-handle">{{ authorHandle }}</span>
              </div>
              <div class="post-sheet-publishing-meta">
                <span v-if="formattedPublicationDate">发布于 {{ formattedPublicationDate }}</span>
                <template v-if="showUpdatedDateInByline">
                  <span v-if="formattedPublicationDate" aria-hidden="true" class="article-eyebrow__sep">·</span>
                  <span data-test="blog-post-updated-at">更新于 {{ formattedUpdatedDate }}</span>
                </template>
                <span v-if="formattedPublicationDate || showUpdatedDateInByline" aria-hidden="true" class="article-eyebrow__sep">·</span>
                <span class="post-sheet-reading-time">{{ readingTime }}</span>
              </div>
            </div>
          </div>
          <div class="post-sheet-byline-actions">
            <PButton
              v-if="post.channel_id && authStore.isAuthenticated"
              :variant="channelSubscribed ? 'secondary' : 'primary'"
              size="sm"
              class="post-byline-subscribe-btn"
              :disabled="channelSubscriptionBusy"
              @click="toggleChannelSubscription"
            >
              {{ channelSubscribed ? '已订阅' : '+ 订阅' }}
            </PButton>
            <RouterLink
              v-else-if="post.channel_id"
              to="/login"
              class="a-btn a-btn--sm a-btn--primary post-byline-subscribe-btn"
            >
              + 订阅
            </RouterLink>
          </div>
        </div>
        <h1 v-if="!isAcademic" class="article-title article-headline">{{ post.title }}</h1>
        <div class="article-action-strip" :class="{ 'article-action-strip--academic': isAcademic }">
          <div class="article-action-strip__left">
            <PSegmentedControl v-model="readingMode" :options="readingModeOptions" />
            <button
              v-if="outlineHeadings.length && isAcademic"
              type="button"
              class="article-action-btn"
              data-test="academic-outline-toggle"
              :aria-pressed="mobileDirectoryOpen"
              aria-label="文章目录"
              title="文章目录"
              @click="mobileDirectoryOpen = !mobileDirectoryOpen"
            >
              <ListTree :size="15" aria-hidden="true" />
              <span>目录</span>
            </button>
          </div>
          <div v-if="!isAcademic" class="article-action-strip__right">
            <button
              v-if="outlineHeadings.length && !isAcademic"
              type="button"
              class="article-action-btn post-mobile-outline-toggle"
              :class="{ 'is-active': mobileDirectoryOpen }"
              :aria-pressed="mobileDirectoryOpen"
              aria-label="文章目录"
              title="文章目录"
              @click="mobileDirectoryOpen = !mobileDirectoryOpen"
            >
              <ListTree :size="15" aria-hidden="true" />
              <span>目录</span>
            </button>
            <button
              type="button"
              class="article-action-btn"
              data-test="blog-post-quick-bookmark"
              :aria-pressed="bookmarked"
              :aria-label="bookmarked ? '取消收藏' : '收藏'"
              @click="toggleBookmark"
            >
              <Check v-if="bookmarked" :size="15" aria-hidden="true" />
              <Bookmark v-else :size="15" aria-hidden="true" />
              <span>{{ bookmarked ? '已收藏' : '收藏' }}</span>
            </button>
            <button
              type="button"
              class="article-action-btn"
              aria-label="分享文章"
              @click="sharePost"
            >
              <Share2 :size="15" aria-hidden="true" />
              <span>分享</span>
            </button>
          </div>
        </div>
        <div v-if="post.cover_url" class="article-cover">
          <img
            :src="resolveMediaImageURL(post.cover_url, { width: 1200 })"
            :alt="post.title"
            class="post-sheet-cover"
            loading="eager"
            fetchpriority="high"
            decoding="async"
          />
        </div>
        <p v-if="post.summary" class="post-sheet-summary article-summary">{{ post.summary }}</p>
        <div v-if="post.tags?.length || displayPublicTags.length || authStore.isAuthenticated" class="post-sheet-detail-toolbar">
          <div class="post-sheet-tags" aria-label="文章标签">
            <button v-for="tag in post.tags" :key="`author-${tag}`" type="button" @click="openTag(tag)">{{ tag }}</button>
            <span v-for="tag in displayPublicTags" :key="tag.id" class="post-public-tag">
              <button type="button" @click="openTag(tag.name)">{{ tag.name }} <small>{{ tag.count }}</small></button>
              <button v-if="tag.viewer_added || isOwner || isAdminRole(authStore.user?.role)" type="button" class="post-public-tag__remove" :aria-label="`移除标签 ${tag.name}`" @click.stop="removePublicTag(tag)">×</button>
            </span>
            <button
              v-if="authStore.isAuthenticated && !showAddTagInput"
              type="button"
              class="post-public-tag-toggle-btn"
              aria-label="添加公共标签"
              @click="showAddTagInput = true"
            >
              + 标签
            </button>
          </div>
          <form v-if="authStore.isAuthenticated && showAddTagInput" class="post-public-tag-form" @submit.prevent="handleAddTagSubmit">
            <input v-model="publicTagInput" maxlength="48" placeholder="添加公共标签" aria-label="添加公共标签" :disabled="publicTagLoading" />
            <PButton type="submit" size="sm" variant="secondary" :loading="publicTagLoading">添加</PButton>
            <PButton type="button" size="sm" variant="ghost" @click="showAddTagInput = false">取消</PButton>
          </form>
        </div>
        <p v-if="publicTagError" class="post-public-tag-error" role="alert">{{ publicTagError }}</p>

        <template v-if="!isAcademic">
          <BlogPostUpdateNotice :variant="isSheet ? 'compact' : 'default'" :updated-at="post.updated_at" />
          <BlogMediaContent
            class="prose-blog post-sheet-content"
            :html="renderedContent"
            :music-embeds="musicEmbeds"
            :video-embeds="videoEmbeds"
          />
        </template>
        <div v-else ref="academicReaderRef" class="academic-reader">
          <section v-for="(page, index) in academicPages" :key="index" class="academic-paper">
            <header class="academic-paper__header"><span>Atoman</span><span :title="post.title">{{ post.title }}</span></header>
            <div class="academic-paper__body prose-blog prose-blog-academic">
              <div v-if="index === 0" ref="academicMastheadRef" class="academic-paper__masthead">
                <h1 class="academic-paper__title">{{ post.title }}</h1>
                <p class="academic-paper__byline">
                  <span>{{ authorName }}</span>
                  <template v-if="formattedPublicationDate">
                    <span aria-hidden="true">·</span>
                    <span>发布于 {{ formattedPublicationDate }}</span>
                  </template>
                  <span aria-hidden="true">·</span>
                  <span>{{ readingTime }}</span>
                </p>
              </div>
              <div class="academic-paper__columns" :class="{ 'academic-paper__columns--single': !page.rightHtml }">
                <BlogMediaContent
                  class="academic-paper__col"
                  :html="page.leftHtml"
                  :music-embeds="musicEmbeds"
                  :video-embeds="videoEmbeds"
                />
                <BlogMediaContent
                  v-if="page.rightHtml"
                  class="academic-paper__col"
                  :html="page.rightHtml"
                  :music-embeds="musicEmbeds"
                  :video-embeds="videoEmbeds"
                />
              </div>
            </div>
            <footer class="academic-paper__footer"><span>发布 {{ formatAcademicDate(publicationDate) }}</span><span>第 {{ index + 1 }} / {{ academicPages.length }} 页</span><span>更新 {{ formatAcademicDate(post.updated_at) }}</span></footer>
          </section>
        </div>

        <PReferenceCardList
          v-if="post.references?.length"
          :references="post.references"
        />

        <PostRatingControl :rating-score="post.rating_score" :rating-count="post.rating_count" :viewer-rating="post.viewer_rating" :loading="ratingLoading" :error-message="ratingError" @rate="ratePost" @clear="clearPostRating" />
        <div class="post-sheet-actions-row">
          <PDropdown v-if="isSheet && !bookmarked" class="post-bookmark-dropdown" position="right">
            <template #trigger><PButton variant="secondary" size="sm" :disabled="!authStore.isAuthenticated" @click="loadBookmarkFolders"><Bookmark :size="15" aria-hidden="true" />收藏</PButton></template>
            <template #default="{ close }">
              <div class="post-bookmark-menu">
                <div class="post-bookmark-menu__folders" role="group" aria-label="收藏夹列表">
                  <button
                    v-for="folder in bookmarkFolders"
                    :key="folder.id"
                    type="button"
                    class="post-bookmark-menu__folder"
                    :disabled="creatingBookmarkFolder"
                    @click="addBookmark(folder.id).then(saved => saved && close())"
                  >
                    {{ folder.name }}
                  </button>
                  <p v-if="bookmarkFoldersLoading" class="post-bookmark-menu__state" aria-live="polite">正在加载收藏夹...</p>
                </div>
                <form class="post-bookmark-menu__create-form" @submit.prevent="createBookmarkFolder(close)">
                  <div class="post-bookmark-menu__create-row">
                    <input
                      v-model="newBookmarkFolderName"
                      aria-label="新收藏夹名称"
                      placeholder="新建收藏夹"
                      maxlength="80"
                      :disabled="creatingBookmarkFolder"
                    />
                    <PButton size="sm" type="submit" variant="secondary" :loading="creatingBookmarkFolder">新建</PButton>
                  </div>
                  <p v-if="bookmarkFolderError" class="post-bookmark-menu__error" role="alert">{{ bookmarkFolderError }}</p>
                </form>
              </div>
            </template>
          </PDropdown>
          <PButton v-else variant="secondary" size="sm" :disabled="!authStore.isAuthenticated" @click="toggleBookmark"><Check v-if="bookmarked" :size="15" aria-hidden="true" /><Bookmark v-else :size="15" aria-hidden="true" />{{ bookmarked ? '取消收藏' : '收藏' }}</PButton>
          <PButton variant="secondary" size="sm" :disabled="!authStore.isAuthenticated" @click="toggleReadingList"><Clock :size="15" aria-hidden="true" />{{ isInReadingList ? '取消稍后阅读' : '稍后阅读' }}</PButton>
          <PButton variant="secondary" size="sm" @click="openComments"><MessageSquare :size="15" aria-hidden="true" />评论<span v-if="activeCommentCount" class="article-action-count">{{ activeCommentCount }}</span></PButton>
          <PButton variant="secondary" size="sm" @click="sharePost"><Share2 :size="15" aria-hidden="true" />分享</PButton>
          <PButton v-if="authStore.isAuthenticated && !isOwner" variant="ghost" size="sm" @click="reportOpen = !reportOpen">举报</PButton>
          <a v-if="!isSheet && post.user?.username" :href="api.rss.user(post.user.username)" target="_blank" class="a-link post-detail-toolbar__rss">RSS ↗</a>
        </div>
        <form v-if="reportOpen" class="post-report-form" @submit.prevent="reportPost">
          <select v-model="reportReason" aria-label="举报理由">
            <option value="spam">垃圾内容</option>
            <option value="harassment">骚扰或仇恨</option>
            <option value="copyright">版权问题</option>
            <option value="misinformation">错误信息</option>
            <option value="other">其他</option>
          </select>
          <input v-model="reportNote" maxlength="500" placeholder="补充说明（可选）" aria-label="举报补充说明" />
          <PButton type="submit" size="sm" variant="secondary" :loading="reportLoading">提交举报</PButton>
        </form>
        <p v-if="reportMessage" class="post-report-message" role="status">{{ reportMessage }}</p>
        <div class="post-reader-related-bottom" :class="{ 'post-reader-related-bottom--academic': isAcademic }">
          <BlogRelatedPosts :items="relatedPosts" @select="openRelatedPost" />
        </div>
      </article>

      <!-- 桌面端右侧双区轨（默认单栏 C 方案）：精简目录 + 同频道继续阅读 -->
      <aside
        v-if="!isAcademic && (directoryItems.length || relatedPosts.length)"
        class="post-reader-directory-rail"
        aria-label="目录与同频道推荐"
      >
        <div class="post-reader-side-rail__sticky">
          <PDirectoryNav
            v-if="directoryItems.length"
            v-model:collapsed="directoryCollapsed"
            :items="directoryItems"
            :active-id="activeHeadingId"
            :mobile-open="mobileDirectoryOpen"
            mobile-side="right"
            title="目录"
            aria-label="文章目录"
            @select="scrollToHeading"
            @close-mobile="mobileDirectoryOpen = false"
          />
          <BlogRelatedPosts
            v-if="relatedPosts.length"
            class="post-reader-rail-related"
            variant="rail"
            title="同频道 · 继续阅读"
            :items="relatedPosts.slice(0, 4)"
            @select="openRelatedPost"
          />
        </div>
      </aside>
      <!-- 弹性学术双栏模式（B 方案）：通过顶栏按钮唤起轻量目录抽屉 -->
      <PDirectoryNav
        v-if="isAcademic && directoryItems.length"
        :items="directoryItems"
        :active-id="activeHeadingId"
        :mobile-open="mobileDirectoryOpen"
        mobile-side="right"
        title="目录"
        aria-label="文章目录"
        @select="scrollToHeading"
        @close-mobile="mobileDirectoryOpen = false"
      />
    </div>
    <div
      v-if="post && !loading && readerCanScroll && !commentsOpen"
      class="post-reader-scroll-controls"
      :class="{ 'post-reader-scroll-controls--with-fab': isActiveSheet }"
      role="group"
      aria-label="页面跳转"
      data-testid="post-scroll-controls"
    >
      <button
        type="button"
        class="post-reader-scroll-btn"
        :disabled="readerAtTop"
        aria-label="回到顶部"
        title="回到顶部"
        @click="scrollReaderToEdge('top')"
      >
        <ArrowUpToLine :size="15" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="post-reader-scroll-btn"
        :disabled="readerAtBottom"
        aria-label="跳到底部"
        title="跳到底部"
        @click="scrollReaderToEdge('bottom')"
      >
        <ArrowDownToLine :size="15" aria-hidden="true" />
      </button>
    </div>
    <div data-test="blog-post-comments-trigger" style="display: contents;">
      <PDiscussionFAB v-if="post && isActiveSheet && !commentsOpen" :count="activeCommentCount" @click="openComments" />
    </div>
  </div>
  <CommentSideSheet v-if="post" :show="commentsOpen" :title="commentSheetTitle" :index="isSheet ? layerIndex + 1 : undefined" :layer-index="isSheet ? layerIndex + 1 : undefined" :stack-size="isSheet ? stackSize : undefined" :partial-anchor="isSheet ? undefined : postContentAnchor" :target="{ kind: 'blog_post', resourceId: post.id }" :can-delete="canDeleteAllComments" @close="closeComments" @activate="closeComments" @mode-change="commentSheetMode = $event" @count-change="commentCount = $event; interactions.commentCount.value = $event" />
</template>

<style scoped>
@import "./blogPostReader.css";

.academic-reader { position: relative; z-index: 1; display: grid; gap: 1.75rem; margin-top: 1rem; }
.academic-paper { display: grid; grid-template-rows: auto auto auto; width: min(100%, 52rem); height: auto; min-height: 20rem; margin: 0 auto; padding: 1.5rem 2.25rem 1.25rem; box-sizing: border-box; overflow: visible; background: var(--a-color-bg, #ffffff); color: var(--a-color-text); border: 1px solid var(--a-color-border-soft); border-radius: 4px; box-shadow: none !important; }
.academic-paper__header, .academic-paper__footer { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 0.75rem; color: var(--a-color-muted); font-family: Georgia, 'Times New Roman', serif; font-size: 0.72rem; line-height: 1.25; }
.academic-paper__header { min-height: 1.8rem; margin-bottom: 1rem; border-bottom: 1px solid var(--a-color-border-soft); }
.academic-paper__header > :last-child { grid-column: 3; overflow: hidden; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
.academic-paper__body { min-width: 0; min-height: 0; overflow: visible; font-family: Georgia, 'Times New Roman', serif; font-size: 0.92rem; line-height: 1.68; text-align: justify; }
.academic-paper__masthead { margin: 0 0 1.35rem; text-align: center; }
.academic-paper__title { margin: 0 0 0.5rem !important; font-family: Georgia, 'Times New Roman', serif !important; font-size: 1.65rem !important; font-weight: 600 !important; line-height: 1.3 !important; letter-spacing: 0 !important; color: var(--a-color-text); text-wrap: balance; }
.academic-paper__byline { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.4rem; margin: 0 !important; font-family: Georgia, 'Times New Roman', serif !important; font-size: 0.78rem !important; line-height: 1.4 !important; color: var(--a-color-muted); }
.academic-paper__columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 2rem; align-items: start; }
.academic-paper__columns--single { grid-template-columns: minmax(0, 1fr); }
.academic-paper__col { min-width: 0; overflow-wrap: break-word; }
.academic-paper__col :deep(a) { overflow-wrap: anywhere; }
.academic-paper__col :deep(a[data-raw-url]) { word-break: break-all; }
.academic-paper__col :deep(.footnotes), .academic-paper__col :deep(.footnotes li), .academic-paper__col :deep(.footnotes p), .academic-paper__col :deep(p:has(> a[data-raw-url])), .academic-paper__col :deep(li:has(> a[data-raw-url])) { text-align: left; overflow-wrap: anywhere; }
.academic-paper__col :deep(pre), .academic-paper__col :deep(table) { max-width: 100%; overflow-x: auto; }
.academic-paper__col :deep(h1), .academic-paper__col :deep(h2), .academic-paper__col :deep(h3), .academic-paper__col :deep(h4), .academic-paper__col :deep(blockquote), .academic-paper__col :deep(pre), .academic-paper__col :deep(table), .academic-paper__col :deep(img) { break-inside: avoid; }
.academic-paper__col :deep(p) { margin: 0 0 0.9rem; text-indent: 0; }
.academic-paper__col :deep(.footnote-fragment--first) { margin-top: 1.5rem !important; padding-top: 0.75rem !important; margin-bottom: 0 !important; }
.academic-paper__col :deep(.footnote-fragment--first #footnote-label) { margin: 0 0 0.45rem !important; padding-bottom: 0 !important; border-bottom: none !important; font-family: Georgia, 'Times New Roman', serif !important; font-size: 0.78rem !important; font-weight: 600 !important; line-height: 1.4 !important; letter-spacing: 0.04em !important; color: var(--a-color-muted); }
.academic-paper__col :deep(.footnote-fragment--cont) { margin-top: 0 !important; padding-top: 0 !important; border-top: none !important; margin-bottom: 0 !important; }
.academic-paper__col :deep(.footnote-fragment ol) { margin-top: 0 !important; margin-bottom: 0 !important; }
.academic-paper__col :deep(.footnote-fragment li) { margin: 0.35rem 0 !important; }
.academic-paper__col :deep(a[data-footnote-backref]) { white-space: nowrap; }
.academic-paper__col :deep(.academic-list-fragment--first) { margin-bottom: 0 !important; }
.academic-paper__col :deep(.academic-list-fragment--mid) { margin-top: 0 !important; margin-bottom: 0 !important; }
.academic-paper__col :deep(.academic-list-fragment--last) { margin-top: 0 !important; }
.academic-paper__col :deep(> :first-child) { margin-top: 0 !important; }
.academic-paper__footer { min-height: 2rem; margin-top: 1.1rem; border-top: 1px solid var(--a-color-border-soft); }
.academic-paper__footer > :first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.academic-paper__footer > :nth-child(2) { grid-column: 2; text-align: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
.academic-paper__footer > :last-child { grid-column: 3; overflow: hidden; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
.article-action-strip--academic { margin-bottom: 1rem; padding-bottom: 0.65rem; }
.prose-blog-academic { font-family: 'Times New Roman', Times, Georgia, 'Liberation Serif', serif !important; font-size: 0.95rem !important; line-height: 1.65 !important; text-align: justify; }
.prose-blog-academic :deep(h1), .prose-blog-academic :deep(h2), .prose-blog-academic :deep(h3), .prose-blog-academic :deep(h4) { break-inside: avoid; margin-top: 1.5rem !important; margin-bottom: 0.75rem !important; font-weight: 500 !important; letter-spacing: 0; }
.prose-blog-academic :deep(h2) { border-left: none !important; padding-left: 0 !important; border-bottom: 1px solid currentColor !important; padding-bottom: 0.15rem !important; }
.prose-blog-academic :deep(p) { font-size: 0.95rem !important; margin: 0 0 1rem !important; text-indent: 0 !important; line-height: 1.65 !important; }
.prose-blog-academic :deep(blockquote), .prose-blog-academic :deep(pre), .prose-blog-academic :deep(table), .prose-blog-academic :deep(img) { break-inside: avoid; }
@media (max-width: 640px) {
  .post-reader-loading, .post-reader-article { padding: 1.25rem 1rem 5rem; }
  .academic-paper { padding: 1rem; }
  .academic-paper__columns { grid-template-columns: minmax(0, 1fr); }
  .academic-paper__footer { grid-template-columns: minmax(0, 1fr) auto; }
  .academic-paper__footer > :last-child { display: none; }
  .post-sheet-byline { flex-wrap: wrap; }
  .post-sheet-subscribe { margin-left: 2.5rem; }
  .post-detail-toolbar__rss { margin-left: auto; }
}
@media (max-width: 639px) {
  .prose-blog :deep(pre) { padding: 1rem; font-size: 0.8rem; }
  .prose-blog :deep(h2) { font-size: 1.25rem; }
}
.prose-blog :deep(.katex-display) { margin: 1.5rem 0; overflow-x: auto; scrollbar-width: none; -ms-overflow-style: none; }
.prose-blog :deep(.katex-display::-webkit-scrollbar) { display: none; }
.prose-blog :deep(.katex) { font-size: 1.05rem; }
.post-appeal-banner { display: grid; gap: 0.75rem; margin: 0 0 1.25rem; padding: 0.85rem 1rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-surface-muted); }
.post-appeal-banner__row { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; font-size: var(--a-text-sm); }
.post-appeal-form { display: grid; gap: 0.6rem; }
.post-appeal-form textarea { width: 100%; box-sizing: border-box; padding: 0.6rem 0.75rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: var(--a-color-bg); color: var(--a-color-text); font: inherit; resize: vertical; }
.post-appeal-form__actions { display: flex; justify-content: flex-end; }
.post-appeal-message, .post-appeal-error { margin: 0; font-size: var(--a-text-sm); }
.post-appeal-message { color: var(--a-color-text-secondary); }
.post-appeal-error { color: var(--a-color-danger); }
.post-reader-scroll-controls {
  position: fixed;
  right: 1rem;
  bottom: calc(2rem + var(--a-content-bottom-offset, 0px));
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  z-index: var(--a-z-navigation);
}
.post-reader-scroll-controls--with-fab {
  right: 0.5rem;
  bottom: calc(10.5rem + var(--a-content-bottom-offset, 0px));
}
.post-reader-scroll-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 4px;
  background: var(--a-color-bg, #ffffff);
  color: var(--a-color-muted);
  cursor: pointer;
  box-shadow: none;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}
.post-reader-scroll-btn:hover:not(:disabled) {
  background: var(--a-color-surface-muted);
  border-color: var(--a-color-text);
  color: var(--a-color-text);
}
.post-reader-scroll-btn:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}
.post-reader-scroll-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
@media (max-width: 767px) {
  .post-reader-scroll-controls,
  .post-reader-scroll-controls--with-fab {
    right: 0.75rem;
    bottom: calc(1rem + var(--a-content-bottom-offset, 0px) + env(safe-area-inset-bottom));
  }
}
</style>
