<template>
  <div class="p-avatar" :class="[`is-size-${size}`]" :style="avatarStyle">
    <img
      v-if="avatarSrc && !imageFailed"
      :src="avatarSrc"
      :srcset="avatarSrcSet || undefined"
      :sizes="`${avatarSize}px`"
      :alt="alt"
      :width="avatarSize"
      :height="avatarSize"
      class="avatar-img"
      :loading="priority ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : 'auto'"
      decoding="async"
      @error="handleImageError"
    />
    <span v-else class="avatar-fallback">{{ initials }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { resolveMediaImageSrcSet, resolveMediaImageURL } from '@/utils/mediaUrl'
import { isMediaUrlFailed, markMediaUrlFailed } from '@/utils/feedSourcePresentation'

const props = withDefaults(defineProps<{
  src?: string
  alt?: string
  name?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  grayscale?: boolean
  priority?: boolean
}>(), {
  size: 'md',
  grayscale: false,
  priority: false,
})

const initials = computed(() => {
  if (!props.name) return '?'
  return props.name.charAt(0).toUpperCase()
})

const avatarSize = computed(() => ({ xs: 20, sm: 32, md: 48, lg: 80, xl: 128 })[props.size])
const avatarSrc = computed(() => props.src ? resolveMediaImageURL(props.src, { width: avatarSize.value }) : '')
const avatarSrcSet = computed(() => props.src ? resolveMediaImageSrcSet(props.src, [avatarSize.value, avatarSize.value * 2]) : '')
const imageFailed = ref(isMediaUrlFailed(props.src) || isMediaUrlFailed(avatarSrc.value))

function handleImageError() {
  markMediaUrlFailed(props.src)
  markMediaUrlFailed(avatarSrc.value)
  imageFailed.value = true
}

watch(avatarSrc, (next) => {
  imageFailed.value = isMediaUrlFailed(props.src) || isMediaUrlFailed(next)
})

const avatarStyle = computed(() => ({
  filter: props.grayscale ? 'grayscale(100%)' : 'none'
}))
</script>

<style scoped>
.p-avatar {
  border-radius: var(--a-radius-none, 4px);
  background: var(--a-color-border-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  border: 1px solid var(--a-color-border-soft);
  background-color: var(--a-color-surface-muted);
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-fallback {
  font-weight: 500;
  color: var(--a-color-text-secondary);
}

.is-size-xs { width: 1.25rem; height: 1.25rem; font-size: 0.65rem; }
.is-size-sm { width: 2rem; height: 2rem; font-size: 0.875rem; }
.is-size-md { width: 3rem; height: 3rem; font-size: 1.25rem; }
.is-size-lg { width: 5rem; height: 5rem; font-size: 1.875rem; }
.is-size-xl { width: 8rem; height: 8rem; font-size: 2.5rem; }
</style>
