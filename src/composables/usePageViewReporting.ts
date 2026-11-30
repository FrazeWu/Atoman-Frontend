import { type Ref, watch } from 'vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { apiRequest } from '@/api/client'

interface UsePageViewReportingOptions {
  route: RouteLocationNormalizedLoaded
  isAuthRoute: Ref<boolean>
  apiUrl: string
  beforeVisit?: () => Promise<unknown>
}

/** Coordinates SPA visit pings and GA page views without duplicating the initial idle report. */
export function usePageViewReporting({
  route,
  isAuthRoute,
  apiUrl,
  beforeVisit,
}: UsePageViewReportingOptions) {
  let hasReportedPageView = false

  const reportAnalyticsPageView = () => {
    if (isAuthRoute.value) return
    const ga = window.gtag
    if (typeof ga === 'function') {
      ga('event', 'page_view', {
        page_path: route.fullPath,
        page_location: window.location.href,
      })
    }
  }

  const reportPageView = (sendAnalytics = true) => {
    if (isAuthRoute.value) return
    hasReportedPageView = true
    const dispatchVisit = () =>
      apiRequest(`${apiUrl}/site/visits`, { method: 'POST', keepalive: true })
    if (beforeVisit) {
      // 等待已有会话恢复，避免携带登录 cookie 却尚无 CSRF token 的首访请求。
      void Promise.resolve(beforeVisit()).then(dispatchVisit).catch(() => {})
    } else {
      void Promise.resolve(dispatchVisit()).catch(() => {})
    }
    if (sendAnalytics) {
      reportAnalyticsPageView()
    }
  }

  const reportDeferredInitialPageView = () => {
    if (!hasReportedPageView) {
      reportPageView(false)
    }
  }

  watch(() => route.fullPath, () => reportPageView())

  return {
    reportPageView,
    reportDeferredInitialPageView,
    reportAnalyticsPageView,
  }
}
