<template>
  <span
    class="track-now-playing-mark"
    :class="playing ? 'is-playing' : 'is-paused'"
    aria-hidden="true"
  >
    <span class="track-now-playing-bar track-now-playing-bar--1" />
    <span class="track-now-playing-bar track-now-playing-bar--2" />
    <span class="track-now-playing-bar track-now-playing-bar--3" />
  </span>
</template>

<script setup lang="ts">
defineProps<{
  playing: boolean
}>()
</script>

<style scoped>
.track-now-playing-mark {
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  width: 12px;
  height: 12px;
  color: var(--a-color-primary, #2563eb);
  flex-shrink: 0;
}

.track-now-playing-bar {
  display: block;
  width: 2px;
  height: 100%;
  border-radius: 1px;
  background-color: currentColor;
  transform-origin: bottom center;
}

.track-now-playing-mark.is-paused .track-now-playing-bar--1 {
  transform: scaleY(0.35);
}

.track-now-playing-mark.is-paused .track-now-playing-bar--2 {
  transform: scaleY(0.6);
}

.track-now-playing-mark.is-paused .track-now-playing-bar--3 {
  transform: scaleY(0.4);
}

.track-now-playing-mark.is-playing .track-now-playing-bar--1 {
  animation: track-now-playing-pulse-1 0.9s ease-in-out infinite;
}

.track-now-playing-mark.is-playing .track-now-playing-bar--2 {
  animation: track-now-playing-pulse-2 1.05s ease-in-out infinite;
}

.track-now-playing-mark.is-playing .track-now-playing-bar--3 {
  animation: track-now-playing-pulse-3 0.8s ease-in-out infinite;
}

@keyframes track-now-playing-pulse-1 {
  0%, 100% { transform: scaleY(0.35); }
  50% { transform: scaleY(0.95); }
}

@keyframes track-now-playing-pulse-2 {
  0%, 100% { transform: scaleY(0.9); }
  50% { transform: scaleY(0.35); }
}

@keyframes track-now-playing-pulse-3 {
  0%, 100% { transform: scaleY(0.45); }
  50% { transform: scaleY(0.85); }
}

@media (prefers-reduced-motion: reduce) {
  .track-now-playing-mark.is-playing .track-now-playing-bar--1 {
    animation: none;
    transform: scaleY(0.5);
  }
  .track-now-playing-mark.is-playing .track-now-playing-bar--2 {
    animation: none;
    transform: scaleY(0.95);
  }
  .track-now-playing-mark.is-playing .track-now-playing-bar--3 {
    animation: none;
    transform: scaleY(0.65);
  }
}
</style>
