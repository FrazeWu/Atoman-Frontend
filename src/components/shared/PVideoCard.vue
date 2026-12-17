<script setup lang="ts">
import { Clock3, Play } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { useVideoBookmarks } from '@/composables/useVideoBookmarks'
import PMediaCard from '@/components/ui/PMediaCard.vue'
import { useAuthStore } from '@/stores/auth'
import type { Video } from '@/types'
import { resolveMediaImageSrcSet, resolveMediaImageURL } from '@/utils/mediaUrl'
import { videoAvatarSource, videoThumbnailSource } from '@/utils/videoPresentation'

const props = withDefaults(defineProps<{
  video: Video
  to?: string
  priority?: boolean
}>(), {
  priority: false,
})

const router = useRouter()
const authStore = useAuthStore()
const bookmarks = useVideoBookmarks()
const watchLaterError = ref('')
const thumbnailFailed = ref(false)
const thumbnailLoaded = ref(false)
const avatarFailed = ref(false)
const avatarUrl = computed(() => {
  const url = videoAvatarSource(props.video)
  return url ? resolveMediaImageURL(url, { width: 64 }) : ''
})
const thumbnailSource = computed(() => videoThumbnailSource(props.video))
const thumbnailUrl = computed(() => {
  if (thumbnailFailed.value) return ''
  const url = thumbnailSource.value
  return url ? resolveMediaImageURL(url, { width: 384 }) : ''
})
const thumbnailSrcSet = computed(() => {
  const url = thumbnailSource.value
  return url ? resolveMediaImageSrcSet(url, [384, 640]) : ''
})
const thumbnailMobileSrcSet = computed(() => {
  const url = thumbnailSource.value
  return url ? resolveMediaImageSrcSet(url, [384]) : ''
})

watch(thumbnailSource, () => { thumbnailFailed.value = false; thumbnailLoaded.value = false })
watch(avatarUrl, () => { avatarFailed.value = false })

async function toggleWatchLater() {
  if (!authStore.isAuthenticated) {
    await router.push('/login')
    return
  }
  watchLaterError.value = ''
  try {
    await bookmarks.toggle(String(props.video.id))
  } catch {
    watchLaterError.value = '稍后看失败，请重试'
  }
}

function fmtDuration(sec: number): string {
  if (!sec) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  return `${m}:${s.toString().padStart(2, '0')}`
}

function fmtViews(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`
  return String(n)
}

function fmtDate(s: string): string {
  const d = new Date(s)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

const avatarLetter = () =>
  (props.video.channel?.name ?? props.video.user?.username ?? '?')[0].toUpperCase()
</script>

<template>
  <PMediaCard variant="landscape" class="vc-card">
    <div class="vc-thumb">
      <RouterLink :to="to || `/videos/watch/${video.id}`" class="vc-thumb-link">
        <span v-if="thumbnailUrl && !thumbnailLoaded" class="vc-thumb-skeleton" aria-hidden="true" />
        <picture v-if="thumbnailUrl">
          <source media="(max-width: 768px)" :srcset="thumbnailMobileSrcSet || thumbnailUrl" sizes="calc(100vw - 2rem)" />
          <img
            :src="thumbnailUrl"
            :srcset="thumbnailSrcSet || undefined"
            sizes="(max-width: 768px) calc(100vw - 2rem), 384px"
            :alt="video.title"
            class="vc-img"
            width="640"
            height="360"
            :loading="priority ? 'eager' : 'lazy'"
            :fetchpriority="priority ? 'high' : 'auto'"
            decoding="async"
            @load="thumbnailLoaded = true"
            @error="thumbnailFailed = true"
          />
        </picture>
        <div v-else class="vc-thumb-placeholder"><Play :size="28" aria-hidden="true" /></div>

        <!-- 悬浮微渐变与居中播放徽标 -->
        <div class="vc-play-overlay">
          <span class="vc-play-badge">
            <Play :size="18" fill="currentColor" aria-hidden="true" />
          </span>
        </div>

        <span class="vc-play-count"><Play :size="11" aria-hidden="true" />{{ fmtViews(video.view_count) }}</span>
        <span v-if="video.duration_sec" class="vc-duration">{{ fmtDuration(video.duration_sec) }}</span>
      </RouterLink>
      <button
        type="button"
        class="vc-watch-later"
        :class="{ 'is-active': bookmarks.isBookmarked(String(video.id)), 'is-error': watchLaterError }"
        :disabled="bookmarks.isPending(String(video.id))"
        :aria-label="watchLaterError || `${bookmarks.isBookmarked(String(video.id)) ? '取消稍后看' : '稍后看'} ${video.title}`"
        :title="watchLaterError || (bookmarks.isBookmarked(String(video.id)) ? '取消稍后看' : '稍后看')"
        @click="toggleWatchLater"
      >
        <Clock3 :size="18" aria-hidden="true" />
      </button>
      <span v-if="watchLaterError" class="vc-watch-later-error" role="status">{{ watchLaterError }}</span>
    </div>

    <RouterLink :to="to || `/videos/watch/${video.id}`" class="vc-info">
      <div class="vc-avatar" aria-hidden="true">
        <img
          v-if="avatarUrl && !avatarFailed"
          :src="avatarUrl"
          :alt="video.channel?.name || video.user?.username || ''"
          width="64"
          height="64"
          loading="lazy"
          decoding="async"
          @error="avatarFailed = true"
        />
        <span v-else>{{ avatarLetter() }}</span>
      </div>
      <div class="vc-text">
        <h3 class="vc-title a-clamp-2">{{ video.title }}</h3>
        <div class="vc-meta">
          <span v-if="video.channel" class="vc-channel">{{ video.channel.name }}</span>
          <div class="vc-stats">
            <span>{{ fmtDate(video.created_at) }}</span>
          </div>
        </div>
      </div>
      <span class="vc-info__arrow" aria-hidden="true">→</span>
    </RouterLink>
  </PMediaCard>
</template>

<style scoped>
/* Thumbnail */
.vc-thumb {
  position: relative;
  aspect-ratio: 16/9;
  background: var(--a-color-surface-muted);
  border-radius: var(--a-radius-card);
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft);
  box-shadow: none;
  transition: border-color 0.2s ease;
}

.vc-card:hover .vc-thumb {
  border-color: color-mix(in srgb, var(--a-color-primary) 35%, var(--a-color-border-soft));
}

.vc-thumb-link { display: block; width: 100%; height: 100%; color: inherit; position: relative; }
.vc-card:hover .vc-img { transform: scale(1.04); }
.vc-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
  display: block;
}
.vc-thumb-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--a-color-muted);
}

.vc-thumb-skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    var(--a-color-surface-muted, #f1f5f9) 0%,
    var(--a-color-border-soft, #e2e8f0) 50%,
    var(--a-color-surface-muted, #f1f5f9) 100%
  );
  background-size: 200% 100%;
  animation: vc-shimmer 1.4s ease-in-out infinite;
  pointer-events: none;
}

@keyframes vc-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.vc-play-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.18);
  opacity: 0;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.vc-play-badge {
  display: inline-grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: rgba(15, 23, 42, 0.85);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.25);
  transform: scale(0.9);
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.vc-card:hover .vc-play-overlay {
  opacity: 1;
}

.vc-card:hover .vc-play-badge {
  transform: scale(1);
}

.vc-watch-later {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  opacity: 0;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  cursor: pointer;
  transition: opacity 0.2s ease, background-color 0.15s ease;
}

.vc-watch-later.is-active {
  opacity: 1;
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.vc-watch-later.is-error {
  opacity: 1;
  border-color: var(--a-color-danger);
  color: var(--a-color-danger);
}

.vc-watch-later-error {
  position: absolute;
  top: 8px;
  right: 48px;
  z-index: 2;
  max-width: calc(100% - 56px);
  padding: 0.35rem 0.5rem;
  background: var(--a-color-bg);
  color: var(--a-color-danger);
  font-size: 0.7rem;
  line-height: 1.2;
  white-space: nowrap;
}

.vc-card:hover .vc-watch-later,
.vc-card:focus-within .vc-watch-later {
  opacity: 1;
}

.vc-play-count {
  position: absolute;
  bottom: 8px;
  left: 8px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 48%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: rgba(15, 23, 42, 0.82);
  color: #fff;
  font-size: 11px;
  font-weight: 500;
  padding: 2px 7px;
  border-radius: var(--a-radius-control);
}

.vc-duration {
  position: absolute;
  bottom: 8px;
  right: 8px;
  background: rgba(15, 23, 42, 0.82);
  color: #fff;
  font-size: 11px;
  font-weight: 500;
  padding: 2px 7px;
  border-radius: var(--a-radius-control);
  z-index: 1;
}

/* Info */
.vc-info {
  display: flex;
  gap: 12px;
  padding: 12px 0 0;
  color: inherit;
  text-decoration: none;
}
.vc-info__arrow {
  flex: 0 0 auto;
  align-self: center;
  color: var(--a-color-muted);
  font-size: 1rem;
  line-height: 1;
  transition: color 0.18s ease, transform 0.18s ease;
}
.vc-info:hover .vc-info__arrow,
.vc-info:focus-visible .vc-info__arrow {
  color: var(--a-color-primary-hover);
  transform: translateX(2px);
}
.vc-avatar {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--a-color-fg);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--a-color-bg);
}
.vc-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.vc-text { min-width: 0; flex: 1; }
.vc-title {
  font-size: 1rem;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1.35;
  color: var(--a-color-fg);
  margin: 0 0 0.35rem 0;
  transition: color 0.2s;
}

.vc-card:hover .vc-title,
.vc-card:focus-within .vc-title {
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
}

.vc-meta {
  font-family: var(--a-font-sans);
  font-size: 0.725rem;
  color: var(--a-color-muted-soft);
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.vc-channel {
  color: var(--a-color-muted);
  font-weight: 500;
  letter-spacing: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.vc-stats {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.vc-dot { opacity: 0.5; }

@media (hover: none) {
  .vc-watch-later { opacity: 1; }
}
</style>
