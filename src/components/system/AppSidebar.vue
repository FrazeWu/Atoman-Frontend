<template>
  <PSidebar>
    <!-- 1. FEED MODULE SIDEBAR -->
    <template v-if="currentModule === 'feed'">
      <PSidebarItem
        v-for="(item, index) in feedNavItems"
        :key="item.to"
        :to="item.to"
        :index="index + 1"
        :icon="item.icon"
        :is-focused="Boolean(uiStore && uiStore.focusedSection === 'sidebar' && focusedSidebarIndex === index)"
        :exact="item.exact"
        router-active
      >
        {{ item.label }}
      </PSidebarItem>
    </template>

    <!-- 2. BLOG MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'blog'">
      <PSidebarItem
        v-for="(item, index) in blogNavItems"
        :key="item.to"
        :to="item.to"
        :index="index + 1"
        :icon="item.icon"
        :exact="item.exact"
        :active="item.active?.()"
        :router-active="item.routerActive ?? true"
        :is-focused="isSidebarFocused(index)"
      >
        {{ item.label }}
      </PSidebarItem>
    </template>

    <!-- 3. BOOKS MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'books'">
      <PSidebarItem
        v-for="(item, index) in booksNavItems"
        :key="item.to"
        :to="item.to"
        :index="index + 1"
        :icon="item.icon"
        :exact="item.exact"
        router-active
        :is-focused="isSidebarFocused(index)"
      >
        {{ item.label }}
      </PSidebarItem>
    </template>

    <template v-else-if="currentModule === 'oracle'">
      <PSidebarItem
        v-for="(item, index) in oracleNavItems"
        :key="item.to"
        :to="item.to"
        :index="index + 1"
        :icon="item.icon"
        :active="item.active(route?.path ?? '', typeof route?.query?.from === 'string' ? route.query.from : undefined)"
        :is-focused="isSidebarFocused(index)"
      >
        {{ item.label }}
      </PSidebarItem>
    </template>
    <template v-else-if="currentModule === 'movies'">
      <PSidebarItem v-for="(item,index) in moviesNavItems" :key="item.to" :to="item.to" :index="index+1" :icon="item.icon" :exact="item.exact" :active="route?.path===item.to" :is-focused="isSidebarFocused(index)">
        {{ item.label }}
      </PSidebarItem>
    </template>

    <!-- 4. MUSIC MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'music'">
      <PSidebarItem
        v-for="(item, index) in visibleMusicNavItems"
        :key="item.to"
        :to="item.to"
        :index="index + 1"
        :icon="item.icon"
        :exact="item.exact"
        :active="item.active?.(route?.path ?? '')"
        router-active
        :is-focused="isSidebarFocused(index)"
      >
        {{ item.label }}
      </PSidebarItem>
    </template>

    <!-- 4. FORUM MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'forum' && forumStore">
      <PSidebarItem
        :to="moduleUrl('forum')"
        index="1"
        :icon="MessageSquare"
        :active="Boolean(route && route.path.replace(/\/+$/, '') === moduleUrl('forum') && !$route.query.category_id && !$route.query.tag)"
        exact
        :is-focused="isSidebarFocused(0)"
      >
        所有话题
      </PSidebarItem>
      <template v-if="forumStore.categories.length > 0">
        <div v-if="!sidebarCollapsed" class="p-sidebar-divider" />
        <div class="p-sidebar-label">分类</div>
        <PSidebarItem
          v-for="(cat, index) in forumStore.categories"
          :key="cat.id"
          :icon="sidebarCollapsed ? Folder : undefined"
          :active="Boolean(route && $route.query.category_id === String(cat.id))"
          :is-focused="isSidebarFocused(index + 1)"
          @click="selectCategory(cat.id)"
        >
          <span class="sidebar-cat-row">
            <span class="sidebar-cat-dot" :style="{ background: cat.color || 'var(--a-color-fg)' }" />
            <span class="sidebar-cat-name">{{ cat.name }}</span>
            <span class="sidebar-cat-count a-label">{{ cat.topic_count || 0 }}</span>
          </span>
        </PSidebarItem>
      </template>
      <template v-if="!sidebarCollapsed && popularTags.length > 0">
        <div class="p-sidebar-divider" />
        <div class="p-sidebar-label">热门标签</div>
        <div style="padding:0.5rem 2rem;display:flex;flex-wrap:wrap;gap:0.35rem">
          <button
            v-for="tag in popularTags"
            :key="tag"
            class="forum-sidebar-tag"
            :class="{ active: Boolean(route && $route.query.tag === tag) }"
            @click="selectTag(tag)"
          >
            {{ tag }}
          </button>
        </div>
      </template>
    </template>

    <!-- 5. DEBATE MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'debate'">
      <PSidebarItem
        to="/debate"
        :index="1"
        :icon="Scale"
        :active="Boolean(route && !$route.query.status)"
        exact
        :is-focused="isSidebarFocused(0)"
      >
        全部辩题
      </PSidebarItem>
      <PSidebarItem
        to="/debate?status=archived"
        :index="2"
        :icon="Archive"
        :active="Boolean(route && $route.query.status === 'archived')"
        :is-focused="isSidebarFocused(1)"
      >
        已归档
      </PSidebarItem>
      <PSidebarItem
        to="/debate/rules"
        :index="3"
        :icon="BookOpen"
        :active="Boolean(route && route.path === '/debate/rules')"
        :is-focused="isSidebarFocused(2)"
      >
        规则
      </PSidebarItem>
    </template>

    <!-- 6. TIMELINE MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'timelines'">
      <PSidebarItem to="/timeline" :index="1" :icon="Clock" exact router-active :is-focused="isSidebarFocused(0)">
        我的
      </PSidebarItem>
      <PSidebarItem to="/timeline?scope=public" :index="2" :icon="Globe" :active="Boolean(route && route.path === '/timeline' && route.query.scope === 'public')" router-active :is-focused="isSidebarFocused(1)">
        公开
      </PSidebarItem>
      <PSidebarItem to="/history" :index="3" :icon="BookOpen" router-active :is-focused="isSidebarFocused(2)">
        纪年
      </PSidebarItem>
    </template>

    <!-- 6B. HISTORY (CHRONICLE) MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'timeline'">
      <PSidebarItem to="/history" :index="1" :icon="Clock" exact router-active :is-focused="isSidebarFocused(0)">
        纪年
      </PSidebarItem>
      <PSidebarItem to="/history/map" :index="2" :icon="Globe" router-active :is-focused="isSidebarFocused(1)">
        地球
      </PSidebarItem>
      <PSidebarItem
        to="/history/persons"
        :index="3"
        :icon="Users"
        :active="Boolean(route && (route.path.startsWith('/history/persons') || route.path.startsWith('/history/person/')))"
        router-active
        :is-focused="isSidebarFocused(2)"
      >
        人物
      </PSidebarItem>
      <PSidebarItem
        to="/history/wiki"
        :index="4"
        :icon="BookOpen"
        :active="Boolean(route && (route.path.startsWith('/history/wiki') || route.path.startsWith('/history/events') || route.path.startsWith('/history/gazetteer') || route.path.startsWith('/history/import')))"
        router-active
        :is-focused="isSidebarFocused(3)"
      >
        史料库
      </PSidebarItem>
      <PSidebarItem to="/history/recent-changes" :index="5" :icon="History" router-active :is-focused="isSidebarFocused(4)">
        协编记录
      </PSidebarItem>
    </template>

    <!-- 7. STUDIO MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'studio'">
      <PSidebarItem to="/studio" :index="1" :icon="LayoutDashboard" exact router-active :is-focused="isSidebarFocused(0)">
        概览
      </PSidebarItem>
      <PSidebarItem
        to="/studio/manage/channel"
        :index="2"
        :icon="Settings2"
        :active="Boolean(route && route.path.startsWith('/studio/manage'))"
        router-active
        :is-focused="isSidebarFocused(1)"
      >
        管理
      </PSidebarItem>
      <PSidebarItem to="/studio/blog" :index="3" :icon="FileText" router-active :is-focused="isSidebarFocused(2)">
        博客
      </PSidebarItem>
      <PSidebarItem to="/studio/podcast" :index="4" :icon="Mic2" router-active :is-focused="isSidebarFocused(3)">
        播客
      </PSidebarItem>
      <PSidebarItem to="/studio/video" :index="5" :icon="Video" router-active :is-focused="isSidebarFocused(4)">
        视频
      </PSidebarItem>
    </template>

    <!-- 8. PODCAST MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'podcast'">
      <PSidebarItem to="/podcasts" :index="1" :icon="Mic" exact router-active :is-focused="isSidebarFocused(0)">
        播客大厅
      </PSidebarItem>
      <PSidebarItem to="/podcasts/subscriptions" :index="2" :icon="Rss" router-active :is-focused="isSidebarFocused(1)">
        订阅
      </PSidebarItem>
    </template>

    <!-- 9. VIDEO MODULE SIDEBAR -->
    <template v-else-if="currentModule === 'video'">
      <PSidebarItem to="/videos" :index="1" :icon="Compass" exact router-active :is-focused="isSidebarFocused(0)">
        探索
      </PSidebarItem>
      <PSidebarItem to="/videos/subscriptions" :index="2" :icon="Rss" router-active :is-focused="isSidebarFocused(1)">
        订阅
      </PSidebarItem>
      <PSidebarItem to="/videos/favorites" :index="3" :icon="Bookmark" router-active :is-focused="isSidebarFocused(2)">
        收藏
      </PSidebarItem>
    </template>

    <!-- UNIFIED BOTTOM SLOT -->
    <template #bottom>
      <SubscriptionHubSidebarTree
        v-if="showSubscriptionHubSidebar"
        id-prefix="desktop"
        :tree="subscriptionHubTree"
        :active-type="activeHubType"
        :active-group-id="activeHubGroupId"
        :active-membership-id="activeHubMembershipId"
        :fixed-type="subscriptionSidebarType"
        :loading="loadingSubscriptionHubTree"
        :error="subscriptionHubTreeError"
        :collapsed="sidebarCollapsed"
        @select-context="selectSubscriptionHubContext"
        @manage="openSubscriptionManagement"
        @retry="reloadSubscriptionHubTree"
      />
      <MusicSidebarPlaylists
        v-else-if="currentModule === 'music'"
        :collapsed="sidebarCollapsed"
      />
    </template>
  </PSidebar>
</template>

<script setup lang="ts">
import { computed, watch, type Component } from 'vue'
import { useRoute, useRouter, type RouteLocationNormalizedLoaded, type Router } from 'vue-router'
import { getActivePinia } from 'pinia'
import {
  Archive,
  BookOpen,
  Bookmark,
  Clock,
  Compass,
  FileText,
  Folder,
  Globe,
  History,
  LayoutDashboard,
  Library,
  MessageSquare,
  Mic,
  Mic2,
  Rss,
  Scale,
  Search,
  Settings2,
  Tags,
  Users,
  Video,
  Film,
  Tv,
  Star,
} from 'lucide-vue-next'

import PSidebar from '@/components/ui/PSidebar.vue'
import PSidebarItem from '@/components/ui/PSidebarItem.vue'
import SubscriptionHubSidebarTree from '@/components/feed/SubscriptionHubSidebarTree.vue'
import MusicSidebarPlaylists from '@/components/music/MusicSidebarPlaylists.vue'

import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useUIStore } from '@/stores/ui'
import { useForumStore } from '@/stores/forum'

import { useSidebar } from '@/composables/useSidebar'
import { useKeyboardList } from '@/composables/useKeyboardList'
import { modulePathUrl, moduleUrl } from '@/router/siteUrls'
import type { SubscriptionHubSelection, SubscriptionHubType } from '@/types'

const props = defineProps<{
  module?: string
}>()

// Safe store retrieval
const pinia = getActivePinia()
const authStore = pinia ? useAuthStore() : null
const feedStore = pinia ? useFeedStore() : null
const uiStore = pinia ? useUIStore() : null
const forumStore = pinia ? useForumStore() : null

// Safe route retrieval
let route: RouteLocationNormalizedLoaded | null = null
let router: Router | null = null
try {
  route = useRoute()
  router = useRouter()
} catch (e) {
  // Silent fallback in test environments
}

const { sidebarCollapsed } = useSidebar()

// 1. Module detection
const currentModule = computed(() => {
  if (props.module) return props.module
  if (!route || !route.path) return 'feed'
  const path = route.path
  if (path.startsWith('/posts')) return 'blog'
  if (path.startsWith('/oracle')) return 'oracle'
  if (path.startsWith('/books')) return 'books'
  if (path.startsWith('/music')) return 'music'
  if (path.startsWith('/forum')) return 'forum'
  if (path.startsWith('/debate')) return 'debate'
  if (path.startsWith('/history')) return 'timeline'
  if (path.startsWith('/timeline')) return 'timelines'
  if (path.startsWith('/studio')) return 'studio'
  if (path.startsWith('/podcasts')) return 'podcast'
  if (path.startsWith('/videos')) return 'video'
  return 'feed'
})

const subscriptionTypesByModule: Partial<Record<string, SubscriptionHubType>> = {
  feed: 'all',
  blog: 'blog',
  podcast: 'podcast',
  video: 'video',
}

const subscriptionSidebarType = computed<SubscriptionHubType | null>(() =>
  subscriptionTypesByModule[currentModule.value] ?? null,
)
const showSubscriptionHubSidebar = computed(() => Boolean(
  authStore?.isAuthenticated
  && (currentModule.value === 'feed' || subscriptionSidebarType.value),
))

// 2. Feed Navigation Items & Logic
const feedNavItems = [
  { to: modulePathUrl('feed', '/explore'), label: '发现', icon: Compass, exact: false },
  { to: modulePathUrl('feed', '/subscriptions'), label: '订阅', icon: Rss },
  { to: modulePathUrl('feed', '/starred'), label: '收藏', icon: Bookmark },
]

const subscriptionHubTree = computed(() => feedStore ? feedStore.subscriptionHubTree : { types: [] })
const loadingSubscriptionHubTree = computed(() => feedStore?.loadingSubscriptionHubTree ?? false)
const subscriptionHubTreeError = computed(() => feedStore?.subscriptionHubTreeError ?? '')

const isSubscriptionHubType = (value: unknown): value is SubscriptionHubType =>
  value === 'all' || value === 'podcast' || value === 'video' || value === 'blog' || value === 'rss'

const activeHubType = computed<SubscriptionHubType | null>(() => {
  if (subscriptionSidebarType.value) return subscriptionSidebarType.value
  const value = route?.query.hub_type
  return isSubscriptionHubType(value) ? value : null
})
const activeHubGroupId = computed(() => (route && typeof route.query.hub_group_id === 'string') ? route.query.hub_group_id : null)
const activeHubMembershipId = computed(() => (route && typeof route.query.hub_membership_id === 'string') ? route.query.hub_membership_id : null)

const subscriptionModulePaths: Partial<Record<SubscriptionHubType, string>> = {
  blog: '/posts/subscriptions',
  podcast: '/podcasts/subscriptions',
  video: '/videos/subscriptions',
}

const selectSubscriptionHubContext = (selection: SubscriptionHubSelection) => {
  if (!router || !route) return

  const modulePath = subscriptionModulePaths[selection.subscriptionType]
  if (modulePath && subscriptionSidebarType.value === selection.subscriptionType) {
    void router.push({
      path: modulePath,
      query: {
        ...route.query,
        hub_type: undefined,
        hub_group_id: selection.groupId,
        hub_membership_id: selection.membershipId,
      },
    })
    return
  }

  void router.push({
    path: '/feed/subscriptions',
    query: {
      ...route.query,
      source_id: undefined,
      group_id: undefined,
      hub_type: selection.subscriptionType,
      hub_group_id: selection.groupId,
      hub_membership_id: selection.membershipId,
      q: undefined,
      sort: undefined,
      merge_duplicates: undefined,
      page: undefined,
    },
  })
}

const openSubscriptionManagement = () => {
  if (!router || !authStore?.user?.username) return
  void router.push({
    path: `/users/${authStore.user.username}/settings`,
    hash: '#modules',
  })
}

const reloadSubscriptionHubTree = () => {
  if (feedStore) void feedStore.fetchSubscriptionHubTree()
}

watch(
  [subscriptionSidebarType, () => authStore?.isAuthenticated, () => authStore?.token],
  ([type, isAuthenticated]) => {
    if (currentModule.value === 'feed' || !type || !isAuthenticated || !feedStore) return
    if (feedStore.loadingSubscriptionHubTree || feedStore.subscriptionHubTree.types.length > 0) return
    void feedStore.fetchSubscriptionHubTree()
  },
  { immediate: true },
)

// 3. Blog Navigation Items
const blogNavItems: { to: string; label: string; icon: Component; exact?: boolean; active?: () => boolean; routerActive?: boolean }[] = [
  { to: '/posts', label: '发现', icon: Compass, exact: true },
  { to: '/posts/articles', label: '博文', icon: FileText },
  { to: '/posts/notes', label: '短笺', icon: MessageSquare },
  { to: '/posts/subscriptions', label: '订阅', icon: Rss },
  { to: '/posts/bookmarks', label: '收藏', icon: Bookmark },
]

// 4. Books Navigation Items
const booksNavItems: { to: string; label: string; icon: Component; exact?: boolean }[] = [
  { to: moduleUrl('books'), label: '发现', icon: Compass, exact: true },
  { to: modulePathUrl('books', '/lists'), label: '书单', icon: BookOpen },
  { to: modulePathUrl('books', '/library'), label: '书架', icon: Library },
  { to: modulePathUrl('books', '/notes'), label: '笔记', icon: FileText },
]

// 5. Music Navigation Items
const musicNavItems: { to: string; label: string; icon: Component; exact?: boolean; authOnly?: boolean; active?: (path: string) => boolean }[] = [
  { to: modulePathUrl('music', '/discover'), label: '发现', icon: Compass, active: path => path === '/music' || path === '/music/discover' },
  { to: modulePathUrl('music', '/tags'), label: '标签', icon: Tags },
  { to: modulePathUrl('music', '/artists'), label: '艺人', icon: Users },
  { to: modulePathUrl('music', '/bookmarks'), label: '收藏', icon: Bookmark },
  { to: modulePathUrl('music', '/history'), label: '历史', icon: History },
  { to: modulePathUrl('music', '/imports'), label: '导入', icon: Archive, authOnly: true },
]
const visibleMusicNavItems = computed(() =>
  musicNavItems.filter(item => !item.authOnly || authStore?.isAuthenticated),
)

// 5. Forum Logic
const popularTags = computed(() => {
  if (!forumStore) return []
  const tagCount: Record<string, number> = {}
  forumStore.topics.forEach((t) => {
    ;(t.tags || []).forEach((tag) => {
      tagCount[tag] = (tagCount[tag] || 0) + 1
    })
  })
  return Object.entries(tagCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag]) => tag)
})

const selectCategory = (id: string | number) => {
  if (router) {
    router.push({ path: moduleUrl('forum'), query: { category_id: String(id) } })
  }
}

const selectTag = (tag: string) => {
  if (router && route) {
    if (route.query.tag === tag) {
      router.push({ path: moduleUrl('forum') })
    } else {
      router.push({ path: moduleUrl('forum'), query: { tag } })
    }
  }
}

type SidebarNavItem = {
  to?: string
  label: string
  icon?: Component
  onEnter?: () => void
}

const oracleNavItems = [
  {
    to: '/oracle',
    label: '分阶学习',
    icon: BookOpen,
    active: (path: string, from?: string) =>
      path === '/oracle' ||
      path === '/oracle/' ||
      path.startsWith('/oracle/practice') ||
      (path.startsWith('/oracle/entry') && from === 'learn'),
  },
  {
    to: '/oracle/catalog',
    label: '甲骨字库',
    icon: Search,
    active: (path: string, from?: string) =>
      path.startsWith('/oracle/catalog') ||
      path.startsWith('/oracle/plates') ||
      path.startsWith('/oracle/plate') ||
      path.startsWith('/oracle/research') ||
      (path.startsWith('/oracle/entry') && from !== 'learn' && from !== 'profile'),
  },
  {
    to: '/oracle/profile',
    label: '我的收藏',
    icon: Bookmark,
    active: (path: string, from?: string) =>
      path.startsWith('/oracle/profile') ||
      (path.startsWith('/oracle/entry') && from === 'profile'),
  },
]
const moviesNavItems = computed(() => [
 {to:'/movies',label:'发现',icon:Compass,exact:true},
 {to:'/movies/film',label:'电影',icon:Film},
 {to:'/movies/tv',label:'剧集',icon:Tv},
 {to:'/movies/people',label:'人物',icon:Users},
 {to:'/movies/rankings',label:'榜单',icon:Star},
 {to:'/movies/lists',label:'片单',icon:Bookmark},
 {to:'/movies/me',label:'我的',icon:Archive},
])
const sidebarNavItems = computed<SidebarNavItem[]>(() => {
  switch (currentModule.value) {
    case 'feed':
      return feedNavItems
    case 'blog':
      return blogNavItems
    case 'books':
      return booksNavItems
    case 'oracle':
      return oracleNavItems
    case 'movies':
      return moviesNavItems.value
    case 'music':
      return musicNavItems
    case 'forum':
      return [
        { to: moduleUrl('forum'), label: '所有话题', icon: MessageSquare },
        ...(forumStore?.categories ?? []).map((category) => ({
          label: category.name,
          icon: Folder,
          onEnter: () => selectCategory(category.id),
        })),
      ]
    case 'debate':
      return [
        { to: '/debate', label: '全部辩题', icon: Scale },
        { to: '/debate?status=archived', label: '已归档', icon: Archive },
        { to: '/debate/rules', label: '规则', icon: BookOpen },
      ]
    case 'timelines':
      return [
        { to: '/timeline', label: '我的', icon: Clock },
        { to: '/timeline?scope=public', label: '公开', icon: Globe },
        { to: '/history', label: '纪年', icon: BookOpen },
      ]
    case 'timeline':
      return [
        { to: '/history', label: '纪年', icon: Clock },
        { to: '/history/map', label: '地球', icon: Globe },
        { to: '/history/persons', label: '人物', icon: Users },
        { to: '/history/wiki', label: '史料库', icon: BookOpen },
        { to: '/history/recent-changes', label: '协编记录', icon: History },
      ]
    case 'studio':
      return [
        { to: '/studio', label: '概览', icon: LayoutDashboard },
        { to: '/studio/manage/channel', label: '管理', icon: Settings2 },
        { to: '/studio/blog', label: '博客', icon: FileText },
        { to: '/studio/podcast', label: '播客', icon: Mic2 },
        { to: '/studio/video', label: '视频', icon: Video },
      ]
    case 'podcast':
      return [
        { to: '/podcasts', label: '播客大厅', icon: Mic },
        { to: '/podcasts/subscriptions', label: '订阅', icon: Rss },
      ]
    case 'video':
      return [
        { to: '/videos', label: '探索', icon: Compass },
        { to: '/videos/subscriptions', label: '订阅', icon: Rss },
        { to: '/videos/favorites', label: '收藏', icon: Bookmark },
      ]
    default:
      return []
  }
})

const { focusedIndex: focusedSidebarIndex } = useKeyboardList({
  items: sidebarNavItems,
  section: 'sidebar',
  onEnter: (item) => {
    if (item.onEnter) {
      item.onEnter()
    } else if (router && item.to) {
      void router.push(item.to)
    }
  },
})

const isSidebarFocused = (index: number) =>
  Boolean(uiStore?.focusedSection === 'sidebar' && focusedSidebarIndex.value === index)

watch(currentModule, () => {
  focusedSidebarIndex.value = -1
})

watch(
  currentModule,
  async (mod) => {
    if (mod === 'forum' && forumStore && forumStore.categories.length === 0) {
      await forumStore.fetchCategories()
    }
  },
  { immediate: true }
)

// 6. Podcast Logic
</script>

<style scoped>
.sidebar-cat-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-width: 0;
}

.sidebar-cat-dot {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: var(--a-radius-control);
  flex-shrink: 0;
}

.sidebar-cat-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-cat-count {
  margin-left: auto;
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.forum-sidebar-tag {
  font-size: 0.7rem;
  font-weight: 500;
  padding: 0.2rem 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
  color: var(--a-color-muted);
  cursor: pointer;
  transition: color 0.1s, background-color 0.1s, border-color 0.1s, opacity 0.1s, transform 0.1s, box-shadow 0.1s;
}

.forum-sidebar-tag:hover {
  border-color: var(--a-color-fg);
  color: var(--a-color-fg);
}

.forum-sidebar-tag.active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
  border-color: var(--a-color-fg);
}
</style>
