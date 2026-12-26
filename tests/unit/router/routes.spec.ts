import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { buildAppRoutes } from '@/router/buildAppRoutes'
import { commonModuleRoutes, moduleRoutes } from '@/router/routes/modules'
import { channelRoutes, userRoutes } from '@/router/routes/entities'
import { portalRoutes } from '@/router/routes/portal'
import { settingRoutes } from '@/router/routes/settings'
import ModuleUnavailableView from '@/views/system/ModuleUnavailableView.vue'

type TestRoute = { path: string; children?: readonly TestRoute[] }

function paths(routes: readonly TestRoute[]) {
  return routes.map((route) => route.path)
}

function flattenPaths(routes: readonly TestRoute[]): string[] {
  return routes.flatMap((route) => [route.path, ...flattenPaths(route.children || [])])
}

function lazyImportPath(component: unknown) {
  return String(component)
}

describe('host-scoped route tables', () => {
  it('registers the movies module and shareable detail overlays', () => {
    const children = buildAppRoutes().find(route => route.path === '/movies')?.children || []
    expect(children.map(route=>route.path)).toEqual(expect.arrayContaining(['','film','tv','people','rankings','lists','me','manage','work/:id','person/:id','list/:id']))
    expect(children.find(route=>route.path==='me')?.meta?.requiresAuth).toBe(true)
    expect(children.find(route=>route.path==='work/:id')?.components?.overlay).toBeTruthy()
  })

  it('builds shared authentication and fallback routes for each module', () => {
    expect(paths(commonModuleRoutes())).toEqual(['/login', '/register', '/forgot-password', '/:pathMatch(.*)*'])
    expect(commonModuleRoutes()[0]).not.toBe(commonModuleRoutes()[0])
  })
  it('keeps blog routes relative to the module root', () => {
    const blogPaths = flattenPaths(moduleRoutes.blog)
    expect(blogPaths).toContain('/')
    expect(blogPaths).toContain('bookmarks')
    expect(blogPaths).toContain('channel/:slug')
    expect(blogPaths).toContain('collection/:id')
    expect(blogPaths).not.toContain('post/new')
    expect(blogPaths).not.toContain('/posts')
  })

  it('keeps music routes relative to the module root', () => {
    const musicPaths = flattenPaths(moduleRoutes.music)
    expect(musicPaths).toContain('discover')
    expect(musicPaths).toContain('artists')
    expect(musicPaths).toContain('starred')
    expect(musicPaths).toContain('artist/:artistId')
    expect(musicPaths).toContain('album/:albumId')
    expect(musicPaths).not.toContain('/music')
  })

  it('registers music detail route shells under the app music prefix', () => {
    const musicRoute = buildAppRoutes().find((route) => route.path === '/music')
    const children = musicRoute?.children || []
    const artistRoute = children.find((route) => route.path === 'artist/:artistId')
    const albumRoute = children.find((route) => route.path === 'album/:albumId')

    expect(artistRoute).toBeTruthy()
    expect(lazyImportPath(artistRoute?.component)).toContain('MusicArtistRouteView.vue')
    expect(albumRoute).toBeTruthy()
    expect(lazyImportPath(albumRoute?.component)).toContain('MusicAlbumRouteView.vue')
  })

  it('keeps feed and forum routes short', () => {
    const feedPaths = flattenPaths(moduleRoutes.feed)
    const forumPaths = flattenPaths(moduleRoutes.forum)
    expect(feedPaths).toContain('reading-list')
    expect(feedPaths).toContain('explore')
    expect(feedPaths).not.toContain('inbox')
    expect(forumPaths).toContain('topic/:id')
    expect(forumPaths).not.toContain('/forum')
  })

  it('keeps the feed explore route on the discovery view', () => {
    const feedRoot = moduleRoutes.feed.find((route) => route.path === '/')
    const exploreRoute = feedRoot?.children?.find((route) => route.path === 'explore')

    expect(exploreRoute?.redirect).toBeUndefined()
    expect(lazyImportPath(exploreRoute?.component)).toContain('FeedRecommendedView.vue')
  })

  it('registers public debate rules before the dynamic debate route', () => {
    const debateRoot = moduleRoutes.debate.find((route) => route.path === '/')
    const children = debateRoot?.children || []
    const ruleIndex = children.findIndex((route) => route.path === 'rules')
    const topicIndex = children.findIndex((route) => route.path === ':id')

    expect(ruleIndex).toBeGreaterThanOrEqual(0)
    expect(ruleIndex).toBeLessThan(topicIndex)
    expect(children[ruleIndex]?.meta?.requiresAuth).toBeUndefined()
    expect(children[topicIndex]?.meta?.restoreSession).toBe(true)
  })

  it('registers inbox as a top-level route only', () => {
    const appRoutePaths = paths(buildAppRoutes())

    expect(appRoutePaths).toContain('/inbox')
    expect(appRoutePaths).not.toContain('/feed/inbox')
  })

  it('registers mail as a distinct authenticated page, not private messages', () => {
    const mailRoute = buildAppRoutes().find((route) => route.path === '/mail')
    const dmRoute = buildAppRoutes().find((route) => route.path === '/messages')

    expect(mailRoute?.meta?.requiresAuth).toBe(true)
    expect(lazyImportPath(mailRoute?.component)).toContain('MailWorkspaceView.vue')
    expect(lazyImportPath(dmRoute?.component)).toContain('MessagesWorkspaceView.vue')
  })

  it('registers the personal hub as an authenticated top-level route', () => {
		const personalRoute = buildAppRoutes().find((route) => route.path === '/me')

		expect(personalRoute?.meta?.requiresAuth).toBe(true)
		expect(lazyImportPath(personalRoute?.component)).toContain('MySpaceView.vue')
	})

  it('redirects legacy post links to the canonical blog route', () => {
    const legacyPostRoute = buildAppRoutes().find((route) => route.path === '/post/:id')
    const redirect = legacyPostRoute?.redirect

    expect(redirect).toBeTypeOf('function')
    if (typeof redirect !== 'function') return

    expect(redirect({
      path: '/post/post-1',
      params: { id: 'post-1' },
      query: { source: 'legacy' },
      hash: '#comments',
    } as never)).toEqual({
      path: '/posts/post/post-1',
      query: { source: 'legacy' },
      hash: '#comments',
    })
  })

  it('redirects root collection and watch links to their canonical module routes', () => {
    const appRoutes = buildAppRoutes()
    const collectionRoute = appRoutes.find((route) => route.path === '/collection/:id')
    const watchRoute = appRoutes.find((route) => route.path === '/watch/:id')

    expect(collectionRoute?.redirect).toBeTypeOf('function')
    expect(watchRoute?.redirect).toBeTypeOf('function')

    if (typeof collectionRoute?.redirect === 'function') {
      expect(collectionRoute.redirect({
        path: '/collection/c-1',
        params: { id: 'c-1' },
        query: { ref: 'share' },
        hash: '',
      } as never)).toEqual({
        path: '/posts/collection/c-1',
        query: { ref: 'share' },
        hash: '',
      })
    }

    if (typeof watchRoute?.redirect === 'function') {
      expect(watchRoute.redirect({
        path: '/watch/v-1',
        params: { id: 'v-1' },
        query: { t: '120' },
        hash: '',
      } as never)).toEqual({
        path: '/videos/watch/v-1',
        query: { t: '120' },
        hash: '',
      })
    }
  })

  it('redirects public channel links to canonical blog channel routes', () => {
    const appRoutes = buildAppRoutes()
    const channelRoute = appRoutes.find((route) => route.path === '/channels/:slug')
    expect(channelRoute?.redirect).toBeTypeOf('function')

    if (typeof channelRoute?.redirect === 'function') {
      expect(channelRoute.redirect({
        path: '/channels/tech',
        params: { slug: 'tech' },
        query: { sort: 'latest' },
        hash: '',
      } as never)).toEqual({
        path: '/posts/channel/tech',
        query: { sort: 'latest' },
        hash: '',
      })
    }
  })

  it('registers Studio as the only creator workspace', () => {
    const routes = buildAppRoutes()
    const appRoutePaths = paths(routes)

    expect(appRoutePaths).toContain('/studio')
    expect(appRoutePaths).not.toContain('/channels')
    expect(appRoutePaths).not.toContain('/posts/channels')
  })

  it('registers video detail pages under the video module root', () => {
    const videoRoot = moduleRoutes.video.find((route) => route.path === '/')
    const children = videoRoot?.children || []
    const detailRoute = children.find((route) => route.path === 'watch/:id')

    expect(detailRoute).toBeTruthy()
    expect(lazyImportPath(detailRoute?.components?.default)).toContain('VideoHomeView.vue')
    expect(lazyImportPath(detailRoute?.components?.overlay)).toContain('VideoDetailRouteSheet.vue')
  })

  it('registers forum topic pages as route overlay sheet under the forum module root', () => {
    const forumRoot = moduleRoutes.forum.find((route) => route.path === '/')
    const children = forumRoot?.children || []
    const topicRoute = children.find((route) => route.path === 'topic/:id')

    expect(topicRoute).toBeTruthy()
    expect(lazyImportPath(topicRoute?.components?.default)).toContain('ForumHomeView.vue')
    expect(lazyImportPath(topicRoute?.components?.overlay)).toContain('ForumTopicRouteSheet.vue')
  })

  it('registers podcast episode pages as route overlay sheet under the podcast module root', () => {
    const podcastRoot = moduleRoutes.podcast.find((route) => route.path === '/')
    const children = podcastRoot?.children || []
    const episodeRoute = children.find((route) => route.path === 'episode/:id')

    expect(episodeRoute).toBeTruthy()
    expect(lazyImportPath(episodeRoute?.components?.default)).toContain('PodcastHomeView.vue')
    expect(lazyImportPath(episodeRoute?.components?.overlay)).toContain('PodcastEpisodeRouteSheet.vue')
  })

  it('registers the approved video destinations', () => {
    const root = moduleRoutes.video.find(route => route.path === '/')
    const routePaths = root?.children?.map(route => route.path)
    expect(routePaths).toEqual(expect.arrayContaining(['', 'subscriptions', 'favorites', 'watch/:id']))
    expect(routePaths).not.toEqual(expect.arrayContaining(['creator', 'manage', 'upload', 'edit/:id']))
  })

  it('resolves the canonical video detail path without redirect recursion', () => {
    const router = createRouter({ history: createMemoryHistory(), routes: buildAppRoutes() })

    const resolved = router.resolve('/videos/watch/video-1')

    expect(resolved.fullPath).toBe('/videos/watch/video-1')
    expect(resolved.matched.at(-1)?.path).toBe('/videos/watch/:id')
  })

  it('defines entity profile routes as aggregation spaces', () => {
    expect(paths(userRoutes)).toEqual(['/users/:handle', '/users/:handle/posts', '/users/:handle/channels', '/users/:handle/settings'])
    expect(paths(channelRoutes)).toEqual(['/channels/:slug', '/channels/:slug/posts', '/channels/:slug/about'])
  })

  it('registers only the canonical site and user settings routes', () => {
    const appRoutePaths = paths(buildAppRoutes())
    expect(paths(settingRoutes)).toEqual(['/site/setting'])
    expect(paths(settingRoutes[0]?.children || [])).toEqual([''])
    expect(appRoutePaths).not.toEqual(expect.arrayContaining(['/setting', '/admin/site', '/settings']))
    expect(flattenPaths(moduleRoutes.blog)).not.toContain('settings')
    expect(flattenPaths(moduleRoutes.feed)).not.toContain('settings')
    expect(paths(userRoutes)).toContain('/users/:handle/settings')
  })

  it('keeps portal routes separate from module routes', () => {
    expect(paths(portalRoutes)).toContain('/')
    expect(paths(portalRoutes)).toContain('/login')
    expect(paths(portalRoutes)).toEqual(expect.arrayContaining([
      '/auth/oauth/callback',
      '/auth/oauth/complete-profile',
      '/auth/oauth/confirm-account',
      '/auth/oauth/set-password',
    ]))
    expect(paths(portalRoutes)).toContain('/terms')
    expect(paths(portalRoutes)).toEqual(expect.arrayContaining(['/guidelines', '/guidelines/:slug', '/moderation-log']))
  })

  it('does not register top-level prefixed paths inside module route tables', () => {
    const allModulePaths = Object.values(moduleRoutes).flatMap(flattenPaths)
    expect(allModulePaths).not.toContain('/posts')
    expect(allModulePaths).not.toContain('/music')
    expect(allModulePaths).not.toContain('/feed')
    expect(allModulePaths).not.toContain('/media')
    expect(allModulePaths).not.toContain('/forum')
    expect(allModulePaths).not.toContain('/posts/bookmarks')
    expect(allModulePaths).not.toContain('/music/albums/:albumId')
  })

  it('does not register duplicate top-level routes already handled by layout children', () => {
    expect(paths(moduleRoutes.music)).not.toContain('/album/new')
    expect(paths(moduleRoutes.music)).not.toContain('/album/:albumId')
    expect(paths(moduleRoutes.music)).not.toContain('/artist/:artistId')
    expect(paths(moduleRoutes.feed)).not.toContain('/reading-list')
    expect(paths(moduleRoutes.feed)).not.toContain('/inbox')
    expect(paths(moduleRoutes.forum)).not.toContain('/topic/:id')
  })

  it('registers all comment style preview URLs', () => {
    const appRoutePaths = paths(buildAppRoutes())

    expect(appRoutePaths).toEqual(expect.arrayContaining([
      '/dev/comment-style/github',
      '/dev/comment-style/linear',
      '/dev/comment-style/stream',
    ]))
  })

  it('registers a disabled-module route before the catch-all route', () => {
    const appRoutePaths = paths(buildAppRoutes())
    const disabledRouteIndex = appRoutePaths.indexOf('/__disabled__')
    const catchAllRouteIndex = appRoutePaths.indexOf('/:pathMatch(.*)*')

    expect(disabledRouteIndex).toBeGreaterThanOrEqual(0)
    expect(disabledRouteIndex).toBeLessThan(catchAllRouteIndex)
  })

  it('matches disabled guard redirects to ModuleUnavailableView instead of NotFound', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: buildAppRoutes(),
    })

    await router.push('/__disabled__')

    const matchedRoute = router.currentRoute.value.matched.at(-1)
    const component = matchedRoute?.components?.default

    expect(matchedRoute?.path).toBe('/__disabled__')
    expect(component).toBe(ModuleUnavailableView)
  })
})
