<template>
  <div :class="['app-shell', { 'has-sidebar': hasSidebar }]">
      <a href="#main-content" class="skip-to-content">跳至正文</a>
      <AppTopbar />
      <main id="main-content" :class="[
        'app-main',
        { 'app-main--auth': isAuthRoute },
        { 'detail-exit': transition.isExiting },
        { 'detail-entry': transition.isEntering },
      ]" :aria-busy="transition.isModuleNavigation || transition.isExiting || transition.isEntering" @transitionend.self="transition.completeExit">
        <div v-if="transition.isModuleNavigation" class="app-route-progress" aria-hidden="true" />
        <ErrorBoundary>
          <RouterView v-slot="{ Component, route: viewRoute }">
            <Transition
              :name="transition.isModuleNavigation ? 'module-slide' : ''"
              @after-enter="transition.finishModuleNavigation"
            >
              <component
                :is="Component"
                :key="viewRoute.matched[0]?.path || viewRoute.fullPath"
              />
            </Transition>
          </RouterView>
        </ErrorBoundary>
      </main>
      <BlogSheetStack />
      <SiteFooter v-if="showDeferredShell && !isAuthRoute && !hideFooter" />
      <AudioPlayer v-if="hasActiveTrack" />
      <PShortcutHints v-if="!isAuthRoute" :hide-trigger="hideShortcutTrigger" />
      <PToastHost />
      <PSafeLinkModal />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { usePageViewReporting } from '@/composables/usePageViewReporting'
import { useApiUrl } from '@/composables/useApiUrl'
import AppTopbar from '@/components/system/AppTopbar.vue'
import ErrorBoundary from '@/components/system/ErrorBoundary.vue'
import { moduleRooms } from '@/config/moduleRooms'
import { moduleUrl } from '@/router/siteUrls'
import PShortcutHints from '@/components/ui/PShortcutHints.vue'
import PToastHost from '@/components/ui/PToastHost.vue'
import PSafeLinkModal from '@/components/ui/PSafeLinkModal.vue'
import { usePlayerPresenceStore } from '@/stores/playerPresence'
import { providePlayerPresentation, resolvePlayerRoutePresentation } from '@/composables/music/usePlayerPresentation'
import { useUIStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useSiteAccessStore } from '@/stores/siteAccess'
import { useTransitionStore } from '@/stores/transition'
import { useTransitionRelay } from '@/composables/useTransitionRelay'
import { useKeyboardShortcuts, type KeyboardShortcut } from '@/composables/useKeyboardShortcuts'
import { scheduleGoogleAnalytics } from '@/utils/analytics'
import { scheduleIdleTask } from '@/utils/scheduleIdleTask'
import { clearRouteFallbackTitle, resetRoutePageMeta } from '@/composables/usePageMeta'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

const AudioPlayer = defineAsyncComponent(() => import('@/components/music/AudioPlayer.vue'))
const BlogSheetStack = defineAsyncComponent(() => import('@/components/blog/BlogSheetStack.vue'))
const SiteFooter = defineAsyncComponent(() => import('@/components/system/SiteFooter.vue'))

const route = useRoute()
const playerPresence = usePlayerPresenceStore()
const uiStore = useUIStore()
const authStore = useAuthStore()
const siteAccessStore = useSiteAccessStore()
const transition = useTransitionStore()
const { checkRelay } = useTransitionRelay()
const apiUrl = useApiUrl()

const hasSidebar = computed(() => route.matched.some((record) => record.meta.hasSidebar))
const isAuthRoute = computed(() => route.matched.some((record) => record.meta.authLayout))
const hideFooter = computed(() => route.matched.some((record) => record.meta.hideFooter === true))
const hideShortcutTrigger = computed(() => route.matched.some((record) => record.meta.hideShortcutTrigger === true))
const hasActiveTrack = computed(() => playerPresence.hasCurrentTrack)
const showDeferredShell = ref(false)
const presentation = providePlayerPresentation(computed(()=>resolvePlayerRoutePresentation(route)),hasActiveTrack)

watch([hasActiveTrack,presentation.mode], ([active,mode]) => {
  if (typeof document !== 'undefined') {
    if (active) {
      document.documentElement.dataset.playerActive = 'true'
      document.documentElement.dataset.playerPinned = String(mode==='full'||mode==='cover')
      document.documentElement.dataset.playerPresentation = mode
    } else {
      delete document.documentElement.dataset.playerActive
      delete document.documentElement.dataset.playerPinned
      delete document.documentElement.dataset.playerPresentation
    }
  }
}, { immediate: true, flush: "sync" })

const globalShortcuts = computed<KeyboardShortcut[]>(() => [
  { key: 'h', description: '聚焦侧边栏', handler: () => uiStore.focusSidebar() },
  { key: 'l', description: '聚焦内容区', handler: () => uiStore.focusContent() },
  { key: '?', shift: true, description: '打开快捷键说明', handler: () => uiStore.openShortcutHelp() },
])

useKeyboardShortcuts(globalShortcuts)

const { reportDeferredInitialPageView, reportAnalyticsPageView } = usePageViewReporting({
  route,
  isAuthRoute,
  apiUrl,
  beforeVisit: () => authStore.restoreSession(),
})

let cancelIdleWork = () => {}

onMounted(() => {
  cancelIdleWork = scheduleIdleTask(() => {
    showDeferredShell.value = true
    reportDeferredInitialPageView()
    scheduleGoogleAnalytics(reportAnalyticsPageView)
    if (localStorage.getItem('atoman_transition_relay')) {
      checkRelay()
    }
    void siteAccessStore.load().catch(() => {})
  }, 5000, 8000)
})

const routeTitleForPath = (path: string): string => {
  const matchedRoom = Object.values(moduleRooms).find((room) => {
    const base = moduleUrl(room.key)
    return path === base || path.startsWith(`${base}/`)
  })
  if (matchedRoom) return `${matchedRoom.name} · Atoman`
  if (path.startsWith('/search')) return '搜索 · Atoman'
  if (path.startsWith('/inbox') || path.startsWith('/messages')) return '消息 · Atoman'
  if (path.startsWith('/mail')) return '邮件 · Atoman'
  if (path.startsWith('/studio')) return 'Studio · Atoman'
  if (path.startsWith('/me')) return '我的 · Atoman'
  if (path.startsWith('/login')) return '登录 · Atoman'
  return 'Atoman | 订阅、阅读与音乐空间'
}

watch(
  () => route.path,
  (path) => {
    if (typeof document === 'undefined') return
    resetRoutePageMeta(routeTitleForPath(path))
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  clearRouteFallbackTitle()
  cancelIdleWork()
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.playerActive
    delete document.documentElement.dataset.playerPinned
    delete document.documentElement.dataset.playerPresentation
  }
})
</script>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  position: relative;
}

.skip-to-content {
  position: absolute;
  left: -9999px;
  top: 0;
  z-index: calc(var(--a-z-global-menu, 100) + 20);
  padding: 0.5rem 0.9rem;
  background: var(--a-color-primary);
  color: var(--a-color-primary-contrast);
  font-size: 0.875rem;
  text-decoration: none;
  border-radius: var(--a-radius-control);
}

.skip-to-content:focus {
  left: 0.75rem;
  top: 0.75rem;
}

@keyframes app-content-reveal {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.app-main {
  flex: 1 0 auto;
  background: var(--a-color-bg);
  position: relative;
  padding-bottom: var(--a-content-bottom-offset, 0px);
  animation: app-content-reveal 260ms var(--a-motion-ease-enter, cubic-bezier(0.22, 1, 0.36, 1)) both;
  transition:
    opacity var(--a-motion-detail-exit) var(--a-motion-ease-exit),
    transform var(--a-motion-detail-exit) var(--a-motion-ease-exit);
}

@media (prefers-reduced-motion: reduce) {
  .app-main {
    animation: none;
  }
}

.module-slide-enter-active,
.module-slide-leave-active {
  transition:
    opacity var(--a-motion-state) var(--a-motion-ease-enter),
    transform var(--a-motion-navigation) var(--a-motion-ease-enter);
  will-change: opacity, transform;
}

.module-slide-enter-from {
  opacity: 0;
  transform: translateX(44px);
}

.module-slide-leave-active {
  position: absolute;
  inset: 0;
  width: 100%;
}

.module-slide-leave-to {
  opacity: 0;
  transform: translateX(-44px);
}

.detail-exit {
  opacity: 0;
  transform: translateY(-12px);
  pointer-events: none;
  will-change: opacity, transform;
}

.detail-entry {
  animation: detail-entry var(--a-motion-detail-entry) var(--a-motion-ease-enter) both;
  will-change: opacity, transform;
}

@keyframes detail-entry {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.app-route-progress {
  position: fixed;
  top: 0;
  right: 0;
  left: var(--a-sidebar-width);
  z-index: calc(var(--a-z-navigation) + 1);
  height: 2px;
  background: var(--a-color-primary);
  transform-origin: left center;
  animation: app-route-progress 900ms var(--a-motion-ease-enter) infinite;
  pointer-events: none;
}

@keyframes app-route-progress {
  0% { transform: scaleX(0.05); opacity: 0.7; }
  50% { transform: scaleX(0.62); opacity: 1; }
  100% { transform: scaleX(1); opacity: 0.75; }
}

.app-main--auth {
  padding-bottom: 0;
  background: var(--a-color-bg);
}

@media (max-width: 767px) {
  .app-route-progress {
    display: none;
  }
}

</style>
