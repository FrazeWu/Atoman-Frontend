<script setup lang="ts">
export interface MusicCreationProgressStep {
  key: string
  label: string
}

defineProps<{
  steps: MusicCreationProgressStep[]
  activeIndex: number
}>()
</script>

<template>
  <nav
    class="creation-progress"
    aria-label="创建专辑流程"
    data-testid="creation-flow-progress"
  >
    <ol class="creation-progress__list">
      <li
        v-for="(progressStep, index) in steps"
        :key="progressStep.key"
        :class="{
          'is-active': activeIndex === index,
          'is-done': activeIndex > index,
        }"
        :data-testid="`creation-flow-progress-step-${progressStep.key}`"
        :data-state="activeIndex > index ? 'done' : activeIndex === index ? 'active' : 'upcoming'"
      >
        <span class="creation-progress__index">{{ index + 1 }}</span>
        <span>{{ progressStep.label }}</span>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.creation-progress {
  width: 100%;
  padding: 1rem 0 0;
}
.creation-progress__list {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.creation-progress__list li {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 0.45rem;
  min-width: 0;
  color: var(--a-color-muted);
  font-family: var(--a-font-sans);
  font-size: 0.72rem;
  font-weight: 500;
  white-space: nowrap;
}
.creation-progress__list li:last-child {
  flex: 0 0 auto;
}
.creation-progress__list li::after {
  content: '';
  height: 1px;
  flex: 1;
  min-width: 0.5rem;
  background: var(--a-color-border-soft);
}
.creation-progress__list li:last-child::after {
  display: none;
}
.creation-progress__list li.is-active,
.creation-progress__list li.is-done {
  color: var(--a-color-text);
}
.creation-progress__index {
  display: grid;
  flex: 0 0 1.45rem;
  place-items: center;
  width: 1.45rem;
  height: 1.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  font-size: 0.68rem;
}
.creation-progress__list li.is-active .creation-progress__index {
  border-color: var(--a-color-text);
  background: var(--a-color-text);
  color: var(--a-color-bg);
}
.creation-progress__list li.is-done .creation-progress__index {
  border-color: var(--a-color-text);
}
@media (max-width: 48rem) {
  .creation-progress__list {
    flex-direction: column;
    align-items: stretch;
    gap: 0.55rem;
  }
  .creation-progress__list li {
    flex: none;
  }
  .creation-progress__list li::after {
    display: none;
  }
}
</style>
