import { getActivePinia } from 'pinia'
import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

import { loadFeedItemProgress, saveFeedItemProgress } from '@/api/feed/progress'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'

const SAVE_INTERVAL_MS = 10_000
const RESTORE_DELAY_MS = 300

type Scroller = Window | HTMLElement

// 只看样式，不看当前高度：打开阅读器时正文可能还没加载完，容器暂时滚不动。
const isScrollContainer = (element: HTMLElement) => {
  const overflowY = window.getComputedStyle(element).overflowY
  return overflowY === 'auto' || overflowY === 'scroll'
}

const findScroller = (root: HTMLElement): Scroller => {
  let node: HTMLElement | null = root.parentElement
  while (node) {
    if (isScrollContainer(node)) return node
    node = node.parentElement
  }
  return window
}

const viewportOf = (scroller: Scroller) => {
  if (scroller === window) return { top: 0, height: window.innerHeight }
  const rect = (scroller as HTMLElement).getBoundingClientRect()
  return { top: rect.top, height: rect.height }
}

/** 正文已经滚过的比例（0 到 1）。正文不比视口高时没有可记录的进度，返回 null。 */
export function readingProgressOf(root: HTMLElement, scroller: Scroller): number | null {
  const rect = root.getBoundingClientRect()
  const viewport = viewportOf(scroller)
  const scrollable = rect.height - viewport.height
  if (scrollable <= 0) return null
  return Math.min(1, Math.max(0, (viewport.top - rect.top) / scrollable))
}

/**
 * 订阅文章阅读进度：滚动时每 10 秒上报一次，离开页面时补报；
 * 打开时恢复其他设备同步过来的位置。仅登录用户启用。
 */
export function useFeedReadingProgress(rootRef: Ref<HTMLElement | null>, itemId: Ref<string | undefined>) {
  const api = useApi()
  // 没有 pinia 的环境（例如只渲染正文的单元测试）不启用同步。
  const authStore = getActivePinia() ? useAuthStore() : null

  let scroller: Scroller | null = null
  let timer: number | undefined
  let restoreTimer: number | undefined
  let lastSaved: number | null = null
  let lastSeen: number | null = null
  let restoring = false
  let generation = 0

  const currentProgress = () => {
    const root = rootRef.value
    return root && scroller ? readingProgressOf(root, scroller) : null
  }

  const flush = () => {
    window.clearTimeout(timer)
    timer = undefined
    const id = itemId.value
    if (!id || restoring) return
    const progress = currentProgress() ?? lastSeen
    if (progress == null) return
    if (lastSaved != null && Math.abs(progress - lastSaved) < 0.01) return
    if (lastSaved == null && progress < 0.02) return
    lastSaved = progress
    void saveFeedItemProgress(api.url, id, progress, authStore?.token).catch(() => undefined)
  }

  const onScroll = () => {
    if (restoring) return
    lastSeen = currentProgress() ?? lastSeen
    if (timer === undefined) timer = window.setTimeout(flush, SAVE_INTERVAL_MS)
  }

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') flush()
  }

  const detach = () => {
    scroller?.removeEventListener('scroll', onScroll)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', flush)
    window.clearTimeout(timer)
    window.clearTimeout(restoreTimer)
    timer = undefined
    scroller = null
  }

  const restore = (target: number) => {
    const root = rootRef.value
    if (!root || !scroller) return
    const rect = root.getBoundingClientRect()
    const viewport = viewportOf(scroller)
    const scrollable = rect.height - viewport.height
    if (scrollable <= 0) return
    const delta = (viewport.top - rect.top) - target * scrollable
    if (scroller === window) window.scrollBy({ top: -delta })
    else (scroller as HTMLElement).scrollBy({ top: -delta })
  }

  const start = async (id: string) => {
    const current = ++generation
    await nextTick()
    const root = rootRef.value
    if (!root || current !== generation) return
    scroller = findScroller(root)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)

    restoring = true
    try {
      const saved = await loadFeedItemProgress(api.url, id, authStore?.token)
      if (current !== generation) return
      if (saved != null && saved > 0.01) {
        lastSaved = saved
        // 等图片和排版稳定后再定位，并且用户已经自己滚动过就不再打扰。
        await new Promise<void>((resolve) => {
          restoreTimer = window.setTimeout(resolve, RESTORE_DELAY_MS)
        })
        if (current !== generation) return
        if ((currentProgress() ?? 0) < 0.02) restore(saved)
      }
    } catch {
      // 读取失败不影响阅读。
    } finally {
      if (current === generation) restoring = false
    }
  }

  watch(
    () => [itemId.value, Boolean(authStore?.isAuthenticated)] as const,
    ([id, loggedIn]) => {
      flush()
      detach()
      lastSaved = null
      lastSeen = null
      restoring = false
      if (id && loggedIn) void start(id)
    },
    { immediate: true, flush: 'post' },
  )

  onBeforeUnmount(() => {
    flush()
    detach()
    generation++
  })
}
