<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { CirclePlus, Disc3, ExternalLink, Info, ListPlus, MessageSquare, Play } from 'lucide-vue-next';
import { useRoute, useRouter } from 'vue-router';
import { recordMusicSearchInteraction, searchMusic, listMusicAlbums, listMusicPlaylistSongs, listMusicSongs, getMusicArtist, type MusicSearchKind, type MusicSongListItem } from "@/api/musicV1";
import { useMusicDrawers } from "@/composables/useMusicDrawers";
import { useAuthStore } from "@/stores/auth";
import { usePlayerStore } from "@/stores/player";
import type { Song } from "@/types";
import { getMountedPinia } from "@/utils/pinia";
import { hasPlayableMusicAudio } from "@/utils/musicMedia";
import PPageHeader from "@/components/ui/PPageHeader.vue";
import PInput from "@/components/ui/PInput.vue";
import PSegmentedControl from "@/components/ui/PSegmentedControl.vue";
import PEmpty from "@/components/ui/PEmpty.vue";
import PButton from "@/components/ui/PButton.vue";
import PaginationBar from "@/components/ui/PaginationBar.vue";
import CommentSideSheet from "@/components/comment/CommentSideSheet.vue";
import { publicArchivePageNumbers } from "@/utils/publicArchivePages";
import ModuleSearch from '@/components/search/ModuleSearch.vue';
import { searchLocation, unifiedSearchEnabled } from '@/utils/searchUrl';

const route = useRoute();
const router = useRouter();
const queryValue = (value: unknown) => typeof value === 'string' ? value : '';
const tagEntityValue = (value: unknown): "" | "song" | "album" => {
  const entity = queryValue(value);
  return entity === 'song' || entity === 'album' ? entity : '';
};
const query = ref(queryValue(route.query.q));
const tagID = ref(queryValue(route.query.tag_id));
const tagEntity = ref<"" | "song" | "album">(tagEntityValue(route.query.tag_entity));
const tagName = ref(queryValue(route.query.tag_name));
const selectedType = ref<"" | MusicSearchKind>(['song', 'album', 'artist', 'playlist'].includes(queryValue(route.query.type)) ? queryValue(route.query.type) as MusicSearchKind : "");
const searchTypeOptions = [
  { label: "全部", value: "" },
  { label: "歌曲", value: "song" },
  { label: "专辑", value: "album" },
  { label: "艺术家", value: "artist" },
  { label: "歌单", value: "playlist" },
];
const songs = ref<MusicSongListItem[]>([]);
const albums = ref<Awaited<ReturnType<typeof searchMusic>>["albums"]>([]);
const artists = ref<Awaited<ReturnType<typeof searchMusic>>["artists"]>([]);
const playlists = ref<Awaited<ReturnType<typeof searchMusic>>["playlists"]>([]);
const loading = ref(false);
const error = ref("");
const player = usePlayerStore();
const authStore = getMountedPinia() ? useAuthStore() : null;
const { openAlbum, openArtist, openPlaylist } = useMusicDrawers();
let timer: number | undefined;
let requestID = 0;
let controller: AbortController | undefined;
const page = ref(1);
const searchMeta = ref({ page: 1, page_size: 20, total: 0, has_more: false });
const browseSongs = ref<MusicSongListItem[]>([]);
const browseAlbums = ref<Awaited<ReturnType<typeof listMusicAlbums>>["data"]>([]);
const browseLoading = ref(false);
const browseError = ref("");
const browseHasMore = ref(false);
const browseTotal = ref(0);
const activeCommentSong = ref<{ id: string; title: string } | null>(null);
let browseRequestID = 0;
const browsePage = computed(() => {
  const raw = queryValue(route.query.page);
  if (!/^[1-9][0-9]{0,3}$/.test(raw)) return 1;
  const next = Number(raw);
  return next <= 5000 ? next : 1;
});
const browsePageLinks = computed(() => publicArchivePageNumbers(browsePage.value, browseTotal.value, 20));
const browsePageUrl = (targetPage: number) =>
  targetPage > 1 ? "/music/songs?page=" + String(targetPage) : "/music/songs";

async function loadBrowseSongs() {
  if (query.value.trim() || tagID.value) return;
  const request = ++browseRequestID;
  browseLoading.value = true;
  browseError.value = "";
  try {
    const [songResult, albumResult] = await Promise.all([
      listMusicSongs({ page: browsePage.value, page_size: 20 }),
      browsePage.value === 1
        ? listMusicAlbums({ page: 1, page_size: 4 }).catch(() => null)
        : Promise.resolve(null),
    ]);
    if (request !== browseRequestID) return;
    browseSongs.value = songResult.data;
    browseHasMore.value = songResult.meta.has_more;
    browseTotal.value = songResult.meta.total;
    browseAlbums.value = albumResult?.data ?? [];
  } catch {
    if (request !== browseRequestID) return;
    browseSongs.value = [];
    browseAlbums.value = [];
    browseHasMore.value = false;
    browseTotal.value = 0;
    browseError.value = "歌曲目录加载失败";
  } finally {
    if (request === browseRequestID) browseLoading.value = false;
  }
}


function applyTagResults(
  nextSongs: MusicSongListItem[],
  nextAlbums: Awaited<ReturnType<typeof listMusicAlbums>>['data'],
  targetPage: number,
  total: number,
  hasMore: boolean,
) {
  songs.value = nextSongs;
  albums.value = nextAlbums;
  artists.value = [];
  playlists.value = [];
  page.value = targetPage;
  searchMeta.value = { page: targetPage, page_size: 20, total, has_more: hasMore };
}

async function runTagSearch(targetPage: number) {
  const filters = {
    tag_id: tagID.value,
    page: targetPage,
    page_size: 20,
    sort: '-release_date' as const,
  };
  if (tagEntity.value === 'song') {
    const result = await listMusicSongs(filters);
    applyTagResults(result.data, [], targetPage, result.meta.total, result.meta.has_more);
    return;
  }
  if (tagEntity.value === 'album') {
    const result = await listMusicAlbums(filters);
    applyTagResults([], result.data, targetPage, result.meta.total, result.meta.has_more);
    return;
  }

  const [songResult, albumResult] = await Promise.all([
    listMusicSongs(filters),
    listMusicAlbums(filters),
  ]);
  applyTagResults(
    songResult.data,
    albumResult.data,
    targetPage,
    songResult.meta.total + albumResult.meta.total,
    songResult.meta.has_more || albumResult.meta.has_more,
  );
}

function trackSearchClick(entityType: MusicSearchKind, entityId: string) {
  if (!authStore?.isAuthenticated) return;
  void recordMusicSearchInteraction({ query: query.value.trim(), entity_type: entityType, entity_id: entityId }).catch(() => undefined);
}

async function runSearch(targetPage = 1) {
  const keyword = query.value.trim();
  if (unifiedSearchEnabled && !tagID.value) {
    await router.replace(searchLocation(keyword, 'music', selectedType.value ? [selectedType.value] : []));
    return;
  }
  if (!keyword && !tagID.value) return;
  controller?.abort();
  controller = new AbortController();
  const current = ++requestID;
  loading.value = true;
  error.value = "";
  try {
    if (tagID.value) {
      await runTagSearch(targetPage);
      if (current !== requestID) return;
      return;
    }
    const result = await searchMusic(keyword, { type: selectedType.value || undefined, page: targetPage, page_size: 20, signal: controller.signal });
    if (current !== requestID) return;
    songs.value = result.songs;
    albums.value = result.albums;
    artists.value = result.artists;
    playlists.value = result.playlists;
    page.value = targetPage;
    const kinds: MusicSearchKind[] = selectedType.value ? [selectedType.value] : ["song", "album", "artist", "playlist"];
    searchMeta.value = {
      page: targetPage,
      page_size: 20,
      total: Math.max(...kinds.map((kind) => result.meta.totals[kind] ?? 0)),
      has_more: kinds.some((kind) => result.meta.has_more[kind]),
    };
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === "AbortError") return;
    if (current === requestID) error.value = "搜索失败，请重试";
  } finally {
    if (current === requestID) loading.value = false;
  }
}

function clearTagFilter() {
	const nextQuery: Record<string, string> = {};
	if (query.value.trim()) nextQuery.q = query.value.trim();
	void router.replace({ path: route.path, query: nextQuery });
}

function asSong(song: MusicSongListItem): Song {
  return {
    summary_only: song.summary_only,
    id: song.id,
    title: song.title,
    artist: song.artists?.map((item) => item.name).join(" / ") || "未知艺术家",
    album: song.album?.title || "",
    album_id: song.album?.id || "",
    year: 0,
    release_date: "",
    lyrics: song.lyrics || "",
    audio_url: song.audio_url || "",
    audio_status: song.audio_status,
    waveform_peaks: song.waveform_peaks,
    cover_url: song.cover_url || song.album?.cover_url || "",
    status: "approved",
    track_number: song.track_number,
  };
}

function appleMusicURL(song: MusicSongListItem) {
  const sources = song.effective_sources?.length ? song.effective_sources : song.sources;
  return sources?.find((source) => source.title === "Apple Music" && source.url)?.url || "";
}

function asAlbumSong(song: NonNullable<Awaited<ReturnType<typeof searchMusic>>["albums"][number]["songs"]>[number], album: Awaited<ReturnType<typeof searchMusic>>["albums"][number]): Song {
  return {
    id: song.id,
    title: song.title,
    artist: album.artists?.map((item) => item.name).join(" / ") || "未知艺术家",
    album: album.title,
    album_id: album.id,
    year: album.year || 0,
    release_date: album.release_date || "",
    lyrics: song.lyrics || "",
    audio_url: song.audio_url || "",
    audio_status: song.audio_status,
    cover_url: song.cover_url || album.cover_url || "",
    status: "approved",
    track_number: song.track_number,
  };
}

function playableAlbumSongs(album: Awaited<ReturnType<typeof searchMusic>>["albums"][number]) {
  return (album.songs || []).filter(hasPlayableMusicAudio).map((song) => asAlbumSong(song, album));
}

function playAlbumResult(album: Awaited<ReturnType<typeof searchMusic>>["albums"][number]) {
  const tracks = playableAlbumSongs(album);
  if (!tracks.length) return;
  trackSearchClick("album", String(album.id));
  player.playAlbum(tracks);
}

async function playPlaylistResult(playlist: Awaited<ReturnType<typeof searchMusic>>["playlists"][number]) {
  const result = await listMusicPlaylistSongs(String(playlist.id), { page: 1, page_size: 200 });
  const tracks = result.data.filter(hasPlayableMusicAudio).map(asSong);
  if (!tracks.length) return;
  trackSearchClick("playlist", String(playlist.id));
  player.playAlbum(tracks);
}

async function playArtistResult(artist: Awaited<ReturnType<typeof searchMusic>>["artists"][number]) {
  const detail = await getMusicArtist(String(artist.id));
  const tracks = (detail.albums || []).flatMap(playableAlbumSongs);
  if (!tracks.length) return;
  trackSearchClick("artist", String(artist.id));
  player.playAlbum(tracks);
}

watch(
  () => [route.query.page, route.query.q, route.query.tag_id],
  () => { void loadBrowseSongs(); },
  { immediate: true },
);

watch(
	() => [route.query.q, route.query.tag_id, route.query.tag_entity, route.query.tag_name],
	([routeQuery, routeTagID, routeTagEntity, routeTagName]) => {
		query.value = queryValue(routeQuery);
		tagID.value = queryValue(routeTagID);
		tagEntity.value = tagEntityValue(routeTagEntity);
		tagName.value = queryValue(routeTagName);
	},
);

watch([query, selectedType, tagID, tagEntity], ([value]) => {
	window.clearTimeout(timer);
	controller?.abort();
	if (unifiedSearchEnabled && !tagID.value) return;
	const keyword = value.trim();
	if (!keyword && !tagID.value) {
    songs.value = [];
    albums.value = [];
    artists.value = [];
    playlists.value = [];
    error.value = "";
    searchMeta.value = { page: 1, page_size: 20, total: 0, has_more: false };
		return;
	}
	if (tagID.value) {
		void runSearch(1);
		return;
	}
	timer = window.setTimeout(() => void runSearch(1), 250);
}, { immediate: true });

// 兼容带关键词的旧链接；输入过程由统一预览处理，不逐字跳转。
watch(() => [route.query.q, route.query.tag_id], () => {
  if (unifiedSearchEnabled && !route.query.tag_id && queryValue(route.query.q).trim()) {
    void router.replace(searchLocation(queryValue(route.query.q), 'music', selectedType.value ? [selectedType.value] : []));
  }
}, { immediate: true });

onBeforeUnmount(() => {
  window.clearTimeout(timer);
  controller?.abort();
  browseRequestID += 1;
});
</script>

<template>
  <section class="songs-view">
    <PPageHeader :title="tagName ? ('标签：' + tagName) : (!query.trim() && !tagID ? '歌曲目录' : '歌曲检索')" mb="1.25rem">
      <template #action>
        <PButton v-if="tagID" size="sm" variant="secondary" @click="clearTagFilter">清除标签筛选</PButton>
        <PSegmentedControl v-model="selectedType" :options="searchTypeOptions" />
      </template>
    </PPageHeader>

    <div class="search-bar-wrap">
      <ModuleSearch
        v-if="unifiedSearchEnabled && !tagID"
        v-model="query"
        :target-types="['song', 'album', 'artist', 'playlist']"
        :search-types="selectedType ? [selectedType] : []"
        placeholder="搜索歌曲、专辑、艺术家或歌单..."
      />
      <PInput
        v-else
        v-model="query"
        type="search"
        placeholder="搜索歌曲、专辑、艺术家或歌单..."
        autofocus
      />
    </div>

    <!-- Public, paginated song directory; matches the server-rendered SEO list. -->
    <section v-if="!query.trim() && !tagID && !loading" class="songs-view__browse" aria-label="公开歌曲目录">
      <!-- Option B: 4-column flat album cover matrix -->
      <section v-if="!browseLoading && !browseError && browseAlbums.length" class="songs-view__albums" aria-label="精选专辑">
        <div class="songs-view__section-head">
          <h2>精选专辑</h2>
          <RouterLink to="/music/albums" class="songs-view__more-link">查看全部</RouterLink>
        </div>
        <div class="songs-view__album-grid">
          <button
            v-for="album in browseAlbums"
            :key="album.id"
            type="button"
            class="songs-view__album-card"
            @click="openAlbum(String(album.id))"
          >
            <div class="songs-view__album-cover">
              <img v-if="album.cover_url" :src="album.cover_url" :alt="album.title" loading="lazy" />
              <Disc3 v-else :size="28" aria-hidden="true" />
            </div>
            <span class="songs-view__album-title">{{ album.title }}</span>
            <span class="songs-view__album-artist">{{ album.artists?.map((artist) => artist.name).join(' / ') || '未知艺术家' }}</span>
          </button>
        </div>
      </section>

      <h2>公开歌曲</h2>
      <p v-if="browseLoading" class="state">加载歌曲中...</p>
      <p v-else-if="browseError" class="state error" role="alert">{{ browseError }}</p>
      <PEmpty v-else-if="!browseSongs.length" title="暂无歌曲" />
      <div v-else class="songs-view__browse-list">
        <div
          v-for="song in browseSongs"
          :key="song.id"
          class="songs-view__browse-item"
          :class="{ 'is-playing': player.currentSong?.id === song.id }"
        >
          <div class="songs-view__browse-main">
            <div class="songs-view__browse-cover">
              <img v-if="song.cover_url || song.album?.cover_url" :src="song.cover_url || song.album?.cover_url" :alt="song.title" loading="lazy" />
              <Disc3 v-else :size="16" aria-hidden="true" />
            </div>
            <div class="songs-view__browse-copy">
              <RouterLink class="song-title" :to="'/music/song/' + song.id">{{ song.title }}</RouterLink>
              <span class="songs-view__browse-sub">
                {{ song.artists?.map(artist => artist.name).join(' / ') || '未知艺术家' }}
                <template v-if="song.album?.title"> · {{ song.album.title }}</template>
              </span>
            </div>
          </div>
          <div class="songs-view__browse-meta">
            <button
              v-if="hasPlayableMusicAudio(song)"
              type="button"
              class="songs-view__browse-comment"
              :title="`播放 ${song.title}`"
              :aria-label="`播放 ${song.title}`"
              @click="player.playSong(asSong(song))"
            >
              <Play :size="14" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="songs-view__browse-comment"
              :data-testid="`browse-song-comment-${song.id}`"
              title="评论"
              :aria-label="`评论 ${song.title}`"
              @click="activeCommentSong = { id: String(song.id), title: song.title }"
            >
              <MessageSquare :size="14" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <nav v-if="!browseLoading && !browseError && (browsePage > 1 || browseHasMore)" class="songs-view__pagination" aria-label="歌曲目录分页">
        <RouterLink v-if="browsePage > 1" :to="browsePageUrl(browsePage - 1)" rel="prev">上一页</RouterLink>
        <span>第 {{ browsePage }} 页</span>
        <RouterLink v-if="browseHasMore" :to="browsePageUrl(browsePage + 1)" rel="next">下一页</RouterLink>
      </nav>
      <details v-if="!browseLoading && !browseError && browsePageLinks.length" class="songs-view__page-jump">
        <summary>跳转页码（共 {{ Math.ceil(browseTotal / 20) }} 页）</summary>
        <nav aria-label="歌曲目录页码">
          <template v-for="targetPage in browsePageLinks" :key="targetPage">
            <span v-if="targetPage === browsePage" aria-current="page">{{ targetPage }}</span>
            <RouterLink v-else :to="browsePageUrl(targetPage)" :aria-label="'第 ' + targetPage + ' 页'">{{ targetPage }}</RouterLink>
          </template>
        </nav>
      </details>
    </section>

    <p v-else-if="loading" class="state">搜索中...</p>
    <p v-else-if="error" class="state error">{{ error }}</p>
    <PEmpty
      v-else-if="
        (query.trim() || tagID) &&
        !songs.length &&
        !albums.length &&
        !artists.length &&
        !playlists.length
      "
      title="未找到相关结果"
      description="尝试切换不同筛选分类，或更改关键词后再试。"
    />

    <div v-else class="songs-view__results">
      <section v-if="songs.length">
        <h2>歌曲</h2>
        <div v-for="song in songs" :key="song.id" class="song-result">
          <a
            v-if="!hasPlayableMusicAudio(song) && appleMusicURL(song)"
            class="song-play"
            :href="appleMusicURL(song)"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="`在 Apple Music 查看 ${song.title}`"
            :title="`在 Apple Music 查看 ${song.title}`"
          >
            <ExternalLink :size="16" aria-hidden="true" />
          </a>
          <button
            v-else
            type="button"
            class="song-play"
            :disabled="!hasPlayableMusicAudio(song)"
            :aria-label="`播放 ${song.title}`"
            @click="trackSearchClick('song', String(song.id)); player.playSong(asSong(song))"
          >
            <Play :size="16" aria-hidden="true" />
          </button>
          <span class="song-copy">
            <RouterLink :to="`/music/song/${song.id}`" class="song-title" @click="trackSearchClick('song', String(song.id))">{{ song.title }}</RouterLink>
            <span class="song-links">
              <template v-if="song.artists?.length">
                <template v-for="(artist, index) in song.artists" :key="artist.id">
                  <span v-if="index" aria-hidden="true"> / </span>
                  <button type="button" :data-testid="`song-result-artist-${artist.id}`" @click="trackSearchClick('artist', String(artist.id)); openArtist(String(artist.id))">{{ artist.name }}</button>
                </template>
              </template>
              <span v-else>未知艺术家</span>
              <template v-if="song.album?.id">
                <span aria-hidden="true"> · </span>
                <button type="button" :data-testid="`song-result-album-${song.album.id}`" @click="trackSearchClick('album', String(song.album.id)); openAlbum(String(song.album.id))">{{ song.album.title }}</button>
              </template>
            </span>
          </span>
          <button
            type="button"
            class="song-action-btn"
            :disabled="!hasPlayableMusicAudio(song)"
            :title="`加入队列：${song.title}`"
            :aria-label="`加入队列：${song.title}`"
            @click="trackSearchClick('song', String(song.id)); player.addToQueue(asSong(song))"
          >
            <CirclePlus :size="16" />
          </button>
          <button
            type="button"
            class="song-action-btn"
            :disabled="!hasPlayableMusicAudio(song)"
            :title="`下一首播放：${song.title}`"
            :aria-label="`下一首播放：${song.title}`"
            @click="trackSearchClick('song', String(song.id)); player.addToQueue(asSong(song), true)"
          >
            <ListPlus :size="16" />
          </button>
          <button
            type="button"
            class="song-action-btn"
            :data-testid="`song-result-comment-${song.id}`"
            :title="`评论 ${song.title}`"
            :aria-label="`评论 ${song.title}`"
            @click="activeCommentSong = { id: String(song.id), title: song.title }"
          >
            <MessageSquare :size="16" aria-hidden="true" />
          </button>
          <RouterLink
            :to="`/music/song/${song.id}`"
            class="song-action-btn"
            :aria-label="`查看 ${song.title}`"
            :title="`查看 ${song.title}`"
            @click="trackSearchClick('song', String(song.id))"
          >
            <Info :size="16" />
          </RouterLink>
        </div>
      </section>

      <section v-if="albums.length">
        <h2>专辑</h2>
        <div v-for="album in albums" :key="album.id" class="entity-row">
          <button type="button" class="entity" @click="trackSearchClick('album', String(album.id)); openAlbum(album.id)">
            <strong>{{ album.title }}</strong>
            <small>{{ album.artists?.map((item) => item.name).join(" / ") }}</small>
          </button>
          <button type="button" class="entity-action" :data-testid="`search-album-play-${album.id}`" :disabled="!playableAlbumSongs(album).length" :aria-label="`播放专辑 ${album.title}`" :title="`播放专辑 ${album.title}`" @click="playAlbumResult(album)">
            <Play :size="16" />
          </button>
        </div>
      </section>

      <section v-if="artists.length">
        <h2>艺术家</h2>
        <div v-for="artist in artists" :key="artist.id" class="entity-row">
          <button type="button" class="entity" @click="trackSearchClick('artist', String(artist.id)); openArtist(artist.id)">
            <strong>{{ artist.name }}</strong>
            <small>{{ artist.legal_name || artist.bio }}</small>
          </button>
          <button type="button" class="entity-action" :data-testid="`search-artist-play-${artist.id}`" :aria-label="`播放 ${artist.name}`" :title="`播放 ${artist.name}`" @click="playArtistResult(artist)">
            <Play :size="16" />
          </button>
        </div>
      </section>

      <section v-if="playlists.length">
        <h2>歌单</h2>
        <div v-for="playlist in playlists" :key="playlist.id" class="entity-row">
          <button type="button" class="entity" @click="trackSearchClick('playlist', String(playlist.id)); openPlaylist(playlist.id)">
            <strong>{{ playlist.name }}</strong>
            <small>{{ playlist.song_count }} 首</small>
          </button>
          <button type="button" class="entity-action" :data-testid="`search-playlist-play-${playlist.id}`" :aria-label="`播放歌单 ${playlist.name}`" :title="`播放歌单 ${playlist.name}`" @click="playPlaylistResult(playlist)">
            <Play :size="16" />
          </button>
        </div>
      </section>

      <PaginationBar
        v-if="searchMeta.total > 0"
        :meta="searchMeta"
        :loading="loading"
        @change="runSearch"
      />
    </div>
    <CommentSideSheet
      v-if="activeCommentSong"
      :show="true"
      :title="`歌曲评论-${activeCommentSong.title}`"
      :target="{ kind: 'music_song', resourceId: activeCommentSong.id }"
      partial-width="var(--a-comment-sheet-width)"
      noun="评论"
      @close="activeCommentSong = null"
    />
  </section>
</template>

<style scoped>
.songs-view {
  display: grid;
  gap: 1.25rem;
  width: 100%;
  padding: 1.5rem 0 calc(3rem + var(--a-content-bottom-offset, 0px));
}

.search-bar-wrap {
  margin-bottom: 0.5rem;
}

.songs-view__browse {
  display: grid;
  gap: 1rem;
}

.songs-view__albums {
  display: grid;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.songs-view__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.songs-view__more-link {
  color: var(--a-color-primary, #2563eb);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
}

.songs-view__more-link:hover {
  text-decoration: underline;
}

.songs-view__album-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.875rem;
}

.songs-view__album-card {
  display: grid;
  gap: 0.45rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.songs-view__album-card:focus-visible {
  outline: 2px solid var(--a-color-primary, #2563eb);
  outline-offset: 2px;
  border-radius: var(--a-radius-control, 4px);
}

.songs-view__album-cover {
  display: grid;
  place-items: center;
  aspect-ratio: 1 / 1;
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card, 4px);
  background: var(--a-color-surface-muted);
  color: var(--a-color-muted);
  transition: border-color 0.15s ease;
}

.songs-view__album-card:hover .songs-view__album-cover {
  border-color: var(--a-color-border);
}

.songs-view__album-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.songs-view__album-title {
  overflow: hidden;
  color: var(--a-color-fg);
  font-size: 0.875rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.songs-view__album-artist {
  overflow: hidden;
  color: var(--a-color-muted);
  font-size: 0.78rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.songs-view__browse h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.songs-view__browse-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--a-color-border-soft);
}

.songs-view__browse-item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1rem;
  padding: 0.65rem 0.5rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  transition: background-color 0.15s ease;
}

.songs-view__browse-item:hover {
  background: var(--a-color-surface, #f8fafc);
}

.songs-view__browse-item.is-playing {
  background: var(--a-color-surface, #f8fafc);
}

.songs-view__browse-item.is-playing::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 2.5px;
  background: var(--a-color-success, #0b8177);
}

.songs-view__browse-main {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  flex: 1;
}

.songs-view__browse-cover {
  display: grid;
  flex: 0 0 2.25rem;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-surface-muted);
  color: var(--a-color-muted);
}

.songs-view__browse-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.songs-view__browse-copy {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
}

.songs-view__browse-sub {
  overflow: hidden;
  color: var(--a-color-muted);
  font-size: 0.8rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.songs-view__browse-item span {
  color: var(--a-color-muted);
  font-size: 0.8125rem;
}

.songs-view__browse-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
}

.songs-view__browse-comment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 0;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.songs-view__browse-comment:hover,
.songs-view__browse-comment:focus-visible {
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
}

.songs-view__browse-comment:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.songs-view__pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  font-size: 0.875rem;
  color: var(--a-color-text-secondary);
}

.songs-view__pagination a {
  color: var(--a-color-text);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.songs-view__page-jump { font-size: 0.875rem; }
.songs-view__page-jump summary { cursor: pointer; text-align: center; }
.songs-view__page-jump nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.4rem; margin-top: 0.5rem; }
.songs-view__page-jump nav > * { min-width: 2rem; padding: 0.4rem; text-align: center; color: var(--a-color-text); }
.songs-view__page-jump nav [aria-current="page"] { font-weight: 600; text-decoration: underline; }

.songs-view__results {
  display: grid;
  gap: 1.5rem;
}

.songs-view section {
  display: grid;
  gap: 0.6rem;
}

.songs-view h2 {
  margin: 0.5rem 0 0.25rem;
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.song-result {
  display: grid;
  grid-template-columns: 2.75rem minmax(0, 1fr) repeat(4, 2.5rem);
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  overflow: hidden;
  transition: color 0.2s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.song-result:hover,
.song-result:focus-within {
  border-color: var(--a-color-border);
  background: var(--a-color-surface-muted);
  border-left: 3px solid var(--a-color-text);
  box-shadow: none;
}

.song-result button,
.song-result a,
.entity {
  min-height: 3.25rem;
  padding: 0.65rem;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.song-action-btn,
.song-result > .song-play {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--a-color-muted);
  transition: color 0.15s ease, background 0.15s ease;
}

.song-action-btn:hover,
.song-result > .song-play:hover:not(:disabled) {
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
}

.song-result > .song-play:disabled {
  cursor: default;
  opacity: 0.45;
}

.song-copy,
.entity {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
}

.song-copy {
  align-content: center;
  padding: 0.65rem 0.85rem;
}

.song-title {
  justify-self: start;
  color: var(--a-color-fg);
  font-weight: 500;
  font-size: 0.92rem;
  text-decoration: none;
}

.song-links {
  overflow: hidden;
  color: var(--a-color-muted);
  font-size: 0.8rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.song-links button {
  display: inline;
  min-height: 0;
  padding: 0;
  color: inherit;
  font: inherit;
  text-align: inherit;
}

.song-title:hover,
.song-links button:hover {
  text-decoration: underline;
}

.state {
  color: var(--a-color-muted);
  text-align: center;
  padding: 2rem 0;
}

.error {
  color: var(--a-color-danger);
}

.entity-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 2.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  overflow: hidden;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.entity-row:hover,
.entity-row:focus-within {
  border-color: var(--a-color-border);
  background: var(--a-color-surface-muted);
  border-left: 3px solid var(--a-color-text);
  box-shadow: none;
}

.entity {
  padding: 0.85rem 1rem;
}

.entity-action {
  display: grid;
  place-items: center;
  min-height: 3.25rem;
  border: 0;
  border-left: 1px solid var(--a-color-border-soft);
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
}

.entity-action:hover:not(:disabled) {
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
}

.entity-action:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.load-more {
  justify-self: center;
  margin-top: 1rem;
}
@media (max-width: 720px) {
  .songs-view {
    padding-inline: 1rem;
  }
  .songs-view__album-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
