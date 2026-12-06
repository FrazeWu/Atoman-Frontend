import type { RouteLocationRaw, Router } from 'vue-router'

export const STUDIO_EDITOR_OVERLAY_PATTERNS: readonly RegExp[] = [
  /^\/studio\/(?:manage\/)?[^/]+\/(?:new|edit)(?:\/|$)/,
]

export function normalizeAppHistoryBackPath(back: unknown): string {
  if (typeof back !== 'string') return ''
  return back.split(/[?#]/, 1)[0] || ''
}

export function canBackOutOfOverlay(
  blockedBackPatterns: readonly RegExp[] = [],
): boolean {
  if (typeof window === 'undefined' || window.history.length <= 1) return false
  const back = window.history.state?.back
  if (typeof back !== 'string' || !back) return false
  const backPath = normalizeAppHistoryBackPath(back)
  if (!backPath) return false
  return !blockedBackPatterns.some((pattern) => pattern.test(backPath))
}

export function closeOverlayWithHistoryFallback(
  router: Pick<Router, 'back' | 'replace'>,
  fallback: RouteLocationRaw,
  blockedBackPatterns: readonly RegExp[] = [],
) {
  if (canBackOutOfOverlay(blockedBackPatterns)) {
    router.back()
    return
  }
  void router.replace(fallback)
}
