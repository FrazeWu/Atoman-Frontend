import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import MobileSongView from '../../../apps/mobile/MobileSongView.vue'

const mocks = vi.hoisted(() => ({
  getMusicSongDetail: vi.fn(),
  loadFavoriteSongs: vi.fn(),
  toggleFavoriteSong: vi.fn(),
  loadPlaylists: vi.fn().mockResolvedValue([{ id: 'pl-1', name: '我喜欢的音乐', kind: 'favorite' }]),
  addSongToPlaylist: vi.fn().mockResolvedValue({}),
  playSong: vi.fn(),
  addToQueue: vi.fn(),
  openMusicEditor: vi.fn(),
  openMusicCreationFlow: vi.fn(),
}))

vi.mock('@/api/musicV1', () => ({
  getMusicSongDetail: mocks.getMusicSongDetail,
}))

vi.mock('@/stores/player', () => ({
  usePlayerStore: () => ({
    playSong: mocks.playSong,
    addToQueue: mocks.addToQueue,
  }),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ isAuthenticated: true }),
}))

vi.mock('@/composables/useLoginRedirect', () => ({
  useLoginRedirect: () => ({ requireLogin: () => true }),
}))

vi.mock('@/composables/useMusicFavoritePlaylist', () => ({
  useMusicFavoritePlaylist: () => ({
    favoriteSongIds: { value: new Set<string>() },
    playlists: { value: [{ id: 'pl-1', name: '我喜欢的音乐', kind: 'favorite' }] },
    loadFavoriteSongs: mocks.loadFavoriteSongs,
    toggleFavoriteSong: mocks.toggleFavoriteSong,
    loadPlaylists: mocks.loadPlaylists,
    addSongToPlaylist: mocks.addSongToPlaylist,
  }),
}))

vi.mock('@/composables/useMusicDrawers', () => ({
  useMusicDrawers: () => ({
    openMusicEditor: mocks.openMusicEditor,
    openMusicCreationFlow: mocks.openMusicCreationFlow,
  }),
}))

describe('MobileSongView', () => {
  it('exposes playback and library actions for a loaded song', async () => {
    mocks.getMusicSongDetail.mockResolvedValue({
      song: {
        id: 'song-1',
        title: '夜行列车',
        audio_url: '/song.mp3',
        artists: [{ id: 'artist-1', name: '测试艺人' }],
        album: { id: 'album-1', title: '夜行' },
      },
      artists: [{ id: 'artist-1', name: '测试艺人' }],
      playable: true,
    })
    mocks.loadFavoriteSongs.mockResolvedValue(new Set())
    mocks.toggleFavoriteSong.mockResolvedValue({ message: '已加入最爱' })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/music/song/:songId', component: MobileSongView }],
    })
    await router.push('/music/song/song-1')
    await router.isReady()

    const wrapper = mount(MobileSongView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: { template: '<a><slot /></a>' } },
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('夜行列车')
    expect(wrapper.find('[aria-label="加入歌单"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="加入播放队列"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="稍后播放"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="编辑歌曲"]').exists()).toBe(true)

    await wrapper.get('[aria-label="加入播放队列"]').trigger('click')
    await wrapper.get('[aria-label="加入歌单"]').trigger('click')
    await flushPromises()
    expect(mocks.loadPlaylists).toHaveBeenCalled()

    await wrapper.get('[aria-label="编辑歌曲"]').trigger('click')

    expect(mocks.addToQueue).toHaveBeenCalledWith(expect.objectContaining({ id: 'song-1' }))
    expect(mocks.openMusicEditor).toHaveBeenCalledWith({ entity: 'song', mode: 'edit', id: 'song-1' })
  })

  it('navigates back when topbar back button is clicked', async () => {
    mocks.getMusicSongDetail.mockResolvedValue({
      song: { id: 'song-1', title: '夜行列车', audio_url: '/song.mp3' },
      artists: [],
      playable: true,
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/music/song/:songId', component: MobileSongView },
        { path: '/music', component: { template: '<div>Music</div>' } },
      ],
    })
    await router.push('/music/song/song-1')
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

    const wrapper = mount(MobileSongView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: { template: '<a><slot /></a>' } },
      },
    })
    await flushPromises()

    const backBtn = wrapper.find('[data-testid="song-back-btn"]')
    expect(backBtn.exists()).toBe(true)
    await backBtn.trigger('click')
    expect(pushSpy).toHaveBeenCalledWith('/music')
  })

  it('ignores a stale detail response after switching songs', async () => {
    mocks.getMusicSongDetail.mockReset()
    let resolveFirst!: (value: unknown) => void
    const first = new Promise((resolve) => { resolveFirst = resolve })
    mocks.getMusicSongDetail
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce({
        song: { id: 'song-2', title: '第二首', audio_url: '/two.mp3', artists: [], album: null },
        artists: [],
        playable: true,
      })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/music/song/:songId', component: MobileSongView }],
    })
    await router.push('/music/song/song-1')
    await router.isReady()
    const wrapper = mount(MobileSongView, { global: { plugins: [router] } })
    await router.push('/music/song/song-2')
    await flushPromises()
    resolveFirst({ song: { id: 'song-1', title: '第一首', audio_url: '/one.mp3' }, playable: true })
    await flushPromises()

    expect(wrapper.text()).toContain('第二首')
    expect(wrapper.text()).not.toContain('第一首')
  })

  it('omits sentinel 0001-01-01 release_date and formats LRC lyrics without timestamps', async () => {
    mocks.getMusicSongDetail.mockResolvedValue({
      song: {
        id: 'song-lrc',
        title: 'Closed on Sunday',
        audio_url: '/closed.mp3',
        release_date: '0001-01-01T00:00:00Z',
        lyrics: '[00:29.89]Closed on Sunday\n[00:34.12]You are my Chick-fil-A',
      },
      artists: [],
      playable: true,
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/music/song/:songId', component: MobileSongView }],
    })
    await router.push('/music/song/song-lrc')
    await router.isReady()

    const wrapper = mount(MobileSongView, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.text()).not.toContain('0001-01-01')
    expect(wrapper.find('.mobile-song-view__metadata').exists()).toBe(false)
    expect(wrapper.text()).toContain('Closed on Sunday')
    expect(wrapper.text()).toContain('You are my Chick-fil-A')
    expect(wrapper.text()).not.toContain('[00:29.89]')
    expect(wrapper.text()).not.toContain('[00:34.12]')
  })
})
