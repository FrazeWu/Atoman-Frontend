<template>
  <div
    ref="rootRef"
    class="feed-reader-content"
    :class="{ 'feed-reader-content--empty': !sanitizedHTML }"
    v-html="sanitizedHTML"
    @click="handleSafeLinkClick"
  />
</template>

<script setup lang="ts">
import '@/assets/feed-reader.css'
import DOMPurify from 'dompurify'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSafeLink } from '@/composables/useSafeLink'
import { collectReaderParagraphs } from '@/utils/feedSummary'
import { useFeedReadingProgress } from '@/composables/useFeedReadingProgress'

const props = defineProps<{
  html: string
  baseUrl?: string
  /** 传入后同步这篇文章的阅读进度（仅登录用户）。 */
  progressItemId?: string
}>()

const { handleSafeLinkClick } = useSafeLink()

const rootRef = ref<HTMLElement | null>(null)
useFeedReadingProgress(rootRef, computed(() => props.progressItemId))
const cleanups: Array<() => void> = []

const sanitizedHTML = computed(() => DOMPurify.sanitize(props.html || '', {
  USE_PROFILES: { html: true },
  ADD_ATTR: ['target', 'rel', 'loading', 'decoding'],
  FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe', 'object', 'embed'],
  FORBID_ATTR: ['style'],
}))

const clearEnhancements = () => {
  cleanups.splice(0).forEach((cleanup) => cleanup())
}

const resolveContentURL = (rawURL: string) => {
  const value = rawURL.trim()
  if (!value) return value

  try {
    const resolved = new URL(value, props.baseUrl || window.location.href)
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') return resolved.href
  } catch {
    // Keep the original URL so the browser can report the normal image error.
  }
  return value
}

const enhanceContent = async () => {
  clearEnhancements()
  await nextTick()
  const root = rootRef.value
  if (!root) return

  root.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((link) => {
    let parsed: URL
    try {
      parsed = new URL(link.href, window.location.href)
    } catch {
      link.removeAttribute('href')
      return
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      link.removeAttribute('href')
      return
    }
    if (parsed.origin !== window.location.origin) {
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    }
  })

  root.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
    const src = image.getAttribute('src')
    if (src) image.setAttribute('src', resolveContentURL(src))

    image.setAttribute('loading', 'lazy')
    image.setAttribute('decoding', 'async')
    const width = Number.parseInt(image.getAttribute('width') || '', 10)
    const height = Number.parseInt(image.getAttribute('height') || '', 10)
    if (width > 0 && height > 0) {
      image.classList.add('feed-reader-image--sized')
      image.style.setProperty('--feed-reader-image-width', `${width}px`)
      image.style.setProperty('--feed-reader-image-ratio', `${width} / ${height}`)
    }
    const setWideMedia = () => {
      const mediaWidth = width || image.naturalWidth
      const mediaHeight = height || image.naturalHeight
      if (mediaWidth >= 800 && mediaWidth > mediaHeight) {
        image.classList.add('feed-reader-media--wide')
        image.closest('figure')?.classList.add('feed-reader-media--wide')
      }
    }
    setWideMedia()
    const handleError = () => {
      image.classList.add('feed-reader-image--failed')
      if (image.nextElementSibling?.classList.contains('feed-reader-image-fallback')) return
      const fallback = document.createElement('span')
      fallback.className = 'feed-reader-image-fallback'
      fallback.textContent = image.alt ? `图片无法加载：${image.alt}` : '图片无法加载'
      image.insertAdjacentElement('afterend', fallback)
    }
    image.addEventListener('load', setWideMedia, { once: true })
    image.addEventListener('error', handleError, { once: true })
    cleanups.push(() => image.removeEventListener('load', setWideMedia))
    cleanups.push(() => image.removeEventListener('error', handleError))
  })

  root.querySelectorAll<HTMLPreElement>('pre').forEach((pre) => {
    if (pre.parentElement?.classList.contains('feed-reader-code-block')) return
    const wrapper = document.createElement('div')
    wrapper.className = 'feed-reader-code-block'
    pre.replaceWith(wrapper)
    wrapper.append(pre)
    const copyButton = document.createElement('button')
    copyButton.type = 'button'
    copyButton.className = 'feed-reader-code-copy'
    copyButton.textContent = '复制'
    const copyCode = async () => {
      try {
        await navigator.clipboard.writeText(pre.textContent || '')
        copyButton.textContent = '已复制'
      } catch {
        copyButton.textContent = '复制失败'
      }
      window.setTimeout(() => { copyButton.textContent = '复制' }, 1600)
    }
    copyButton.addEventListener('click', copyCode)
    wrapper.append(copyButton)
    cleanups.push(() => copyButton.removeEventListener('click', copyCode))
  })

  root.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    if (table.parentElement?.classList.contains('feed-reader-table-wrap')) return
    const wrapper = document.createElement('div')
    wrapper.className = 'feed-reader-table-wrap'
    wrapper.setAttribute('tabindex', '0')
    wrapper.setAttribute('aria-label', '可横向滚动的表格')
    table.replaceWith(wrapper)
    wrapper.append(table)
  })
}

const HIGHLIGHT_CLASS = 'feed-reader-paragraph--cited'
let highlightTimer: number | undefined

const paragraphCount = () => (rootRef.value ? collectReaderParagraphs(rootRef.value).length : 0)

// 滚动到并高亮后端编号对应的段落；编号超出范围时忽略。
const highlightParagraphs = (ids: number[]) => {
  const root = rootRef.value
  if (!root) return
  const paragraphs = collectReaderParagraphs(root)
  root.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((node) => node.classList.remove(HIGHLIGHT_CLASS))
  const targets = ids.map((id) => paragraphs[id - 1]).filter((node): node is HTMLElement => Boolean(node))
  if (!targets.length) return
  targets.forEach((node) => node.classList.add(HIGHLIGHT_CLASS))
  targets[0].scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  window.clearTimeout(highlightTimer)
  highlightTimer = window.setTimeout(() => targets.forEach((node) => node.classList.remove(HIGHLIGHT_CLASS)), 2400)
}

defineExpose({ paragraphCount, highlightParagraphs })

watch(sanitizedHTML, enhanceContent)
onMounted(enhanceContent)
onBeforeUnmount(() => {
  window.clearTimeout(highlightTimer)
  clearEnhancements()
})
</script>

<style>
.feed-reader-content .feed-reader-paragraph--cited {
  background: var(--a-color-highlight, #fff3b0);
  outline: 2px solid var(--a-color-fg);
  outline-offset: 2px;
}
</style>
