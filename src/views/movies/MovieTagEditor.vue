<template>
  <section class="movie-tag-editor" aria-label="作品标签编辑">
    <div class="movies-head"><strong>作品标签</strong><small>{{modelValue.length}} / 32</small></div>
    <div v-for="tag in modelValue" :key="tag" class="movie-line">
      <PInput v-if="editing===tag" v-model="editName" label="修改标签" maxlength="48" @keydown.enter.prevent="replace(tag)"/>
      <span v-else>{{genreText(tag)}}</span>
      <PButton type="button" size="sm" variant="ghost" @click="editing===tag?replace(tag):start(tag)">{{editing===tag?'确定':'修改'}}</PButton>
      <PButton v-if="editing===tag" type="button" size="sm" variant="ghost" @click="editing=''">取消</PButton>
      <PButton v-else type="button" size="sm" variant="ghost" :aria-label="'移除 '+genreText(tag)" @click="emit('update:modelValue',modelValue.filter(t=>t!==tag))">移除</PButton>
    </div>
    <PInput v-model="query" label="查找或新增标签" maxlength="48" placeholder="输入标签名称" @keydown.enter.prevent="add(query)"/>
    <div v-if="matches.length" class="movie-tag-links">
      <PButton v-for="tag in matches" :key="tag" type="button" variant="secondary" size="sm" @click="add(tag)">{{genreText(tag)}}</PButton>
    </div>
    <PButton v-if="query.trim()" type="button" size="sm" variant="secondary" :disabled="modelValue.length>=32" @click="add(query)">添加「{{query.trim()}}」</PButton>
    <p v-if="error" role="alert" class="movie-error">{{error}}</p>
    <small>仅修改当前作品的标签；移除不影响其他作品。保存资料后立即生效。</small>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { genreText, genres, movieRequest, type MovieTag } from '@/api/movies'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
const props=defineProps<{modelValue:string[]}>()
const emit=defineEmits<{'update:modelValue':[value:string[]]}>()
const query=ref(''),editing=ref(''),editName=ref(''),error=ref(''),options=ref<string[]>(Object.keys(genres))
onMounted(async()=>{try{const rows=await movieRequest<MovieTag[]>('/tags');options.value=[...new Set([...options.value,...rows.map(r=>r.name)])]}catch{/* Standard labels remain available. */}})
const matches=computed(()=>options.value.filter(t=>!props.modelValue.includes(t)&&(!query.value.trim()||genreText(t).includes(query.value.trim())||t.toLowerCase().includes(query.value.trim().toLowerCase()))).slice(0,12))
function normalized(raw:string){const v=raw.trim().toLowerCase();return Object.entries(genres).find(([,label])=>label===v)?.[0]||v}
function check(v:string){error.value='';if(!v||[...v].length>48||/[\u0000-\u001f\u007f]/.test(v)){error.value='请输入 1 至 48 个字符的标签';return false}return true}
function add(raw:string){const v=normalized(raw);if(!check(v))return;if(props.modelValue.includes(v)){error.value='标签已存在';return}if(props.modelValue.length>=32){error.value='最多 32 个标签';return}emit('update:modelValue',[...props.modelValue,v]);options.value=[...new Set([...options.value,v])];query.value=''}
function start(tag:string){editing.value=tag;editName.value=genreText(tag);error.value=''}
function replace(tag:string){const v=normalized(editName.value);if(!check(v))return;if(v!==tag&&props.modelValue.includes(v)){error.value='标签已存在';return}emit('update:modelValue',props.modelValue.map(t=>t===tag?v:t));editing.value=''}
</script>
