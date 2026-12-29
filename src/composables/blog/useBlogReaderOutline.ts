import { computed, ref, type Ref } from 'vue'
import type { Post } from '@/types'

export type BlogOutlineHeadingItem = {
  id: string
  level: number
  text: string
}

export interface UseBlogReaderOutlineOptions {
  post: Ref<Post | null>
  isSheet: Ref<boolean>
  postContentAnchor: Ref<HTMLElement | null>
  mobileDirectoryOpen: Ref<boolean>
  outlineOpen: Ref<boolean>
  onWindowScroll?: () => void
}

export const normalizeTitleText = (text: string) => text.trim().replace(/\s+/g, ' ')

export function extractBlogOutlineHeadings(content?: string | null, title?: string | null): BlogOutlineHeadingItem[] {
  if (!content) return []
  const normalizedTitle = normalizeTitleText(title || '')
  const matches = Array.from(content.matchAll(/^#{1,4}\s+(.+)$/gm))
  return matches
    .map((m) => {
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
      if (normalizeTitleText(h.text) === normalizedTitle) return false
      return true
    })
}

export function useBlogReaderOutline(options: UseBlogReaderOutlineOptions) {
  const { post, isSheet, postContentAnchor, mobileDirectoryOpen, outlineOpen, onWindowScroll } = options

  const activeHeadingId = ref<string>('')
  const readerCanScroll = ref(false)
  const readerAtTop = ref(true)
  const readerAtBottom = ref(false)

  let headingObserver: IntersectionObserver | null = null
  let attachedScrollTarget: HTMLElement | Window | null = null

  const outlineHeadings = computed<BlogOutlineHeadingItem[]>(() =>
    extractBlogOutlineHeadings(post.value?.content, post.value?.title)
  )

  const directoryItems = computed(() =>
    outlineHeadings.value.map((h) => ({
      id: h.id,
      label: h.text,
      level: h.level,
    }))
  )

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
    const headings = root.querySelectorAll<HTMLElement>(
      '.prose-blog h1[id], .prose-blog h2[id], .prose-blog h3[id], .prose-blog h4[id]'
    )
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

  function attachScrollListener() {
    detachScrollListener()
    const target = getScrollTarget()
    attachedScrollTarget = target
    target.addEventListener('scroll', updateActiveHeadingOnScroll, { passive: true })
    target.addEventListener('scroll', updateReaderScrollState, { passive: true })
    window.addEventListener('resize', updateReaderScrollState, { passive: true })
    if (!isSheet.value && target === window && onWindowScroll) {
      window.addEventListener('scroll', onWindowScroll, { passive: true })
    }
    updateReaderScrollState()
  }

  function detachScrollListener() {
    if (attachedScrollTarget) {
      attachedScrollTarget.removeEventListener('scroll', updateActiveHeadingOnScroll)
      attachedScrollTarget.removeEventListener('scroll', updateReaderScrollState)
      window.removeEventListener('resize', updateReaderScrollState)
      if (attachedScrollTarget === window && onWindowScroll) {
        window.removeEventListener('scroll', onWindowScroll)
      }
      attachedScrollTarget = null
    }
  }

  function disconnectHeadingObserver() {
    if (headingObserver) {
      headingObserver.disconnect()
      headingObserver = null
    }
  }

  function setupHeadingObserver() {
    disconnectHeadingObserver()

    if (outlineHeadings.value.length > 0 && !activeHeadingId.value) {
      activeHeadingId.value = outlineHeadings.value[0].id
    }

    if (typeof IntersectionObserver === 'undefined') return

    const root = postContentAnchor.value
    if (!root) return

    const headings = root.querySelectorAll<HTMLElement>(
      '.prose-blog h1[id], .prose-blog h2[id], .prose-blog h3[id], .prose-blog h4[id]'
    )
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

  function cleanupOutlineListeners() {
    detachScrollListener()
    disconnectHeadingObserver()
  }

  return {
    outlineHeadings,
    directoryItems,
    activeHeadingId,
    readerCanScroll,
    readerAtTop,
    readerAtBottom,
    updateActiveHeadingOnScroll,
    updateReaderScrollState,
    scrollReaderToEdge,
    attachScrollListener,
    detachScrollListener,
    setupHeadingObserver,
    scrollToHeading,
    cleanupOutlineListeners,
  }
}
