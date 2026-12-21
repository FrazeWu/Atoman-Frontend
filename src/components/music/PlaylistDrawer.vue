<!-- web/src/components/music/PlaylistDrawer.vue -->
<script setup lang="ts">
import { reportError } from '@/utils/logger'
import { computed, inject, ref, watch } from 'vue'
import { AlertCircle, Bookmark, Check, Disc, Flag, Pause, Play } from 'lucide-vue-next'
import ContentReportDialog from '@/components/shared/ContentReportDialog.vue'
import { submitContentReport, type SubmitReportReasonInput } from '@/api/reports'
import PSheet from '@/components/ui/PSheet.vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PlaylistEditSheet from '@/components/music/PlaylistEditSheet.vue'
import TrackNowPlayingMark from '@/components/music/TrackNowPlayingMark.vue'
import { ApiErrorResponseError } from '@/api/client'
import { useMusicDrawers } from '@/composables/useMusicDrawers'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { useRequestGeneration } from '@/composables/useRequestGeneration'
import { useMusicSheetNavigation } from '@/composables/useMusicSheetNavigation'
import { buildCanonicalUrl, buildMetaDescription, usePageMeta } from '@/composables/usePageMeta'
import {
  createPlaylistBookmark,
  deletePlaylistBookmark,
  deleteMusicPlaylist,
  getMusicPlaylist,
  listMusicPlaylistSongs,
  listPlaylistBookmarks,
  removeMusicPlaylistSong,
  reorderMusicPlaylistSongs,
  updateMusicPlaylist,
  uploadMusicAsset,
  type MusicPlaylistDetail,
  type MusicSongListItem,
} from '@/api/musicV1'
import { useAuthStore } from '@/stores/auth'
import { usePlayerStore } from '@/stores/player'
import type { Song } from '@/types'
import type { MusicSheetLayer } from './musicSheetTypes'
import { VUE_QUERY_CLIENT, type QueryClient } from '@tanstack/vue-query'
import { musicKeys } from '@/entities/music'

const modulePlaylistDetailCache = new Map<string, MusicPlaylistDetail>()

function resolveQueryClient(): QueryClient | null {
  return inject(VUE_QUERY_CLIENT, null)
}

type PlaylistLayer = Extract<MusicSheetLayer, { kind: 'playlist' }>
const props = withDefaults(defineProps<{ layer?: PlaylistLayer; layerIndex?: number; stackSize?: number }>(), { layerIndex: 0, stackSize: 1 })
const queryClient = resolveQueryClient()
const { state, closePlaylist, returnToLayer, refreshPlaylists, isLayerActive, isLayerShifted, isTopLayer, openAlbum, openArtist, replacePlaylist } = useMusicDrawers()
const player = usePlayerStore()
const authStore = useAuthStore()
const { requireLogin } = useLoginRedirect()

const playlistId = computed(() => props.layer?.payload.playlistId ?? state.value.playlistId)
const isOpen = computed(() => props.layer ? isLayerActive(props.layer.key) : playlistId.value !== null)
const shifted = computed(() => props.layer ? isLayerShifted(props.layer.key) : false)
const topLayer = computed(() => props.layer ? isTopLayer(props.layer.key) : true)
const { navigation, loading: navigationLoading, direction: navigationDirection, navigate } = useMusicSheetNavigation('playlist', playlistId, replacePlaylist, topLayer)
const editSheetIndex = computed(() => props.layerIndex + 1)
const closeCurrentPlaylist = () => closePlaylist(props.layer?.key)
const playlist = ref<MusicPlaylistDetail | null>(null)
const sheetTitle = computed(() => playlist.value?.name?.trim()
  ? `歌单-${playlist.value.name.trim()}`
  : '歌单-加载中')
const loading = ref(false)
const errorMessage = ref('')
const editing = ref(false)
const saving = ref(false)
const deleting = ref(false)
const deletePending = ref(false)
const editName = ref('')
const editDescription = ref('')
const editIsPublic = ref(false)
const editCoverUrl = ref('')
const coverUploading = ref(false)
const isBookmarked = ref(false)
const bookmarkLoading = ref(false)
const removingSongIds = ref<Set<string>>(new Set())
const reordering = ref(false)
const pendingSongOrders = new Map<string, MusicSongListItem[]>()
const confirmedSongOrders = new Map<string, MusicSongListItem[]>()
const playlistRequests = useRequestGeneration()
const playlistSongRequests = useRequestGeneration()
const playlistSongMeta = ref({ page: 1, page_size: 20, total: 0, has_more: false })
const playlistSongsLoading = ref(false)
const playAllLoading = ref(false)
const reportDialogOpen = ref(false)
const reportFeedback = ref('')

async function submitPlaylistReport(input: SubmitReportReasonInput) {
  if (!playlist.value) return
  reportFeedback.value = ''
  await submitContentReport(
    {
      target_type: 'music_playlist',
      target_id: String(playlist.value.id),
      reason: input.reason,
      note: input.note,
    },
    authStore.token ?? undefined,
  )
  reportFeedback.value = '已提交举报'
}

async function loadBookmarkState(playlistId: string, isCurrentLoad: () => boolean) {
  if (!authStore.isAuthenticated) {
    if (isCurrentLoad()) isBookmarked.value = false
    return
  }

  try {
    const response = await listPlaylistBookmarks()
    if (!isCurrentLoad()) return
    isBookmarked.value = response.data.some((bookmark) => String(bookmark.playlist_id) === playlistId)
  } catch (error) {
    if (!isCurrentLoad()) return
    if (error instanceof ApiErrorResponseError && error.status === 401) {
      isBookmarked.value = false
      return
    }
    reportError(error, 'Failed to fetch playlist bookmark state:')
  }
}

async function loadPlaylist(playlistId: string | null) {
  const { isCurrent: isCurrentLoad } = playlistRequests.beginRequest()
  bookmarkLoading.value = false

  if (!playlistId) {
    if (isCurrentLoad()) {
      playlist.value = null
      editing.value = false
      playlistSongMeta.value = { page: 1, page_size: 20, total: 0, has_more: false }
      loading.value = false
    }
    return
  }

  const shouldForceRefresh = Boolean(state.value.playlistRefreshToken && state.value.playlistRefreshToken > 0)
  const cachedFromMemory = !shouldForceRefresh ? modulePlaylistDetailCache.get(playlistId) : null
  const cachedFromQuery = !shouldForceRefresh && !cachedFromMemory && queryClient
    ? queryClient.getQueryData<MusicPlaylistDetail>(musicKeys.playlistDetail(playlistId))
    : null
  const cachedPlaylist = cachedFromMemory ?? cachedFromQuery

  if (cachedPlaylist) {
    playlist.value = cachedPlaylist
    playlistSongMeta.value = {
      page: 1,
      page_size: 20,
      total: cachedPlaylist.song_count ?? cachedPlaylist.songs.length,
      has_more: (cachedPlaylist.song_count ?? cachedPlaylist.songs.length) > cachedPlaylist.songs.length,
    }
    confirmedSongOrders.set(cachedPlaylist.id, [...cachedPlaylist.songs])
    loading.value = false
  } else {
    playlist.value = null
    loading.value = true
  }

  errorMessage.value = ''
  reportFeedback.value = ''
  try {
    const sessionRestore = authStore.restoreSession()
    const detail = await getMusicPlaylist(playlistId)
    if (!isCurrentLoad()) return

    playlist.value = detail
    modulePlaylistDetailCache.set(playlistId, detail)
    queryClient?.setQueryData(musicKeys.playlistDetail(playlistId), detail)

    playlistSongMeta.value = {
      page: 1,
      page_size: 20,
      total: detail.song_count ?? detail.songs.length,
      has_more: (detail.song_count ?? detail.songs.length) > detail.songs.length,
    }
    confirmedSongOrders.set(detail.id, [...detail.songs])
    if (authStore.isAuthenticated) {
      await loadBookmarkState(String(detail.id), isCurrentLoad)
    } else {
      void sessionRestore.then(() => {
        if (!isCurrentLoad()) return
        return loadBookmarkState(String(detail.id), isCurrentLoad)
      }).catch(() => {})
    }
  } catch (error) {
    if (!isCurrentLoad()) return
    reportError(error, 'Failed to fetch playlist details:')
    errorMessage.value = '歌单信息加载失败'
  } finally {
    if (isCurrentLoad()) loading.value = false
  }
}

async function loadPlaylistSongs(targetPage: number) {
  const currentPlaylistId = playlistId.value
  if (!currentPlaylistId || playlistSongsLoading.value) return
  const { isCurrent } = playlistSongRequests.beginRequest()
  playlistSongsLoading.value = true
  try {
    const response = await listMusicPlaylistSongs(currentPlaylistId, { page: targetPage, page_size: 20 })
    if (!isCurrent() || playlistId.value !== currentPlaylistId || !playlist.value) return
    playlist.value = { ...playlist.value, songs: response.data }
    playlistSongMeta.value = response.meta
  } catch (error) {
    if (isCurrent()) {
      reportError(error, 'Failed to load playlist songs:')
      errorMessage.value = '歌单曲目加载失败'
    }
  } finally {
    if (isCurrent()) playlistSongsLoading.value = false
  }
}
function syncEditForm(detail: MusicPlaylistDetail | null) {
  editName.value = detail?.name || ''
  editDescription.value = detail?.description || ''
  editIsPublic.value = Boolean(detail?.is_public)
  editCoverUrl.value = detail?.cover_url || ''
}

function startEditPlaylist() {
  if (!requireLogin()) return
  syncEditForm(playlist.value)
  editing.value = true
}

function cancelEditPlaylist() {
  if (saving.value || deleting.value || coverUploading.value) return
  syncEditForm(playlist.value)
  errorMessage.value = ''
  reportFeedback.value = ''
  editing.value = false
}

function returnCurrentPlaylist() {
  if (editing.value) {
    cancelEditPlaylist()
    return
  }
  if (props.layer) returnToLayer(props.layer.key)
}

async function handleCoverChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!requireLogin()) {
    input.value = ''
    return
  }

  coverUploading.value = true
  try {
    const asset = await uploadMusicAsset(file, 'music.cover')
    editCoverUrl.value = asset.url
  } catch (error) {
    reportError(error, 'Failed to upload playlist cover:')
    errorMessage.value = '歌单封面上传失败'
  } finally {
    coverUploading.value = false
    input.value = ''
  }
}

async function savePlaylist() {
  if (!playlist.value || !requireLogin()) return

  if (!editName.value.trim()) {
    errorMessage.value = '请输入歌单名称'
    return
  }

  saving.value = true
  errorMessage.value = ''
  reportFeedback.value = ''
  try {
    const payload = {
      name: editName.value.trim(),
      description: editDescription.value.trim(),
      is_public: editIsPublic.value,
      ...(editCoverUrl.value.trim() ? { cover_url: editCoverUrl.value.trim() } : {}),
    }
    const updated = await updateMusicPlaylist(playlist.value.id, payload)
    const nextPlaylist: MusicPlaylistDetail = {
      ...updated,
      songs: playlist.value.songs,
      song_count: playlist.value.song_count,
    }
    playlist.value = nextPlaylist
    modulePlaylistDetailCache.set(String(nextPlaylist.id), nextPlaylist)
    queryClient?.setQueryData(musicKeys.playlistDetail(nextPlaylist.id), nextPlaylist)
    refreshPlaylists()
    syncEditForm(playlist.value)
    editing.value = false
  } catch (error) {
    reportError(error, 'Failed to update playlist:')
    errorMessage.value = error instanceof ApiErrorResponseError
      ? error.message
      : error instanceof Error
        ? error.message
        : '歌单保存失败'
  } finally {
    saving.value = false
  }
}

async function deletePlaylist() {
  if (!playlist.value || deleting.value || !requireLogin()) return
  deletePending.value = true
}

async function confirmDeletePlaylist() {
  if (!playlist.value || deleting.value) return
  const targetId = String(playlist.value.id)
  deleting.value = true
  errorMessage.value = ''
  reportFeedback.value = ''
  try {
    await deleteMusicPlaylist(targetId)
    modulePlaylistDetailCache.delete(targetId)
    queryClient?.removeQueries({ queryKey: musicKeys.playlistDetail(targetId) })
    queryClient?.invalidateQueries({ queryKey: musicKeys.playlists() })
    refreshPlaylists()
    editing.value = false
    closePlaylist()
  } catch (error) {
    reportError(error, 'Failed to delete playlist:')
    errorMessage.value = error instanceof ApiErrorResponseError
      ? error.message
      : error instanceof Error
        ? error.message
        : '歌单删除失败'
  } finally {
    deleting.value = false
    deletePending.value = false
  }
}

async function removePlaylistSong(songId: string) {
  if (!playlist.value || !canManagePlaylistSongs.value || removingSongIds.value.has(songId) || !requireLogin()) return

  removingSongIds.value = new Set([...removingSongIds.value, songId])
  errorMessage.value = ''
  reportFeedback.value = ''
  try {
    await removeMusicPlaylistSong(playlist.value.id, songId)
    const nextPlaylist: MusicPlaylistDetail = {
      ...playlist.value,
      songs: playlist.value.songs.filter((song) => String(song.id) !== songId),
      song_count: Math.max(0, (playlist.value.song_count ?? 0) - 1),
    }
    playlist.value = nextPlaylist
    modulePlaylistDetailCache.set(String(nextPlaylist.id), nextPlaylist)
    queryClient?.setQueryData(musicKeys.playlistDetail(nextPlaylist.id), nextPlaylist)
    refreshPlaylists()
  } catch (error) {
    reportError(error, 'Failed to remove playlist song:')
    errorMessage.value = '歌曲移除失败'
  } finally {
    const next = new Set(removingSongIds.value)
    next.delete(songId)
    removingSongIds.value = next
  }
}

async function persistSongOrder(nextSongs: MusicSongListItem[]) {
  const current = playlist.value
  if (!current || !requireLogin() || !canReorderPlaylistSongs.value) return

  playlist.value = { ...current, songs: nextSongs }
  pendingSongOrders.set(current.id, nextSongs)
  if (reordering.value) return

  reordering.value = true
  errorMessage.value = ''
  reportFeedback.value = ''
  try {
    while (pendingSongOrders.size > 0) {
      const nextOrder = pendingSongOrders.entries().next().value
      if (!nextOrder) break
      const [queuedPlaylistId, songs] = nextOrder
      pendingSongOrders.delete(queuedPlaylistId)
      try {
        await reorderMusicPlaylistSongs(queuedPlaylistId, songs.map((item) => String(item.id)))
        confirmedSongOrders.set(queuedPlaylistId, [...songs])
        if (playlist.value?.id === queuedPlaylistId) {
          errorMessage.value = ''
  reportFeedback.value = ''
          modulePlaylistDetailCache.set(String(queuedPlaylistId), playlist.value)
          queryClient?.setQueryData(musicKeys.playlistDetail(queuedPlaylistId), playlist.value)
        }
        refreshPlaylists()
      } catch (error) {
        reportError(error, 'Failed to reorder playlist songs:')
        if (playlist.value?.id === queuedPlaylistId) {
          const confirmedOrder = confirmedSongOrders.get(queuedPlaylistId)
          if (!pendingSongOrders.has(queuedPlaylistId) && confirmedOrder) {
            playlist.value = { ...playlist.value, songs: [...confirmedOrder] }
          }
          errorMessage.value = '歌单顺序保存失败'
        }
      }
    }
  } finally {
    reordering.value = false
  }
}

function movePlaylistSong(index: number, direction: -1 | 1) {
  if (!playlist.value) return
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= playlist.value.songs.length) return

  const nextSongs = [...playlist.value.songs]
  const [song] = nextSongs.splice(index, 1)
  if (!song) return
  nextSongs.splice(nextIndex, 0, song)

  void persistSongOrder(nextSongs)
}

function musicSongToPlayerSong(song: MusicSongListItem, playlistName: string, playlistId: string): Song {
  const albumTitle = song.album?.title || playlistName
  const albumId = song.album?.id || playlistId
  const artistText = song.artists?.map((artist) => artist.name).join(' / ') || '未知艺术家'
  return {
    id: song.id,
    playlist_id: playlistId,
    title: song.title,
    artist: artistText,
    album: albumTitle,
    album_id: albumId,
    year: 0,
    release_date: '',
    lyrics: song.lyrics || '',
    audio_url: song.audio_url || '',
    waveform_peaks: song.waveform_peaks,
    cover_url: song.cover_url || '',
    track_number: song.track_number,
    status: (song.status as Song['status']) || 'open',
    artists: song.artists?.map((artist) => ({
      id: artist.id,
      name: artist.name,
      username: '',
      email: '',
    })),
  }
}

const playableSongs = computed<Song[]>(() => {
  if (!playlist.value?.songs) return []
  const playlistName = playlist.value.name
  const currentPlaylistId = playlist.value.id
  return playlist.value.songs
    .filter((song): song is MusicSongListItem & { audio_url: string } => typeof song.audio_url === 'string' && song.audio_url.trim().length > 0)
    .map((song) => musicSongToPlayerSong(song, playlistName, currentPlaylistId))
})

const firstSongCover = computed(() => {
  const songs = playlist.value?.songs
  if (!songs || songs.length === 0) return null
  return songs[0]?.cover_url || songs[0]?.album?.cover_url || null
})

const displayCover = computed(() => playlist.value?.cover_url || firstSongCover.value || null)
const editCoverPreview = computed(() => editCoverUrl.value || firstSongCover.value || '')
const playlistOwnerName = computed(() => playlist.value?.owner_username?.trim() || 'Atoman Studio')
const ownsPlaylist = computed(() => {
  if (!authStore.isAuthenticated) return false
  if (!playlist.value?.user_id) return false
  return authStore.user?.uuid === playlist.value.user_id
})
const canEditPlaylist = computed(() => (
  ownsPlaylist.value
  && playlist.value?.kind !== 'favorite'
  && playlist.value?.kind !== 'later'
))
const canManagePlaylistSongs = computed(() => ownsPlaylist.value)
const canReorderPlaylistSongs = computed(() => (
  canManagePlaylistSongs.value
  && playlistSongMeta.value.total <= playlistSongMeta.value.page_size
))
const canBookmarkPlaylist = computed(() => {
  if (!playlist.value?.is_public) return false
  if (!authStore.isAuthenticated) return true
  if (!playlist.value?.user_id) return true
  return authStore.user?.uuid !== playlist.value.user_id
})

async function playPlaylist() {
  const current = playlist.value
  if (!current || playAllLoading.value) return
  const targetId = String(current.id)
  const generation = playlistRequests.currentGeneration()
  playAllLoading.value = true
  errorMessage.value = ''
  reportFeedback.value = ''
  try {
    const allSongs: MusicSongListItem[] = []
    let page = 1
    let hasMore = true
    while (hasMore) {
      const response = await listMusicPlaylistSongs(targetId, { page, page_size: 100 })
      if (!playlistRequests.isCurrent(generation) || String(playlist.value?.id) !== targetId) return
      allSongs.push(...response.data)
      hasMore = response.meta.has_more
      page += 1
    }
    const playable = allSongs
      .filter((song) => typeof song.audio_url === 'string' && song.audio_url.trim().length > 0)
      .map((song) => musicSongToPlayerSong(song, current.name, targetId))
    if (playable.length) player.playAlbum(playable)
  } catch (error) {
    if (!playlistRequests.isCurrent(generation)) return
    reportError(error, 'Failed to load full playlist queue:')
    errorMessage.value = '完整歌单加载失败'
  } finally {
    if (playlistRequests.isCurrent(generation)) playAllLoading.value = false
  }
}

function isPlaylistTrackCurrent(track: MusicSongListItem) {
  const current = player.currentSong
  return !!current && String(current.source_id || current.id) === String(track.id)
}

function isPlaylistTrackPlaying(track: MusicSongListItem) {
  return player.isPlaying && isPlaylistTrackCurrent(track)
}

function playTrack(track: MusicSongListItem) {
  if (!track.audio_url) return
  if (isPlaylistTrackCurrent(track)) {
    player.togglePlay()
    return
  }
  const index = playableSongs.value.findIndex((song) => song.id === track.id)
  player.playAlbum(playableSongs.value, index >= 0 ? index : 0)
}

async function toggleBookmark() {
  const targetPlaylist = playlist.value
  if (!targetPlaylist || bookmarkLoading.value || !requireLogin()) return

  const playlistId = String(targetPlaylist.id)
  const loadGeneration = playlistRequests.currentGeneration()
  const wasBookmarked = isBookmarked.value
  const isCurrentTarget = () => (
    playlistRequests.isCurrent(loadGeneration) && String(playlist.value?.id) === playlistId
  )

  bookmarkLoading.value = true
  errorMessage.value = ''
  reportFeedback.value = ''
  try {
    if (wasBookmarked) {
      await deletePlaylistBookmark(playlistId)
      if (!isCurrentTarget()) return
      isBookmarked.value = false
      playlist.value = {
        ...targetPlaylist,
        bookmark_count: Math.max(0, (targetPlaylist.bookmark_count ?? 0) - 1),
      }
      refreshPlaylists()
      return
    }

    await createPlaylistBookmark(playlistId)
    if (!isCurrentTarget()) return
    isBookmarked.value = true
    playlist.value = {
      ...targetPlaylist,
      bookmark_count: (targetPlaylist.bookmark_count ?? 0) + 1,
    }
    refreshPlaylists()
  } catch (error) {
    if (!isCurrentTarget()) return
    reportError(error, 'Failed to toggle playlist bookmark:')
    errorMessage.value = '操作失败'
  } finally {
    if (isCurrentTarget()) bookmarkLoading.value = false
  }
}

const { setPageMeta, restorePageMeta } = usePageMeta()

watch(
  [isOpen, topLayer, playlist, displayCover],
  ([open, top, current, cover]) => {
    if (!open) {
      restorePageMeta()
      return
    }
    if (!top || !current) return
    setPageMeta({
      title: `${current.name} - 歌单`,
      description: buildMetaDescription(current.description, current.name),
      canonical: buildCanonicalUrl(`/music/playlist/${encodeURIComponent(String(current.id))}`),
      image: cover || undefined,
      author: current.owner_username || undefined,
      ogType: 'music.playlist',
      schemaType: 'MusicPlaylist',
    })
  },
  { immediate: true },
)

watch(playlistId, loadPlaylist, { immediate: true })
watch(playlist, syncEditForm, { immediate: true })
watch(
  () => state.value.playlistRefreshToken,
  () => {
    modulePlaylistDetailCache.clear()
    queryClient?.invalidateQueries({ queryKey: musicKeys.playlists() })
    if (playlistId.value) void loadPlaylist(playlistId.value)
  },
)
watch(
  () => authStore.isAuthenticated,
  () => {
    if (playlistId.value) void loadPlaylist(playlistId.value)
  },
)
</script>

<template>
  <PSheet
    :show="isOpen"
    :title="sheetTitle"
    mode="full"
    content-max-width="72rem"
    @close="closeCurrentPlaylist"
    @activate="returnCurrentPlaylist"
    :is-shifted="shifted || editing"
    :is-top-layer="topLayer && !editing"
    :layer-index="layerIndex"
    :stack-size="stackSize + (editing ? 1 : 0)"
    :index="layerIndex"
    panel-class="playlist-drawer"
    :navigation="navigation"
    :navigation-key="playlistId || ''"
    :navigation-direction="navigationDirection"
    :navigation-loading="navigationLoading"
    @navigate="navigate"
  >
    <template #header>
      <div class="playlist-header-container">
        <!-- Spotify-style Cover Collage / Art Block -->
        <div class="playlist-cover-wrapper">
          <div v-if="displayCover" class="cover-single">
            <img :src="displayCover" class="single-img" alt="歌单封面" />
          </div>
          <div v-else class="cover-placeholder">
            <Disc class="placeholder-icon" :size="36" />
          </div>
        </div>

        <div class="playlist-meta-info">
          <span class="playlist-eyebrow">歌单 / PLAYLIST</span>
          <h2 class="playlist-title">{{ playlist?.name || '歌单详情' }}</h2>
          <p v-if="playlist?.description" class="playlist-description">{{ playlist.description }}</p>
          <div class="playlist-stats">
            <span class="stat-author">{{ playlistOwnerName }}</span>
            <span class="stat-dot">•</span>
            <span class="stat-count">{{ playlist?.song_count || 0 }} 首单曲</span>
            <span class="stat-dot">•</span>
            <span class="stat-count">{{ playlist?.is_public ? '公开' : '私有' }}</span>
          </div>
        </div>
      </div>
    </template>

    <div class="playlist-body">
      <!-- Action Bar -->
      <div class="playlist-actions-bar">
        <PButton
          variant="secondary"
          :disabled="playAllLoading || !(playlist?.song_count || playableSongs.length)"
          @click="playPlaylist"
        >
          {{ playAllLoading ? '加载中' : '播放全部' }}
        </PButton>
        <PButton
          v-if="canEditPlaylist && !editing"
          variant="secondary"
          data-testid="playlist-edit-button"
          @click="startEditPlaylist"
        >
          编辑
        </PButton>
        <PButton
          v-if="canBookmarkPlaylist"
          variant="secondary"
          :loading="bookmarkLoading"
          :title="isBookmarked ? '取消收藏' : '收藏歌单'"
          data-testid="playlist-bookmark-button"
          @click="toggleBookmark"
        >
          <Check v-if="!bookmarkLoading && isBookmarked" :size="16" aria-hidden="true" />
          <Bookmark v-else-if="!bookmarkLoading" :size="16" aria-hidden="true" />
          {{ isBookmarked ? '已收藏' : '收藏歌单' }}
        </PButton>
        <PButton
          v-if="authStore.isAuthenticated && !ownsPlaylist"
          variant="secondary"
          data-testid="playlist-report-button"
          @click="reportDialogOpen = true"
        >
          <Flag :size="16" aria-hidden="true" />
          举报
        </PButton>
      </div>
      <p v-if="reportFeedback" class="state-line" role="status">{{ reportFeedback }}</p>

      <!-- Tracks Table -->
      <div class="tracks-container">
        <div class="tracks-header">
          <div class="col-index">#</div>
          <div class="col-title">标题</div>
          <div class="col-album">专辑</div>
          <div class="col-status"></div>
        </div>

        <p v-if="errorMessage" class="state-line error">
          <AlertCircle :size="16" /> {{ errorMessage }}
        </p>
        <p v-else-if="loading" class="state-line loading">正在加载歌单内容...</p>
        <PEmpty
          v-else-if="!playlist?.songs?.length"
          compact
          title="曲目库为空"
          description="尚未添加音频曲目"
        />
        
        <div
          v-else
          v-for="(track, index) in playlist.songs"
          :key="track.id"
          class="track-row"
          :class="{
            'is-disabled': !track.audio_url,
            'is-current': isPlaylistTrackCurrent(track),
            'is-playing': isPlaylistTrackPlaying(track),
          }"
          :aria-current="isPlaylistTrackCurrent(track) ? 'true' : undefined"
        >
          <div class="col-index">
            <button
              class="row-play-btn"
              type="button"
              :disabled="!track.audio_url"
              @click="playTrack(track)"
              :aria-label="`${isPlaylistTrackPlaying(track) ? '暂停' : '播放'} ${track.title}`"
            >
              <TrackNowPlayingMark
                v-if="isPlaylistTrackCurrent(track)"
                class="row-num"
                :playing="isPlaylistTrackPlaying(track)"
              />
              <span v-else class="row-num">{{ (playlistSongMeta.page - 1) * playlistSongMeta.page_size + index + 1 }}</span>
              <Pause v-if="isPlaylistTrackPlaying(track)" class="row-play-icon" :size="14" fill="currentColor" />
              <Play v-else class="row-play-icon" :size="14" fill="currentColor" />
            </button>
          </div>

          <div class="col-title">
            <div class="track-meta">
              <RouterLink class="track-name" :to="`/music/song/${track.id}`">{{ track.title }}</RouterLink>
              <span class="track-artists-text">
                <template v-if="track.artists?.length">
                  <template v-for="(artist, artistIndex) in track.artists" :key="artist.id">
                    <span v-if="artistIndex" aria-hidden="true"> / </span>
                    <button type="button" :data-testid="`playlist-track-artist-${artist.id}`" @click="openArtist(String(artist.id))">{{ artist.name }}</button>
                  </template>
                </template>
                <span v-else>未知艺术家</span>
              </span>
            </div>
          </div>

          <div class="col-album">
            <button v-if="track.album?.id" type="button" class="album-name" :data-testid="`playlist-track-album-${track.album.id}`" @click="openAlbum(String(track.album.id))">{{ track.album.title }}</button>
            <span v-else class="album-name">未归属专辑</span>
          </div>

          <div class="col-status">
            <span v-if="!track.audio_url" class="badge-no-audio">无音频</span>
            <span v-if="canReorderPlaylistSongs" class="track-order-actions">
              <button
                type="button"
                class="track-order-btn"
                :disabled="index === 0 || reordering || !canReorderPlaylistSongs"
                :data-testid="`playlist-move-song-up-${track.id}`"
                aria-label="上移歌曲"
                @click="movePlaylistSong(index, -1)"
              >
                ↑
              </button>
              <button
                type="button"
                class="track-order-btn"
                :disabled="index === playlist.songs.length - 1 || reordering || !canReorderPlaylistSongs"
                :data-testid="`playlist-move-song-down-${track.id}`"
                aria-label="下移歌曲"
                @click="movePlaylistSong(index, 1)"
              >
                ↓
              </button>
            </span>
            <button
              v-if="canManagePlaylistSongs"
              type="button"
              class="track-remove-btn"
              :disabled="removingSongIds.has(String(track.id))"
              :data-testid="`playlist-remove-song-${track.id}`"
              @click="removePlaylistSong(String(track.id))"
            >
              移除
            </button>
          </div>
        </div>
        <PaginationBar
          v-if="playlistSongMeta.total > playlistSongMeta.page_size"
          :meta="playlistSongMeta"
          :loading="playlistSongsLoading"
          @change="loadPlaylistSongs"
        />
      </div>
    </div>
  </PSheet>

  <PlaylistEditSheet
    :show="editing"
    :index="editSheetIndex"
    :stack-size="stackSize + (editing ? 1 : 0)"
    :is-top-layer="topLayer && !deletePending"
    :name="editName"
    :description="editDescription"
    :is-public="editIsPublic"
    :cover-preview="editCoverPreview"
    :cover-uploading="coverUploading"
    :saving="saving"
    :deleting="deleting"
    :error="errorMessage"
    @close="cancelEditPlaylist"
    @save="savePlaylist"
    @delete="deletePlaylist"
    @cover-change="handleCoverChange"
    @update:name="editName = $event"
    @update:description="editDescription = $event"
    @update:is-public="editIsPublic = $event"
  />

  <PConfirm
    :show="deletePending"
    title="删除歌单"
    message="删除后无法恢复，确定删除这张歌单吗？"
    confirm-text="删除"
    danger
    :loading="deleting"
    @confirm="confirmDeletePlaylist"
    @cancel="deletePending = false"
  />
  <ContentReportDialog
    v-if="playlist"
    v-model="reportDialogOpen"
    title="举报歌单"
    above-player
    :on-submit="submitPlaylistReport"
  />
</template>

<style scoped>
@import "./playlistDrawer.css";
</style>
