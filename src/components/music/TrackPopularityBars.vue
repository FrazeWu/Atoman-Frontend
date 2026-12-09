<template>
  <span
    class="track-popularity-bars"
    :class="[`track-popularity-bars--${size}`, { 'is-unplayed': heatLevel === 0 }]"
    role="img"
    :aria-label="label"
    :title="label"
    :data-heat-level="heatLevel"
  >
    <span
      v-for="bar in barItems"
      :key="bar.index"
      class="track-popularity-bars__bar"
      :class="{ 'is-active': bar.index <= heatLevel }"
      :style="{ height: `${bar.heightPx}px` }"
      aria-hidden="true"
    />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  computeTrackHeatLevel,
  formatTrackPlayCountLabel,
} from '@/utils/musicPopularity'

const props = withDefaults(
  defineProps<{
    playCount?: number | null
    maxPlayCount?: number
    bars?: number
    size?: 'sm' | 'md'
  }>(),
  {
    playCount: 0,
    maxPlayCount: 0,
    bars: 5,
    size: 'md',
  },
)

const heatLevel = computed(() =>
  computeTrackHeatLevel(props.playCount, props.maxPlayCount, props.bars),
)

const label = computed(() => formatTrackPlayCountLabel(props.playCount))

const barItems = computed(() => {
  const count = Math.max(1, Math.floor(props.bars))
  const minHeight = 4
  const maxHeight = props.size === 'sm' ? 10 : 12
  return Array.from({ length: count }, (_, idx) => {
    const progress = count === 1 ? 1 : idx / (count - 1)
    return {
      index: idx + 1,
      heightPx: Math.round(minHeight + (maxHeight - minHeight) * progress),
    }
  })
})
</script>

<style scoped>
.track-popularity-bars {
  display: inline-flex;
  align-items: flex-end;
  justify-content: flex-start;
  flex-shrink: 0;
  gap: 2px;
  height: 14px;
  vertical-align: middle;
}

.track-popularity-bars--sm {
  gap: 1.5px;
  height: 12px;
}

.track-popularity-bars__bar {
  display: block;
  width: 2px;
  border-radius: 1px;
  background: var(--a-color-text);
  opacity: 0.16;
  transition: opacity 0.15s ease;
}

.track-popularity-bars__bar.is-active {
  opacity: 0.72;
}
</style>
