import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type Hls from 'hls.js'
import type { VideoHLSVariant } from '@/types'

export interface VideoQualityOption {
  index: number // -1 = auto, >=0 = level index in hls.js or variant index in native HLS
  label: string
  height: number
}

export interface UseHlsPlaybackOptions {
  videoElement: Ref<HTMLVideoElement | null>
  hlsUrl: Ref<string>
  fallbackUrl: Ref<string>
  offlineBlobUrl: Ref<string>
  variants?: Ref<VideoHLSVariant[] | undefined>
}

export function useHlsPlayback(options: UseHlsPlaybackOptions) {
  const qualityLevels = ref<VideoQualityOption[]>([])
  const selectedQuality = ref<number>(-1)
  const activeHeight = ref<number | null>(null)
  const isHlsActive = ref(false)

  let hlsInstance: Hls | null = null
  let attachSeq = 0

  const activeQualityLabel = computed(() => {
    if (selectedQuality.value >= 0) {
      const picked = qualityLevels.value.find((q) => q.index === selectedQuality.value)
      if (picked) return picked.label
    }
    if (activeHeight.value) return `${activeHeight.value}p`
    return '自动'
  })

  function destroyHls() {
    if (hlsInstance) {
      hlsInstance.destroy()
      hlsInstance = null
    }
    isHlsActive.value = false
    qualityLevels.value = []
    selectedQuality.value = -1
    activeHeight.value = null
  }

  function applyDirectSrc(el: HTMLVideoElement, src: string, restoreTime?: number, shouldPlay?: boolean) {
    if (el.getAttribute('src') !== src) {
      el.setAttribute('src', src)
      el.load()
    }
    if (restoreTime && restoreTime > 0) {
      const onLoaded = () => {
        el.currentTime = restoreTime
        if (shouldPlay) void el.play().catch(() => {})
      }
      el.addEventListener('loadedmetadata', onLoaded, { once: true })
    }
  }

  async function attach() {
    const seq = ++attachSeq
    const el = options.videoElement.value
    destroyHls()
    if (!el) return

    const offline = options.offlineBlobUrl.value
    if (offline.startsWith('blob:')) {
      applyDirectSrc(el, offline)
      return
    }

    const masterUrl = options.hlsUrl.value
    const mp4Url = options.fallbackUrl.value
    if (!masterUrl) {
      if (mp4Url) applyDirectSrc(el, mp4Url)
      return
    }

    // Prefer MSE + hls.js so desktop/Android browsers get deterministic ABR + manual quality levels.
    try {
      const { default: HlsLib } = await import('hls.js')
      if (seq !== attachSeq || options.videoElement.value !== el) return

      if (HlsLib.isSupported()) {
        const hls = new HlsLib({
          enableWorker: true,
          lowLatencyMode: false,
        })
        hlsInstance = hls
        isHlsActive.value = true

        let recoveredMedia = false
        let recoveredNetwork = false

        hls.on(HlsLib.Events.MANIFEST_PARSED, (_event, data) => {
          if (seq !== attachSeq) return
          const mapped: VideoQualityOption[] = data.levels
            .map((level, index) => ({
              index,
              label: level.height > 0 ? `${level.height}p` : `档位 ${index + 1}`,
              height: level.height || 0,
            }))
            .sort((a, b) => b.height - a.height)
          qualityLevels.value = mapped.length > 0
            ? [{ index: -1, label: '自动', height: 0 }, ...mapped]
            : []
        })

        hls.on(HlsLib.Events.LEVEL_SWITCHED, (_event, data) => {
          if (seq !== attachSeq) return
          const level = hls.levels[data.level]
          activeHeight.value = level?.height || null
        })

        hls.on(HlsLib.Events.ERROR, (_event, data) => {
          if (seq !== attachSeq || !data.fatal) return
          if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR && !recoveredNetwork) {
            recoveredNetwork = true
            hls.startLoad()
            return
          }
          if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR && !recoveredMedia) {
            recoveredMedia = true
            hls.recoverMediaError()
            return
          }
          const resumeAt = el.currentTime || 0
          const wasPlaying = !el.paused
          destroyHls()
          if (mp4Url) {
            applyDirectSrc(el, mp4Url, resumeAt, wasPlaying)
          }
        })

        hls.loadSource(masterUrl)
        hls.attachMedia(el)
        return
      }
    } catch {
      if (seq !== attachSeq) return
    }

    // Native HLS fallback (Safari / iOS).
    if (el.canPlayType('application/vnd.apple.mpegurl')) {
      isHlsActive.value = true
      const rawVariants = options.variants?.value ?? []
      if (rawVariants.length > 0) {
        const sorted = [...rawVariants].sort((a, b) => b.height - a.height)
        qualityLevels.value = [
          { index: -1, label: '自动', height: 0 },
          ...sorted.map((v, i) => ({ index: i, label: v.label, height: v.height })),
        ]
      }
      applyDirectSrc(el, masterUrl)
      return
    }

    if (mp4Url) {
      applyDirectSrc(el, mp4Url)
    }
  }

  function selectQuality(index: number) {
    selectedQuality.value = index
    if (hlsInstance) {
      hlsInstance.currentLevel = index
      return
    }
    const el = options.videoElement.value
    if (!el || !isHlsActive.value) return
    const resumeAt = el.currentTime || 0
    const wasPlaying = !el.paused
    if (index === -1) {
      applyDirectSrc(el, options.hlsUrl.value, resumeAt, wasPlaying)
      activeHeight.value = null
      return
    }
    const sorted = [...(options.variants?.value ?? [])].sort((a, b) => b.height - a.height)
    const variant = sorted[index]
    if (variant?.url) {
      applyDirectSrc(el, variant.url, resumeAt, wasPlaying)
      activeHeight.value = variant.height
    }
  }

  watch(
    [options.videoElement, options.hlsUrl, options.fallbackUrl, options.offlineBlobUrl],
    () => { void attach() },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    attachSeq++
    destroyHls()
  })

  return {
    qualityLevels,
    selectedQuality,
    activeQualityLabel,
    isHlsActive,
    selectQuality,
    reload: () => { void attach() },
  }
}
