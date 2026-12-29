import { nextTick, onUnmounted, ref, watch, type Ref } from 'vue'
import {
  measureAndPaginateAcademicContent,
  paginateAcademicContentFallback,
  type AcademicPage,
} from '@/utils/paginateAcademicPages'

const ACADEMIC_PAGE_COL_CHARS = 900

export interface UseBlogAcademicPaginationOptions {
  isAcademic: Ref<boolean>
  renderedContent: Ref<string>
}

export function useBlogAcademicPagination(options: UseBlogAcademicPaginationOptions) {
  const { isAcademic, renderedContent } = options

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
          + (mastheadStyle
            ? (Number.parseFloat(mastheadStyle.marginTop) || 0) + (Number.parseFloat(mastheadStyle.marginBottom) || 0)
            : 0)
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

  return {
    academicReaderRef,
    academicMastheadRef,
    academicPages,
  }
}
