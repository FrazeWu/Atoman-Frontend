<template>
  <div class="movie-poster-frame" :class="{'has-reference-cover':reference&&!url}">
  <PImage class="movie-poster" :src="url||reference" :referrer-policy="reference&&!url?'no-referrer':undefined" :alt="title" :aspect-ratio="person?'3 / 4':'2 / 3'" :loading="eager?'eager':'lazy'" fit="contain">
    <template #fallback>
      <UserRound v-if="person" :size="30" :stroke-width="1.4" aria-hidden="true"/>
      <div v-else class="movie-title-cover" aria-hidden="true">
        <Film :size="20" :stroke-width="1.3"/>
        <strong>{{title}}</strong>
        <small>{{reference&&!url?'参考图加载失败':'暂无海报'}}</small>
      </div>
    </template>
  </PImage>
  <small v-if="reference&&!url" class="movie-reference-credit">参考图 · TMDB</small>
  </div>
</template>
<script setup lang="ts">
import PImage from '@/components/ui/PImage.vue'
import {Film,UserRound} from 'lucide-vue-next'
defineProps<{url?:string;reference?:string;title:string;person?:boolean;eager?:boolean}>()
</script>
<style scoped>
.movie-poster-frame{position:relative;min-width:0;width:100%}.movie-reference-credit{position:absolute;bottom:.25rem;right:.25rem;background:rgba(0,0,0,.72);color:white;padding:.15rem .3rem;border-radius:3px;font-size:.65rem;pointer-events:none}
.movie-poster{width:100%;border:1px solid var(--a-color-border-soft);border-radius:var(--a-radius-card);overflow:hidden;background:var(--a-color-surface-muted)}
.movie-poster :deep(.p-image-fallback){color:var(--a-color-text-secondary)}
.movie-title-cover{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.75rem;padding:12%;width:100%;height:100%;text-align:center;box-sizing:border-box;overflow:hidden}
.movie-title-cover strong{font-size:clamp(.68rem,1.25vw,1rem);line-height:1.4;font-weight:600;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;color:var(--a-color-text)}
.movie-title-cover small{font-size:.68rem;line-height:1.25;opacity:.75}
.mini-poster .movie-title-cover strong,.mini-poster .movie-title-cover small{display:none}

</style>
