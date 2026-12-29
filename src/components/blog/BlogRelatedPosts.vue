<script setup lang="ts">
import { BookOpen } from 'lucide-vue-next'

export interface BlogRelatedPost {
  id: string
  title: string
  summary?: string
  image_url?: string
  target_path: string
  score_label?: string
}

withDefaults(defineProps<{
  items: BlogRelatedPost[]
  variant?: 'grid' | 'rail'
  title?: string
}>(), {
  variant: 'grid',
  title: '继续阅读',
})

const emit = defineEmits<{
  select: [item: BlogRelatedPost]
}>()
</script>

<template>
  <section
    v-if="items.length"
    class="blog-related"
    :class="{ 'blog-related--rail': variant === 'rail' }"
    :aria-label="title"
  >
    <div class="blog-related__header">
      <h2>{{ title }}</h2>
      <span v-if="variant === 'rail'" class="blog-related__count">{{ items.length }} 篇</span>
    </div>
    <div class="blog-related__list">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="blog-related__item"
        @click="emit('select', item)"
      >
        <div v-if="variant !== 'rail'" class="blog-related__cover">
          <img v-if="item.image_url" :src="item.image_url" :alt="item.title" loading="lazy" />
          <BookOpen v-else :size="20" aria-hidden="true" />
        </div>
        <span v-else aria-hidden="true" class="blog-related__tick" />
        <div class="blog-related__body">
          <span v-if="item.score_label" class="blog-related__reason">{{ item.score_label }}</span>
          <h3>{{ item.title }}</h3>
          <p v-if="item.summary && variant !== 'rail'">{{ item.summary }}</p>
        </div>
      </button>
    </div>
  </section>
</template>

<style scoped>
.blog-related {
  clear: both;
  position: relative;
  z-index: 1;
  margin-top: 3rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.blog-related__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.blog-related__header h2 {
  margin: 0;
  color: var(--a-color-fg);
  font-size: 1.05rem;
  font-weight: 500;
}

.blog-related__count {
  color: var(--a-color-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.blog-related__list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.blog-related__item {
  display: flex;
  min-width: 0;
  gap: 0.85rem;
  padding: 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.blog-related__item:hover {
  border-color: var(--a-color-border);
  background: var(--a-color-surface);
}

.blog-related__item:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.blog-related__cover {
  display: grid;
  flex: 0 0 3.5rem;
  place-items: center;
  width: 3.5rem;
  height: 3.5rem;
  overflow: hidden;
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted);
  color: var(--a-color-muted);
}

.blog-related__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.blog-related__body {
  min-width: 0;
}

.blog-related__reason {
  display: block;
  margin-bottom: 0.25rem;
  color: var(--a-color-muted);
  font-size: 0.72rem;
}

.blog-related__body h3 {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  font-size: 0.9rem;
  font-weight: 500;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.blog-related__body p {
  display: -webkit-box;
  margin: 0.35rem 0 0;
  overflow: hidden;
  color: var(--a-color-muted);
  font-size: 0.78rem;
  line-height: 1.45;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* Rail variant: Option C compact vertical stream */
.blog-related--rail {
  margin-top: 0;
  padding-top: 0;
  border-top: none;
}

.blog-related--rail .blog-related__header {
  margin-bottom: 0.5rem;
  padding: 0 0.25rem;
}

.blog-related--rail .blog-related__header h2 {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.blog-related--rail .blog-related__list {
  display: flex;
  flex-direction: column;
  gap: 0;
  border-top: 1px solid var(--a-color-border-soft);
}

.blog-related--rail .blog-related__item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0;
  padding: 0.7rem 0.5rem 0.7rem 0.85rem;
  border: none;
  border-bottom: 1px solid var(--a-color-border-soft);
  border-radius: 0;
  background: var(--a-color-bg);
}

.blog-related--rail .blog-related__item:hover {
  background: var(--a-color-surface);
}

.blog-related__tick {
  position: absolute;
  left: 0;
  top: 0.85rem;
  width: 2.5px;
  height: 0.9rem;
  background: var(--a-color-success);
  transition: top 0.15s ease, height 0.15s ease, background-color 0.15s ease;
}

.blog-related--rail .blog-related__item:hover .blog-related__tick,
.blog-related--rail .blog-related__item:focus-visible .blog-related__tick {
  top: 0;
  height: 100%;
  background: var(--a-color-fg);
}

.blog-related--rail .blog-related__reason {
  margin-bottom: 0.2rem;
  font-size: 0.7rem;
}

.blog-related--rail .blog-related__body h3 {
  font-size: 0.84rem;
  line-height: 1.4;
}

@media (max-width: 640px) {
  .blog-related__list {
    grid-template-columns: 1fr;
  }
}
</style>
