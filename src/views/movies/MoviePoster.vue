<template>
  <PImage class="movie-poster" :src="url" :alt="title" :aspect-ratio="person?'3 / 4':'2 / 3'" :loading="eager?'eager':'lazy'" fit="contain">
    <template #fallback><component :is="person?UserRound:Film" :size="30" :stroke-width="1.4" aria-hidden="true"/></template>
  </PImage>
</template>
<script setup lang="ts">
import PImage from '@/components/ui/PImage.vue'
import {Film,UserRound} from 'lucide-vue-next'
defineProps<{url?:string;title:string;person?:boolean;eager?:boolean}>()
</script>
<style scoped>
.movie-poster{width:100%;border:1px solid var(--a-color-border-soft);border-radius:var(--a-radius-card);overflow:hidden;background:var(--a-color-surface-muted)}
.movie-poster :deep(.p-image-fallback){color:var(--a-color-muted)}
</style>
