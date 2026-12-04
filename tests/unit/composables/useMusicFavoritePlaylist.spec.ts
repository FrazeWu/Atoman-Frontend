import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import { useMusicFavoritePlaylist } from '@/composables/useMusicFavoritePlaylist'
import { useAuthStore } from '@/stores/auth'

const musicApi = vi.hoisted(() => ({
  addMusicPlaylistSong: vi.fn(),
  removeMusicPlaylistSong: vi.fn(),
  getMusicPlaylistSongStatus: vi.fn(),
  listMusicPlaylists: vi.fn(),
}))

vi.mock('@/api/musicV1', () => musicApi)
vi.mock('@/composables/useMusicDrawers', () => ({
  useMusicDrawers: () => ({ refreshPlaylists: vi.fn() }),
}))

describe('useMusicFavoritePlaylist', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAuthStore().isAuthenticated = true
    vi.clearAllMocks()
    musicApi.listMusicPlaylists.mockResolvedValue({ data: [{ id: 'favorite-1', name: '最爱', kind: 'favorite' }] })
    musicApi.getMusicPlaylistSongStatus.mockResolvedValue(['song-1'])
    musicApi.addMusicPlaylistSong.mockResolvedValue({})
    musicApi.removeMusicPlaylistSong.mockResolvedValue({})
  })

  it('游客读取收藏时不请求私人歌单或歌曲状态', async () => {
    useAuthStore().isAuthenticated = false
    const favorite = useMusicFavoritePlaylist()
    favorite.favoriteSongIds.value = new Set(['previous-user-song'])

    await favorite.loadFavoriteSongs(['song-1'])
    await expect(favorite.loadPlaylists()).resolves.toEqual([])

    expect(musicApi.listMusicPlaylists).not.toHaveBeenCalled()
    expect(musicApi.getMusicPlaylistSongStatus).not.toHaveBeenCalled()
    expect([...favorite.favoriteSongIds.value]).toEqual([])
    expect(favorite.favoritePlaylistId.value).toBe('')
  })

  it('游客登录后可以重新加载收藏状态', async () => {
    const authStore = useAuthStore()
    authStore.isAuthenticated = false
    const favorite = useMusicFavoritePlaylist()
    await favorite.loadPlaylists()
    await favorite.loadFavoriteSongs(['song-1'])

    authStore.isAuthenticated = true
    await favorite.loadFavoriteSongs(['song-1'])

    expect(musicApi.listMusicPlaylists).toHaveBeenCalledTimes(1)
    expect(musicApi.getMusicPlaylistSongStatus).toHaveBeenCalledWith('favorite-1', ['song-1'])
    expect([...favorite.favoriteSongIds.value]).toEqual(['song-1'])
  })

  it('loads only requested favorite playlist members', async () => {
    const favorite = useMusicFavoritePlaylist()
    await favorite.loadFavoriteSongs(['song-1', 'song-2', 'song-1'])

    expect(musicApi.getMusicPlaylistSongStatus).toHaveBeenCalledWith('favorite-1', ['song-1', 'song-2'])
    expect([...favorite.favoriteSongIds.value]).toEqual(['song-1'])
  })

  it('toggles songs in the favorite playlist', async () => {
    const favorite = useMusicFavoritePlaylist()
    favorite.favoriteSongIds.value = new Set(['song-1'])

    await expect(favorite.toggleFavoriteSong('song-1')).resolves.toEqual({ isFavorite: false, message: '已移出最爱' })
    await expect(favorite.toggleFavoriteSong('song-2')).resolves.toEqual({ isFavorite: true, message: '已加入最爱' })

    expect(musicApi.removeMusicPlaylistSong).toHaveBeenCalledWith('favorite-1', 'song-1')
    expect(musicApi.addMusicPlaylistSong).toHaveBeenCalledWith('favorite-1', 'song-2')
  })

  it('updates the heart when the favorite playlist is selected from the playlist menu', async () => {
    const favorite = useMusicFavoritePlaylist()
    await favorite.loadPlaylists()

    await favorite.addSongToPlaylist('favorite-1', 'song-1')

    expect(favorite.favoriteSongIds.value.has('song-1')).toBe(true)
  })
})
