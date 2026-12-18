import { describe, it, expect } from 'vitest'
import { resolveMobileSpace } from '@mobile/mobileSpace'
import { SPACE_TABS } from '@mobile/components/system/bottomNavConstants'

describe('mobile module navigation ownership', () => {
  it.each([
    ['/', 'global'],
    ['/modules', 'global'],
    ['/search', 'global'],
    ['/about', 'global'],
    ['/unknown-page', 'global'],
    ['/music', 'music'],
    ['/music/playlist/example', 'music'],
    ['/feed/following', 'feed'],
    ['/posts/articles', 'blog'],
    ['/post/real-post', 'blog'],
    ['/books/work/uuid', 'books'],
    ['/movies', 'movies'],
    ['/movies/film', 'movies'],
    ['/movies/work/uuid', 'movies'],
    ['/movies/person/uuid', 'movies'],
    ['/movies/list/uuid', 'movies'],
    ['/papers','papers'],
    ['/papers/project-id','papers'],
    ['/inbox/notifications', 'messages'],
    ['/mail', 'mail'],
    ['/studio', 'studio'],
    ['/debate', 'debate'],
    ['/podcasts', 'podcast'],
    ['/podcasts/show/slug', 'podcast'],
    ['/videos', 'video'],
    ['/videos/watch/uuid', 'video'],
    ['/forum', 'forum'],
    ['/forum/topic/uuid', 'forum'],
    ['/timeline', 'timeline'],
    ['/timeline/person/uuid', 'timeline'],
    ['/oracle', 'oracle'],
    ['/oracle/catalog', 'oracle'],
  ])('resolves %s to %s without inheriting music', (path, expected) => {
    expect(resolveMobileSpace(path)).toBe(expected)
    expect(SPACE_TABS[expected]?.length).toBe(4)
  })

  it('preserves explicit module search scope and rejects unknown search modules', () => {
    expect(resolveMobileSpace('/search', 'video')).toBe('video')
    expect(resolveMobileSpace('/search', 'timeline')).toBe('timeline')
    expect(resolveMobileSpace('/search', 'not-a-module')).toBe('global')
  })

  it('keeps the prior space on shared /me and settings routes', () => {
    expect(resolveMobileSpace('/me', undefined, 'studio')).toBe('studio')
    expect(resolveMobileSpace('/users/demo/settings', undefined, 'music')).toBe('music')
    expect(resolveMobileSpace('/me')).toBe('global')
    expect(resolveMobileSpace('/privacy', undefined, 'music')).toBe('global')
  })

  it('does not include legacy 模块 tab in global or papers navigation', () => {
    expect(SPACE_TABS.global.map((t) => t.label)).toEqual(['首页', '推荐', '音乐', '我的'])
    expect(SPACE_TABS.papers.map((t) => t.label)).toEqual(['论文', '搜索', '通知', '我的'])
  })

  it('every extra module bottom tab leads to a registered content route', () => {
    expect(SPACE_TABS.movies.map(t => t.path)).toEqual(['/movies', '/movies/film', '/movies/tv', '/movies/me'])
    expect(SPACE_TABS.podcast.map(t => t.path)).toEqual(['/podcasts', '/podcasts/subscriptions', '/podcasts/favorites', '/podcasts/me'])
    expect(SPACE_TABS.video.map(t => t.path)).toEqual(['/videos', '/videos/search', '/videos/subscriptions', '/videos/favorites'])
    expect(SPACE_TABS.forum.map(t => t.path)).toEqual(['/forum', '/forum/categories', '/forum/search', '/forum/me'])
    expect(SPACE_TABS.timeline.map(t => t.path)).toEqual(['/timeline', '/timeline/map', '/timeline/persons', '/timeline/wiki'])
  })
})
