<!-- web/src/components/music/MusicSidebarPlaylists.vue -->
<template>
  <section class="music-sidebar-playlists" :class="{ 'is-collapsed': collapsed }" aria-label="歌单类别">
    <template v-if="!collapsed">
      <header class="music-sidebar-playlists__header">
        <p class="music-sidebar-playlists__eyebrow a-font-meta">我的歌单</p>
        <button
          v-if="isAuthenticated"
          type="button"
          class="create-playlist-btn"
          title="新建歌单"
          @click="startCreatePlaylist"
        >
          <Plus :size="14" />
        </button>
      </header>

      <div class="music-sidebar-playlists__items">
        <!-- Inline creation input -->
        <div v-if="isCreating" class="create-playlist-input-container">
          <input
            ref="inputRef"
            v-model="newPlaylistName"
            type="text"
            class="playlist-input"
            placeholder="输入歌单名称..."
            @keydown.enter="submitNewPlaylist"
            @keydown.esc="cancelCreatePlaylist"
            @blur="handleInputBlur"
          />
        </div>

        <button
          v-for="playlist in playlists"
          :key="playlist.id"
          type="button"
          class="music-sidebar-playlists__item"
          :class="{ 'is-active': String(playlist.id) === String(state.playlistId) }"
          :data-testid="playlist.kind === 'favorite' ? 'favorite-songs-link' : undefined"
          @click="openPlaylistRoute(String(playlist.id))"
        >
          <span class="playlist-icon-frame" :class="{ 'playlist-icon-frame--favorite': playlist.kind === 'favorite' }">
            <Heart v-if="playlist.kind === 'favorite'" :size="15" />
            <ListMusic v-else :size="15" />
          </span>
          <span class="music-sidebar-playlists__name">{{ playlist.name }}</span>
        </button>
        
        <button
          v-if="!playlists.length && !isCreating && !isAuthenticated"
          type="button"
          class="music-sidebar-playlists__login-button"
          @click="requireLogin()"
        >
          <LogIn :size="14" aria-hidden="true" />
          登录
        </button>
      </div>

      <div v-if="bookmarkedPlaylists.length" class="music-sidebar-playlists__items music-sidebar-playlists__items--bookmarked">
        <p class="music-sidebar-playlists__eyebrow a-font-meta">收藏的歌单</p>
        <button
          v-for="playlist in bookmarkedPlaylists"
          :key="playlist.id"
          type="button"
          class="music-sidebar-playlists__item"
          :class="{ 'is-active': String(playlist.id) === String(state.playlistId) }"
          :data-testid="`bookmarked-playlist-${playlist.id}`"
          @click="openPlaylistRoute(String(playlist.id))"
        >
          <span class="playlist-icon-frame playlist-icon-frame--bookmarked">
            <Bookmark :size="15" />
          </span>
          <span class="music-sidebar-playlists__name">{{ playlistDisplayName(playlist) }}</span>
        </button>
      </div>
    </template>
    <template v-else>
      <div class="collapsed-icons">
        <button
          v-if="isAuthenticated"
          type="button"
          class="collapsed-icon-btn collapsed-plus"
          title="新建歌单"
          @click="startCreatePlaylistFromCollapsed"
        >
          <Plus :size="20" />
        </button>
        <button
          v-for="playlist in playlists"
          :key="playlist.id"
          type="button"
          class="collapsed-icon-btn"
          :class="{ 'is-active': String(playlist.id) === String(state.playlistId) }"
          :title="playlist.name"
          :data-testid="playlist.kind === 'favorite' ? 'favorite-songs-link-collapsed' : undefined"
          @click="openPlaylistRoute(String(playlist.id))"
        >
          <Heart v-if="playlist.kind === 'favorite'" :size="20" />
          <ListMusic v-else :size="20" />
        </button>
        <button
          v-for="playlist in bookmarkedPlaylists"
          :key="`bookmarked-${playlist.id}`"
          type="button"
          class="collapsed-icon-btn"
          :class="{ 'is-active': String(playlist.id) === String(state.playlistId) }"
          :title="playlistDisplayName(playlist)"
          @click="openPlaylistRoute(String(playlist.id))"
        >
          <Bookmark :size="20" />
        </button>
      </div>
    </template>

    <PModal
      :show="createModalOpen"
      title="新建歌单"
      size="sm"
      :closable="!creatingPlaylist"
      :close-on-backdrop="!creatingPlaylist"
      @close="closeCreatePlaylistModal"
    >
      <form class="music-sidebar-create-form" @submit.prevent="submitCreatePlaylistModal">
        <PInput
          v-model="createModalName"
          label="歌单名称"
          placeholder="请输入歌单名称"
          :disabled="creatingPlaylist"
          autofocus
        />
        <p v-if="createModalError" class="music-sidebar-create-error" role="alert">{{ createModalError }}</p>
        <div class="music-sidebar-create-actions">
          <PButton type="button" variant="secondary" size="sm" :disabled="creatingPlaylist" @click="closeCreatePlaylistModal">取消</PButton>
          <PButton type="submit" size="sm" :loading="creatingPlaylist" :disabled="creatingPlaylist || !createModalName.trim()">创建</PButton>
        </div>
      </form>
    </PModal>
  </section>
</template>

<script setup lang="ts">
import { reportError } from '@/utils/logger'
import { ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { ApiErrorResponseError } from '@/api/client'
import { useRouter } from 'vue-router'
import { Bookmark, Heart, ListMusic, LogIn, Plus } from 'lucide-vue-next'
import PModal from '@/components/ui/PModal.vue'
import PInput from '@/components/ui/PInput.vue'
import PButton from '@/components/ui/PButton.vue'
import { listMusicPlaylists, listPlaylistBookmarks, createMusicPlaylist, type MusicPlaylistSummary } from '@/api/musicV1'
import { useMusicDrawers } from '@/composables/useMusicDrawers'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { useRequestGeneration } from '@/composables/useRequestGeneration'

defineProps<{
  collapsed?: boolean
}>()

const playlists = ref<MusicPlaylistSummary[]>([])
const bookmarkedPlaylists = ref<MusicPlaylistSummary[]>([])
const router = useRouter()
const { state } = useMusicDrawers()
const { isAuthenticated, requireLogin } = useLoginRedirect()
const playlistRequests = useRequestGeneration()

const isCreating = ref(false)
const newPlaylistName = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const createModalOpen = ref(false)
const createModalName = ref('')
const createModalError = ref('')
const creatingPlaylist = ref(false)
let blurTimer: ReturnType<typeof setTimeout> | null = null

async function fetchPlaylists() {
  const { isCurrent } = playlistRequests.beginRequest()
  if (!isAuthenticated.value) {
    playlists.value = []
    bookmarkedPlaylists.value = []
    return
  }
  try {
    const [ownedResponse, bookmarkedResponse] = await Promise.all([
      listMusicPlaylists(),
      listPlaylistBookmarks(),
    ])
    if (!isCurrent()) return
    playlists.value = [...(ownedResponse.data || [])].sort((left, right) => {
      if (left.kind === right.kind) return 0
      if (left.kind === 'favorite') return -1
      if (right.kind === 'favorite') return 1
      return 0
    })
    bookmarkedPlaylists.value = (bookmarkedResponse.data || [])
      .map(bookmark => bookmark.playlist)
      .filter((playlist): playlist is MusicPlaylistSummary => Boolean(playlist))
  } catch (error) {
    if (!isCurrent()) return
    if (error instanceof ApiErrorResponseError && error.status === 401) {
      playlists.value = []
      bookmarkedPlaylists.value = []
      return
    }
    reportError(error, 'Failed to fetch sidebar playlists:')
  }
}

function playlistDisplayName(playlist: MusicPlaylistSummary) {
  const owner = playlist.owner_username?.trim()
  return owner ? `${owner}/${playlist.name}` : playlist.name
}

function openPlaylistRoute(playlistId: string) {
  router.push(`/music/playlist/${playlistId}`)
}

function startCreatePlaylist() {
  if (!requireLogin()) return
  isCreating.value = true
  newPlaylistName.value = ''
  nextTick(() => {
    inputRef.value?.focus()
  })
}

function startCreatePlaylistFromCollapsed() {
  if (!requireLogin()) return
  createModalName.value = ''
  createModalError.value = ''
  createModalOpen.value = true
}

function closeCreatePlaylistModal() {
  if (creatingPlaylist.value) return
  createModalOpen.value = false
  createModalName.value = ''
  createModalError.value = ''
}

async function submitCreatePlaylistModal() {
  const name = createModalName.value.trim()
  if (!name || creatingPlaylist.value) return
  creatingPlaylist.value = true
  createModalError.value = ''
  try {
    await createPlaylistWithName(name, true)
    createModalOpen.value = false
    createModalName.value = ''
  } catch (error) {
    createModalError.value = error instanceof ApiErrorResponseError ? error.message : '歌单创建失败，请重试'
  } finally {
    creatingPlaylist.value = false
  }
}

function cancelCreatePlaylist() {
  isCreating.value = false
  newPlaylistName.value = ''
}

function handleInputBlur() {
  if (blurTimer) clearTimeout(blurTimer)
  // Wait slightly to check if keydown actions are taking place
  blurTimer = setTimeout(() => {
    blurTimer = null
    if (isCreating.value) {
      if (newPlaylistName.value.trim()) {
        submitNewPlaylist()
      } else {
        cancelCreatePlaylist()
      }
    }
  }, 150)
}

onBeforeUnmount(() => {
  if (blurTimer) {
    clearTimeout(blurTimer)
    blurTimer = null
  }
})

async function createPlaylistWithName(name: string, rethrow = false) {
  if (!requireLogin()) return
  try {
    const created = await createMusicPlaylist({ name, is_public: false })
    await fetchPlaylists()
    await router.push(`/music/playlist/${created.id}`)
  } catch (error) {
    reportError(error, 'Failed to create playlist:')
    if (rethrow) throw error
  }
}

async function submitNewPlaylist() {
  const name = newPlaylistName.value.trim()
  if (!name) {
    cancelCreatePlaylist()
    return
  }
  isCreating.value = false
  await createPlaylistWithName(name)
  newPlaylistName.value = ''
}

watch(
  () => [state.value.playlistRefreshToken, isAuthenticated.value] as const,
  () => {
    void fetchPlaylists()
  },
  { immediate: true },
)
</script>

<style scoped>
.music-sidebar-playlists {
  display: grid;
  gap: 0.8rem;
  padding: 1.2rem 1.15rem;
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.music-sidebar-playlists::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.music-sidebar-playlists.is-collapsed {
  padding: 1rem 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.music-sidebar-playlists__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.music-sidebar-playlists__items--bookmarked {
  border-top: 1px solid var(--a-color-border-soft);
  padding-top: 0.85rem;
}

.create-playlist-btn {
  background: transparent;
  border: 0;
  color: var(--a-color-muted);
  opacity: 0.6;
  cursor: pointer;
  padding: 0.2rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: opacity 0.2s ease, color 0.2s ease;
}

.create-playlist-btn:hover {
  opacity: 1;
  color: var(--a-color-text);
}

.create-playlist-input-container {
  padding: 0.2rem 0.5rem;
}

.playlist-input {
  width: 100%;
  border: 1px solid var(--a-color-border-soft);
  background: var(--a-color-surface-muted);
  color: var(--a-color-fg);
  font-size: 0.8rem;
  padding: 0.35rem 0.5rem;
  border-radius: 4px;
  outline: none;
  font-family: inherit;
  transition: border-color 0.2s ease;
}

.playlist-input:focus {
  border-color: var(--a-color-text);
}

.collapsed-plus {
  color: var(--a-color-muted);
  opacity: 0.8;
  margin-bottom: 0.25rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.music-sidebar-playlists__eyebrow {
  margin: 0;
  color: var(--a-color-muted);
  font-size: 0.65rem;
  font-weight: 500;
  letter-spacing: 0.14em;
  font-family: var(--a-font-sans);
  text-transform: uppercase;
}

.music-sidebar-playlists__items {
  display: grid;
  gap: 0.2rem;
}

.music-sidebar-playlists__item {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  width: 100%;
  border: 1px solid transparent;
  border-left: 3px solid transparent;
  padding: 0.45rem 0.5rem;
  background: transparent;
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
  border-radius: 4px;
  transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.music-sidebar-playlists__item:hover,
.music-sidebar-playlists__item:focus-visible {
  background-color: var(--a-color-surface-muted);
  color: var(--a-color-fg);
  border-color: var(--a-color-border-soft);
  box-shadow: none;
  outline: none;
}

.music-sidebar-playlists__item:hover .music-sidebar-playlists__name,
.music-sidebar-playlists__item:focus-visible .music-sidebar-playlists__name {
  color: var(--a-color-fg);
}

.music-sidebar-playlists__item.is-active {
  background-color: var(--a-color-surface-muted);
  font-weight: 600;
  border-color: transparent;
  border-left-color: var(--a-color-text);
  box-shadow: none;
  padding-left: 0.5rem;
}

.playlist-icon-frame {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--a-color-muted);
  opacity: 0.7;
  flex-shrink: 0;
}

.music-sidebar-playlists__item.is-active .playlist-icon-frame {
  color: var(--a-color-text);
  opacity: 1;
}

.music-sidebar-playlists__name {
  min-width: 0;
  overflow: hidden;
  font-size: 0.8rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--a-color-muted);
}

.music-sidebar-playlists__login-button {
  margin: 0.25rem 0 0;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  width: 100%;
  cursor: pointer;
  transition: color 0.18s ease, background-color 0.18s ease, border-color 0.18s ease, opacity 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.music-sidebar-playlists__login-button:hover,
.music-sidebar-playlists__login-button:focus-visible {
  border-color: var(--a-color-border);
  background: var(--a-color-surface-muted);
  color: var(--a-color-fg);
  outline: none;
}
/* Collapsed styling */
.collapsed-icons {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: 100%;
  align-items: center;
}

.collapsed-icon-btn {
  width: 2.5rem;
  height: 2.5rem;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--a-color-muted);
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.collapsed-icon-btn:hover,
.collapsed-icon-btn:focus-visible {
  background-color: var(--a-color-surface-muted);
  color: var(--a-color-fg);
  border-color: var(--a-color-border-soft);
  box-shadow: none;
  outline: none;
}

.collapsed-icon-btn.is-active {
  background-color: var(--a-color-surface-muted);
  color: var(--a-color-text);
  border-left: 3px solid var(--a-color-text);
  box-shadow: none;
}
</style>
