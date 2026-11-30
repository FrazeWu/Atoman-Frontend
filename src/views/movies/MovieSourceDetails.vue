<template>
  <section class="movie-source-section">
    <h2>分集与演职人员资料</h2>
    <div v-for="subject in subjects" :key="subject.bangumi_id" class="movie-source-card">
      <PButton class="movie-source-toggle" variant="ghost" type="button" :aria-expanded="selected===subject.bangumi_id" @click="toggle(subject)">
        <span><strong>{{subject.title}}</strong><small v-if="subject.original_title && subject.original_title!==subject.title">{{subject.original_title}}</small></span>
        <span class="movie-source-meta"><small>{{subject.release_date||''}} · {{subject.match_status==='series_reference'?'相关季或版本':'作品资料'}}</small><ChevronDown :size="18" :class="{rotated:selected===subject.bangumi_id}"/></span>
      </PButton>
      <div v-if="selected===subject.bangumi_id" class="movie-source-body">
        <p class="movie-source-note">资料来源：<a :href="subject.source_url" target="_blank" rel="noopener noreferrer">Bangumi 条目及贡献者</a> · <a href="https://bangumi.tv/about/copyright" target="_blank" rel="noopener noreferrer">CC BY-SA</a><template v-if="subject.match_status==='series_reference'"> · 作为相关季或版本参考，不单独参与评分。</template></p>
        <p v-if="loading" role="status">正在加载资料…</p>
        <div v-if="error" role="alert" class="movie-error">{{error}} <PButton variant="ghost" size="sm" @click="load">重试</PButton></div>
        <template v-if="data">
          <h3>演职人员 <small>{{data.credit_total}} 条关系</small></h3>
          <div v-if="data.credits.length" class="movie-credit-grid">
            <div v-for="c in data.credits" :key="c.person_id+':'+c.position+':'+c.character_id" class="movie-credit-row">
              <RouterLink v-if="c.canonical_person_id" :to="{path:personPath(c.canonical_person_id),query:{from:route.fullPath}}">{{c.name}}</RouterLink>
              <a v-else :href="c.source_url" target="_blank" rel="noopener noreferrer">{{c.name}}</a>
              <small>{{c.role}}<template v-if="c.character_name"> · {{c.character_name}}</template></small>
            </div>
          </div>
          <p v-else class="movie-empty">暂无演职人员资料。</p>
          <div v-if="data.credit_total>limit" class="movie-pagination"><PButton variant="secondary" size="sm" type="button" :disabled="creditOffset===0||loading" @click="move('credit',-1)">上一页</PButton><small>{{creditOffset+1}}–{{Math.min(creditOffset+limit,data.credit_total)}} / {{data.credit_total}}</small><PButton variant="secondary" size="sm" type="button" :disabled="creditOffset+limit>=data.credit_total||loading" @click="move('credit',1)">下一页</PButton></div>
          <template v-if="data.episode_total">
            <h3>分集 <small>{{data.episode_total}} 条</small></h3>
            <div class="movie-episode-list">
              <div v-for="ep in data.episodes" :key="ep.bangumi_id" class="movie-episode-row">
                <span class="movie-episode-number">{{ep.episode_type===0?'EP '+ep.sort:'特别篇 '+ep.sort}}</span>
                <span>{{ep.title||ep.original_title||'未命名'}}</span>
                <small>{{ep.airdate||''}}<template v-if="ep.runtime_minutes"> · {{ep.runtime_minutes}} 分钟</template></small>
              </div>
            </div>
            <div v-if="data.episode_total>limit" class="movie-pagination"><PButton variant="secondary" size="sm" type="button" :disabled="episodeOffset===0||loading" @click="move('episode',-1)">上一页</PButton><small>{{episodeOffset+1}}–{{Math.min(episodeOffset+limit,data.episode_total)}} / {{data.episode_total}}</small><PButton variant="secondary" size="sm" type="button" :disabled="episodeOffset+limit>=data.episode_total||loading" @click="move('episode',1)">下一页</PButton></div>
          </template>
        </template>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import {ref,watch} from 'vue'
import {useRoute} from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import {ChevronDown} from 'lucide-vue-next'
import {movieRequest,movieQuery,personPath,type BangumiSubject,type BangumiDetails} from '@/api/movies'
const route=useRoute()
const props=defineProps<{workId:string;subjects:BangumiSubject[]}>()
const selected=ref<number|null>(null),data=ref<BangumiDetails|null>(null),loading=ref(false),error=ref('')
const creditOffset=ref(0),episodeOffset=ref(0),limit=24
let generation=0
function clear(){generation++;selected.value=null;data.value=null;loading.value=false;error.value='';creditOffset.value=0;episodeOffset.value=0}
watch(()=>props.workId,clear)
async function load(){
 const id=selected.value
 if(id===null)return
 const ticket=++generation;loading.value=true;error.value=''
 try{
  const result=await movieRequest<BangumiDetails>('/works/'+encodeURIComponent(props.workId)+'/sources/bangumi/'+id+movieQuery({credit_offset:creditOffset.value,episode_offset:episodeOffset.value,limit}))
  if(ticket===generation)data.value=result
 }catch{if(ticket===generation)error.value='暂时无法加载资料。'}finally{if(ticket===generation)loading.value=false}
}
function toggle(subject:BangumiSubject){if(selected.value===subject.bangumi_id){clear();return}clear();selected.value=subject.bangumi_id;void load()}
function move(kind:'credit'|'episode',step:number){if(!data.value||loading.value)return;const offset=kind==='credit'?creditOffset:episodeOffset;const total=kind==='credit'?data.value.credit_total:data.value.episode_total;const next=offset.value+step*limit;if(next<0||next>=total)return;offset.value=next;void load()}
</script>
