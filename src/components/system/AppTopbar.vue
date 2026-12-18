<template>
  <header class="topbar" :class="{ 'topbar--auth': isAuthRoute, 'is-scrolled': isScrolled }">
    <div class="topbar-inner" :class="{ 'topbar-inner--auth': isAuthRoute }">
      <div class="brand-link" :class="{ 'brand-link--mobile-visible': !hasSidebar && !isAuthRoute }">
        <button
          v-if="hasSidebar && !isAuthRoute"
          class="topbar-collapse-btn"
          type="button"
          aria-label="Toggle sidebar"
          @click="toggleSidebar"
        >
          <PIcon name="menu" size="md" aria-hidden="true" />
        </button>
        <a href="/" class="brand-logo-link" @click.prevent="handleBrandClick">
          <img class="logo-image" src="/atoman-house.svg" alt="Atoman" />
          <span class="logo-block">
            <span class="logo-copy">
              <span class="logo-text">ATOMAN</span>
              <span class="logo-meta">
                <span v-if="appVersion" class="logo-version">{{ appVersion }}</span>
              </span>
            </span>
          </span>
        </a>
      </div>

      <button
        v-if="showMobileBack"
        type="button"
        class="mobile-back-btn"
        aria-label="返回上一页"
        title="返回上一页"
        data-testid="mobile-back-button"
        @click="goBack"
      >
        <PIcon name="arrow-left" size="md" aria-hidden="true" />
      </button>

      <MobileModuleSwitcher
        v-if="showMobileModuleSwitcher && !isAuthRoute"
        :label="mobileModuleLabel"
        :current-module="mobileModule"
        @navigate="requestLyricsClose"
      />

      <nav v-if="!isAuthRoute" class="nav" aria-label="主导航">
        <div class="nav-scroll">
          <RouterLink
            v-for="room in primaryNavRooms"
            :key="room.key"
            :to="moduleUrl(room.key)"
            class="nav-link"
            :class="{ active: isRoomActive(room.key) }"
            @click="handleModuleNavigation"
          >
            <span class="nav-link-name">{{ room.name }}</span>
          </RouterLink>
        </div>
        <!-- Keep the final two ordinary module tabs visible when account controls
             occupy extra space. Only the preceding modules scroll if needed. -->
        <div class="nav-tail">
          <RouterLink
            v-for="room in tailNavRooms"
            :key="room.key"
            :to="moduleUrl(room.key)"
            class="nav-link"
            :class="{ active: isRoomActive(room.key) }"
            @click="handleModuleNavigation"
          >
            <span class="nav-link-name">{{ room.name }}</span>
          </RouterLink>
        </div>
        <details
          v-if="collapsedNavRooms.length"
          ref="navMoreRef"
          class="nav-more"
          data-testid="topbar-nav-more"
        >
          <summary
            class="nav-link nav-more__trigger"
            :class="{ active: hasActiveCollapsedRoom }"
            aria-label="更多"
          >
            <span class="nav-link-name">更多</span>
            <PIcon name="chevron-down" size="xs" class="nav-more__chevron" aria-hidden="true" />
          </summary>
          <div class="nav-more__menu" role="menu">
            <RouterLink
              v-for="room in collapsedNavRooms"
              :key="room.key"
              :to="moduleUrl(room.key)"
              class="nav-more__item"
              :class="{ active: isRoomActive(room.key) }"
              role="menuitem"
              @click="handleModuleNavigation"
            >
              {{ room.name }}
            </RouterLink>
          </div>
        </details>
      </nav>

      <div class="nav-right">
        <div id="atoman-player-topbar" class="topbar-player-slot"></div>
        <div v-if="!isAuthRoute" class="topbar-search-slot">
          <AppTopbarGlobalSearch />
        </div>
        <button
          type="button"
          class="theme-toggle-btn"
          aria-label="切换主题"
          @click="toggleTheme"
        >
          <PIcon v-if="isDark" name="sun" size="md" />
          <PIcon v-else name="moon" size="md" />
        </button>
        <AppTopbarAuthControls v-if="showAuthControls" />
        <PButton v-else-if="!isAuthPage" to="/login" size="sm">登录</PButton>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter, useRoute } from 'vue-router'
import PIcon from '@/components/ui/PIcon.vue'
import { useSidebar } from '@/composables/useSidebar'
import { useAuthStore } from '@/stores/auth'
import { usePlayerPresenceStore } from '@/stores/playerPresence'
import { useSheetStore } from '@/stores/sheet'
import { useSiteAccessStore } from '@/stores/siteAccess'
import { useBlogSheets } from '@/composables/useBlogSheets'
import { useDetailsMenuAutoClose } from '@/composables/useDetailsMenuAutoClose'
import { moduleUrl } from '@/router/siteUrls'
import { isRoomRouteActive, moduleNavOrder, moduleRooms, topbarNavOrder, type ModuleRoomKey } from '@/config/moduleRooms'
import { appVersion } from '@/config/appVersion'
import { resolveSiteContext } from '@/router/siteContext'
import AppTopbarGlobalSearch from '@/components/system/AppTopbarGlobalSearch.vue'
import PButton from '@/components/ui/PButton.vue'

const { toggleSidebar } = useSidebar()
const hasSidebar = computed(() => route.matched.some((record) => record.meta.hasSidebar))

const router = useRouter()
const route = useRoute()

const isAuthRoute = computed(() => route.matched.some((record) => record.meta.authLayout))
const sheetStore = useSheetStore()
const blogSheets = useBlogSheets()
const playerPresence = usePlayerPresenceStore()
const MobileModuleSwitcher = defineAsyncComponent(() => import('@/components/system/MobileModuleSwitcher.vue'))
const AppTopbarAuthControls = defineAsyncComponent(() => import('@/components/system/AppTopbarAuthControls.vue'))
const showMobileModuleSwitcher = ref(false)
const navMoreRef = ref<HTMLDetailsElement | null>(null)
let mobileViewportQuery: MediaQueryList | null = null

useDetailsMenuAutoClose('.nav-more[open]')

const closeNavMoreMenu = () => {
  if (navMoreRef.value) navMoreRef.value.open = false
}

const handleBrandClick = () => {
  closeNavMoreMenu()
  requestLyricsClose()
  blogSheets.closeAll()
  if (sheetStore.stack.length > 0) {
    sheetStore.clearStack(true)
  }
  void router.push('/')
}

const requestLyricsClose = () => {
  playerPresence.requestLyricsClose()
}

const handleModuleNavigation = () => {
  closeNavMoreMenu()
  requestLyricsClose()
  blogSheets.closeAll()
  if (sheetStore.stack.length > 0) sheetStore.clearStack(false)
}

const authStore = useAuthStore()
const siteAccessStore = useSiteAccessStore()
const showAuthControls = computed(() => authStore.isAuthenticated && !!authStore.user)
const isAuthPage = computed(() => {
  const p = route.path
  return p === '/login' || p === '/register' || p === '/forgot-password'
})

const navRooms = computed(() => topbarNavOrder.filter((key) => siteAccessStore.isModuleVisible(key)).map((key) => moduleRooms[key]))
const secondaryNavRooms = computed(() => moduleNavOrder.filter((key) => !topbarNavOrder.includes(key) && siteAccessStore.isModuleVisible(key)).map((key) => moduleRooms[key]))
const orderedNavRooms = computed(() => {
  const rooms = [...navRooms.value, ...secondaryNavRooms.value]
  return [...rooms.filter((room) => !['papers','oracle'].includes(room.key)), ...rooms.filter((room) => ['papers','oracle'].includes(room.key))]
})
const collapsedNavKeys = new Set<ModuleRoomKey>(['podcast', 'forum'])
const primaryNavRooms = computed(() =>
  orderedNavRooms.value.filter(
    (room) => !['papers', 'oracle'].includes(room.key) && !collapsedNavKeys.has(room.key),
  ),
)
const collapsedNavRooms = computed(() =>
  orderedNavRooms.value.filter((room) => collapsedNavKeys.has(room.key)),
)
const tailNavRooms = computed(() =>
  orderedNavRooms.value.filter((room) => ['papers', 'oracle'].includes(room.key)),
)
const siteContext = computed(() => {
  const queryStart = route.fullPath.indexOf('?')
  const search = queryStart >= 0 ? route.fullPath.slice(queryStart) : ''
  return resolveSiteContext(window.location.hostname, search, route.path)
})

const isRoomActive = (key: ModuleRoomKey) => isRoomRouteActive(key, siteContext.value)
const hasActiveCollapsedRoom = computed(() =>
  collapsedNavRooms.value.some((room) => isRoomActive(room.key)),
)

const mobileModule = computed<ModuleRoomKey | null>(() => (
  siteContext.value.type === 'module' ? siteContext.value.module : null
))
const mobileModuleLabel = computed(() => {
  if (mobileModule.value) return moduleRooms[mobileModule.value].name
  if (route.path.startsWith('/studio')) return 'Studio'
  return '模块'
})

const detailRoutePattern = /^\/(?:feed\/item\/|music\/(?:artist|album|song|playlist)\/|forum\/topic\/|debate\/(?!search(?:\/|$)|me(?:\/|$)|rules(?:\/|$))[^/]+|timeline\/person\/|podcasts\/(?:show|episode)\/|videos\/(?:watch|collections)\/|posts\/(?:post|notes)\/)/
const showMobileBack = computed(() => !isAuthRoute.value && detailRoutePattern.test(route.path))

const goBack = () => {
  if (window.history.length > 1 && window.history.state?.back) {
    router.back()
    return
  }
  if (mobileModule.value) void router.push(moduleUrl(mobileModule.value))
}

const isDark = ref(false)
const isScrolled = ref(false)

const syncScrollState = () => {
  const mainContent = document.querySelector('.a-main-content')
  const mainScrolled = mainContent instanceof HTMLElement && mainContent.scrollTop > 0
  isScrolled.value = window.scrollY > 0 || mainScrolled
}

const handleScroll = (event: Event) => {
  const target = event.target
  if (target === document || target === window) {
    isScrolled.value = window.scrollY > 0
  } else if (target instanceof HTMLElement && target.classList.contains('a-main-content')) {
    isScrolled.value = target.scrollTop > 0
  }
}

const syncMobileViewport = (event?: MediaQueryListEvent) => {
  showMobileModuleSwitcher.value = mobileViewportQuery === null
    ? true
    : event?.matches ?? mobileViewportQuery.matches
}

onMounted(() => {
  isDark.value = document.documentElement.classList.contains('dark') || localStorage.getItem('theme') === 'dark'
  if (isDark.value) {
    document.documentElement.classList.add('dark')
  }
  window.addEventListener('scroll', handleScroll, { capture: true, passive: true })
  syncScrollState()

  mobileViewportQuery = window.matchMedia?.('(max-width: 720px)') ?? null
  syncMobileViewport()
  mobileViewportQuery?.addEventListener('change', syncMobileViewport)

})

onBeforeUnmount(() => {
  mobileViewportQuery?.removeEventListener('change', syncMobileViewport)
  window.removeEventListener('scroll', handleScroll, { capture: true })
})

watch(() => route.fullPath, () => {
  void nextTick(syncScrollState)
})

watch(isAuthRoute, (isAuthRoute, wasAuthRoute) => {
  if (wasAuthRoute && !isAuthRoute) {
    void authStore.restoreSession()
  }
})

const toggleTheme = (event: MouseEvent) => {
  const isSupported = typeof document.startViewTransition === 'function'
  
  const changeTheme = () => {
    isDark.value = !isDark.value
    if (isDark.value) {
      document.documentElement.classList.add('dark')
      localStorage.setItem('theme', 'dark')
    } else {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('theme', 'light')
    }
  }

  if (!isSupported) {
    changeTheme()
    return
  }

  const rect = (event.currentTarget as HTMLElement)?.getBoundingClientRect()
  const x = event.clientX || (rect ? rect.left + rect.width / 2 : window.innerWidth / 2)
  const y = event.clientY || (rect ? rect.top + rect.height / 2 : window.innerHeight / 2)
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  )

  const transition = document.startViewTransition(changeTheme)
  
  void transition.ready.then(() => {
    const clipPath = [
      `circle(0px at ${x}px ${y}px)`,
      `circle(${endRadius}px at ${x}px ${y}px)`
    ]
    document.documentElement.animate(
      {
        clipPath: isDark.value ? [...clipPath].reverse() : clipPath
      },
      {
        duration: 400,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        pseudoElement: isDark.value
          ? '::view-transition-old(root)'
          : '::view-transition-new(root)'
      }
    )
  })
}

</script>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: var(--a-z-navigation);
  background: var(--a-color-bg);
  height: var(--a-topbar-height);
}

.topbar::after {
  content: '';
  position: absolute;
  left: calc(50% + var(--a-sidebar-width, 0px) / 2);
  bottom: 0;
  width: 20px;
  height: 1px;
  transform: translateX(-50%);
  background: var(--a-color-fg);
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1), left 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.topbar.is-scrolled::after {
  width: calc((100% - var(--a-sidebar-width, 0px)) * 0.75);
}

:root.dark .topbar,
html.dark .topbar {
  background: var(--a-color-bg);
}
.topbar:has(.topbar-search-wrap.is-open),
.topbar:has(.notif-dropdown-wrap.is-open),
.topbar:has(.dropdown-wrap .dropdown),
.topbar:has(.nav-more[open]) {
  z-index: var(--a-z-global-menu);
}

.topbar--auth {
  background: var(--a-color-bg);
}
:root.dark .topbar--auth,
html.dark .topbar--auth {
  background: var(--a-color-bg);
}
.topbar-inner {
  padding: 0 2rem 0 0;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 0;
  width: 100%;
  min-width: 0;
}
.topbar-inner--auth {
  flex: 1;
  max-width: 1120px;
  margin: 0 auto;
  justify-content: space-between;
}
.brand-link {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
  /* 与侧边栏等宽，使 nav 左侧与内容区对齐 */
  min-width: var(--a-sidebar-width, 0px);
  padding: 0 2rem;
  box-sizing: border-box;
}
.brand-logo-link {
  display: flex;
  align-items: center;
  gap: 12px;
  text-decoration: none;
  color: var(--a-color-fg);
}
.logo-image {
  width: 40px;
  height: 40px;
  display: block;
  object-fit: contain;
  flex-shrink: 0;
}
.logo-text {
  font-weight: 500;
  font-size: 1.2rem;
  letter-spacing: 0;
}
.logo-block {
  min-width: 0;
}
.logo-copy {
  display: flex;
  flex-direction: column;
  line-height: 1;
}
.logo-meta {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  margin-top: 2px;
  min-width: 0;
}
.logo-version {
  font-size: 0.52rem;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--a-color-muted-soft);
  text-transform: uppercase;
}
.nav {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  min-width: 0;
}
.nav-scroll,
.nav-tail {
  display: flex;
  align-items: center;
  gap: inherit;
}
.nav-scroll {
  min-width: 0;
  flex: 0 1 auto;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.nav-scroll::-webkit-scrollbar {
  display: none;
}
.nav-tail {
  flex: 0 0 auto;
}
.nav-link {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  min-height: 2.25rem;
  padding: 0 0.75rem;
  border-radius: var(--a-radius-control);
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--a-color-muted);
  text-decoration: none;
  background: transparent;
  transition: color 0.2s ease, background-color 0.2s ease;
}
.nav-link-name {
  font-weight: 500;
  white-space: nowrap;
}
.nav-link:hover,
.nav-link.active {
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
  text-decoration: none;
}
.nav-sep { color: var(--a-color-border); }
.nav-link-sm {
  min-height: 2rem;
  display: inline-flex;
  align-items: center;
  padding: 0 0.625rem;
  border-radius: var(--a-radius-control);
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--a-color-muted-soft);
  text-decoration: none;
  transition: color 0.2s ease, background-color 0.2s ease;
}
.nav-link-sm:hover {
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
  text-decoration: none;
}
.nav-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-left: auto;
  min-width: 0;
  flex-shrink: 0;
  overflow: visible;
}

.topbar-player-slot:empty { display:none; }
.topbar-player-slot { flex:none;min-width:0; }
.topbar-search-slot {
  display: flex;
  align-items: center;
  flex: 0 0 9.375rem;
  min-width: 0;
}

/* Tablet navigation keeps its full click targets; global search becomes an icon. */
@media (min-width: 721px) and (max-width: 950px) {
  .topbar-inner {
    padding-right: 0.5rem;
  }
  .brand-link {
    padding-left: 1rem;
    padding-right: 0.5rem;
  }
  .nav {
    gap: 0.15rem;
  }
  .nav-link {
    padding-inline: 0.25rem;
    font-size: 0.8125rem;
  }
  .nav-right {
    gap: 0.25rem;
  }
  .topbar-search-slot {
    flex: 0 0 2.25rem;
  }
}

@media (max-width: 1280px) {
  .topbar-inner {
    padding-right: 1rem;
  }

  .brand-link {
    min-width: auto;
    padding-right: 1rem;
  }
}

.mobile-back-btn {
  display: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--a-color-fg);
  cursor: pointer;
}

.mobile-back-btn:hover,
.mobile-back-btn:focus-visible {
  background: var(--a-color-surface-muted);
}

@media (max-width: 720px) {
  .mobile-back-btn {
    display: inline-flex;
  }

  .topbar-inner {

    padding: 0 1rem 0 0;
    gap: 0;
  }

  .brand-link {
    display: none;
  }

  .brand-link--mobile-visible {
    display: flex;
    min-width: 0;
    padding: 0 0.75rem;
  }

  .brand-link--mobile-visible .logo-image {
    width: 36px;
    height: 36px;
  }

  .brand-link--mobile-visible .logo-meta {
    display: none;
  }

  .mobile-module-switcher {
    display: inline-flex;
  }

  .nav {
    display: none;
  }

  .nav-right {
    gap: 0.35rem;
    overflow: visible;
  }

  .topbar-search-slot {
    flex: 0 0 2.25rem;
  }
}

@media (max-width: 420px) {
  .topbar-inner {
    padding-right: 0.5rem;
  }

  .brand-link {
    padding-inline: 0.5rem;
  }

}

.nav-more {
  position: relative;
  flex-shrink: 0;
}

.nav-more__trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  list-style: none;
  cursor: pointer;
}

.nav-more__chevron {
  transition: transform 0.16s ease;
}

.nav-more[open] .nav-more__chevron {
  transform: rotate(180deg);
}

.nav-more__trigger::-webkit-details-marker {
  display: none;
}

.nav-more__menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  min-width: 7.5rem;
  padding: 0.35rem;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  background: var(--a-color-bg);
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  z-index: var(--a-z-global-menu);
}

.nav-more__item {
  display: block;
  padding: 0.4rem 0.65rem;
  border-radius: var(--a-radius-control);
  color: var(--a-color-text);
  text-decoration: none;
  font-size: 0.84rem;
  white-space: nowrap;
}

.nav-more__item:hover,
.nav-more__item.active {
  background: var(--a-color-surface-muted);
  color: var(--a-color-primary);
}

.topbar-collapse-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--a-color-fg);
  cursor: pointer;
  padding: 0;
  width: var(--a-control-height-md);
  height: var(--a-control-height-md);
  border-radius: var(--a-radius-control);
  margin-right: 8px;
  margin-left: -12px;
  transition: background-color 0.2s ease;
  flex-shrink: 0;
}

.topbar-collapse-btn:hover {
  background-color: var(--a-color-surface-muted);
}

.theme-toggle-btn {
  border: 0;
  background: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--a-control-height-md);
  height: var(--a-control-height-md);
  padding: 0;
  border-radius: var(--a-radius-control);
  color: var(--a-color-text);
  transition: background-color 0.2s;
  margin-right: 0;
}
.theme-toggle-btn:hover {
  background: var(--a-color-surface-muted);
}

/* Signed-in users have a wider account action group. Compact the module row
   first, then allow only the leading tabs to scroll, never the final pair. */
@media (min-width: 721px) and (max-width: 1600px) {
  .topbar:has(.user-btn) .nav { gap: 0.2rem; }
  .topbar:has(.user-btn) .nav-link { padding-inline: 0.35rem; font-size: 0.8125rem; }
}
@media (min-width: 721px) and (max-width: 1130px) {
  .nav { gap: 0.2rem; }
  .nav-link { padding-inline: 0.35rem; font-size: 0.8rem; }
}
@media (min-width: 721px) and (max-width: 1280px) {
  .topbar:has(.user-btn) .topbar-search-slot { flex: 0 0 2.25rem; }
  .topbar:has(.user-btn) .topbar-search-slot :deep(.search-pill) {
    width: 2.25rem;
    min-width: 2.25rem;
    padding: 0;
    gap: 0;
    justify-content: center;
  }
  .topbar:has(.user-btn) .topbar-search-slot :deep(.search-pill-text),
  .topbar:has(.user-btn) .topbar-search-slot :deep(.search-pill-kbd) {
    display: none;
  }
}
@media (max-width: 420px) {
  .topbar-collapse-btn {
    margin-left: 0;
  }

  .nav-right {
    gap: 0;
  }

  .theme-toggle-btn {
    margin-right: 0;
  }
}
</style>
