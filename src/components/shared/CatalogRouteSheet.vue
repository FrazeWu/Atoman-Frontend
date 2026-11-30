<template>
  <PSheet :show="true" :title="title" mode="full" :side="mobile?'bottom':'right'"
    :close-type="readingMode?'both':mobile?'bookmark':'header'" :reading-mode="readingMode"
    content-max-width="100%" :panel-class="readingMode?'is-book-reader-sheet':'is-book-route-sheet'" @close="emit('close')">
    <slot/>
  </PSheet>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import PSheet from '@/components/ui/PSheet.vue'
defineProps<{title:string;readingMode?:boolean}>()
const emit=defineEmits<{close:[]}>()
const mobile=ref(typeof window!=='undefined'&&(window.matchMedia?.('(max-width: 767px)').matches??false))
let viewport:MediaQueryList|undefined
function sync(){mobile.value=viewport?.matches??false}
onMounted(()=>{viewport=window.matchMedia?.('(max-width: 767px)');sync();viewport?.addEventListener('change',sync)})
onBeforeUnmount(()=>viewport?.removeEventListener('change',sync))
</script>
<style src="./catalogRouteSheet.css"></style>
