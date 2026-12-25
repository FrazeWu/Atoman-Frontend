<template>
  <div v-if="shouldShowNotice" class="post-update-notice" :class="`post-update-notice--${variant}`" role="note">
    <span class="post-update-notice__label">{{ label }}</span>
    <span>{{ formatDate(updatedAt!) }}，{{ freshnessMessage }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  updatedAt?: string
  label?: string
  variant?: 'default' | 'compact'
  minElapsedWeeks?: number
}>(), {
  label: '最近更新时间：',
  variant: 'default',
  minElapsedWeeks: 0,
})

const elapsedDays = computed(() => {
  if (!props.updatedAt) return null
  const updatedAt = Date.parse(props.updatedAt)
  if (!Number.isFinite(updatedAt)) return null
  const dayInMilliseconds = 24 * 60 * 60 * 1000
  return Math.floor(Math.max(0, Date.now() - updatedAt) / dayInMilliseconds)
})

const elapsedWeeks = computed(() => {
  if (elapsedDays.value === null) return null
  return Math.floor(elapsedDays.value / 7)
})

const shouldShowNotice = computed(() => {
  if (!props.updatedAt || elapsedWeeks.value === null) return false
  return elapsedWeeks.value >= props.minElapsedWeeks
})

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

const freshnessMessage = computed(() => {
  if (elapsedDays.value === null || elapsedDays.value === 0) {
    return '今日更新，请注意信息有效性。'
  }
  if (elapsedDays.value < 7) {
    return `距今已过去 ${elapsedDays.value} 天，请注意信息有效性。`
  }
  return `距今已过去 ${elapsedWeeks.value} 周，请注意信息有效性。`
})
</script>

<style scoped>
.post-update-notice {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin: 0 0 1.75rem;
  padding: 0.75rem 1rem;
  border: 1px solid color-mix(in srgb, var(--a-color-success) 28%, var(--a-color-border-soft));
  border-top: 3px solid var(--a-color-success);
  border-radius: var(--a-radius-control);
  background: color-mix(in srgb, var(--a-color-success) 8%, var(--a-color-bg));
  color: var(--a-color-fg);
  font-size: 0.875rem;
  line-height: 1.6;
}

.post-update-notice__label {
  flex: 0 0 auto;
  color: var(--a-color-success);
  font-weight: 600;
  white-space: nowrap;
}

.post-update-notice--compact {
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  padding: 0.65rem 0.875rem;
  border: 0;
  border-left: 3px solid var(--a-color-success);
  border-radius: 0;
  background: color-mix(in srgb, var(--a-color-success) 6%, var(--a-color-surface-muted));
}
</style>
