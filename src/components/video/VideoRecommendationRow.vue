<script setup lang="ts">
import { ref } from 'vue'
import type { Video } from '@/types'
import { resolveMediaImageURL } from '@/utils/mediaUrl'
import { videoThumbnailSource } from '@/utils/videoPresentation'

const props = defineProps<{
  videos: Video[]
}>()
const failedThumbnailIds = ref(new Set<string>())
const loadedThumbnailIds = ref(new Set<string>())

function fmtDuration(seconds: number) {
  if (!seconds) return ''
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60
  if (hours > 0) return `${hours}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
}

function sourceLabel(video: Video) {
  const channelName = video.channel?.name?.trim()
  const accountName = video.user?.username?.trim()
  return [channelName, accountName].filter(Boolean).join(' · ')
}

function thumbnailUrl(video: Video) {
  if (failedThumbnailIds.value.has(video.id)) return ''
  const source = videoThumbnailSource(video)
  return source ? resolveMediaImageURL(source, { width: 640 }) : ''
}

function videoLinkLabel(video: Video) {
  const duration = video.duration_sec ? `，时长 ${fmtDuration(video.duration_sec)}` : ''
  return `${video.title}${duration}`
}

function markThumbnailFailed(videoID: string) {
  failedThumbnailIds.value = new Set(failedThumbnailIds.value).add(videoID)
}

function markThumbnailLoaded(videoID: string) {
  loadedThumbnailIds.value = new Set(loadedThumbnailIds.value).add(videoID)
}
</script>

<template>
  <section v-if="videos.length" class="vrr" data-test="video-recommendations" aria-label="推荐视频">
    <header class="vrr__header">
      <h2>推荐视频</h2>
    </header>
    <div class="vrr__grid">
      <RouterLink v-for="item in videos" :key="item.id" class="vrr__card" :to="`/videos/watch/${item.id}`" :aria-label="videoLinkLabel(item)">
        <div class="vrr__thumbnail">
          <span v-if="thumbnailUrl(item) && !loadedThumbnailIds.has(item.id)" class="vrr__skeleton" aria-hidden="true" />
          <img v-if="thumbnailUrl(item)" :src="thumbnailUrl(item)" :alt="item.title" width="640" height="360" loading="lazy" decoding="async" @load="markThumbnailLoaded(item.id)" @error="markThumbnailFailed(item.id)">
          <span v-else class="vrr__placeholder" aria-hidden="true" />
          <time v-if="item.duration_sec" class="vrr__duration">{{ fmtDuration(item.duration_sec) }}</time>
        </div>
        <div class="vrr__title-row">
          <h3 class="vrr__title">{{ item.title }}</h3>
          <span class="vrr__arrow" aria-hidden="true">→</span>
        </div>
        <p v-if="sourceLabel(item)" class="vrr__source">{{ sourceLabel(item) }}</p>
      </RouterLink>
    </div>
  </section>
</template>

<style scoped>
.vrr {
  min-width: 0;
}

.vrr__header {
  margin-bottom: 0.65rem;
}

.vrr__header h2 {
  margin: 0;
  color: var(--a-color-fg);
  font-size: 0.95rem;
  font-weight: 500;
}

.vrr__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
}

.vrr__card {
  display: grid;
  min-width: 0;
  gap: 0.35rem;
  color: inherit;
  text-decoration: none;
}

.vrr__thumbnail {
  position: relative;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 4px;
  background: var(--a-color-surface-muted);
}

.vrr__thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 150ms ease;
}

.vrr__card:hover .vrr__thumbnail img,
.vrr__card:focus-visible .vrr__thumbnail img {
  transform: scale(1.03);
}

.vrr__card:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 3px;
}

.vrr__placeholder {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--a-color-surface-muted);
}

.vrr__skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, var(--a-color-surface-muted, #f1f5f9) 0%, var(--a-color-border-soft, #e2e8f0) 50%, var(--a-color-surface-muted, #f1f5f9) 100%);
  background-size: 200% 100%;
  animation: vrr-shimmer 1.4s ease-in-out infinite;
  pointer-events: none;
}

@keyframes vrr-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.vrr__duration {
  position: absolute;
  right: 0.3rem;
  bottom: 0.3rem;
  padding: 0.1rem 0.25rem;
  color: #fff;
  background: rgba(0, 0, 0, 0.78);
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
}

.vrr__title {
  flex: 1;
  min-width: 0;
  display: -webkit-box;
  overflow: hidden;
  margin: 0;
  color: var(--a-color-fg);
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.35;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.vrr__title-row {
  display: flex;
  align-items: flex-start;
  gap: 0.35rem;
  min-width: 0;
}

.vrr__arrow {
  flex: 0 0 auto;
  color: var(--a-color-muted);
  font-size: 0.95rem;
  line-height: 1.35;
  transition: color 0.18s ease, transform 0.18s ease;
}

.vrr__card:hover .vrr__arrow,
.vrr__card:focus-visible .vrr__arrow {
  color: var(--a-color-primary);
  transform: translateX(2px);
}

.vrr__source {
  overflow: hidden;
  margin: 0;
  color: var(--a-color-muted);
  font-size: 0.7rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 1100px) {
  .vrr__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .vrr__grid {
    grid-template-columns: 1fr;
  }
}
</style>
