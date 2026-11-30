<template>
  <div v-if="tags?.length" class="movie-tag-links">
    <PButton v-for="tag in tags" :key="tag" size="sm" variant="ghost" :to="{path:'/movies',query:{genre:tag}}" :aria-label="'筛选标签：'+genreText(tag)">{{genreText(tag)}}</PButton>
  </div>
</template>
<script setup lang="ts">
import PButton from '@/components/ui/PButton.vue'
import {genreText} from '@/api/movies'
defineProps<{tags?:string[]}>()
</script>
