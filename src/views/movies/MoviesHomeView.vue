<template>
<section class="movies-home">
  <PPageHeader :title="pageTitle" accent mb="0">
    <template v-if="admin" #action><PButton size="sm" @click="showCreate=!showCreate">{{showCreate?'收起':'添加作品'}}</PButton></template>
  </PPageHeader>
  <nav class="movies-tabs" aria-label="影视导航">
    <RouterLink v-for="nav in tabs" :key="nav.path" :to="nav.path" :class="{active:tab===nav.key,'movie-tab-primary':['discover','film','tv','me'].includes(nav.key)}">{{nav.label}}</RouterLink>
  </nav>
  <form v-if="showCreate" class="movie-panel movie-form" @submit.prevent="submitWork">
    <PSectionHeader title="添加作品"/>
    <PSelect v-model="createKind" label="作品类型" :options="kindOptions.slice(1)"/>
    <PInput v-model="metadata.title" label="片名" required maxlength="300"/>
    <PInput v-model="metadata.original_title" label="原名"/>
    <PInput v-model="metadata.release_date" label="上映日期" type="date"/>
    <PTextarea v-model="metadata.description" label="简介" :rows="3"/>
    <PInput v-model="metadata.source" label="资料来源" placeholder="参考链接"/>
    <PButton type="submit" :loading="busy">保存</PButton>
  </form>
  <div v-if="message" class="movie-message" role="status">{{message}}</div>
  <div v-if="error" class="movie-error" role="alert">{{error}} <PButton variant="ghost" size="sm" @click="load">重试</PButton></div>
  <template v-if="catalogTab || tab==='people'">
    <div class="movie-search">
      <PSearchInput v-model="q" class="movie-search-field" size="sm" aria-label="搜索影视资料" :placeholder="tab==='people'?'搜索人物':'输入片名、别名或演职人员…'" action-button-text="搜索" action-button-variant="secondary" :show-action-button="true" @search="search" @clear="search"/>
    </div>
    <div v-if="catalogTab" class="movie-filters movie-catalog-filters">
      <PSelect v-model="category" :options="optionsFor(filteredCategories,'全部分类')" placeholder="分类" size="sm" @update:model-value="resetLoad"/>
      <PSelect v-model="genre" :options="tagOptions" placeholder="标签" size="sm" @update:model-value="resetLoad"/>
      <PButton size="sm" variant="secondary" @click="openTagDirectory">浏览标签</PButton>
      <PSelect v-model="country" :options="optionsFor(countries,'全部地区')" placeholder="地区" size="sm" @update:model-value="resetLoad"/>
      <PInput v-model="year" type="number" min="1850" max="2100" placeholder="年份" aria-label="年份" @change="resetLoad"/>
      <PCheckbox v-model="posterOnly" label="仅显示有封面的作品" :title="'只筛选本站已保存的封面，不含参考图'" @update:model-value="resetLoad"/>
      <PButton v-if="category||genre||year||country||q||posterOnly" variant="ghost" size="sm" @click="clearFilters">清除筛选</PButton>
    </div>
    <div v-if="catalogTab&&referenceCovers.allowed.value" class="movie-reference-settings">
      <PCheckbox :model-value="referenceCovers.active.value" :disabled="referenceCovers.pending.value" label="个人参考海报预览（连接外部图片服务器）" @update:model-value="referenceCovers.setEnabled"/>
      <small v-if="referenceCovers.active.value">仅本次会话开启。图片来自 TMDB，不是本站封面，不写入影视库。<a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">图片来源</a> · <a href="https://huggingface.co/datasets/ROSCOSMOS/Movie-Poster-WebURL-Dataset-1874-2025/tree/9c884a996eda68f33569dd9bb815d84e9a9aeacf" target="_blank" rel="noopener noreferrer">离线索引</a></small>
      <PActionFeedback :message="referenceCovers.error.value"/>
    </div>
    <div v-if="loading" class="movie-grid movie-catalog-grid" role="status" aria-label="正在加载影视"><PSkeletonCard v-for="n in 12" :key="n" :aspect="tab==='people'?'3/4':'2/3'"/></div>
    <template v-else>
      <p v-if="!error" class="movie-result-count">{{total.toLocaleString('zh-CN')}} {{tab==='people'?'位人物':'部作品'}}<span v-if="q"> · “{{q}}”</span><span v-else-if="genre"> · {{genreText(genre)}}</span><span v-else-if="tab==='discover'"> · 有真实封面的作品优先</span></p>
      <div v-if="tab==='people'" class="movie-grid movie-catalog-grid movie-person-grid">
        <RouterLink v-for="p in people" :key="p.id" :to="{path:personPath(p.id),query:{from:catalogLocation.fullPath}}"><MoviePoster :url="p.portrait_url" :title="p.name" person/><div class="movie-card-copy"><strong>{{p.name}}</strong><small v-if="p.original_name && p.original_name!==p.name">{{p.original_name}}</small></div></RouterLink>
      </div>
      <div v-else class="movie-grid movie-catalog-grid">
        <article v-for="(m,index) in works" :key="m.id" class="movie-catalog-card"><RouterLink class="movie-card-main" :to="{path:workPath(m.id),query:{from:catalogLocation.fullPath}}"><MoviePoster :url="m.poster_url" :reference="referenceCovers.url(m.id,m.poster_url)" :title="movieDisplayTitle(m)" :eager="index<6"/><div class="movie-card-copy"><strong>{{movieDisplayTitle(m)}}</strong><small v-if="movieAlternateTitle(m)">{{movieAlternateTitle(m)}}</small><div class="movie-card-meta"><span>{{m.kind==='tv'?'剧集':'电影'}}</span><span v-if="m.release_year">{{m.release_year}}</span></div></div></RouterLink><MovieTagLinks :tags="m.genres?.slice(0,3)"/></article>
      </div>
      <PEmpty v-if="!total && !error" align="center" title="未找到相关作品" description="试试其他关键词或筛选条件。"/>
      <PaginationBar v-if="total>size" :meta="{page,page_size:size,total,has_more:page*size<total}" :loading="loading" @change="changePage"/>
    </template>
  </template>
  <template v-else-if="tab==='rankings'">
    <PSegmentedControl v-model="rankMode" :options="rankOptions" @change="load"/>
    <template v-if="rankMode==='popular'"><RouterLink v-for="(item,index) in popular" :key="item.id" class="movie-rank" :to="{path:workPath(item.id),query:{from:catalogLocation.fullPath}}"><b>{{index+1}}</b><div class="mini-poster"><MoviePoster :url="item.poster_url" :title="item.title"/></div><strong>{{item.title}}</strong><span>{{item.rating_count}} 人近期评分</span></RouterLink><p v-if="!popular.length&&!loading">暂无近期评分数据。</p></template>
    <template v-else>
    <div class="movie-filters"><PSelect v-model="rankKind" :options="kindOptions" size="sm" @update:model-value="load"/><PInput v-model="rankYear" type="number" placeholder="年度" aria-label="年度" @change="load"/></div>
    <p v-if="!ranked.length&&!loading">暂无达到站内正式评分门槛的作品。</p>
    <RouterLink v-for="(item,index) in ranked" :key="item.target_id" class="movie-rank" :to="{path:workPath(item.target_id),query:{from:catalogLocation.fullPath}}"><b>{{index+1}}</b><div class="mini-poster"><MoviePoster :url="item.poster_url" :title="item.title"/></div><strong>{{item.title}}</strong><span>{{item.weighted_rating_score?.toFixed(1)}} 分 · {{item.rating_count}} 人</span></RouterLink>
    </template>
  </template>
  <template v-else-if="tab==='lists' || tab==='me'">
    <template v-if="tab==='me'">
      <h2>我的观影记录</h2>
      <div v-if="stats" class="movie-panel"><div class="movie-line"><strong>年度统计</strong><PInput v-model="statsYear" type="number" min="1900" max="2100" aria-label="统计年份" @change="load"/></div><p>{{statsYear}} 年已看 {{stats.year_watched}} 部 · 累计看过 {{stats.watched}} 部</p><p v-if="stats.genres.length">年度题材：{{statsGenreText}}</p><p v-if="stats.rating_distribution.length">评分分布：{{statsRatingText}}</p></div>
      <div class="movie-filters"><PButton variant="ghost" size="sm" v-for="(label,key) in watchLabels" :key="key" @click="watchFilter=key">{{label}} ({{watches.filter(w=>w.status===key).length}})</PButton><PButton variant="ghost" size="sm" @click="watchFilter=''">全部</PButton></div>
      <div class="movie-grid"><RouterLink v-for="w in watches.filter(w=>!watchFilter||w.status===watchFilter)" :key="w.work_id" :to="{path:workPath(w.work_id),query:{from:catalogLocation.fullPath}}"><MoviePoster :url="w.poster_url" :title="w.title||''"/><strong>{{w.title}}</strong><small>{{watchLabels[w.status]}} {{w.watched_on}}</small></RouterLink></div>
      <p v-if="!watches.length&&!loading">还没有观影记录。</p>
    </template>
    <div class="movies-head"><h2>{{tab==='me'?'我的片单':'公开片单'}}</h2><PButton v-if="auth.isAuthenticated" variant="secondary" @click="startList">新建片单</PButton></div>
    <form v-if="editList" class="movie-panel movie-form" @submit.prevent="saveList">
      <PInput v-model="editList.title" label="片单名称" required maxlength="120"/>
      <PTextarea v-model="editList.description" label="描述" :rows="3"/>
      <PCheckbox v-model="editList.public" label="公开片单"/>
      <p>搜索并添加作品，点击上下箭头调整顺序。</p>
      <div class="movie-search"><PSearchInput v-model="listQuery" placeholder="查找作品" size="sm" :show-action-button="false" @search="findForList"/><PButton variant="secondary" @click.prevent="findForList">查找</PButton></div>
      <div v-for="m in listMatches" :key="m.id" class="movie-line"><span>{{movieDisplayTitle(m)}}</span><PButton variant="ghost" size="sm" type="button" @click="addListWork(m)">添加</PButton></div>
      <div v-for="(id,index) in editList.work_ids" :key="id" class="movie-line"><span>{{listTitles[id]||id}}</span><PButton variant="ghost" size="sm" type="button" :disabled="index===0" @click="moveList(index,-1)">↑</PButton><PButton variant="ghost" size="sm" type="button" :disabled="index===(editList.work_ids?.length||0)-1" @click="moveList(index,1)">↓</PButton><PButton variant="ghost" size="sm" type="button" @click="editList.work_ids?.splice(index,1)">移除</PButton></div>
      <div class="movie-filters"><PButton type="submit" :disabled="busy">保存</PButton><PButton variant="secondary" @click="editList=null">取消</PButton></div>
    </form>
    <div v-for="list in lists" :key="list.id" class="movie-panel"><RouterLink :to="{path:listPath(list.id),query:{from:catalogLocation.fullPath}}"><strong>{{list.title}}</strong><p>{{list.description}}</p><small>{{list.work_ids?.length||0}} 部 · {{list.public?'公开':'私有'}}</small></RouterLink><div v-if="tab==='me'" class="movie-filters"><PButton variant="ghost" size="sm" @click="openList(list)">编辑</PButton><PButton variant="ghost" size="sm" @click="deleteList(list.id)">删除</PButton></div></div>
    <p v-if="!lists.length&&!loading">暂无片单。</p>
    <template v-if="tab==='me'"><h2>收藏的片单</h2><div v-for="list in bookmarks" :key="list.id" class="movie-line"><RouterLink :to="{path:listPath(list.id),query:{from:catalogLocation.fullPath}}">{{list.title}}</RouterLink><PButton variant="ghost" size="sm" @click="removeBookmark(list.id)">取消收藏</PButton></div></template>
  </template>
  <footer class="movie-attribution">基础资料可来自 Wikidata / AIDb（CC0）；部分中文名称来自 Bangumi、中文维基百科（CC BY-SA），具体来源见作品详情。</footer>
  <MovieDataAttribution/>
  <PModal v-model="tagDirectoryOpen" title="影视标签" size="md">
    <PInput v-model="tagDirectoryQuery" label="查找标签" type="search" placeholder="输入标签名称"/>
    <p v-if="tagLoading" role="status">正在加载标签…</p>
    <PActionFeedback :message="tagError"/>
    <div class="movie-tag-directory" v-if="tagDirectoryRows.length">
      <PButton v-for="tag in tagDirectoryRows" :key="tag.name" variant="secondary" size="sm" @click="selectDirectoryTag(tag.name)">{{genreText(tag.name)}} · {{tag.count}} 部</PButton>
    </div>
    <PEmpty v-else-if="!tagLoading&&!tagError" title="没有匹配的标签" align="center"/>
  </PModal>
  <PConfirm :show="!!pendingDeleteList" title="删除片单" message="删除此片单？影片与个人观影记录不会被删除。" confirm-text="删除" danger :loading="busy" :error="error" @confirm="confirmDeleteList" @cancel="pendingDeleteList=null"/>
</section>
</template>
<script setup lang="ts">
import MovieDataAttribution from "./MovieDataAttribution.vue"
import {computed,nextTick,reactive,ref,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PModal from '@/components/ui/PModal.vue'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSectionHeader from '@/components/ui/PSectionHeader.vue'
import PSearchInput from '@/components/ui/PSearchInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PInput from '@/components/ui/PInput.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSkeletonCard from '@/components/ui/PSkeletonCard.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import MoviePoster from './MoviePoster.vue'
import {useReferenceCovers} from './useReferenceCovers'
import MovieTagLinks from './MovieTagLinks.vue'
import {movieCatalogLocation} from './movieNavigation'
import {useAuthStore} from '@/stores/auth'
import {movieRequest,movieQuery,workPath,personPath,listPath,labels,genres,genreText,movieDisplayTitle,movieAlternateTitle,type Movie,type Person,type Page,type RankedMovie,type Watch,type MovieList,type ListInput,type Metadata,type WatchStats,type PopularMovie,type MovieTag} from '@/api/movies'
const auth=useAuthStore(),route=useRoute(),router=useRouter()
const referenceCovers=useReferenceCovers()
const tabs=[{key:'discover',path:'/movies',label:'发现'},{key:'film',path:'/movies/film',label:'电影'},{key:'tv',path:'/movies/tv',label:'剧集'},{key:'people',path:'/movies/people',label:'人物'},{key:'rankings',path:'/movies/rankings',label:'榜单'},{key:'lists',path:'/movies/lists',label:'片单'},{key:'me',path:'/movies/me',label:'我的'}]
const catalogLocation=computed(()=>movieCatalogLocation(route.fullPath))
const tab=computed(()=>{const p=catalogLocation.value.path.split('/')[2];return tabs.find(t=>t.key===p)?.key||'discover'})
const pageTitle=computed(()=>({discover:'影视',film:'电影',tv:'剧集',people:'人物',rankings:'影视榜单',lists:'片单',me:'我的影视'} as Record<string,string>)[tab.value]||'影视')
const catalogTab=computed(()=>['discover','film','tv'].includes(tab.value))
const kind=computed(()=>tab.value==='film'?'movie':tab.value==='tv'?'tv':'')
const filteredCategories=computed(()=>Object.fromEntries(Object.entries(labels).filter(([key])=>kind.value==='movie'?key!=='series':kind.value==='tv'?key!=='movie':true)))
const optionsFor=(values:Record<string,string>,all:string)=>[{value:'',label:all},...Object.entries(values).map(([value,label])=>({value,label}))]
const kindOptions=[{value:'',label:'全部作品'},{value:'movie',label:'电影'},{value:'tv',label:'剧集'}]
const rankOptions=[{value:'high' as const,label:'高分榜'},{value:'popular' as const,label:'近30日热门榜'}]
const admin=computed(()=>['admin','owner'].includes(auth.user?.role||''))
const countries={CN:'中国大陆',HK:'中国香港',MO:'中国澳门',TW:'中国台湾',SG:'新加坡',MY:'马来西亚',JP:'日本',KR:'韩国',US:'美国',GB:'英国',FR:'法国',DE:'德国',IN:'印度'}
const watchLabels={want:'想看',watching:'在看',watched:'看过'}
const posterOnly=ref(false),availableTags=ref<MovieTag[]>([])
const tagDirectoryOpen=ref(false),tagDirectoryQuery=ref(''),tagLoading=ref(false),tagError=ref('')
let tagGeneration=0
const tagDirectoryRows=computed(()=>availableTags.value.filter(t=>{const q=tagDirectoryQuery.value.trim().toLowerCase();return !q||t.name.toLowerCase().includes(q)||genreText(t.name).toLowerCase().includes(q)}))
async function refreshTags(){const ticket=++tagGeneration;tagLoading.value=true;tagError.value='';try{const v=await movieRequest<MovieTag[]>('/tags');if(ticket===tagGeneration)availableTags.value=Array.isArray(v)?v:[]}catch{if(ticket===tagGeneration)tagError.value='标签加载失败，请重试。'}finally{if(ticket===tagGeneration)tagLoading.value=false}}
function openTagDirectory(){tagDirectoryQuery.value='';tagDirectoryOpen.value=true;void refreshTags()}
function selectDirectoryTag(name:string){tagDirectoryOpen.value=false;genre.value=name;resetLoad()}

const q=ref(''),category=ref(''),genre=ref(''),country=ref(''),year=ref<number|string>(''),page=ref(1),size=24,total=ref(0),loading=ref(false),busy=ref(false),error=ref(''),message=ref('')
const tagOptions=computed(()=>[{value:'',label:'全部标签'},...([...new Set([...Object.keys(genres),...availableTags.value.map(t=>t.name),...(genre.value?[genre.value]:[])])]).map(value=>({value,label:genreText(value)}))])
const works=ref<Movie[]>([]),people=ref<Person[]>([]),ranked=ref<RankedMovie[]>([]),watches=ref<Watch[]>([]),lists=ref<MovieList[]>([]),bookmarks=ref<MovieList[]>([])
const rankMode=ref<'high'|'popular'>('high'),popular=ref<PopularMovie[]>([]),stats=ref<WatchStats|null>(null),statsYear=ref<number|string>(new Date().getFullYear())
const statsGenreText=computed(()=>stats.value?.genres.map(g=>genreText(g.genre)+' '+g.count).join(' · ')||'')
const statsRatingText=computed(()=>stats.value?.rating_distribution.map(r=>r.score+' 分 × '+r.count).join(' · ')||'')
const rankKind=ref(''),rankYear=ref<number|string>(''),watchFilter=ref(''),showCreate=ref(false),createKind=ref('movie')
const metadata=reactive<Metadata>({title:'',original_title:'',description:'',release_date:'',source:''})
const editList=ref<(ListInput&{id?:string})|null>(null),listQuery=ref(''),listMatches=ref<Movie[]>([]),listTitles=reactive<Record<string,string>>({})
let generation=0
function fail(e:unknown){error.value=e instanceof Error?e.message:'操作失败，请重试'}
async function load(){
 const ticket=++generation; loading.value=true;error.value=''
 try{
  if(catalogTab.value){const p=await movieRequest<Page<Movie>>('/works'+movieQuery({q:q.value,order:!q.value?'featured':undefined,kind:kind.value,category:category.value,genre:genre.value,country:country.value,year:year.value||undefined,poster:posterOnly.value?'1':undefined,limit:size,offset:(page.value-1)*size}));if(ticket===generation){works.value=p.items;total.value=p.total}}
  else if(tab.value==='people'){const p=await movieRequest<Page<Person>>('/people'+movieQuery({q:q.value,limit:size,offset:(page.value-1)*size}));if(ticket===generation){people.value=p.items;total.value=p.total}}
  else if(tab.value==='rankings'&&rankMode.value==='popular'){const p=await movieRequest<PopularMovie[]>('/rankings/popular'+movieQuery({kind:rankKind.value,page_size:50}));if(ticket===generation)popular.value=p}
  else if(tab.value==='rankings'){const p=await movieRequest<Page<RankedMovie>>('/rankings/high-rated'+movieQuery({kind:rankKind.value,year:rankYear.value||undefined,page_size:50}));if(ticket===generation)ranked.value=p.items}
  else if(tab.value==='lists'){const p=await movieRequest<MovieList[]>('/lists');if(ticket===generation)lists.value=p}
  else if(tab.value==='me'){const [w,l,b,s]=await Promise.all([movieRequest<Watch[]>('/me/watches'),movieRequest<MovieList[]>('/me/lists'),movieRequest<MovieList[]>('/me/bookmarks'),movieRequest<WatchStats>('/me/statistics'+movieQuery({year:statsYear.value}))]);if(ticket===generation){watches.value=w;lists.value=l;bookmarks.value=b;stats.value=s}}

 }catch(e){if(ticket===generation)fail(e)}finally{if(ticket===generation)loading.value=false}
}
function updateFilters(next=1){const query={q:q.value||undefined,category:category.value||undefined,genre:genre.value||undefined,country:country.value||undefined,year:year.value?String(year.value):undefined,poster:posterOnly.value?'1':undefined,page:next>1?String(next):undefined};const target={path:catalogLocation.value.path,query};if(router.resolve(target).fullPath===route.fullPath){page.value=next;void load()}else void router.replace(target)}
function changePage(next:number){updateFilters(next)}
function resetLoad(){updateFilters(1)}
function search(){resetLoad()}
watch(()=>catalogLocation.value.fullPath,()=>{const p=catalogLocation.value.query;page.value=Math.max(1,Math.min(100000,Math.floor(Number(p.get('page')))||1));q.value=p.get('q')||'';category.value=p.get('category')||'';genre.value=p.get('genre')||'';country.value=p.get('country')||'';year.value=p.get('year')||'';posterOnly.value=p.get('poster')==='1';void load();if(catalogTab.value)void refreshTags()},{immediate:true})
watch(tab,()=>{editList.value=null;showCreate.value=false})
watch(()=>route.query.search,async flag=>{
 if(flag!=='1'||route.path!=='/movies')return
 await nextTick()
 document.querySelector<HTMLInputElement>('.movies-home .movie-search input')?.focus()
 const {search:_,...query}=route.query
 void router.replace({path:'/movies',query})
},{immediate:true})

function clearFilters(){q.value='';category.value='';genre.value='';country.value='';year.value='';posterOnly.value=false;search()}
watch(()=>route.meta.routeOverlay,(overlay,previous)=>{if(previous&&!overlay){void load();if(catalogTab.value)void refreshTags()}})
async function action(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';message.value='';try{await fn()}catch(e){fail(e)}finally{busy.value=false}}
async function submitWork(){await action(async()=>{const result=await movieRequest<{id:string}>('/works','POST',{kind:createKind.value,...metadata});showCreate.value=false;message.value='作品已保存。';await router.push({path:workPath(result.id),query:{from:catalogLocation.value.fullPath}})})}
function startList(){editList.value={title:'',description:'',public:false,work_ids:[]};listMatches.value=[]}
function openList(l:MovieList){editList.value={id:l.id,title:l.title,description:l.description,public:l.public,work_ids:[...(l.work_ids||[])]};listMatches.value=[];void Promise.all((l.work_ids||[]).map(async id=>{try{listTitles[id]=(await movieRequest<Movie>('/works/'+id)).title}catch{listTitles[id]='已下架作品'}}))}
async function findForList(){await action(async()=>{listMatches.value=(await movieRequest<Page<Movie>>('/works'+movieQuery({q:listQuery.value,limit:12}))).items})}
function addListWork(m:Movie){if(!editList.value)return;const ids=editList.value.work_ids||=[];if(!ids.includes(m.id))ids.push(m.id);listTitles[m.id]=movieDisplayTitle(m)}
function moveList(index:number,step:number){const ids=editList.value?.work_ids;if(!ids||index+step<0||index+step>=ids.length)return;[ids[index],ids[index+step]]=[ids[index+step],ids[index]]}
async function saveList(){await action(async()=>{const l=editList.value;if(!l)return;await movieRequest('/me/lists'+(l.id?'/'+l.id:''),l.id?'PUT':'POST',l);editList.value=null;message.value='片单已保存。';await load()})}
const pendingDeleteList=ref<string|null>(null)
function deleteList(id:string){error.value='';pendingDeleteList.value=id}
async function confirmDeleteList(){if(!pendingDeleteList.value)return;const id=pendingDeleteList.value;await action(async()=>{await movieRequest('/me/lists/'+id,'DELETE');pendingDeleteList.value=null;await load()})}
async function removeBookmark(id:string){await action(async()=>{await movieRequest('/lists/'+id+'/bookmark','DELETE');await load()})}
</script>
<style src="./movies.css"></style>
