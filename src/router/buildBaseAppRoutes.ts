import type { RouteRecordRaw } from 'vue-router'
import { channelRoutes, userRoutes } from '@/router/routes/entities'
import { moduleRoutes } from '@/router/routes/modules'
import { portalRoutes } from '@/router/routes/portal'
import { settingRoutes } from '@/router/routes/settings'
import { moduleRooms } from '@/config/moduleRooms'
import { withUnifiedSearch } from '@/router/unifiedSearchRoutes'

function scopedModuleRoutes(module: keyof typeof moduleRoutes): RouteRecordRaw[] {
  const publicPrefix = `/${moduleRooms[module].publicPathSegment}`

  return withUnifiedSearch(moduleRoutes[module], module)
    .filter((route) => !(
      route.path === '/login'
      || route.path === '/register'
      || route.path === '/:pathMatch(.*)*'
      || route.path === '/site/setting'
    ))
    .map((route) => {
      if (route.path === '/') {
        return {
          ...route,
          path: publicPrefix,
        }
      }

      return {
        ...route,
        path: `${publicPrefix}${route.path}`,
      }
    })
}

export function buildBaseAppRoutes(extraRoutes: RouteRecordRaw[] = []): RouteRecordRaw[] {
  return [
    ...portalRoutes.filter((route) => route.path !== '/:pathMatch(.*)*'),
    ...settingRoutes,
    ...scopedModuleRoutes('feed'),
    ...scopedModuleRoutes('music'),
    ...scopedModuleRoutes('forum'),
    ...scopedModuleRoutes('debate'),
    ...scopedModuleRoutes('timeline'),
    ...scopedModuleRoutes('timelines'),
    ...scopedModuleRoutes('blog'),
    ...scopedModuleRoutes('books'),
    ...scopedModuleRoutes('movies'),
    ...scopedModuleRoutes('papers'),
    ...scopedModuleRoutes('oracle'),
    ...scopedModuleRoutes('podcast'),
    ...scopedModuleRoutes('video'),
    ...extraRoutes,
    ...userRoutes,
    ...channelRoutes,
    {
      path: '/post/:id',
      redirect: to => ({
        path: `/posts/post/${String(to.params.id)}`,
        query: to.query,
        hash: to.hash,
      }),
    },
    {
      path: '/collection/:id',
      redirect: to => ({
        path: `/posts/collection/${String(to.params.id)}`,
        query: to.query,
        hash: to.hash,
      }),
    },
    {
      path: '/watch/:id',
      redirect: to => ({
        path: `/videos/watch/${String(to.params.id)}`,
        query: to.query,
        hash: to.hash,
      }),
    },
    { path: '/notes', redirect: '/posts/notes' },
    { path: '/blog', redirect: '/posts' },
    {
      path: '/blog/:pathMatch(.*)*',
      redirect: to => {
        const rest = Array.isArray(to.params.pathMatch) ? to.params.pathMatch.join('/') : to.params.pathMatch
        return {
          path: `/posts/${rest || ''}`,
          query: to.query,
          hash: to.hash,
        }
      },
    },
    { path: '/timeline/map', redirect: to => ({ path: '/history/map', query: to.query, hash: to.hash }) },
    { path: '/timeline/wiki', redirect: to => ({ path: '/history/wiki', query: to.query, hash: to.hash }) },
    { path: '/timeline/events', redirect: to => ({ path: '/history/events', query: to.query, hash: to.hash }) },
    { path: '/timeline/persons', redirect: to => ({ path: '/history/persons', query: to.query, hash: to.hash }) },
    { path: '/timeline/person/:id', redirect: to => ({ path: `/history/person/${String(to.params.id)}`, query: to.query, hash: to.hash }) },
    { path: '/timeline/gazetteer', redirect: to => ({ path: '/history/gazetteer', query: to.query, hash: to.hash }) },
    { path: '/timeline/tools', redirect: to => ({ path: '/history/tools', query: to.query, hash: to.hash }) },
    { path: '/timeline/import', redirect: to => ({ path: '/history/import', query: to.query, hash: to.hash }) },
    { path: '/timeline/recent-changes', redirect: to => ({ path: '/history/recent-changes', query: to.query, hash: to.hash }) },
    { path: '/timeline/search', redirect: to => ({ path: '/history/search', query: to.query, hash: to.hash }) },
    { path: '/timeline/me', redirect: to => ({ path: '/history/me', query: to.query, hash: to.hash }) },
    { path: '/modules', redirect: '/' },
    { path: '/me', component: () => import('@/views/user/MySpaceView.vue'), meta: { requiresAuth: true } },
    { path: '/inbox', component: () => import('@/views/feed/InboxPage.vue'), meta: { requiresAuth: true } },
    { path: '/inbox/moderated', component: () => import('@/views/feed/InboxModeratedView.vue'), meta: { requiresAuth: true } },
    { path: '/inbox/weekly', component: () => import('@/views/feed/InboxWeeklyView.vue'), meta: { requiresAuth: true } },
    { path: '/messages', component: () => import('@/views/messages/MessagesWorkspaceView.vue'), meta: { requiresAuth: true } },
    { path: '/mail', component: () => import('@/views/mail/MailWorkspaceView.vue'), meta: { requiresAuth: true } },
    {
      path: '/books/annotations',
      component: () => import('@/views/books/BookNotesView.vue'),
      meta: { requiresAuth: true },
    },
    { path: '/bookmarks', redirect: '/posts/bookmarks' },
    ...(import.meta.env.DEV
      ? [
          { path: '/dev/showcase', component: () => import('@/views/dev/InteractionShowcaseView.vue') },
          { path: '/dev/music-card', component: () => import('@/views/dev/MusicCardShowcaseView.vue') },
          { path: '/dev/album-creation', component: () => import('@/views/dev/AlbumCreationShowcaseView.vue') },
          { path: '/dev/blog-template', component: () => import('@/views/dev/BlogTemplateView.vue'), meta: { hasSidebar: true } },
          { path: '/dev/blog-explore-template', component: () => import('@/views/dev/BlogExploreTemplateView.vue'), meta: { hasSidebar: true } },
          { path: '/dev/feed-card-preview', component: () => import('@/views/dev/FeedCardPreviewView.vue') },
          { path: '/dev/notification-showcase', component: () => import('@/views/dev/NotificationShowcaseView.vue') },
          {
            path: '/dev/comment-style/github',
            component: () => import('@/views/dev/CommentStylePreviewView.vue'),
            props: { variant: 'github' },
          },
          {
            path: '/dev/comment-style/linear',
            component: () => import('@/views/dev/CommentStylePreviewView.vue'),
            props: { variant: 'linear' },
          },
          {
            path: '/dev/comment-style/stream',
            component: () => import('@/views/dev/CommentStylePreviewView.vue'),
            props: { variant: 'stream' },
          },
        ]
      : []),
    { path: '/__disabled__', component: () => import('@/views/system/ModuleUnavailableView.vue') },
    { path: '/__not_found__', component: () => import('@/views/system/NotFoundView.vue') },
    { path: '/:pathMatch(.*)*', component: () => import('@/views/system/NotFoundView.vue') },
  ]
}
