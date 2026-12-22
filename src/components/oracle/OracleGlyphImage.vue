<template>
  <span class="oracle-glyph-img-wrap" :style="boxStyle">
    <span v-if="src && !loaded && !failed" class="oracle-glyph-img-skeleton" aria-hidden="true" />
    <img
      v-if="src && !failed"
      :src="src"
      :alt="alt"
      :width="width"
      :height="height"
      :loading="loading"
      :class="imageClass"
      @load="loaded = true"
      @error="failed = true"
    >
    <span v-else class="oracle-glyph-img-fallback" role="img" :aria-label="alt || fallbackText || '字形暂不可用'">
      {{ fallbackText || '?' }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  src?: string
  alt: string
  width?: number | string
  height?: number | string
  loading?: 'lazy' | 'eager'
  imageClass?: string
  fallbackText?: string
}>(), {
  src: '',
  width: undefined,
  height: undefined,
  loading: 'lazy',
  imageClass: '',
  fallbackText: '字形',
})

const loaded = ref(false)
const failed = ref(false)

watch(() => props.src, () => {
  loaded.value = false
  failed.value = false
})

const boxStyle = computed(() => {
  const style: Record<string, string> = {}
  if (props.width) style.width = typeof props.width === 'number' ? `${props.width}px` : String(props.width)
  if (props.height) style.height = typeof props.height === 'number' ? `${props.height}px` : String(props.height)
  return style
})
</script>

<style scoped>
.oracle-glyph-img-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  max-width: 100%;
  max-height: 100%;
  background: var(--a-color-surface-muted, #f8fafc);
  border-radius: 4px;
}

.oracle-glyph-img-wrap img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #fff;
}

.oracle-glyph-img-skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, var(--a-color-surface-muted, #f1f5f9) 0%, var(--a-color-border-soft, #e2e8f0) 50%, var(--a-color-surface-muted, #f1f5f9) 100%);
  background-size: 200% 100%;
  animation: oracle-shimmer 1.4s ease-in-out infinite;
}

.oracle-glyph-img-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  min-width: 48px;
  min-height: 48px;
  padding: 0.25rem;
  color: var(--a-color-muted, #64748b);
  font-size: 0.85rem;
  font-weight: 500;
  text-align: center;
}

@keyframes oracle-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
</style>
