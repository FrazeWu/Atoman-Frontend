<script setup lang="ts">
import { computed } from 'vue'
import { useMusicDrawers } from '@/composables/useMusicDrawers'
import { useMusicCreationFlow } from './musicCreationFlowContext'
import { albumArtistRoleLabels } from '@/utils/musicAlbumCredits'
import { musicTrackLyricsLabel } from '@/utils/musicTrackLyrics'
import PLink from '@/components/ui/PLink.vue'

const { state } = useMusicDrawers()
const creationFlowFallback = computed(() => state.value.creationFlow)
const creationFlow = useMusicCreationFlow(creationFlowFallback)
const albumDetails = computed(() => creationFlow.value?.draft.albumDetails ?? null)
const albumImport = computed(() => creationFlow.value?.draft.albumImport ?? null)
const metadataSourceLabel = computed(() => albumImport.value?.metadataSource === 'discogs' ? 'Discogs' : 'MusicBrainz')
const metadataConfirmed = computed(() => ['matched', 'manual'].includes(albumImport.value?.metadataMatchStatus ?? ''))
const uploadsPending = computed(() => (albumImport.value?.files ?? []).some((file) => file.uploadStatus !== 'uploaded'))
const tracks = computed(() => creationFlow.value?.draft.tracks ?? [])
const contributors = computed(() => creationFlow.value?.draft.albumDetails.contributors ?? [])
const coverUrl = computed(() => (
  albumDetails.value?.coverUrl
  || albumImport.value?.coverUrl
  || albumImport.value?.derivedCover
  || ''
))
const failedFiles = computed(() => (albumImport.value?.files ?? []).filter((file) => (
  file.uploadStatus === 'failed' || file.processingStatus === 'failed'
)))
const ignoredFiles = computed(() => (albumImport.value?.files ?? []).filter((file) => (
  file.processingStatus === 'ignored'
)))
const uploadProgress = computed(() => {
  const total = albumImport.value?.totalBytesTotal ?? 0
  const loaded = albumImport.value?.totalBytesLoaded ?? 0
  return total > 0 ? Math.round((loaded / total) * 100) : 0
})
function formatUploadSpeed(bytesPerSecond: number) {
  if (bytesPerSecond >= 1024 * 1024) {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')}M`
  }
  if (bytesPerSecond >= 1024) return `${Math.round(bytesPerSecond / 1024)}K`
  return `${Math.round(bytesPerSecond)}B`
}
const stageLabels = {
  upload: '上传中',
  queued: '等待处理',
  extracting: '解压中',
  analyzing: '分析中',
  transcoding: '转码中',
  committing: '正在保存',
  ready: '已就绪',
  completed: '已完成',
  failed: '处理失败',
  canceled: '已取消',
} as const
const stageLabel = computed(() => stageLabels[albumImport.value?.stage ?? 'upload'])

function contributorRolesLabel(contributor: (typeof contributors.value)[number]) {
	return contributor.roles.map((role) => (
		role.role === 'custom' ? role.label : albumArtistRoleLabels[role.role]
	)).filter(Boolean).join('、')
}

function trackMatchLabel(track: (typeof tracks.value)[number]) {
	if (track.matchStatus === 'manual') return '已修改'
	if (track.matchStatus === 'matched') return '已匹配'
	if (track.matchStatus === 'ambiguous') return '待确认'
	return '未匹配'
}

function trackMatchSource(track: (typeof tracks.value)[number]) {
	if (!track.matchProvider) return ''
	return track.matchProvider === 'discogs' ? 'Discogs' : 'MusicBrainz'
}
</script>

<template>
  <section v-if="albumImport" class="album-preview-step" data-testid="album-import-preview-step">
    <section class="album-preview-step__status" data-testid="album-import-preview-status">
      <strong>{{ stageLabel }}</strong>
      <span
        v-if="albumImport.totalBytesTotal > 0 && albumImport.uploadSpeed > 0"
        data-testid="album-import-preview-speed"
      >
        {{ formatUploadSpeed(albumImport.uploadSpeed) }}
      </span>
      <span
        v-if="albumImport.totalBytesTotal > 0"
        data-testid="album-import-preview-progress"
      >
        上传进度 {{ uploadProgress }}%
      </span>
    </section>
    <p v-if="!['ready', 'committed'].includes(albumImport.status)" class="album-preview-step__hint">
      提交后会继续处理，可在导入中心查看进度。{{ uploadsPending ? '文件尚未上传完成，请保持页面打开；关闭或刷新浏览器会中断上传。' : '文件已上传，音频处理将自动继续完成。' }}
    </p>
    <p v-if="albumImport.metadataSourceUrl" class="album-preview-step__source" data-testid="album-import-metadata-source">
      {{ metadataConfirmed ? '已匹配专辑元信息和曲序。' : '发现候选发行版，曲目尚未完整确认，请核对后提交。' }}
      <PLink :href="albumImport.metadataSourceUrl" external>
        查看 {{ metadataSourceLabel }} 来源
      </PLink>
    </p>
    <p v-if="albumImport.missingArtists?.length" class="album-preview-step__source" role="status">
      还需补充艺术家：{{ albumImport.missingArtists.join('、') }}
    </p>
    <label v-if="albumImport.metadataMatchStatus === 'ambiguous' && creationFlow" class="album-preview-step__source">
      <input v-model="creationFlow.metadataConfirmed" type="checkbox" />
      我已核对来源发行版本、曲名和曲序，确认采用当前资料。
    </label>
    <p v-if="albumImport.errorMessage" class="album-preview-step__error">{{ albumImport.errorMessage }}</p>
    <div v-if="coverUrl" class="album-preview-step__cover">
      <img :src="coverUrl" alt="专辑封面预览" />
    </div>

    <section class="album-preview-step__section">
		<h4>创作者</h4>
		<ul class="album-preview-step__contributors">
			<li v-for="contributor in contributors" :key="contributor.id">
				{{ contributor.name }} · {{ contributorRolesLabel(contributor) }}
			</li>
		</ul>
	</section>

	<section class="album-preview-step__section">
      <h4>曲目</h4>
      <ol v-if="tracks.length" class="album-preview-step__tracks">
        <li v-for="track in tracks" :key="track.id" class="album-preview-step__track">
          <span class="album-preview-step__track-number">{{ track.discNumber ?? 1 }}-{{ track.sequence }}</span>
          <span>{{ track.title }}</span>
          <div class="album-preview-step__track-statuses">
            <span v-if="track.matchStatus" class="album-preview-step__match" :class="`is-${track.matchStatus}`">
              {{ trackMatchLabel(track) }}<template v-if="trackMatchSource(track)"> · {{ trackMatchSource(track) }}</template>
            </span>
            <span class="album-preview-step__match">{{ musicTrackLyricsLabel(track, albumImport.status) }}</span>
          </div>
        </li>
      </ol>
      <p v-else>未识别到曲目</p>
    </section>

    <section v-if="failedFiles.length" class="album-preview-step__section">
      <h4>需要处理</h4>
      <ul class="album-preview-step__failures">
        <li v-for="file in failedFiles" :key="file.fileId">
          {{ file.fileName }}{{ file.errorMessage ? `：${file.errorMessage}` : '' }}
        </li>
      </ul>
		</section>

	<section v-if="ignoredFiles.length" class="album-preview-step__section">
	  <h4>已忽略文件</h4>
	  <ul class="album-preview-step__failures">
	    <li v-for="file in ignoredFiles" :key="file.fileId">
	      {{ file.fileName }}{{ file.errorMessage ? `：${file.errorMessage}` : '' }}
	    </li>
	  </ul>
	</section>
	  </section>
</template>

<style scoped>
.album-preview-step { display: grid; gap: 1.25rem; }
.album-preview-step__status { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; font-size: 0.88rem; }
.album-preview-step__cover img { display: block; width: min(100%, 16rem); aspect-ratio: 1; object-fit: cover; }
.album-preview-step__section { display: grid; gap: 0.5rem; }
.album-preview-step__section h4, .album-preview-step__section p { margin: 0; }
.album-preview-step__error { margin: 0; color: var(--a-color-danger); }
.album-preview-step__hint { margin: 0; padding: 0.5rem 0.75rem; background: var(--a-color-surface-muted); border-radius: 4px; color: var(--a-color-muted); font-size: 0.82rem; }
.album-preview-step__source { display: flex; align-items: center; flex-wrap: wrap; gap: 0.35rem; margin: 0; color: var(--a-color-muted); font-size: 0.82rem; }
.album-preview-step__source a { display: inline-flex; align-items: center; gap: 0.25rem; color: var(--a-color-text); font-weight: 500; text-decoration: underline; text-underline-offset: 0.18em; }
.album-preview-step__tracks { display: grid; gap: 0.35rem; margin: 0; padding: 0; list-style: none; }
.album-preview-step__failures, .album-preview-step__contributors { display: grid; gap: 0.35rem; margin: 0; padding-left: 1.25rem; }
.album-preview-step__track { display: grid; grid-template-columns: 2.5rem minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
.album-preview-step__track-number { color: var(--a-color-muted); font-variant-numeric: tabular-nums; }
.album-preview-step__track-statuses { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
.album-preview-step__match { color: var(--a-color-muted); font-size: 0.75rem; white-space: nowrap; }
.album-preview-step__match.is-matched { color: var(--a-color-warning); }
.album-preview-step__match.is-manual { color: var(--a-color-text); }
.album-preview-step__match.is-ambiguous { color: var(--a-color-warning); }
@media (max-width: 640px) {
  .album-preview-step__track { grid-template-columns: 2.5rem minmax(0, 1fr); }
  .album-preview-step__track-statuses { grid-column: 2; justify-content: flex-start; }
}
</style>
