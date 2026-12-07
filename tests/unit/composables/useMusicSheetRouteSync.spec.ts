import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import type { MusicSheetLayer } from '../../../src/components/music/musicSheetTypes'
// @ts-expect-error Vitest resolves Vue/TypeScript aliases through Vite, outside the src-only tsconfig.
import { useMusicDrawers } from '@/composables/useMusicDrawers'
// @ts-expect-error Vitest resolves Vue/TypeScript aliases through Vite, outside the src-only tsconfig.
import { useMusicSheetRouteSync } from '@/composables/useMusicSheetRouteSync'

describe('useMusicSheetRouteSync', () => {
  beforeEach(() => useMusicDrawers().closeAll())

  it('pops to the artist layer when browser history returns from an album', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/artist/:artistId', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music')
    drawers.openArtist('artist-1')
    await flushPromises()
    drawers.openAlbum('album-2')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/music/album/album-2')

    router.back()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music/artist/artist-1')
    expect(drawers.layers.value.map((layer: MusicSheetLayer) => layer.key)).toEqual(['artist:artist-1'])
  })

  it('preserves the artist and album layers while opening a routed song', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/artist/:artistId', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
        { path: '/music/song/:songId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music')
    drawers.openArtist('artist-1')
    await flushPromises()
    drawers.openAlbum('album-2')
    await flushPromises()

    await router.push('/music/song/song-3')
    await flushPromises()
    expect(drawers.layers.value.map((layer: MusicSheetLayer) => layer.key)).toEqual([
      'artist:artist-1',
      'album:album-2',
    ])

    drawers.openSong('song-3')
    await flushPromises()
    expect(drawers.layers.value.map((layer: MusicSheetLayer) => layer.key)).toEqual([
      'artist:artist-1',
      'album:album-2',
      'song:song-3',
    ])
  })

  it('returns across multiple routed layers without reopening an intermediate sheet', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/artist/:artistId', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music')
    drawers.openAlbum('album-1')
    await flushPromises()
    drawers.openArtist('artist-2')
    await flushPromises()
    drawers.openAlbum('album-3')
    await flushPromises()

    drawers.returnToLayer('album:album-1')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music/album/album-1')
    expect(drawers.layers.value.map((layer: MusicSheetLayer) => layer.key)).toEqual(['album:album-1'])
  })

  it('returns to the music root when closing a directly opened entity route', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music/album/album-1')
    drawers.openAlbum('album-1')
    await flushPromises()

    drawers.closeAlbum()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music')
    expect(drawers.layers.value).toHaveLength(0)
  })

  it('closes to the retained route when browser history cannot go back', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music')
    drawers.openAlbum('album-1')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/music/album/album-1')

    vi.spyOn(router, 'go').mockImplementation(() => undefined)
    drawers.closeAlbum()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music')
    expect(drawers.layers.value).toHaveLength(0)
  })

  it('preserves the retained parent layer when closing a routed child layer', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/artist/:artistId', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    const { syncEntityRoute } = useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music')
    drawers.openArtist('artist-1')
    await flushPromises()

    await router.push('/music/album/album-2')
    syncEntityRoute('album:album-2', () => drawers.openAlbum('album-2'))
    await flushPromises()

    drawers.closeAlbum()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music/artist/artist-1')
    expect(drawers.layers.value.map((layer: MusicSheetLayer) => layer.key)).toEqual([
      'artist:artist-1',
    ])
  })

  it('keeps an entity layer mounted when only its query parameters change', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/song/:songId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music/song/song-1?annotation_id=annotation-1')
    drawers.openSong('song-1', { focusAnnotationId: 'annotation-1' })
    await flushPromises()

    await router.replace('/music/song/song-1?annotation_id=annotation-2')
    await flushPromises()

    expect(drawers.layers.value.map((layer: MusicSheetLayer) => layer.key)).toEqual([
      'song:song-1',
    ])
  })

  it('returns to the music root when a routed layer closes before navigation completes', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    await router.push('/music')
    const originalPush = router.push.bind(router)
    let continueNavigation: (() => void) | undefined
    const navigationBlocked = new Promise<void>((resolve) => {
      continueNavigation = resolve
    })
    vi.spyOn(router, 'push').mockImplementation(async (location) => {
      await navigationBlocked
      return originalPush(location)
    })

    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()
    drawers.openAlbum('album-1')
    await nextTick()

    drawers.closeAlbum()
    continueNavigation?.()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music')
    expect(drawers.layers.value).toHaveLength(0)
  })

  it('does not reopen a sheet when its current content is replaced by navigation', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    const { syncEntityRoute } = useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music/album/album-1')
    drawers.openAlbum('album-1')
    await flushPromises()

    drawers.replaceAlbum('album-2')
    await flushPromises()

    syncEntityRoute('album:album-2', () => drawers.openAlbum('album-2'))
    await nextTick()

    expect(drawers.layers.value.map((layer: MusicSheetLayer) => layer.key)).toEqual([
      'album:album-1',
    ])
    expect(drawers.layers.value[0]?.payload).toEqual({ albumId: 'album-2' })
  })

  it('does not reopen the previous entity after replacing and closing a routed layer', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music')
    drawers.openAlbum('album-1')
    await flushPromises()
    drawers.replaceAlbum('album-2')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music/album/album-2')
    drawers.closeAlbum()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/music')
    expect(drawers.layers.value).toHaveLength(0)
  })

  it('registers route cleanup again after the music layout is remounted', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/albums', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    await router.push('/music')
    const RouteSyncHarness = defineComponent({
      setup() {
        useMusicSheetRouteSync(router)
        return () => h('div')
      },
    })
    const drawers = useMusicDrawers()
    const firstMount = mount(RouteSyncHarness, { global: { plugins: [router] } })

    drawers.openAlbum('album-1')
    await flushPromises()
    await router.push('/music/albums')
    await flushPromises()
    expect(drawers.layers.value).toHaveLength(0)

    await router.push('/music')
    firstMount.unmount()
    const secondMount = mount(RouteSyncHarness, { global: { plugins: [router] } })

    drawers.openAlbum('album-2')
    await flushPromises()
    await router.push('/music/albums')
    await flushPromises()

    expect(drawers.layers.value).toHaveLength(0)
    secondMount.unmount()
  })

  it('preserves query parameters on a routed music layer instead of replacing them away', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music', component: { template: '<div />' } },
        { path: '/music/album/:albumId', component: { template: '<div />' } },
      ],
    })
    useMusicSheetRouteSync(router)
    const drawers = useMusicDrawers()

    await router.push('/music/album/album%201?song_id=song-9')
    drawers.openAlbum('album 1')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/music/album/album%201?song_id=song-9')
    expect(drawers.layers.value[0]?.route).toBe('/music/album/album%201')

    drawers.closeAlbum()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/music')
    expect(drawers.layers.value).toHaveLength(0)
  })
})
