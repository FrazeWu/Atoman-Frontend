<!-- web/src/components/music/ArtistDrawer.vue -->
<script setup lang="ts">
import { reportError } from '@/utils/logger'
import { computed, inject, ref, watch } from 'vue'
import { Pause, Play, UserRound } from 'lucide-vue-next'
import { ApiErrorResponseError } from '@/api/client'
import PSheet from '@/components/ui/PSheet.vue'
import PButton from '@/components/ui/PButton.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import MusicContributorsBlock from '@/components/music/MusicContributorsBlock.vue'
import MusicDescriptionPreview from '@/components/music/MusicDescriptionPreview.vue'
import MusicEntryStateControl from '@/components/music/MusicEntryStateControl.vue'
import TrackNowPlayingMark from '@/components/music/TrackNowPlayingMark.vue'
import TrackPopularityBars from '@/components/music/TrackPopularityBars.vue'
import { useMusicDrawers } from '@/composables/useMusicDrawers'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { useRequestGeneration } from '@/composables/useRequestGeneration'
import { useMusicSheetNavigation } from '@/composables/useMusicSheetNavigation'
import { buildCanonicalUrl, buildMetaDescription, usePageMeta } from '@/composables/usePageMeta'
import { usePlayerStore } from '@/stores/player'
import type { Song } from '@/types'
import type { MusicSheetLayer } from './musicSheetTypes'
import { resolveMusicRedirect } from '@/utils/musicRedirect'
import {
  getMusicArtist,
  listMusicAlbums,
  listMusicSongs,
  createArtistBookmark,
  deleteArtistBookmark,
  listArtistBookmarks,
  listArtistContributors,
  type MusicContributor,
  type MusicAlbumListItem,
  type MusicArtistListItem,
  type MusicSongListItem,
} from '@/api/musicV1'
import { formatStoredPartialDate } from '@/components/music/birthDateMask'
import { formatAlbumTypeLabel } from '@/utils/musicMedia'
import { VUE_QUERY_CLIENT, type QueryClient } from '@tanstack/vue-query'
import { musicKeys } from '@/entities/music'

const moduleArtistDetailCache = new Map<string, MusicArtistListItem>()
const moduleArtistReleasesCache = new Map<string, { albums?: MusicAlbumListItem[]; songs?: MusicSongListItem[]; meta: any }>()
const moduleArtistTopSongsCache = new Map<string, MusicSongListItem[]>()

function resolveQueryClient(): QueryClient | null {
  return inject(VUE_QUERY_CLIENT, null)
}

type ArtistLayer = Extract<MusicSheetLayer, { kind: 'artist' }>
const props = withDefaults(defineProps<{ layer?: ArtistLayer; layerIndex?: number; stackSize?: number }>(), { layerIndex: 0, stackSize: 1 })
const queryClient = resolveQueryClient()
const { state, closeArtist, returnToLayer, isArtistShifted, isLayerActive, isLayerShifted, isTopLayer, openArtist, openAlbum, openSong, replaceArtist, openMusicCreationFlow, openNestedAction } = useMusicDrawers()
const { isAuthenticated, requireLogin } = useLoginRedirect()
const player = usePlayerStore()
const artistId = computed(() => props.layer?.payload.artistId ?? state.value.artistId)
const isOpen = computed(() => props.layer ? isLayerActive(props.layer.key) : artistId.value !== null)
const shifted = computed(() => props.layer ? isLayerShifted(props.layer.key) : isArtistShifted.value)
const topLayer = computed(() => props.layer ? isTopLayer(props.layer.key) : true)
// Creation now uses the same responsive sheet flow in mobile web and app shells.
const canCreateMusic = true
const { navigation, loading: navigationLoading, direction: navigationDirection, navigate } = useMusicSheetNavigation('artist', artistId, replaceArtist, topLayer)
const closeCurrentArtist = () => closeArtist(props.layer?.key)
const artist = ref<MusicArtistListItem | null>(null)
const displayName = computed(() => artist.value?.display_name || artist.value?.name || '')
const sheetTitle = computed(() => displayName.value.trim()
  ? `艺术家-${displayName.value.trim()}`
  : '艺术家-加载中')
const { setPageMeta, restorePageMeta } = usePageMeta()

watch(
  [isOpen, topLayer, artist, displayName],
  ([open, top, current, name]) => {
    if (!open) {
      restorePageMeta()
      return
    }
    if (!top || !current || !name) return
    setPageMeta({
      title: `${name} - 音乐人`,
      description: buildMetaDescription(current.bio, name),
      canonical: buildCanonicalUrl(`/music/artist/${encodeURIComponent(String(current.id))}`),
      image: current.image_url || undefined,
      ogType: 'profile',
      schemaType: 'MusicGroup',
    })
  },
  { immediate: true },
)
const returnCurrentArtist = () => props.layer && returnToLayer(props.layer.key)
const albums = ref<MusicAlbumListItem[]>([])
const songs = ref<MusicSongListItem[]>([])
const topSongs = ref<MusicSongListItem[]>([])
const topSongsExpanded = ref(false)
const loading = ref(false)
const releaseLoading = ref(false)
const errorMessage = ref('')
const releaseErrorMessage = ref('')
const redirectMessage = ref('')
const isBookmarked = ref(false)
const bookmarkLoading = ref(false)
const lastLoadKey = ref<string | null>(null)
const artistRequests = useRequestGeneration()
const releaseRequests = useRequestGeneration()
const contributors = ref<MusicContributor[]>([])
const contributorTotal = ref(0)
const artistAlbumPageSize = 24
const releaseMeta = ref({ page: 1, page_size: artistAlbumPageSize, total: 0, has_more: false })

const formerNames = computed(() => {
  const currentNames = new Set(
    [artist.value?.name, artist.value?.display_name]
      .map((name) => name?.trim().toLocaleLowerCase())
      .filter((name): name is string => Boolean(name)),
  )
  const seen = new Set<string>()
  const names: Array<{ name: string; startDate?: string; endDate?: string }> = []

  const addName = (value: unknown, startDate?: unknown, endDate?: unknown) => {
    if (typeof value !== 'string') return
    const name = value.trim()
    const key = name.toLocaleLowerCase()
    if (!name || currentNames.has(key)) return
    if (seen.has(key)) {
      const existing = names.find((item) => item.name.toLocaleLowerCase() === key)
      if (existing) {
        if (!existing.startDate && typeof startDate === 'string' && startDate.trim()) existing.startDate = startDate.trim()
        if (!existing.endDate && typeof endDate === 'string' && endDate.trim()) existing.endDate = endDate.trim()
      }
      return
    }
    seen.add(key)
    names.push({
      name,
      startDate: typeof startDate === 'string' && startDate.trim() ? startDate.trim() : undefined,
      endDate: typeof endDate === 'string' && endDate.trim() ? endDate.trim() : undefined,
    })
  }

  for (const alias of artist.value?.aliases ?? []) addName(alias.alias)

  try {
    const stageNames = JSON.parse(artist.value?.stage_names_json || '[]') as unknown
    if (Array.isArray(stageNames)) {
      for (const stageName of stageNames) {
        if (typeof stageName === 'string') {
          addName(stageName)
        } else {
          const record = stageName as { name?: unknown; start_date_text?: unknown; end_date_text?: unknown }
          addName(record?.name, record?.start_date_text, record?.end_date_text)
        }
      }
    }
  } catch {
    // Ignore malformed legacy data and keep aliases available.
  }

  return names.map(({ name, startDate, endDate }) => ({
    name,
    period: startDate || endDate ? `（${startDate || ''}-${endDate || ''}）` : '',
  }))
})
const artistAlbumCount = computed(() => {
  const current = artist.value as (MusicArtistListItem & { albums?: unknown }) | null
  if (current) {
    if (typeof current.albums === 'number' && Number.isFinite(current.albums)) return current.albums
    if (Array.isArray(current.albums) && current.albums.length > 0) return current.albums.length
  }
  if (releaseType.value === 'album') {
    return releaseMeta.value.total || albums.value.length
  }
  return albums.value.length
})

function formatDisplayPartialDate(value?: string, precision?: string) {
  if (precision === 'unknown' || !value) return ''
  const date = value.split('T')[0]
  const [year = '', month = '', day = ''] = date.split('-')
  if (precision === 'year' && year) return `${year} 年`
  if (precision === 'month' && year && month) return `${year} 年 ${Number(month)} 月`
  return year && month && day ? `${year}-${month}-${day}` : value
}

const artistStatsLine = computed(() => {
  const current = artist.value
  if (!current) return ''
  const parts: string[] = []
  if (current.artist_form === 'group') parts.push('组合')
  const origin = [current.nationality?.trim(), current.birth_place?.trim()].filter(Boolean).join(' · ')
  if (origin) parts.push(origin)
  const birthDate = formatDisplayPartialDate(current.birth_date, current.birth_date_precision)
  if (birthDate) {
    parts.push(current.artist_form === 'group' ? `成立于 ${birthDate}` : `生于 ${birthDate}`)
  } else if (current.birth_year && current.birth_year > 0) {
    parts.push(current.death_year && current.death_year > 0 ? `${current.birth_year}–${current.death_year}` : `${current.birth_year} 年`)
  } else if (current.artist_form === 'group' && current.active_start_date) {
    const activeStart = formatDisplayPartialDate(current.active_start_date, current.active_start_date_precision)
    if (activeStart) parts.push(`活跃于 ${activeStart}`)
  }
  if (artistAlbumCount.value > 0) parts.push(`${artistAlbumCount.value} 张专辑`)
  if (current.play_count && current.play_count > 0) parts.push(`${current.play_count} 次播放`)
  if (current.bookmark_count && current.bookmark_count > 0) parts.push(`${current.bookmark_count} 人订阅`)
  return parts.join(' · ')
})

const memberGroups = computed(() => artist.value?.member_groups ?? { current: [], former: [] })
const hasMemberGroups = computed(() => (
  artist.value?.artist_form === 'group'
  && (memberGroups.value.current.length > 0 || memberGroups.value.former.length > 0)
))

type AlbumSortMode = 'date-desc' | 'date-asc' | 'hot-desc'
type ReleaseType = 'album' | 'song' | 'group'
const albumSortMode = ref<AlbumSortMode>('date-desc')
const releaseType = ref<ReleaseType>('album')
const groupWorkType = ref<'album' | 'song'>('album')
const showingAlbums = computed(() => releaseType.value === 'album' || (releaseType.value === 'group' && groupWorkType.value === 'album'))
const releaseTypeOptions = computed(() => [
  { label: '专辑', value: 'album', testid: 'artist-release-type-album' },
  { label: '歌曲', value: 'song', testid: 'artist-release-type-song' },
  ...(artist.value?.artist_form !== 'group' ? [{ label: '乐队作品', value: 'group', testid: 'artist-release-type-group' }] : []),
])
const groupWorkTypeOptions = [{ label: '专辑', value: 'album' }, { label: '歌曲', value: 'song' }]

const albumSortOptions = [
  { label: '最新发布 (降序)', value: 'date-desc' },
  { label: '最早发布 (升序)', value: 'date-asc' },
  { label: '按热度排序', value: 'hot-desc' },
]

function albumSortQuery(mode: AlbumSortMode): '-release_date' | 'release_date' | 'hot' {
  if (mode === 'date-asc') return 'release_date'
  if (mode === 'hot-desc') return 'hot'
  return '-release_date'
}

function formatAlbumReleaseDate(release: { release_date?: string; release_date_precision?: string; year?: number }) {
  if (release.release_date && !['0000', '0001', '----'].includes(release.release_date.slice(0, 4))) {
		const cleaned = formatStoredPartialDate(release.release_date, release.release_date_precision).replace(/-/g, '/')
    if (cleaned.length >= 4) return cleaned
  }
  if (typeof release.year === 'number' && Number.isFinite(release.year) && release.year > 0) {
    return String(release.year)
  }
  return '----'
}

function albumTrackCount(album: MusicAlbumListItem) {
  if (Array.isArray(album.songs) && album.songs.length > 0) return album.songs.length
  const raw = album as Record<string, unknown>
  if (Array.isArray(raw.tracks) && raw.tracks.length > 0) return raw.tracks.length
  if (typeof raw.song_count === 'number') return raw.song_count
  if (typeof raw.track_count === 'number') return raw.track_count
  if (typeof raw.songs_count === 'number') return raw.songs_count
  if (typeof raw.tracks_count === 'number') return raw.tracks_count
  return 0
}

function normalizeAlbumIdentity(value: string | undefined): string {
  return (value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[\s\u3000]+/g, '')
}

function albumIdentity(album: MusicAlbumListItem): string {
  const releaseDate = album.release_date || (album.year ? String(album.year) : '')
  return `${normalizeAlbumIdentity(album.title)}|${normalizeAlbumIdentity(releaseDate)}`
}

function albumCompleteness(album: MusicAlbumListItem): number {
  return (album.description?.trim() ? 4 : 0)
    + (album.cover_url?.trim() ? 2 : 0)
    + (albumTrackCount(album) > 0 ? 1 : 0)
}

function dedupeArtistAlbums(items: MusicAlbumListItem[]): MusicAlbumListItem[] {
  const byIdentity = new Map<string, MusicAlbumListItem>()
  for (const album of items) {
    const key = albumIdentity(album)
    const existing = byIdentity.get(key)
    if (!existing || albumCompleteness(album) > albumCompleteness(existing)) {
      byIdentity.set(key, album)
    }
  }
  return [...byIdentity.values()]
}

function compareAlbumReleaseDate(a: MusicAlbumListItem, b: MusicAlbumListItem, descending = false) {
  const dateA = a.release_date || (a.year ? `${a.year}-01-01` : '')
  const dateB = b.release_date || (b.year ? `${b.year}-01-01` : '')
  const dateOrder = dateA.localeCompare(dateB)
  if (dateOrder !== 0) return descending ? -dateOrder : dateOrder

  const trackOrder = albumTrackCount(b) - albumTrackCount(a)
  if (trackOrder !== 0) return trackOrder
  return (b.created_at || '').localeCompare(a.created_at || '')
}

const sortedAlbums = computed(() => {
  const list = [...albums.value]
  if (albumSortMode.value === 'date-asc') {
    return list.sort((a, b) => compareAlbumReleaseDate(a, b))
  } else if (albumSortMode.value === 'hot-desc') {
    return list.sort((a, b) => (b.hot_score ?? b.play_count ?? 0) - (a.hot_score ?? a.play_count ?? 0))
  } else {
    // date-desc (最新发布在前面)
    return list.sort((a, b) => compareAlbumReleaseDate(a, b, true))
  }
})

const artistSongs = computed(() => songs.value)
const visibleTopSongs = computed(() => (topSongsExpanded.value ? topSongs.value : topSongs.value.slice(0, 5)))
const topSongsMaxPlayCount = computed(() => Math.max(...topSongs.value.map((song) => Number(song.play_count) || 0), 0))
const artistSongsMaxPlayCount = computed(() => Math.max(...artistSongs.value.map((song) => Number(song.play_count) || 0), 0))

function toPlayableSongs(items: MusicSongListItem[]): Song[] {
  const playable: Song[] = []
  for (const song of items) {
    const audioUrl = song.audio_url?.trim()
    if (!audioUrl) continue
    const releaseDate = song.release_date || ''
    playable.push({
      summary_only: song.summary_only,
      id: song.id,
      title: song.title,
      artist: song.artists?.map((item) => item.name).join(', ') || displayName.value || '未知艺术家',
      album: song.album?.title || '',
      album_id: song.album?.id || song.album_id || '',
      year: Number((song.album?.release_date || releaseDate).slice(0, 4)) || 0,
      release_date: releaseDate,
      lyrics: song.lyrics || '',
      audio_url: audioUrl,
      cover_url: song.cover_url?.trim() || song.album?.cover_url?.trim() || '',
      track_number: song.track_number,
      disc_number: song.disc_number,
      status: (song.status as Song['status'] | undefined) || 'open',
      artists: song.artists?.map((item) => ({
        id: item.id,
        name: item.name,
        username: '',
        email: '',
      })),
    })
  }
  return playable
}

const playableArtistSongs = computed<Song[]>(() => toPlayableSongs(artistSongs.value))
const playableTopSongs = computed<Song[]>(() => toPlayableSongs(topSongs.value))

const playableArtistSongIds = computed(() => new Set(playableArtistSongs.value.map((song) => String(song.id))))
const playableTopSongIds = computed(() => new Set(playableTopSongs.value.map((song) => String(song.id))))
const canPlayTopSongs = computed(() => playableTopSongs.value.length > 0)
const isPlayingTopSongs = computed(() => {
  const current = player.currentSong
  if (!player.isPlaying || !current) return false
  return playableTopSongIds.value.has(String(current.source_id || current.id))
})

function openArtistSong(song: MusicSongListItem) {
  openSong(song.id)
}

function canPlayArtistSong(song: MusicSongListItem) {
  return playableArtistSongIds.value.has(String(song.id))
}

function canPlayTopSong(song: MusicSongListItem) {
  return playableTopSongIds.value.has(String(song.id))
}

function isArtistSongCurrent(song: MusicSongListItem) {
  const current = player.currentSong
  return !!current && String(current.source_id || current.id) === String(song.id)
}

function isArtistSongPlaying(song: MusicSongListItem) {
  return player.isPlaying && isArtistSongCurrent(song)
}

function playSongInQueue(song: MusicSongListItem, queue: Song[]) {
  if (isArtistSongCurrent(song)) {
    player.togglePlay()
    return
  }
  const startIndex = queue.findIndex((item) => String(item.id) === String(song.id))
  if (startIndex >= 0) player.playAlbum(queue, startIndex)
}

function playArtistSong(song: MusicSongListItem) {
  if (!canPlayArtistSong(song)) return
  playSongInQueue(song, playableArtistSongs.value)
}

function playTopSong(song: MusicSongListItem) {
  if (!canPlayTopSong(song)) return
  playSongInQueue(song, playableTopSongs.value)
}

function playAllTopSongs() {
  if (!playableTopSongs.value.length) return
  if (isPlayingTopSongs.value) {
    player.togglePlay()
    return
  }
  player.playAlbum(playableTopSongs.value, 0)
}

function formatArtistSongDuration(seconds?: number) {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return ''
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

function formatSongArtists(song: MusicSongListItem) {
  const credits = [...(song.artist_credits ?? [])]
    .filter((credit) => credit.artist?.name.trim())
    .sort((left, right) => left.position - right.position)
  const uniqueNames = (items: typeof credits) => [...new Set(items.map((credit) => credit.artist?.name.trim()).filter(Boolean))] as string[]
  const primaryCredits = credits.filter((credit) => credit.role === 'primary')
  const primaryIDs = new Set(primaryCredits.map((credit) => credit.artist_id))
  const featuredCredits = credits.filter((credit) => credit.role === 'featured' && !primaryIDs.has(credit.artist_id))
  if (primaryCredits.length && featuredCredits.length) {
    return `${uniqueNames(primaryCredits).join(' / ')} feat. ${uniqueNames(featuredCredits).join('、')}`
  }
  const names = song.artists?.map((artist) => artist.name.trim()).filter(Boolean) ?? []
  return names.join(' / ') || displayName.value || '未知艺术家'
}

function formatMemberPeriod(joinDate?: string, leaveDate?: string, joinPrecision?: string, leavePrecision?: string) {
  const start = formatStoredPartialDate(joinDate, joinPrecision) || '未知'
  const end = formatStoredPartialDate(leaveDate, leavePrecision) || '至今'
  return `${start} - ${end}`
}

async function loadArtistReleases(targetArtistId: string | null, page = 1, chooseDefault = false) {
  const { isCurrent } = releaseRequests.beginRequest()
  if (!targetArtistId) {
    if (isCurrent()) {
      releaseLoading.value = false
      releaseErrorMessage.value = ''
      releaseMeta.value = { page: 1, page_size: artistAlbumPageSize, total: 0, has_more: false }
    }
    return
  }

  const requestedType = releaseType.value
  const requestedGroupType = groupWorkType.value
  const isAlbumList = requestedType === 'album' || (requestedType === 'group' && requestedGroupType === 'album')
  const relation = requestedType === 'group' ? { artist_relation: 'participating' as const } : {}
  const requestedSort = albumSortMode.value
  const isCurrentLoad = () => isCurrent() && artistId.value === targetArtistId
  const forceRefresh = state.value.artistRefreshToken > 0
  const cacheKey = `${targetArtistId}:${requestedType}:${requestedGroupType}:${requestedSort}:${page}`
  const cachedReleases = !forceRefresh && !chooseDefault ? moduleArtistReleasesCache.get(cacheKey) : null
  if (cachedReleases) {
    releaseLoading.value = false
    releaseMeta.value = cachedReleases.meta
    if (isAlbumList && cachedReleases.albums) {
      albums.value = cachedReleases.albums
    } else if (requestedType !== 'album' && cachedReleases.songs) {
      songs.value = cachedReleases.songs
    }
  } else {
    releaseLoading.value = true
  }
  releaseErrorMessage.value = ''
  try {
    if (isAlbumList) {
      const filters = { artist_id: targetArtistId, ...relation, sort: albumSortQuery(requestedSort), page, page_size: artistAlbumPageSize }
      const response = forceRefresh
        ? await listMusicAlbums(filters, { force: true })
        : await listMusicAlbums(filters)
      if (!isCurrentLoad()) return
      releaseMeta.value = response.meta
      const deduped = dedupeArtistAlbums(response.data)
      albums.value = deduped
      moduleArtistReleasesCache.set(cacheKey, { albums: deduped, meta: response.meta })
      if (chooseDefault && response.meta.total === 0) {
        const directSongs = await listMusicSongs({ artist_id: targetArtistId, release_type: 'single,leak', page: 1, page_size: 1 })
        if (!isCurrentLoad()) return
        if (directSongs.meta.total > 0) { releaseType.value = 'song'; return }
        if (artist.value?.artist_form !== 'group') {
          const groupAlbums = await listMusicAlbums({ artist_id: targetArtistId, artist_relation: 'participating', page: 1, page_size: 1 })
          if (!isCurrentLoad()) return
          if (groupAlbums.meta.total > 0) { groupWorkType.value = 'album'; releaseType.value = 'group'; return }
          const groupSongs = await listMusicSongs({ artist_id: targetArtistId, artist_relation: 'participating', release_type: 'single,leak', page: 1, page_size: 1 })
          if (!isCurrentLoad()) return
          if (groupSongs.meta.total > 0) { groupWorkType.value = 'song'; releaseType.value = 'group' }
        }
      }
    } else {
      const filters = {
        artist_id: targetArtistId,
        ...relation,
        release_type: 'single,leak' as const,
        sort: albumSortQuery(requestedSort),
        page,
        page_size: artistAlbumPageSize,
      }
      const response = forceRefresh
        ? await listMusicSongs(filters, { force: true })
        : await listMusicSongs(filters)
      if (!isCurrentLoad()) return
      releaseMeta.value = response.meta
      songs.value = response.data
      moduleArtistReleasesCache.set(cacheKey, { songs: response.data, meta: response.meta })
    }
  } catch (error) {
    if (!isCurrentLoad()) return
    releaseErrorMessage.value = requestedType === 'group' ? '乐队作品加载失败' : isAlbumList ? '专辑列表加载失败' : '歌曲列表加载失败'
    reportError(error, requestedType === 'album' ? 'Failed to load artist albums:' : 'Failed to load artist songs:')
  } finally {
    if (isCurrentLoad()) releaseLoading.value = false
  }
}

function changeReleasePage(page: number) {
  if (page < 1) return
  void loadArtistReleases(artistId.value, page)
}

async function loadArtistContributors(targetArtistId: string, isCurrentLoad: () => boolean) {
  try {
    const response = await listArtistContributors(targetArtistId)
    if (!isCurrentLoad()) return
    contributors.value = response.data
    contributorTotal.value = response.total
  } catch (error) {
    if (!isCurrentLoad()) return
    contributors.value = []
    contributorTotal.value = 0
    reportError(error, 'Failed to load artist contributors:')
  }
}

async function loadArtistBookmarkState(targetArtistId: string, isCurrentLoad: () => boolean) {
  if (!isAuthenticated.value) {
    if (isCurrentLoad()) isBookmarked.value = false
    return
  }
  try {
    const bookmarks = [] as Awaited<ReturnType<typeof listArtistBookmarks>>['data']
    let page = 1
    let hasMore = true
    while (hasMore) {
      const response = await listArtistBookmarks({ page, page_size: 100 })
      bookmarks.push(...response.data)
      hasMore = Boolean(response.meta?.has_more)
      page += 1
    }
    if (!isCurrentLoad()) return
    isBookmarked.value = bookmarks.some((bookmark) => String(bookmark.artist_id) === targetArtistId)
  } catch (error) {
    if (!isCurrentLoad()) return
    isBookmarked.value = false
    if (!(error instanceof ApiErrorResponseError && error.status === 401)) {
      reportError(error, 'Failed to load artist bookmark:')
    }
  }
}

async function loadArtistTopSongs(targetArtistId: string, isCurrentLoad: () => boolean, forceRefresh: boolean) {
  if (!forceRefresh) {
    const cached = moduleArtistTopSongsCache.get(targetArtistId)
    if (cached) {
      if (isCurrentLoad()) topSongs.value = cached
      return
    }
  }
  try {
    const response = await listMusicSongs(
      { artist_id: targetArtistId, sort: 'hot', page: 1, page_size: 10 },
      forceRefresh ? { force: true } : undefined,
    )
    if (!isCurrentLoad()) return
    const items = response.data ?? []
    topSongs.value = items
    moduleArtistTopSongsCache.set(targetArtistId, items)
  } catch (error) {
    if (isCurrentLoad()) topSongs.value = []
    reportError(error, 'Failed to load artist top songs:')
  }
}

async function loadArtist(targetArtistId: string | null) {
  const { isCurrent: isCurrentLoad } = artistRequests.beginRequest()
  releaseRequests.beginRequest()
  releaseLoading.value = false
  releaseType.value = 'album'
  groupWorkType.value = 'album'
  if (!targetArtistId) {
    if (isCurrentLoad()) {
      artist.value = null
      albums.value = []
      songs.value = []
      topSongs.value = []
      topSongsExpanded.value = false
      isBookmarked.value = false
      contributors.value = []
      contributorTotal.value = 0
      releaseErrorMessage.value = ''
      releaseMeta.value = { page: 1, page_size: artistAlbumPageSize, total: 0, has_more: false }
      lastLoadKey.value = null
    }
    return
  }

  const shouldForceRefresh = state.value.artistRefreshToken > 0
  const cachedFromMemory = !shouldForceRefresh ? moduleArtistDetailCache.get(targetArtistId) : null
  const cachedFromQuery = !shouldForceRefresh && !cachedFromMemory && queryClient
    ? queryClient.getQueryData<MusicArtistListItem>(musicKeys.artistDetail(targetArtistId))
    : null
  const cachedArtist = cachedFromMemory ?? cachedFromQuery

  topSongsExpanded.value = false
  topSongs.value = !shouldForceRefresh ? (moduleArtistTopSongsCache.get(targetArtistId) ?? []) : []

  if (cachedArtist) {
    artist.value = cachedArtist
    loading.value = false
  } else {
    loading.value = true
  }

  contributors.value = []
  contributorTotal.value = 0
  errorMessage.value = ''
  releaseErrorMessage.value = ''
  try {
    const resolved = await resolveMusicRedirect(
      targetArtistId,
      (id) => getMusicArtist(id, { force: shouldForceRefresh }),
    )
    if (!isCurrentLoad()) return
    const artistResponse = resolved.entity
    if (resolved.redirected) {
      redirectMessage.value = '已转到合并后的条目'
      replaceArtist(artistResponse.id)
      return
    }
    redirectMessage.value = ''
    artist.value = artistResponse
    moduleArtistDetailCache.set(targetArtistId, artistResponse)
    queryClient?.setQueryData(musicKeys.artistDetail(targetArtistId), artistResponse)
    loading.value = false
    void Promise.all([
      loadArtistReleases(targetArtistId, 1, true),
      loadArtistTopSongs(targetArtistId, isCurrentLoad, shouldForceRefresh),
      loadArtistContributors(targetArtistId, isCurrentLoad),
      loadArtistBookmarkState(targetArtistId, isCurrentLoad),
    ])
  } catch (error) {
    if (!isCurrentLoad()) return
    reportError(error, 'Failed to fetch artist:')
    errorMessage.value = '艺术家信息加载失败'
    lastLoadKey.value = null
  } finally {
    if (isCurrentLoad()) loading.value = false
  }
}

async function toggleArtistBookmark() {
  const currentArtistId = artistId.value
  if (!currentArtistId || bookmarkLoading.value) return
  if (!requireLogin()) return
  bookmarkLoading.value = true
  try {
    if (isBookmarked.value) {
      await deleteArtistBookmark(currentArtistId)
      isBookmarked.value = false
    } else {
      await createArtistBookmark(currentArtistId)
      isBookmarked.value = true
    }
  } catch (error) {
    reportError(error, 'Failed to toggle artist bookmark:')
  } finally {
    bookmarkLoading.value = false
  }
}

function editArtist() {
  const currentArtistId = artistId.value
  if (!currentArtistId || !requireLogin()) return
  openMusicCreationFlow({
    mode: 'edit',
    entity: 'artist',
    artistId: currentArtistId,
    startStep: 'artist',
  })
}

function createAlbum() {
  if (!requireLogin()) return
  const artistSource = artist.value?.sources?.find((source) => source.url?.trim() || source.title?.trim())
  openMusicCreationFlow({
    artistId: artistId.value,
    artistName: artist.value?.name || '',
    artistLegalName: artist.value?.legal_name || '',
    artistKind: artist.value?.artist_form === 'group' ? 'group' : 'person',
    artistAvatarUrl: artist.value?.image_url || '',
    artistSource: artistSource?.url?.trim() || artistSource?.title?.trim() || '',
    startStep: 'albumImport',
  })
}

function linkAlbum() {
	if (!requireLogin()) return
	openNestedAction('link_album', {
		artistId: artistId.value,
		artistName: artist.value?.name || '',
	})
}

function mergeArtist() {
  if (!requireLogin()) return
  openNestedAction('merge_artist', { artistId: artistId.value, name: artist.value?.name || '' })
}

function openArtistHistory() {
  if (!artistId.value) return
  openNestedAction('artist_history', { artistId: artistId.value, name: artist.value?.name || '' })
}

watch(
  () => state.value.artistRefreshToken,
  () => {
    moduleArtistDetailCache.clear()
    moduleArtistReleasesCache.clear()
    moduleArtistTopSongsCache.clear()
    queryClient?.invalidateQueries({ queryKey: musicKeys.artists() })
  },
)

watch(
  () => [artistId.value, state.value.artistRefreshToken] as const,
  ([artistId, refreshToken]) => {
    const nextKey = artistId ? `${artistId}:${refreshToken}` : null
    if (nextKey && nextKey === lastLoadKey.value) return
    lastLoadKey.value = nextKey
    void loadArtist(artistId)
  },
  { immediate: true },
)

watch([releaseType, groupWorkType, albumSortMode], () => {
  if (loading.value || artist.value?.id !== artistId.value) return
  void loadArtistReleases(artistId.value, 1)
})
</script>

<template>
  <PSheet
    panel-class="artist-drawer"
    content-max-width="64rem"
    :show="isOpen"
    :title="sheetTitle"
    mode="full"
    @close="closeCurrentArtist"
    @activate="returnCurrentArtist"
    :is-shifted="shifted"
    :is-top-layer="topLayer"
    :layer-index="layerIndex"
    :stack-size="stackSize"
    :index="layerIndex"
    :navigation="navigation"
    :navigation-key="artistId || ''"
    :navigation-direction="navigationDirection"
    :navigation-loading="navigationLoading"
    @navigate="navigate"
  >
    <template #header>
      <div class="drawer-header-content">
        <template v-if="loading && !artist">
          <div class="artist-header-profile artist-loading-header" data-testid="artist-loading-header" aria-label="正在加载艺术家详情">
            <PSkeleton class="artist-skeleton-avatar" variant="rect" width="90px" height="90px" />
            <div class="artist-header-info">
              <PSkeleton class="artist-skeleton-name" width="14rem" height="2.6rem" />
              <PSkeleton width="12rem" height="0.85rem" />
              <PSkeleton width="16rem" height="0.85rem" />
            </div>
          </div>
          <PSkeleton class="artist-skeleton-bio" width="min(44rem, 100%)" height="2.5rem" />
        </template>
        <template v-else>
          <div class="artist-header-profile">
            <img v-if="artist?.image_url" :src="artist.image_url" :alt="artist?.name" class="artist-header-avatar" />
            <div v-else class="artist-header-avatar-placeholder">
              <UserRound :size="32" aria-hidden="true" />
            </div>
            <div class="artist-header-info">
              <h2 class="title">{{ displayName || '音乐人' }}</h2>
              <p v-if="artist?.legal_name" class="artist-meta-line">本名：{{ artist.legal_name }}</p>
              <p v-if="formerNames.length" class="artist-meta-line">曾用名：{{ formerNames.map((item) => `${item.name}${item.period}`).join(' / ') }}</p>
              <p v-if="artistStatsLine" class="artist-stats-line">{{ artistStatsLine }}</p>
            </div>
          </div>
          <div v-if="hasMemberGroups" class="artist-members-strip" data-testid="artist-members-strip">
            <div v-if="memberGroups.current.length" class="artist-members-group">
              <span class="artist-members-label">现成员</span>
              <component
                :is="member.is_published === false ? 'span' : 'button'"
                v-for="member in memberGroups.current"
                :key="`current-${member.artist_id}`"
                :type="member.is_published === false ? undefined : 'button'"
                class="artist-member-chip"
                :class="{ 'artist-member-chip--private': member.is_published === false }"
                :title="formatMemberPeriod(member.join_date, member.leave_date, member.join_date_precision, member.leave_date_precision) || undefined"
                :data-testid="`artist-member-${member.artist_id}`"
                @click="member.is_published !== false && openArtist(String(member.artist_id))"
              >
                <img v-if="member.image_url" :src="member.image_url" :alt="member.name" class="artist-member-chip-avatar" />
                <span v-else class="artist-member-chip-placeholder">
                  <UserRound :size="12" aria-hidden="true" />
                </span>
                <span class="artist-member-chip-name">{{ member.name }}</span>
              </component>
            </div>
            <div v-if="memberGroups.former.length" class="artist-members-group">
              <span class="artist-members-label">前成员</span>
              <component
                :is="member.is_published === false ? 'span' : 'button'"
                v-for="member in memberGroups.former"
                :key="`former-${member.artist_id}`"
                :type="member.is_published === false ? undefined : 'button'"
                class="artist-member-chip artist-member-chip--former"
                :class="{ 'artist-member-chip--private': member.is_published === false }"
                :title="formatMemberPeriod(member.join_date, member.leave_date, member.join_date_precision, member.leave_date_precision) || undefined"
                :data-testid="`artist-member-${member.artist_id}`"
                @click="member.is_published !== false && openArtist(String(member.artist_id))"
              >
                <img v-if="member.image_url" :src="member.image_url" :alt="member.name" class="artist-member-chip-avatar" />
                <span v-else class="artist-member-chip-placeholder">
                  <UserRound :size="12" aria-hidden="true" />
                </span>
                <span class="artist-member-chip-name">{{ member.name }}</span>
              </component>
            </div>
          </div>
          <MusicDescriptionPreview
            v-if="artist?.bio?.trim()"
            class="artist-bio-preview"
            :description="artist.bio"
            content-id="artist-bio"
            test-id="artist-bio-toggle"
            :show-label="false"
            :max-lines="3"
          />
        </template>
      </div>
    </template>

    <div class="drawer-body">
      <div v-if="loading" class="artist-loading-skeleton" data-testid="artist-loading-skeleton" role="status" aria-busy="true" aria-label="正在加载艺术家详情">
        <div class="actions artist-skeleton-actions" aria-hidden="true">
          <PSkeleton width="5rem" height="2.5rem" />
          <PSkeleton width="7.5rem" height="2.5rem" />
          <PSkeleton width="6.5rem" height="2.5rem" />
          <PSkeleton width="8rem" height="2.5rem" />
          <PSkeleton width="6rem" height="2.5rem" />
        </div>
        <div class="album-list-header" aria-hidden="true">
          <div class="artist-skeleton-release-types">
            <PSkeleton width="4.5rem" height="2.125rem" />
            <PSkeleton width="4.5rem" height="2.125rem" />
          </div>
          <PSkeleton width="9.375rem" height="2.125rem" />
        </div>
        <div v-for="index in 4" :key="index" class="album-row artist-skeleton-album-row" aria-hidden="true">
          <div class="album-row-left"><PSkeleton width="3rem" height="1rem" /></div>
          <div class="album-row-right">
            <PSkeleton class="album-row-cover" width="80px" height="80px" />
            <div class="album-row-info">
              <PSkeleton width="min(18rem, 70%)" height="1.25rem" />
              <PSkeleton width="min(24rem, 90%)" height="0.85rem" />
              <PSkeleton width="8rem" height="0.85rem" />
            </div>
          </div>
        </div>
      </div>
	  <p v-if="!loading && redirectMessage" class="state-line">{{ redirectMessage }}</p>
	  <p v-if="!loading && artist?.entry_status === 'closed' && !artist?.redirect_to" class="state-line">该条目已关闭</p>
      <MusicEntryStateControl
        v-if="!loading && artist"
        entity-type="artist"
        :entity-id="String(artist.id)"
        :lifecycle-status="artist.lifecycle_status"
        :edit-status="artist.edit_status"
        @submitted="loadArtist(String(artist.id))"
      />
      <div v-if="!loading && artist" class="actions">
        <PButton
          size="sm"
          variant="secondary"
          :disabled="bookmarkLoading"
          data-testid="artist-bookmark-toggle"
          @click="toggleArtistBookmark"
        >
          {{ isBookmarked ? '已订阅' : '订阅' }}
        </PButton>
        <PButton
          v-if="isAuthenticated"
          size="sm"
          variant="secondary"
          :disabled="artist?.edit_status && artist.edit_status !== 'development'"
          data-testid="artist-edit-action"
          @click="editArtist"
        >
          修改艺术家信息
        </PButton>
        <PButton
          v-if="canCreateMusic && isAuthenticated"
          size="sm"
          variant="primary"
          data-testid="artist-create-album-action"
          @click="createAlbum"
        >
          创建专辑/歌曲
        </PButton>
        <PButton
          v-if="isAuthenticated"
          size="sm"
          variant="secondary"
          data-testid="artist-link-album-action"
          @click="linkAlbum"
        >
          关联现有专辑
        </PButton>
        <PButton
          v-if="isAuthenticated"
          size="sm"
          variant="ghost"
          data-testid="artist-merge-action"
          @click="mergeArtist"
        >
          合并重复条目
        </PButton>
        <PButton size="sm" variant="ghost" @click="openNestedAction('artist_history', { artistId, name: artist?.name || '' })">
          版本
        </PButton>
      </div>

      <section v-if="!loading && artist && topSongs.length" class="artist-top-tracks" data-testid="artist-top-tracks">
        <div class="artist-top-tracks-header">
          <h3 class="artist-section-title">热门曲目</h3>
          <PButton
            v-if="canPlayTopSongs"
            size="sm"
            variant="primary"
            data-testid="artist-play-hot-btn"
            @click="playAllTopSongs"
          >
            <Pause v-if="isPlayingTopSongs" :size="14" aria-hidden="true" />
            <Play v-else :size="14" aria-hidden="true" />
            <span>{{ isPlayingTopSongs ? '暂停' : '播放全部' }}</span>
          </PButton>
        </div>
        <div class="artist-top-tracks-list">
          <div
            v-for="(song, index) in visibleTopSongs"
            :key="`top-${song.id}`"
            class="track artist-track artist-top-track"
            :class="{
              'is-current': isArtistSongCurrent(song),
              'is-playing': isArtistSongPlaying(song),
            }"
            :aria-current="isArtistSongCurrent(song) ? 'true' : undefined"
          >
            <button
              type="button"
              class="track-play-btn"
              :disabled="!canPlayTopSong(song)"
              :aria-label="`${isArtistSongPlaying(song) ? '暂停' : '播放'} ${song.title}`"
              :data-testid="`artist-top-track-play-${song.id}`"
              @click="playTopSong(song)"
            >
              <TrackNowPlayingMark
                v-if="isArtistSongCurrent(song)"
                class="track-num"
                :playing="isArtistSongPlaying(song)"
              />
              <span v-else class="track-num">{{ index + 1 }}</span>
              <Pause v-if="isArtistSongPlaying(song)" class="track-play-icon" :size="14" fill="currentColor" />
              <Play v-else class="track-play-icon" :size="14" fill="currentColor" />
            </button>
            <div class="artist-track-info">
              <button
                type="button"
                class="track-title artist-track-title"
                :title="song.title"
                :data-testid="`artist-top-track-title-${song.id}`"
                @click="openArtistSong(song)"
              >
                {{ song.title }}
              </button>
              <div v-if="song.album" class="artist-track-album-line">
                <button
                  type="button"
                  class="artist-track-album"
                  @click.stop="openAlbum(song.album.id)"
                >
                  {{ song.album.title }}
                </button>
              </div>
            </div>
            <div class="track-meta">
              <span v-if="!canPlayTopSong(song)" class="track-unavailable">无音频</span>
              <div class="track-popularity-col">
                <TrackPopularityBars
                  :play-count="song.play_count"
                  :max-play-count="topSongsMaxPlayCount"
                  size="sm"
                />
              </div>
              <span
                class="track-time"
                :class="{ 'track-time--empty': !formatArtistSongDuration(song.duration_sec) }"
              >
                {{ formatArtistSongDuration(song.duration_sec) || '--:--' }}
              </span>
            </div>
          </div>
        </div>
        <button
          v-if="topSongs.length > 5"
          type="button"
          class="artist-top-tracks-more"
          data-testid="artist-top-tracks-toggle"
          @click="topSongsExpanded = !topSongsExpanded"
        >
          {{ topSongsExpanded ? '收起' : `查看全部 ${topSongs.length} 首` }}
        </button>
      </section>

      <div v-if="!loading && artist" class="album-list-header">
        <PSegmentedControl v-model="releaseType" :options="releaseTypeOptions" />
        <div class="album-list-controls">
          <PSelect
            v-model="albumSortMode"
            :options="albumSortOptions"
            class="album-sort-pselect"
            data-testid="artist-album-sort-select"
          />
        </div>
      </div>

      <div v-if="!loading && releaseType === 'group'" class="group-works-bar" data-testid="artist-group-works-notice">
        <PSegmentedControl v-model="groupWorkType" :options="groupWorkTypeOptions" aria-label="乐队作品类型" />
        <p class="group-works-note">通过所属或曾加入的乐队关联，不代表个人署名或已确认参与录制。</p>
      </div>

      <div
        v-if="!loading && releaseLoading && artist"
        class="artist-release-loading-skeleton"
        data-testid="artist-release-loading-skeleton"
        role="status"
        aria-busy="true"
        aria-label="正在加载作品列表"
      >
        <template v-if="showingAlbums">
          <div v-for="index in 4" :key="index" class="album-row artist-skeleton-album-row" aria-hidden="true">
            <div class="album-row-left"><PSkeleton width="3rem" height="1rem" /></div>
            <div class="album-row-right">
              <PSkeleton class="album-row-cover" width="80px" height="80px" />
              <div class="album-row-info">
                <PSkeleton width="min(18rem, 70%)" height="1.25rem" />
                <PSkeleton width="min(24rem, 90%)" height="0.85rem" />
                <PSkeleton width="8rem" height="0.85rem" />
              </div>
            </div>
          </div>
        </template>
        <template v-else>
          <div v-for="index in 5" :key="index" class="track artist-skeleton-track" aria-hidden="true">
            <PSkeleton variant="circle" width="2rem" height="2rem" />
            <PSkeleton width="min(24rem, 80%)" height="1rem" />
            <div class="track-meta artist-skeleton-track-meta">
              <PSkeleton width="3rem" height="0.75rem" />
              <PSkeleton width="5rem" height="0.75rem" />
            </div>
          </div>
        </template>
      </div>

      <p v-if="!loading && errorMessage" class="state-line state-line--error">{{ errorMessage }}</p>
      <p v-else-if="!loading && !releaseLoading && releaseErrorMessage" class="state-line state-line--error">{{ releaseErrorMessage }}</p>
      <p v-else-if="!loading && !releaseLoading && artist && !(showingAlbums ? sortedAlbums.length : artistSongs.length)" class="state-line">
        {{ releaseType === 'group' ? '暂未收录关联乐队作品，请先确认成员关系是否完整。' : releaseType === 'album' ? '暂未收录直接署名的专辑。' : topSongs.length > 0 ? '暂未收录独立发行的单曲，可在上方热门曲目直接播放。' : '暂未收录直接署名的独立歌曲。' }}
      </p>

      <template v-if="!loading && !releaseLoading && artist && showingAlbums">
        <div
          v-for="album in sortedAlbums"
          :key="album.id"
          class="album-row"
          @click="openAlbum(album.id)"
        >
          <div class="album-row-left">
            <div class="album-year">{{ formatAlbumReleaseDate(album) }}</div>
          </div>
          <div class="album-row-right">
            <div class="album-row-cover">
              <img v-if="album.cover_url" :src="album.cover_url" alt="" class="album-row-img" />
              <span v-else>COVER</span>
            </div>
            <div class="album-row-info">
              <div class="album-row-title">{{ album.title }}</div>
              <div v-if="releaseType === 'group'" class="album-row-relation" data-testid="artist-group-album-relation">
                <button v-for="group in album.artists" :key="group.id" type="button" class="album-row-relation-link" @click.stop="openArtist(group.id)">{{ group.name }}</button>
                <span>· 成员关联，参与情况待确认</span>
              </div>
              <div v-if="album.description" class="album-row-description">
                {{ album.description }}
              </div>
              <div class="album-row-meta">
                <span class="album-meta-tag">{{ formatAlbumTypeLabel(album.album_type) }}</span>
                <span class="album-meta-divider">•</span>
                <span>{{ albumTrackCount(album) }} 首曲目</span>
                <template v-if="album.play_count">
                  <span class="album-meta-divider">•</span>
                  <span>{{ album.play_count }} 次播放</span>
                </template>
              </div>
            </div>
          </div>
        </div>
      </template>

      <div v-else-if="!loading && !releaseLoading && artist" class="artist-track-list">
        <div
          v-for="(song, index) in artistSongs"
          :key="song.id"
          class="track artist-track"
          :class="{
            'is-current': isArtistSongCurrent(song),
            'is-playing': isArtistSongPlaying(song),
          }"
          :aria-current="isArtistSongCurrent(song) ? 'true' : undefined"
        >
          <button
            type="button"
            class="track-play-btn"
            :disabled="!canPlayArtistSong(song)"
            :aria-label="`${isArtistSongPlaying(song) ? '暂停' : '播放'} ${song.title}`"
            :data-testid="`artist-track-play-${song.id}`"
            @click="playArtistSong(song)"
          >
            <TrackNowPlayingMark
              v-if="isArtistSongCurrent(song)"
              class="track-num"
              :playing="isArtistSongPlaying(song)"
            />
            <span v-else class="track-num">{{ index + 1 }}</span>
            <Pause v-if="isArtistSongPlaying(song)" class="track-play-icon" :size="14" fill="currentColor" />
            <Play v-else class="track-play-icon" :size="14" fill="currentColor" />
          </button>
          <div class="artist-track-info">
            <button
              type="button"
              class="track-title artist-track-title"
              :title="song.title"
              :data-testid="`artist-track-title-${song.id}`"
              @click="openArtistSong(song)"
            >
              {{ song.title }}
            </button>
            <div class="artist-track-artists">{{ formatSongArtists(song) }}</div>
            <p v-if="releaseType === 'group'" class="artist-track-relation" data-testid="artist-group-song-relation">成员关联，参与情况待确认</p>
            <div v-if="song.album" class="artist-track-album-line">
              <span>收录于</span>
              <button
                type="button"
                class="artist-track-album"
                :data-testid="`artist-track-album-${song.id}`"
                @click.stop="openAlbum(song.album.id)"
              >
                {{ song.album.title }}
              </button>
              <span v-if="song.track_number">· 第 {{ song.track_number }} 首</span>
            </div>
          </div>
          <div class="track-meta">
            <span v-if="!canPlayArtistSong(song)" class="track-unavailable">无音频</span>
            <div class="track-popularity-col">
              <TrackPopularityBars
                :play-count="song.play_count"
                :max-play-count="artistSongsMaxPlayCount"
                size="sm"
              />
            </div>
            <span class="artist-track-type">{{ song.album ? '专辑曲目' : formatAlbumTypeLabel(song.release_type) }}</span>
            <span class="artist-track-date">{{ formatAlbumReleaseDate(song) }}</span>
            <span
              class="track-time"
              :class="{ 'track-time--empty': !formatArtistSongDuration(song.duration_sec) }"
            >
              {{ formatArtistSongDuration(song.duration_sec) || '--:--' }}
            </span>
          </div>
        </div>
      </div>
      <PaginationBar
        v-if="!loading && !releaseLoading && artist && releaseMeta.total > 0"
        :meta="releaseMeta"
        :loading="releaseLoading"
        @change="changeReleasePage"
      />
      <MusicContributorsBlock
        v-if="!loading && artist"
        :contributors="contributors"
        :total="contributorTotal"
        @open-history="openArtistHistory"
      />
    </div>
  </PSheet>
</template>

<style scoped>
@import "./artistDrawer.css";
</style>
