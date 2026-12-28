<script lang="ts">
import type { MusicSongDetail } from '@/api/musicV1'

export const moduleSongDetailCache = new Map<string, MusicSongDetail>()
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Copy, Flag, Heart, History, ListPlus, MessageSquare, Pencil, Play, Plus, StepForward } from 'lucide-vue-next'
import ContentReportDialog from '@/components/shared/ContentReportDialog.vue'
import { submitContentReport, type SubmitReportReasonInput } from '@/api/reports'
import { deleteMusicSongRating, setMusicSongRating, type MusicLyricsAnnotation, type MusicLyricsAnnotationVote, type MusicSongLyricsLine, type MusicSongListItem } from '@/api/musicV1'
import MusicAnnotationWorkspace from '@/components/music/MusicAnnotationWorkspace.vue'
import MusicLyricsLine from '@/components/music/MusicLyricsLine.vue'
import MusicDescriptionPreview from '@/components/music/MusicDescriptionPreview.vue'
import { canShowSongEditorialNote, getSongEditorialNote } from '@/content/musicEditorialNotes'
import MusicEntryStateControl from '@/components/music/MusicEntryStateControl.vue'
import AppleMusicPreview from '@/components/music/AppleMusicPreview.vue'
import MusicTagList from '@/components/music/MusicTagList.vue'
import SongRatingControl from '@/components/music/SongRatingControl.vue'
import PButton from '@/components/ui/PButton.vue'
import MusicArchiveConfirm from '@/components/music/MusicArchiveConfirm.vue'
import PLink from '@/components/ui/PLink.vue'
import PContentProgress from '@/components/ui/PContentProgress.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import PDropdown from '@/components/ui/PDropdown.vue'
import PToast from '@/components/ui/PToast.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PDiscussionFAB from '@/components/ui/PDiscussionFAB.vue'
import CommentSideSheet from '@/components/comment/CommentSideSheet.vue'
import { usePlayerStore } from '@/stores/player'
import type { Song } from '@/types'
import { useMusicDrawers } from '@/composables/useMusicDrawers'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { useMusicFavoritePlaylist } from '@/composables/useMusicFavoritePlaylist'
import { useMusicLyrics } from '@/composables/useMusicLyrics'
import { removePendingMusicLyricsAnnotation } from '@/composables/usePendingMusicLyricsAnnotations'
import { useRequestGeneration } from '@/composables/useRequestGeneration'
import { buildCanonicalUrl, buildMetaDescription, usePageMeta } from '@/composables/usePageMeta'
import { useMusicSheetNavigation } from '@/composables/useMusicSheetNavigation'
import { reportError } from '@/utils/logger'
import { formatAlbumTypeLabel } from '@/utils/musicMedia'
import { formatStoredPartialDate } from '@/components/music/birthDateMask'
import { getMountedPinia } from '@/utils/pinia'
import { useAuthStore } from '@/stores/auth'
import { isAdminRole } from '@/utils/roles'
import { archiveMusicEntry } from '@/api/musicV1'
import { useQueryClient } from '@tanstack/vue-query'
import { fetchSongDetail, musicKeys } from '@/entities/music'
import type { MusicSheetLayer } from './musicSheetTypes'

type SongLayer = Extract<MusicSheetLayer, { kind: 'song' }>
const props = withDefaults(defineProps<{ layer?: SongLayer; layerIndex?: number; stackSize?: number }>(), { layerIndex: 0, stackSize: 1 })
const player = usePlayerStore()
const {
  state,
  closeSong,
  returnToLayer,
  isLayerActive,
  isLayerShifted,
  isTopLayer,
  openAlbum,
  openArtist,
  replaceSong,
  openMusicCreationFlow,
  openMusicEditor,
  openNestedAction,
} = useMusicDrawers()
const { requireLogin } = useLoginRedirect()
const authStore = getMountedPinia() ? useAuthStore() : { isAuthenticated: false, user: null }
const { favoriteSongIds, playlists, loadFavoriteSongs, loadPlaylists, toggleFavoriteSong, addSongToPlaylist } = useMusicFavoritePlaylist()
const songId = computed(() => props.layer?.payload.songId ?? state.value.songId)
const focusAnnotationId = computed(() => props.layer?.payload.focusAnnotationId ?? '')
const startRebind = computed(() => props.layer?.payload.startRebind === true)
const isOpen = computed(() => props.layer ? isLayerActive(props.layer.key) : songId.value !== null)
const shifted = computed(() => props.layer ? isLayerShifted(props.layer.key) : false)
const topLayer = computed(() => props.layer ? isTopLayer(props.layer.key) : true)
const { navigation, loading: navigationLoading, direction: navigationDirection, navigate } = useMusicSheetNavigation('song', songId, replaceSong, topLayer)
const closeCurrentSong = () => closeSong(props.layer?.key)
const returnCurrentSong = () => props.layer && returnToLayer(props.layer.key)
const detail = ref<MusicSongDetail | null>(null)
const displayedCover = computed(() => detail.value?.song.cover_url || detail.value?.song.album?.cover_url || "")
const coverFailed = ref(false)
watch(displayedCover, () => { coverFailed.value = false })
const editorialNote = computed(() => {
  const song = detail.value?.song
  if (!song || !canShowSongEditorialNote(song)) return undefined
  return getSongEditorialNote(String(song.id), song.title, String(song.album?.id || song.album_id || ''))
})
let queryClient: ReturnType<typeof useQueryClient> | null = null
try {
  queryClient = useQueryClient()
} catch {
  // graceful fallback when QueryClient is not provided
}
const loading = ref(false)
const error = ref('')
const actionBusy = ref('')
const ratingLoading = ref(false)
const toastVisible = ref(false)
const toastMessage = ref('')
const archiveBusy = ref(false)
const archiveTargetId = ref('')
const archiveError = ref('')
const canArchive = computed(() => isAdminRole(authStore.user?.role))
const reportDialogOpen = ref(false)
const commentsOpen = ref(false)
const commentCount = ref<number | undefined>(undefined)
const commentSheetTitle = computed(() => detail.value?.song.title?.trim()
  ? `歌曲评论-${detail.value.song.title.trim()}`
  : '歌曲评论')
const discussionCount = computed(() => {
  if (commentCount.value !== undefined) return commentCount.value
  const currentSong = detail.value?.song as (MusicSongListItem & {
    comment_count?: number
    discussion_count?: number
  }) | undefined
  return currentSong?.comment_count ?? currentSong?.discussion_count
})
function openComments() {
  if (!detail.value) return
  commentsOpen.value = true
}
function closeComments() {
  commentsOpen.value = false
}
const { setPageMeta, restorePageMeta } = usePageMeta()

watch(
  [isOpen, topLayer, detail, displayedCover],
  ([open, top, currentDetail, cover]) => {
    if (!open) {
      restorePageMeta()
      return
    }
    const song = currentDetail?.song
    if (!top || !song) return
    const artistLabel = song.artists?.map((a) => a.name).filter(Boolean).join(' / ')
    setPageMeta({
      title: `${song.title} - 歌曲`,
      description: buildMetaDescription(song.description, `${song.title}${artistLabel ? ` · ${artistLabel}` : ''}`),
      canonical: buildCanonicalUrl(`/music/song/${encodeURIComponent(String(song.id))}`),
      image: cover || undefined,
      author: artistLabel || undefined,
      publishedAt: song.release_date || undefined,
      ogType: 'music.song',
      schemaType: 'MusicRecording',
    })
  },
  { immediate: true },
)

async function submitSongReport(input: SubmitReportReasonInput) {
  if (!detail.value) return
  await submitContentReport(
    {
      target_type: 'music_song',
      target_id: String(detail.value.song.id),
      reason: input.reason,
      note: input.note,
    },
    'token' in authStore ? (authStore.token ?? undefined) : undefined,
  )
  showToast('已提交举报')
}
const detailRequests = useRequestGeneration()
const {
  lyrics,
  loading: lyricsLoading,
  errorMessage: lyricsError,
  load: loadLyrics,
  createAnnotation,
  annotationsByLine,
  updateAnnotation,
  deleteAnnotation,
  voteAnnotation,
} = useMusicLyrics()
const lyricsDisplayMode = ref<'original' | 'bilingual'>('original')
const selectedTextDraft = ref<{
  line: MusicSongLyricsLine
  selectedText: string
  startOffset: number
  endOffset: number
  startLineKey?: string
  endLineKey?: string
  startLineId?: string
  endLineId?: string
} | null>(null)
const selectedAnnotationIds = ref<string[]>([])
const lyricsLinesElement = ref<HTMLElement | null>(null)
const editingAnnotation = ref<MusicLyricsAnnotation | null>(null)
const rebindingAnnotation = ref<MusicLyricsAnnotation | null>(null)
let rebindOperationGeneration = 0

const sheetTitle = computed(() => detail.value?.song.title?.trim()
  ? `歌曲-${detail.value.song.title.trim()}`
  : '歌曲-加载中')

function playable(song: MusicSongListItem): Song {
  return {
    id: song.id,
    title: song.title,
    artist: song.artists?.map(artist => artist.name).join(' / ') || '未知艺术家',
    album: song.album?.title || '',
    album_id: song.album?.id || '',
    year: Number(song.release_date?.slice(0, 4)) || 0,
    release_date: song.release_date || '',
    lyrics: song.lyrics || '',
    audio_url: song.audio_url || '',
    waveform_peaks: song.waveform_peaks,
    cover_url: song.cover_url || song.album?.cover_url || '',
    status: 'open',
  }
}

const roleGroups = computed(() => {
  const groups = new Map<string, Array<{ id: string; name: string }>>()
  for (const artist of detail.value?.artists ?? []) {
    const role = artist.role === 'custom'
      ? artist.custom_role?.trim() || '自定义'
      : artist.role || 'primary'
    groups.set(role, [...(groups.get(role) ?? []), artist])
  }
  return [...groups.entries()]
})
const roleLabels: Record<string, string> = {
  primary: '主艺术家', featured: '合作艺术家', vocals: '演唱', backing_vocals: '和声',
  writer: '作词', composer: '作曲', arranger: '编曲', producer: '制作人', vocal_producer: '人声制作',
  recording_engineer: '录音', mixing_engineer: '混音', mastering_engineer: '母带', remixer: '重混',
}
const hasTranslation = computed(() => Boolean(lyrics.value?.translation.trim()))
const lyricsMatchSource = computed(() => lyrics.value?.source === 'lrclib'
  ? {
      name: 'LRCLIB',
      status: lyrics.value?.is_edited ? '已编辑' : '已核验',
    }
  : null)
const matchBadge = computed(() => {
  const song = detail.value?.song
  if (!song || !['matched', 'manual'].includes(String(song.match_status ?? '').toLowerCase())) return null
  return {
    provider: String(song.match_provider ?? '').toLowerCase() === 'discogs' ? 'Discogs' : 'MusicBrainz',
    status: song.match_user_overridden ? '已编辑' : '已核验',
  }
})
const standaloneReleaseLabel = computed(() => formatAlbumTypeLabel(detail.value?.song.release_type))
const formattedReleaseDate = computed(() => {
  const song = detail.value?.song
  if (!song?.release_date) return ''
  return formatStoredPartialDate(song.release_date, song.release_date_precision).replace(/-/g, '/')
})
const effectiveSources = computed(() => detail.value?.song.effective_sources ?? detail.value?.song.sources ?? [])
const appleMusicSource = computed(() => effectiveSources.value.find(source =>
  source.title === 'Apple Music' || source.url?.includes('music.apple.com'),
))

const currentUserIds = computed(() => collectIdentityValues(authStore.user as Record<string, unknown> | null))
const activeAnnotationCount = computed(() => (
  lyrics.value?.annotations.filter(annotation => annotation.status === 'active').length ?? 0
))
const visibleAnnotations = computed(() => {
  const annotations = lyrics.value?.annotations ?? []
  const selected = selectedAnnotationIds.value.length
    ? annotations.filter(annotation => selectedAnnotationIds.value.includes(annotation.id) && annotation.status === 'active')
    : annotations.filter(annotation => annotation.status === 'active')
  const pending = annotations.filter(annotation => annotation.status === 'needs_rebind' && canManageAnnotation(annotation))
  const seen = new Set<string>()
  return [...selected, ...pending].filter(annotation => {
    if (seen.has(annotation.id)) return false
    seen.add(annotation.id)
    return true
  })
})
const annotationEditorVisible = computed(() => Boolean(selectedTextDraft.value || editingAnnotation.value || rebindingAnnotation.value))
const annotationSelectedText = computed(() => editingAnnotation.value?.selected_text ?? selectedTextDraft.value?.selectedText ?? '')
const annotationInitialBody = computed(() => editingAnnotation.value?.body ?? '')
const annotationEditorMode = computed<'create' | 'edit' | 'rebind'>(() => (
  rebindingAnnotation.value ? 'rebind' : editingAnnotation.value ? 'edit' : 'create'
))

function showToast(message: string) {
  toastMessage.value = message
  toastVisible.value = true
}

async function copySongUuid() {
  const id = detail.value?.song.id
  if (!id) return
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(String(id))
    showToast('歌曲 ID 已复制')
  } catch {
    showToast('复制失败')
  }
}

function applyRating(summary: { rating_score: number; rating_count: number; viewer_rating?: number | null }) {
  if (!detail.value) return
  detail.value.song.rating_score = Number(summary.rating_score ?? 0)
  detail.value.song.rating_count = Number(summary.rating_count ?? 0)
  detail.value.song.viewer_rating = summary.viewer_rating ?? null
  if (detail.value.song.id) {
    const songIdStr = String(detail.value.song.id)
    moduleSongDetailCache.set(songIdStr, detail.value)
    queryClient?.setQueryData(musicKeys.songDetail(songIdStr), detail.value)
  }
}

async function rateSong(score: number) {
  if (!detail.value || !requireLogin() || ratingLoading.value) return
  const target = detail.value
  ratingLoading.value = true
  try {
    const summary = await setMusicSongRating(String(target.song.id), score)
    if (detail.value !== target) return
    applyRating(summary)
  } catch (cause) {
    if (detail.value !== target) return
    reportError(cause, '更新歌曲评分失败')
    showToast('评分失败')
  } finally {
    if (detail.value === target) ratingLoading.value = false
  }
}

async function clearSongRating() {
  if (!detail.value || !requireLogin() || ratingLoading.value) return
  const target = detail.value
  ratingLoading.value = true
  try {
    const summary = await deleteMusicSongRating(String(target.song.id))
    if (detail.value !== target) return
    applyRating(summary)
  } catch (cause) {
    if (detail.value !== target) return
    reportError(cause, '清除歌曲评分失败')
    showToast('清除评分失败')
  } finally {
    if (detail.value === target) ratingLoading.value = false
  }
}

function queueSong(playNext: boolean) {
  if (!detail.value?.playable) return
  player.addToQueue(playable(detail.value.song), playNext)
  showToast(playNext ? '已设为下一首' : '已加入队列')
}

async function toggleFavorite() {
  if (!detail.value || !requireLogin()) return
  actionBusy.value = 'favorite'
  try {
    const result = await toggleFavoriteSong(String(detail.value.song.id))
    showToast(result.message)
  } catch (cause) {
    reportError(cause, '更新最爱歌单失败')
    showToast('操作失败')
  } finally {
    actionBusy.value = ''
  }
}

async function addToPlaylist(playlistId: string, close?: () => void) {
  if (!detail.value || !requireLogin()) return
  actionBusy.value = 'playlist'
  try {
    await addSongToPlaylist(playlistId, String(detail.value.song.id))
    close?.()
    showToast('已添加到歌单')
  } catch (cause) {
    reportError(cause, '添加歌曲到歌单失败')
    showToast('添加失败')
  } finally {
    actionBusy.value = ''
  }
}

function preparePlaylistMenu(event: MouseEvent) {
  if (!requireLogin()) {
    event.stopPropagation()
    return
  }
  if (!playlists.value.length) void loadPlaylists()
}

function editSong() {
  if (!detail.value || !requireLogin()) return
  const song = detail.value.song
  if (song.release_type === 'single' || song.release_type === 'leak' || song.release_type === 'leak_song') {
    openMusicCreationFlow({
      mode: 'edit',
      entity: 'song',
      songId: String(song.id),
      startStep: 'albumDetails',
    })
    return
  }
  openMusicEditor({ entity: 'song', mode: 'edit', id: String(song.id) })
}

function openSongHistory() {
  if (!detail.value || !requireLogin()) return
  openNestedAction('song_history', {
    songId: String(detail.value.song.id),
    title: detail.value.song.title,
  })
}

function collectIdentityValues(value: Record<string, unknown> | null | undefined) {
  if (!value) return []
  return [value.id, value.uuid]
    .filter(candidate => candidate !== null && candidate !== undefined && candidate !== '')
    .map(candidate => String(candidate))
}

function canManageAnnotation(annotation: MusicLyricsAnnotation) {
  if (!authStore.isAuthenticated || currentUserIds.value.length === 0) return false
  const creatorIds = collectIdentityValues(annotation.creator as Record<string, unknown> | null)
  return creatorIds.some(creatorId => currentUserIds.value.includes(creatorId))
}

function handleOpenAnnotations(payload: { line: MusicSongLyricsLine; annotationIds: string[] }) {
  selectedAnnotationIds.value = payload.annotationIds
  editingAnnotation.value = null
  clearRebindState()
}

function handleSelectText(payload: {
  line: MusicSongLyricsLine
  selectedText: string
  startOffset: number
  endOffset: number
  startLineKey?: string
  endLineKey?: string
  startLineId?: string
  endLineId?: string
}) {
  if (!requireLogin()) return
  if (rebindingAnnotation.value) rebindOperationGeneration += 1
  editingAnnotation.value = null
  selectedTextDraft.value = payload
}

function handleCancelAnnotation() {
  clearRebindState()
  editingAnnotation.value = null
}

async function handleSaveAnnotation(body: string) {
  if (!detail.value || !authStore.isAuthenticated) return
  if (editingAnnotation.value) {
    await updateAnnotation(String(detail.value.song.id), editingAnnotation.value.id, { body })
    editingAnnotation.value = null
    return
  }
  if (!selectedTextDraft.value) return
  const draft = selectedTextDraft.value
  const lineKey = draft.line.line_key || draft.line.id
  if (!lineKey) return
  const hasRange = Boolean(
    (draft.startLineKey && draft.endLineKey && draft.startLineKey !== draft.endLineKey)
    || (draft.startLineId && draft.endLineId && draft.startLineId !== draft.endLineId),
  )
  const rangeInput = hasRange
    ? {
        ...(draft.startLineKey ? { start_line_key: draft.startLineKey } : {}),
        ...(draft.startLineId ? { start_line_id: draft.startLineId } : {}),
        ...(draft.endLineKey ? { end_line_key: draft.endLineKey } : {}),
        ...(draft.endLineId ? { end_line_id: draft.endLineId } : {}),
      }
    : draft.line.line_key
      ? { line_key: draft.line.line_key }
      : draft.line.id
        ? { line_id: draft.line.id }
        : { line_key: lineKey }

  const annotation = await createAnnotation(String(detail.value.song.id), {
    ...rangeInput,
    selected_text: draft.selectedText,
    start_offset: draft.startOffset,
    end_offset: draft.endOffset,
    body,
  })
  selectedTextDraft.value = null
  if (annotation?.id) selectedAnnotationIds.value = [annotation.id]
}

function handleEditAnnotation(annotation: MusicLyricsAnnotation) {
  if (!authStore.isAuthenticated) return
  clearRebindState()
  editingAnnotation.value = annotation
}

async function handleDeleteAnnotation(annotationId: string) {
  if (!detail.value || !authStore.isAuthenticated) return
  await deleteAnnotation(String(detail.value.song.id), annotationId)
  selectedAnnotationIds.value = selectedAnnotationIds.value.filter(id => id !== annotationId)
}

async function handleVoteAnnotation(annotationId: string, vote: MusicLyricsAnnotationVote | null) {
  if (!detail.value || !authStore.isAuthenticated) return
  await voteAnnotation(String(detail.value.song.id), annotationId, vote)
}

function handleRebindAnnotation(annotation: MusicLyricsAnnotation) {
  if (!canManageAnnotation(annotation) || annotation.status !== 'needs_rebind') return
  clearRebindState()
  editingAnnotation.value = null
  rebindingAnnotation.value = annotation
}

async function handleConfirmRebind() {
  if (!detail.value || !authStore.isAuthenticated || !rebindingAnnotation.value || !selectedTextDraft.value) return
  const lineKey = selectedTextDraft.value.line.line_key ?? selectedTextDraft.value.line.id
  if (!lineKey) return
  const rangeInput = selectedTextDraft.value.startLineKey && selectedTextDraft.value.endLineKey
    ? {
        start_line_key: selectedTextDraft.value.startLineKey,
        end_line_key: selectedTextDraft.value.endLineKey,
      }
    : { line_key: lineKey }
  const annotation = rebindingAnnotation.value
  const songId = String(detail.value.song.id)
  const operationGeneration = ++rebindOperationGeneration
  try {
    await updateAnnotation(songId, annotation.id, {
      ...rangeInput,
      selected_text: selectedTextDraft.value.selectedText,
      start_offset: selectedTextDraft.value.startOffset,
      end_offset: selectedTextDraft.value.endOffset,
    })
  } catch {
    return
  }
  if (String(detail.value.song.id) !== songId || rebindOperationGeneration !== operationGeneration) return
  removePendingMusicLyricsAnnotation(annotation.id)
  clearRebindState()
}

function clearRebindState() {
  rebindOperationGeneration += 1
  selectedTextDraft.value = null
  rebindingAnnotation.value = null
}

function requestArchiveSong() {
  const id = String(detail.value?.song.id || '')
  if (!id || !canArchive.value || archiveBusy.value || detail.value?.song.lifecycle_status !== 'active') return
  archiveError.value = ''
  archiveTargetId.value = id
}

async function archiveCurrentSong(reason: string) {
  const id = String(detail.value?.song.id || '')
  if (!id || id !== archiveTargetId.value || !canArchive.value || archiveBusy.value || detail.value?.song.lifecycle_status !== 'active') return
  if (!reason.trim()) return
  archiveBusy.value = true
  try {
    await archiveMusicEntry('song', id, reason)
    archiveTargetId.value = ''
    moduleSongDetailCache.delete(id)
    await queryClient?.invalidateQueries({ queryKey: musicKeys.songs() })
    await loadDetail(id)
    showToast('歌曲已归档，公开页面不可见')
  } catch {
    archiveError.value = "\u5f52\u6863\u5931\u8d25\uff0c\u8bf7\u91cd\u8bd5"
    showToast('归档失败，请重试')
  } finally {
    archiveBusy.value = false
  }
}

async function loadDetail(targetSongId: unknown) {
  if (typeof targetSongId !== 'string' || !targetSongId) return
  const request = detailRequests.beginRequest()
  const cached = moduleSongDetailCache.get(targetSongId)
    ?? queryClient?.getQueryData<MusicSongDetail>(musicKeys.songDetail(targetSongId))
  if (cached) {
    detail.value = cached
    loading.value = false
    error.value = ''
    if (!moduleSongDetailCache.has(targetSongId)) {
      moduleSongDetailCache.set(targetSongId, cached)
    }
  } else {
    detail.value = null
    loading.value = true
    error.value = ''
  }
  ratingLoading.value = false
  try {
    const response = await fetchSongDetail(targetSongId)
    if (!request.isCurrent()) return
    if (String(response.song.id) !== targetSongId) {
      replaceSong(String(response.song.id), { focusAnnotationId: focusAnnotationId.value, startRebind: startRebind.value })
      return
    }
    moduleSongDetailCache.set(targetSongId, response)
    queryClient?.setQueryData(musicKeys.songDetail(targetSongId), response)
    detail.value = response
    try {
      if (!authStore.isAuthenticated) {
        favoriteSongIds.value = new Set()
        return
      }
      await loadFavoriteSongs([String(detail.value.song.id)], request.isCurrent)
    } catch (cause) {
      if (!request.isCurrent()) return
      reportError(cause, '加载最爱状态失败')
      favoriteSongIds.value = new Set()
    }
  } catch {
    if (!request.isCurrent()) return
    if (!cached) {
      detail.value = null
      error.value = '歌曲无法加载'
    }
  } finally {
    if (request.isCurrent()) loading.value = false
  }
}

function reloadLyrics() {
  if (songId.value) void loadLyrics(songId.value)
}

watch(
  [songId, () => state.value.songRefreshToken, () => authStore.isAuthenticated, () => authStore.user?.id],
  ([targetSongId], [, oldRefreshToken]) => {
    lyricsDisplayMode.value = 'original'
    selectedTextDraft.value = null
    selectedAnnotationIds.value = []
    editingAnnotation.value = null
    commentsOpen.value = false
    commentCount.value = undefined
    clearRebindState()
    if (oldRefreshToken !== undefined && state.value.songRefreshToken !== oldRefreshToken) {
      if (typeof targetSongId === 'string' && targetSongId) {
        moduleSongDetailCache.delete(targetSongId)
        void queryClient?.invalidateQueries({ queryKey: musicKeys.songDetail(targetSongId) })
      } else {
        moduleSongDetailCache.clear()
        void queryClient?.invalidateQueries({ queryKey: musicKeys.songs() })
      }
    }
    void loadDetail(targetSongId)
    if (typeof targetSongId === 'string' && targetSongId) void loadLyrics(targetSongId)
  },
  { immediate: true },
)

watch(
  () => [focusAnnotationId.value, startRebind.value, lyrics.value?.song_id, lyrics.value?.annotations] as const,
  ([annotationId, shouldRebind, lyricSongId, annotations]) => {
    if (!annotationId || String(lyricSongId ?? '') !== String(songId.value ?? '') || !annotations) return
    const annotation = annotations.find(item => item.id === annotationId)
    if (!annotation) return

    selectedAnnotationIds.value = [annotation.id]
    if (shouldRebind && annotation.status === 'needs_rebind' && canManageAnnotation(annotation)) {
      handleRebindAnnotation(annotation)
    }
  },
  { immediate: true, deep: true },
)
</script>

<template>
  <PSheet
    :show="isOpen"
    :title="sheetTitle"
    mode="full"
    content-max-width="96rem"
    :is-shifted="shifted"
    :is-top-layer="topLayer"
    :layer-index="layerIndex"
    :stack-size="stackSize"
    :index="layerIndex"
    panel-class="song-drawer"
    :navigation="navigation"
    :navigation-key="songId || ''"
    :navigation-direction="navigationDirection"
    :navigation-loading="navigationLoading"
    @close="closeCurrentSong"
    @activate="returnCurrentSong"
    @navigate="navigate"
  >
    <main class="song-detail">
      <p v-if="loading" class="song-detail__state">正在加载</p>
      <p v-else-if="error" class="song-detail__state song-detail__state--error">{{ error }}</p>
      <section v-else-if="detail" class="song-detail__content">
        <div class="song-detail__primary">
          <img v-if="displayedCover && !coverFailed" :src="displayedCover" @error="coverFailed = true" :alt="`${detail.song.title} 封面`" class="song-detail__cover">
          <div v-else class="song-detail__cover song-detail__cover-placeholder" role="img" aria-label="暂无封面">暂无封面</div>
          <div class="song-detail__main">
          <button v-if="detail.song.album?.id" type="button" class="song-detail__album song-detail__entity-link" @click="openAlbum(String(detail.song.album.id))">{{ detail.song.album.title }}</button>
          <p v-else class="song-detail__album">{{ standaloneReleaseLabel }}</p>
          <h1>{{ detail.song.title }}</h1>
          <span v-if="matchBadge" class="song-detail__match-badge">
            {{ matchBadge.provider }} · {{ matchBadge.status }}
          </span>
          <p v-if="formattedReleaseDate" class="song-detail__release-date">{{ formattedReleaseDate }}</p>
          <div v-for="[role, artists] in roleGroups" :key="role" class="song-detail__artists">
            <span>{{ roleLabels[role] || role }}</span>
            <button v-for="artist in artists" :key="artist.id" type="button" class="song-detail__entity-link" @click="openArtist(String(artist.id))">{{ artist.name }}</button>
          </div>
          <SongRatingControl
            :song-title="detail.song.title"
            :rating-score="detail.song.rating_score"
            :rating-count="detail.song.rating_count"
            :viewer-rating="detail.song.viewer_rating"
            :loading="ratingLoading"
            @rate="rateSong"
            @clear="clearSongRating"
          />
          <MusicEntryStateControl
            entity-type="song"
            :entity-id="String(detail.song.id)"
            :lifecycle-status="detail.song.lifecycle_status"
            :edit-status="detail.song.edit_status"
            @submitted="loadDetail(detail.song.id)"
          />
          </div>
          <div class="song-detail__actions song-detail__actions--primary">
            <PButton class="song-detail__play" data-testid="song-detail-play" :disabled="!detail.playable" @click="player.playSong(playable(detail.song))"><Play :size="16" aria-hidden="true" />播放</PButton>
            <PButton v-if="canArchive && detail.song.lifecycle_status === 'active'" data-testid="song-detail-archive" variant="secondary" :disabled="archiveBusy" @click="requestArchiveSong">归档</PButton>
            <PButton v-if="authStore.isAuthenticated" data-testid="song-detail-edit" variant="secondary" :disabled="detail.song.edit_status !== undefined && (detail.song.edit_status !== 'development' || detail.song.album?.edit_status === 'closed')" aria-label="编辑歌曲" title="编辑歌曲" @click="editSong"><Pencil :size="16" aria-hidden="true" />编辑</PButton>
            <PButton variant="secondary" :loading="actionBusy === 'favorite'" :aria-label="favoriteSongIds.has(String(detail.song.id)) ? '移出最爱' : '加入最爱'" :title="favoriteSongIds.has(String(detail.song.id)) ? '移出最爱' : '加入最爱'" @click="toggleFavorite"><Heart :size="16" :fill="favoriteSongIds.has(String(detail.song.id)) ? 'currentColor' : 'none'" aria-hidden="true" /></PButton>
            <PDropdown position="right">
              <template #trigger>
                <PButton variant="secondary" aria-label="添加到歌单" title="添加到歌单" @click="preparePlaylistMenu"><Plus :size="16" aria-hidden="true" /></PButton>
              </template>
              <template #default="{ close }">
                <div class="song-detail__playlist-menu">
                  <p v-if="!playlists.length">暂无歌单</p>
                  <button v-for="playlist in playlists" :key="playlist.id" type="button" @click="addToPlaylist(String(playlist.id), close)">{{ playlist.name }}</button>
                </div>
              </template>
            </PDropdown>
            <PButton variant="secondary" :disabled="!detail.playable" aria-label="下一首" title="下一首" @click="queueSong(true)"><StepForward :size="16" aria-hidden="true" /></PButton>
            <PButton variant="secondary" :disabled="!detail.playable" aria-label="加入队列" title="加入队列" @click="queueSong(false)"><ListPlus :size="16" aria-hidden="true" /></PButton>
            <PButton variant="secondary" aria-label="版本记录" title="版本记录" @click="openSongHistory"><History :size="16" aria-hidden="true" />版本</PButton>
            <PButton
              variant="secondary"
              data-testid="song-detail-comments"
              aria-label="评论"
              title="评论"
              @click="openComments"
            >
              <MessageSquare :size="16" aria-hidden="true" />
              评论<template v-if="discussionCount !== undefined"> {{ discussionCount }}</template>
            </PButton>
            <PButton v-if="canArchive" variant="secondary" data-testid="song-detail-copy-uuid" aria-label="复制歌曲 ID" title="复制歌曲 ID" @click="copySongUuid"><Copy :size="16" aria-hidden="true" />复制 ID</PButton>
            <PButton v-if="authStore.isAuthenticated" variant="secondary" data-testid="song-detail-report" aria-label="举报歌曲" title="举报歌曲" @click="reportDialogOpen = true"><Flag :size="16" aria-hidden="true" />举报</PButton>
          </div>
          <MusicDescriptionPreview
            v-if="detail.song.description"
            class="song-detail__description"
            :description="detail.song.description"
            content-id="song-description"
            test-id="song-description-toggle"
            max-width="42rem"
          />
          <section v-if="editorialNote" class="song-detail__editorial" data-testid="song-editorial-note">
            <h2>编辑补充资料</h2>
            <p>{{ editorialNote.text }}</p>
            <p class="song-detail__editorial-sources">参考来源：
              <a v-for="source in editorialNote.sources" :key="source.href" :href="source.href" target="_blank" rel="noopener noreferrer">{{ source.label }}</a>
            </p>
          </section>
          <section class="song-detail__lyrics">
          <header class="song-detail__lyrics-header">
            <h2 class="song-detail__lyrics-title">
              歌词
              <span v-if="lyricsMatchSource" class="song-detail__lyrics-source" :aria-label="`${lyricsMatchSource.name}${lyricsMatchSource.status}`">
                <img src="https://lrclib.net/favicon.ico" alt="" aria-hidden="true">
                <b>{{ lyricsMatchSource.name }}</b>
                <span class="song-detail__lyrics-source-divider" aria-hidden="true"></span>
                <span>{{ lyricsMatchSource.status }}</span>
              </span>
            </h2>
            <div class="song-detail__lyrics-actions">
              <PButton
                v-if="hasTranslation"
                size="sm"
                :variant="lyricsDisplayMode === 'original' ? 'primary' : 'secondary'"
                @click="lyricsDisplayMode = 'original'"
              >
                原文
              </PButton>
              <PButton
                v-if="hasTranslation"
                size="sm"
                :variant="lyricsDisplayMode === 'bilingual' ? 'primary' : 'secondary'"
                @click="lyricsDisplayMode = 'bilingual'"
              >
                双语
              </PButton>
            </div>
          </header>
          <div
            class="song-detail__lyrics-layout"
            :class="{ 'has-annotation-workspace': lyrics }"
          >
            <PContentProgress
              :loading="lyricsLoading"
              :error="lyricsError"
              :retry="reloadLyrics"
            >
              <template #skeleton>
                <div style="padding: 1.5rem 0; display: flex; flex-direction: column; gap: 0.75rem;">
                  <PSkeleton width="50%" height="18px" />
                  <PSkeleton width="70%" height="18px" />
                  <PSkeleton width="40%" height="18px" />
                  <PSkeleton width="60%" height="18px" />
                </div>
              </template>

              <p v-if="!lyrics?.lines.length" class="song-detail__state">暂无歌词</p>
              <div v-else ref="lyricsLinesElement" class="song-detail__lyric-lines">
                <MusicLyricsLine
                  v-for="line in lyrics.lines"
                  :key="line.line_key ?? line.id ?? `${line.line_index}-${line.text}`"
                  :line="line"
                  :annotations="annotationsByLine.get(line.line_key ?? line.id ?? '') ?? []"
                  :bilingual="lyricsDisplayMode === 'bilingual'"
                  :can-select="authStore.isAuthenticated"
                  :can-annotate="authStore.isAuthenticated"
                  :click-to-seek="false"
                  :show-timeline="false"
                  :disable-hover-effects="true"
                  :selection-root="lyricsLinesElement"
                  @select-text="handleSelectText"
                  @open-annotations="handleOpenAnnotations"
                />
              </div>
            </PContentProgress>

            <MusicAnnotationWorkspace
              class="song-detail__annotation-workspace"
              :annotations="visibleAnnotations"
              :can-write="authStore.isAuthenticated"
              :current-user-ids="currentUserIds"
              :total-count="activeAnnotationCount"
              :selection-mode="Boolean(rebindingAnnotation)"
              :editor-visible="annotationEditorVisible"
              :selected-text="annotationSelectedText"
              :initial-body="annotationInitialBody"
              :editor-mode="annotationEditorMode"
              @vote="handleVoteAnnotation"
              @edit="handleEditAnnotation"
              @delete="handleDeleteAnnotation"
              @rebind="handleRebindAnnotation"
              @save="handleSaveAnnotation"
              @cancel="handleCancelAnnotation"
              @confirm-rebind="handleConfirmRebind"
            />
          </div>
          </section>
          <div v-if="effectiveSources.length || (appleMusicSource?.url && !detail.playable)" class="song-detail__supplementary">
          <div v-if="effectiveSources.length" class="song-detail__sources">
            <span>来源</span>
            <template v-for="(source, index) in effectiveSources" :key="`${source.url || source.title}-${index}`">
              <PLink v-if="source.url" :href="source.url" external>{{ source.title || source.url }}</PLink>
              <span v-else>{{ source.title }}</span>
            </template>
          </div>
          <AppleMusicPreview
            v-if="appleMusicSource?.url && !detail.playable"
            :song-id="String(detail.song.id)"
            :store-url="appleMusicSource.url"
          />
          </div>
          <nav class="song-detail__navigation" aria-label="相邻曲目">
            <RouterLink v-if="detail.previous" :to="`/music/song/${detail.previous.id}`"><ChevronLeft :size="16" aria-hidden="true" />{{ detail.previous.title }}</RouterLink>
            <RouterLink v-if="detail.next" :to="`/music/song/${detail.next.id}`">{{ detail.next.title }}<ChevronRight :size="16" aria-hidden="true" /></RouterLink>
          </nav>
        </div>
        <aside class="song-detail__tags" aria-label="歌曲标签">
          <MusicTagList entity="song" :entity-id="String(detail.song.id)" />
        </aside>
      </section>
      <PToast v-model="toastVisible" :message="toastMessage" type="success" />
    </main>
    <PDiscussionFAB v-if="isOpen && detail && !commentsOpen" :count="discussionCount" @click="openComments" />
  </PSheet>
  <CommentSideSheet
    v-if="detail"
    :show="commentsOpen"
    :title="commentSheetTitle"
    :target="{ kind: 'music_song', resourceId: String(detail.song.id) }"
    partial-width="var(--a-comment-sheet-width)"
    noun="评论"
    :is-top-layer="topLayer"
    :layer-index="layerIndex + 1"
    :stack-size="stackSize + 1"
    :index="layerIndex + 1"
    @close="closeComments"
    @count-change="commentCount = $event"
  />
  <MusicArchiveConfirm :show="Boolean(archiveTargetId)" title="归档歌曲" :loading="archiveBusy" :error="archiveError" @confirm="archiveCurrentSong" @cancel="archiveTargetId = ''" />
  <ContentReportDialog
    v-if="detail"
    v-model="reportDialogOpen"
    title="举报歌曲"
    above-player
    :on-submit="submitSongReport"
  />
</template>

<style scoped>
:global(.song-drawer) {
  background: var(--a-color-bg) !important;
  border-left: 1px solid var(--a-color-border-soft) !important;
  box-shadow: none !important;
}

:global(:root.dark .song-drawer) {
  background: var(--a-color-bg) !important;
  border-left: 1px solid var(--a-color-border) !important;
}

.song-detail { max-width: 96rem; margin: 0 auto; padding: 1.5rem; container-type: inline-size; }
.song-detail__content { display: grid; grid-template-columns: minmax(0, 1fr) minmax(16rem, 19rem); gap: 2rem; align-items: start; }
.song-detail__primary { display: grid; grid-template-columns: minmax(10rem, 16rem) minmax(0, 1fr); gap: 1.5rem; min-width: 0; }
.song-detail__tags { min-width: 0; align-self: start; border-left: 0; padding-left: 0; }
.song-detail__cover { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 4px; background: var(--a-color-bg-subtle); }
.song-detail__cover-placeholder { display: grid; place-items: center; font-size: 0.875rem; color: var(--a-color-muted); }
.song-detail__main { display: grid; align-content: center; justify-items: start; gap: 0.75rem; }
.song-detail__main h1, .song-detail__album, .song-detail__release-date { margin: 0; }
.song-detail__match-badge { color: var(--a-text-muted); font-size: 0.6875rem; font-weight: 600; }
.song-detail__album, .song-detail__release-date, .song-detail__artists span, .song-detail__state { color: var(--a-color-muted); }
.song-detail__sources { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; color: var(--a-color-muted); font-size: 0.85rem; }
.song-detail__sources a { color: inherit; overflow-wrap: anywhere; }
.song-detail__artists { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.song-detail__artists a { color: inherit; }
.song-detail__entity-link { border: 0; padding: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; text-decoration: underline; }
.song-detail__navigation { grid-column: 1 / -1; display: flex; justify-content: space-between; gap: 1rem; border-top: 0; padding-top: 1.5rem; }
.song-detail__actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.song-detail__actions--primary { grid-column: 1 / -1; align-items: center; border-top: 0; padding-top: 0.5rem; }
.song-detail__play { min-width: 6rem; }
.song-detail__description, .song-detail__supplementary { grid-column: 1 / -1; }
.song-detail__description { padding-top: 0.25rem; }
.song-detail__editorial { grid-column: 1 / -1; display: grid; gap: 0.5rem; padding: 0.45rem 0; max-width: 42rem; }
.song-detail__editorial h2, .song-detail__editorial p { margin: 0; }
.song-detail__editorial h2 { font-size: 0.875rem; font-weight: 600; }
.song-detail__editorial p { line-height: 1.65; overflow-wrap: anywhere; }
.song-detail__editorial-sources { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; font-size: 0.75rem; color: var(--a-color-muted); }
.song-detail__editorial-sources a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.song-detail__supplementary { display: grid; gap: 0.75rem; border-top: 0; padding-top: 1rem; }
.song-detail__playlist-menu { display: grid; min-width: 12rem; padding: 0.35rem; }
.song-detail__playlist-menu p { margin: 0; padding: 0.65rem; color: var(--a-color-muted); }
.song-detail__playlist-menu button { border: 0; border-radius: var(--a-radius-control); padding: 0.6rem 0.7rem; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.song-detail__playlist-menu button:hover { background: var(--a-color-surface-muted); }
.song-detail__lyrics { grid-column: 1 / -1; border-top: 0; padding-top: 1.25rem; }
.song-detail__lyrics-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 0.75rem; }
.song-detail__lyrics-title { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
.song-detail__lyrics-source { display: inline-flex; align-items: center; gap: 0.375rem; color: var(--a-text-muted); font-size: 0.6875rem; font-weight: 500; line-height: 1; white-space: nowrap; }
.song-detail__lyrics-source img { width: 0.875rem; height: 0.875rem; border-radius: 2px; }
.song-detail__lyrics-source b { color: var(--a-text-secondary); font-weight: 500; }
.song-detail__lyrics-source-divider { width: 1px; height: 0.75rem; background: var(--a-color-border-soft); }
.song-detail__lyrics h2 { margin: 0; font-size: 1rem; }
.song-detail__lyrics-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.5rem; }
.song-detail__lyrics-layout { min-width: 0; }
.song-detail__lyrics-layout.has-annotation-workspace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem); gap: 2.5rem; }
.song-detail__lyric-lines { display: grid; gap: 0; }
.song-detail__lyric-lines :deep(.music-lyrics-line) { opacity: 1; padding: 0.2rem 0; }
.song-detail__lyric-lines :deep(.music-lyrics-line__text) { font-size: 1rem; line-height: 1.45; }
.song-detail__annotation-workspace { align-self: stretch; min-width: 0; border-left: 0; padding: 0.15rem 0 0 0; }
.song-detail__navigation a { display: inline-flex; gap: 0.25rem; align-items: center; color: inherit; min-width: 0; }
.song-detail__state--error { color: var(--a-color-danger); }
@container (max-width: 76.5rem) {
  .song-detail__content { grid-template-columns: 1fr; }
  .song-detail__tags { border-top: 0; border-left: 0; padding: 1.25rem 0 0; }
}
@media (max-width: 640px) { .song-detail { padding: 1rem; } .song-detail__primary { grid-template-columns: 1fr; } .song-detail__cover { max-width: 18rem; } .song-detail__actions--primary { grid-column: 1; } .song-detail__lyrics-header { align-items: flex-start; flex-direction: column; } .song-detail__lyrics-actions { justify-content: flex-start; } .song-detail__lyrics-layout.has-annotation-workspace { grid-template-columns: 1fr; } .song-detail__annotation-workspace { max-height: none; border-top: 0; border-left: 0; padding-top: 1rem; padding-left: 0; } }
</style>
