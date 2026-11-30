<template>
  <CatalogRouteSheet :title="sheetTitle" @close="close">
    <div class="book-route-sheet__container">
    <section class="movie-detail">
      <div v-if="loading" role="status" aria-label="正在加载影视详情"><PSkeleton variant="text" width="60%" height="1.5rem"/></div>
      <div v-if="error" role="alert" class="movie-error">{{error}} <PButton variant="ghost" size="sm" @click="load">重试</PButton></div>
      <div v-if="message" role="status" class="movie-message">{{message}}</div>
      <template v-if="detail">
        <div class="movie-detail-header"><div class="movie-detail-cover"><MoviePoster :url="detail.poster_url" :reference="referenceCovers.url(detail.id,detail.poster_url)" :title="movieDisplayTitle(detail)"/><small v-if="posterCredit">{{posterCredit}}</small><PButton v-if="!detail.poster_url&&referenceCovers.allowed.value&&!referenceCovers.active.value" variant="ghost" size="sm" :disabled="referenceCovers.pending.value" @click="referenceCovers.setEnabled(true)">开启外部参考海报</PButton><PButton v-if="referenceCovers.active.value&&!detail.poster_url" variant="ghost" size="sm" @click="referenceCovers.setEnabled(false)">关闭参考图</PButton><PButton v-if="canEdit" :disabled="loading||busy" variant="secondary" size="sm" @click="openPoster">{{detail.poster_url?'更换封面':'上传封面'}}</PButton></div><div>
          <h1>{{movieDisplayTitle(detail)}}</h1><p v-if="movieAlternateTitle(detail)">{{movieAlternateTitle(detail)}}</p><p>{{detail.original_title}} {{detail.release_year?'('+detail.release_year+')':''}}</p>
          <div class="movie-tag-links"><PButton v-for="c in detail.categories" :key="c.category" variant="ghost" size="sm" :to="{path:'/movies',query:{category:c.category}}">{{categoryText(c.category)}}</PButton><small v-if="detail.runtime_minutes">{{detail.runtime_minutes}} 分钟</small></div>
          <div class="movie-tag-links"><span>{{detail.release_date}}</span><PButton v-if="detail.release_year" variant="ghost" size="sm" :to="{path:'/movies',query:{year:detail.release_year}}">{{detail.release_year}}年</PButton><PButton v-for="country in detail.countries||[]" :key="country" variant="ghost" size="sm" :to="{path:'/movies',query:{country}}">{{movieCountryText(country)}}</PButton></div>
          <p v-if="detail.original_language">原始语言：{{movieLanguageText(detail.original_language)}}</p><MovieTagLinks :tags="detail.genres"/><PButton v-if="canEdit" :disabled="loading||busy" variant="ghost" size="sm" @click="openTags">编辑标签</PButton>
          <p v-if="detail.aliases.length">又名：{{detail.aliases.map(a=>a.title).join(' / ')}}</p>
        </div></div>
        <div v-if="detail.seasons.length" class="movie-panel"><h2>选择评分对象</h2><PSelect v-model="selectedSeason" :options="[{value:'',label:'整部剧集'},...detail.seasons.map(s=>({value:s.id,label:s.title||'第 '+s.number+' 季'}))]" @update:model-value="loadTarget"/>
          <template v-if="season"><h3>{{season.title||'第 '+season.number+' 季'}}</h3><p>{{season.description}}</p><details><summary>{{season.episodes.length}} 集（仅资料，不参与评分）</summary><div v-for="ep in season.episodes" :key="ep.id" class="movie-line"><span>第 {{ep.number}} 集 {{ep.title||season.bangumi_episodes?.find(x=>x.episode_id===ep.id)?.title||season.bangumi_episodes?.find(x=>x.episode_id===ep.id)?.original_title||''}}</span><small>{{ep.release_date}} {{ep.runtime_minutes?ep.runtime_minutes+' 分钟':''}}</small></div></details><small v-if="season.bangumi_source">分集名称来源：<a :href="season.bangumi_source.source_url" target="_blank" rel="noopener noreferrer">Bangumi</a> · CC BY-SA</small></template>
        </div>
        <div class="movie-panel movie-rating-card">
          <PSectionHeader title="AToMAN 评分"/>
          <RatingControl :aria-label="movieDisplayTitle(detail)+' 评分'" :rating-score="rating?.rating_active?(rating.weighted_rating_score??rating.rating_score):rating?.rating_score" :rating-count="rating?.rating_count" :rating-active="rating?.rating_active" :minimum-rating-count="rating?.minimum_rating_count??6" :viewer-rating="rating?.viewer_rating" :disabled="!auth.isAuthenticated" :loading="ratingBusy||!rating" :error-message="ratingError" show-reference-score @rate="rate" @clear="rate(null)"/>
        </div>
        <div v-if="auth.isAuthenticated" class="movie-panel movie-form">
          <h2>观影记录</h2>
          <div class="movie-filters"><PButton variant="ghost" size="sm" v-for="(label,key) in watchLabels" :key="key" :aria-pressed="watchForm.status===key" :style="{fontWeight:watchForm.status===key?'bold':'normal'}" @click="chooseWatch(key)">{{label}}</PButton><PButton variant="ghost" size="sm" v-if="watchForm.status" @click="clearWatch">清除记录</PButton></div>
          <template v-if="watchForm.status"><PInput v-if="watchForm.status==='watched'" v-model="watchForm.watched_on" label="观看日期" type="date"/><PInput v-model="watchTags" label="个人标签" placeholder="使用逗号分隔"/><PCheckbox v-model="watchForm.public" label="公开观影记录"/><PButton :disabled="busy" @click="saveWatch">保存记录</PButton></template>
          <div v-if="myLists.length" class="movie-line"><PSelect v-model="addListID" placeholder="添加到片单" :options="[{value:'',label:'添加到片单'},...myLists.map(l=>({value:l.id,label:l.title}))]"/><PButton :disabled="busy||!addListID" variant="secondary" @click="addToList">添加</PButton></div>
        </div>
        <div v-if="detail.sources?.length" class="movie-panel"><h2>资料来源</h2><div class="movie-filters"><a v-for="source in detail.sources" :key="source.provider+source.external_id" :href="source.url" target="_blank" rel="noopener noreferrer">{{sourceLabels[source.provider]||source.provider}}<template v-if="source.imported">（资料来源）</template><template v-else-if="source.provider==='tmdb'">（编号参考）</template></a></div><small>外部网站仅作为资料来源或编号参考，评分由 AToMAN 用户独立提供。</small></div>
        <div v-if="detail.localized_title" class="movie-panel"><small>中文名称：{{detail.localized_title.title}} · <a :href="detail.localized_title.source_url" target="_blank" rel="noopener noreferrer">{{detail.localized_title.provider==='bangumi'?'Bangumi':'中文维基百科'}}</a> · {{detail.localized_title.license}}</small></div><PSectionHeader title="剧情简介"/>
        <p v-if="detail.description">{{detail.description}}</p>
        <div v-else class="movie-panel movie-data-gap"><p>暂无经核实的剧情简介。</p><small>现有作品资料可在上方查看，未使用自动编造的故事或第三方评分补齐空缺。</small></div>
        <p v-if="wikiPlotSource" class="movie-plot-attribution">参考<a :href="wikiPlotSource.url" target="_blank" rel="noopener noreferrer">中文维基百科该版本</a>及其贡献者，已整理或节选原文；采用 <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> 许可，可能含剧透。</p>
        <MovieDataAttribution/>
        <h2 v-if="detail.credits.length||!detail.bangumi_subjects?.length">演职人员</h2>
        <div class="movie-grid"><RouterLink v-for="c in detail.credits" :key="c.id" :to="{path:personPath(c.person.id),query:{from:route.fullPath}}"><MoviePoster :url="c.person.portrait_url" :title="c.person.name" person/><strong>{{c.person.name}}</strong><small>{{roles[c.role]||c.role}} {{c.character}}</small></RouterLink></div>
        <p v-if="!detail.credits.length&&!detail.bangumi_subjects?.length">暂无演职人员资料。</p>
        <MovieSourceDetails v-if="detail.bangumi_subjects?.length" :work-id="detail.id" :subjects="detail.bangumi_subjects"/>
        <PSectionHeader title="短评"/>
        <form v-if="auth.isAuthenticated" class="movie-panel movie-form" @submit.prevent="saveReview">
          <PTextarea v-model="reviewForm.body" :rows="4" maxlength="350" placeholder="写下你的短评（不超过 350 字）" required/>
          <PCheckbox v-model="reviewForm.spoiler" label="含剧透"/><PCheckbox v-model="reviewForm.public" label="公开短评"/>
          <div class="movie-filters"><PButton type="submit" :disabled="busy">保存短评</PButton><PButton v-if="ownReview" variant="secondary" @click="deleteReview">删除短评</PButton></div>
        </form>
        <article v-for="r in reviews" :key="r.id" class="movie-panel"><small>{{r.user_id===auth.user?.uuid?'我的短评':'站内用户'}} · {{r.updated_at?.slice(0,10)}} {{r.public?'':' · 私有'}}</small><details v-if="r.spoiler"><summary>含剧透，点击展开</summary><p>{{r.body}}</p></details><p v-else>{{r.body}}</p><PButton variant="ghost" size="sm" v-if="auth.isAuthenticated&&r.user_id!==auth.user?.uuid&&r.public" @click="reportReview(r.id)">举报</PButton></article>
        <p v-if="!reviews.length">暂无短评。</p>
        <PSectionHeader title="长评"/>
        <div v-if="auth.isAuthenticated" class="movie-panel">
          <p>长评使用现有博客编辑器。发表文章后可将文章链接关联到本作品。</p>
          <RouterLink to="/posts">打开博客</RouterLink>
          <form class="movie-form" @submit.prevent="linkReview"><PInput v-model="blogLink" label="博客文章链接" required/><PCheckbox v-model="blogSpoiler" label="含剧透"/><PButton type="submit" :disabled="busy">关联长评</PButton></form>
        </div>
        <article v-for="r in longReviews" :key="r.content_id" class="movie-panel"><details v-if="r.spoiler"><summary>含剧透，点击展开</summary><RouterLink :to="'/posts/post/'+r.content_id">{{r.title}}</RouterLink><p>{{r.summary}}</p></details><template v-else><RouterLink :to="'/posts/post/'+r.content_id">{{r.title}}</RouterLink><p>{{r.summary}}</p></template></article>
        <p v-if="!longReviews.length">暂无长评。</p>
        <div class="movies-head"><h2>资料与编辑历史</h2><PButton v-if="canEdit" size="sm" variant="secondary" @click="showEdit=!showEdit">编辑资料</PButton></div>
        <form v-if="showEdit&&canEdit" class="movie-panel movie-form" @submit.prevent="saveMetadata">
          <PInput v-model="metadata.title" label="片名" required maxlength="300"/><PInput v-model="metadata.original_title" label="原名"/><PInput v-model="metadata.release_date" label="上映日期" type="date"/><PTextarea v-model="metadata.description" label="简介" :rows="4"/><PInput v-model="metadata.source" label="资料来源"/><PButton type="submit" :loading="busy">保存修改</PButton>
        </form>
        <details v-for="r in revisions" :key="r.id" class="movie-panel"><summary>版本 {{r.version_number}} · {{r.created_at?.slice(0,10)}} {{r.is_current?'（当前）':''}}</summary><p>{{r.metadata.title}}</p><p>{{r.metadata.description}}</p><small>{{r.metadata.source}}</small></details>
      </template>
      <template v-else-if="person">
        <div class="movie-detail-header"><MoviePoster :url="person.portrait_url" :title="person.name" person/><div><h1>{{person.name}}</h1><p>{{person.original_name}}</p><p>{{person.biography}}</p></div></div>
        <h2>参与作品</h2>
        <div class="movie-grid"><RouterLink v-for="m in person.works" :key="m.id" :to="{path:workPath(m.id),query:{from:route.fullPath}}"><MoviePoster :url="m.poster_url" :reference="referenceCovers.url(m.id,m.poster_url)" :title="movieDisplayTitle(m)"/><strong>{{movieDisplayTitle(m)}}</strong><small v-if="movieAlternateTitle(m)">{{movieAlternateTitle(m)}}</small><small>{{m.release_year}}</small></RouterLink></div>
      </template>
      <template v-else-if="list">
        <h1>{{list.title}}</h1><p>{{list.description}}</p><small>{{list.public?'公开':'私有'}} · {{list.work_ids?.length||0}} 部</small>
        <PButton v-if="auth.isAuthenticated" :disabled="busy" variant="secondary" @click="bookmarkList">{{bookmarked?'取消收藏':'收藏片单'}}</PButton>
        <div class="movie-grid"><RouterLink v-for="m in listWorks" :key="m.id" :to="{path:workPath(m.id),query:{from:route.fullPath}}"><MoviePoster :url="m.poster_url" :reference="referenceCovers.url(m.id,m.poster_url)" :title="movieDisplayTitle(m)"/><strong>{{movieDisplayTitle(m)}}</strong><small v-if="movieAlternateTitle(m)">{{movieAlternateTitle(m)}}</small><small>{{m.release_year}}</small></RouterLink></div>
      </template>
      <PModal v-model="reportOpen" title="举报短评" size="sm" :close-on-backdrop="!busy">
        <PTextarea v-model="reportReason" label="举报原因" :rows="3" maxlength="1000"/>
        <PActionFeedback :message="error"/>
        <template #footer><PButton variant="secondary" :disabled="busy" @click="reportOpen=false">取消</PButton><PButton :loading="busy" :disabled="!reportReason.trim()" @click="submitReport">提交举报</PButton></template>
      </PModal>
      <PModal v-model="tagOpen" title="编辑作品标签" size="md" :close-on-backdrop="!busy">
    <MovieTagEditor v-model="tagDraft"/>
    <template #footer><PButton variant="secondary" :disabled="busy" @click="tagOpen=false">取消</PButton><PButton :loading="busy" @click="saveTags">保存标签</PButton></template>
    <PActionFeedback :message="error"/>
  </PModal>
  <PModal v-model="posterOpen" title="作品封面" size="md" :close-on-backdrop="!busy">
    <div class="movie-form"><div class="movie-upload-preview"><MoviePoster :url="posterPreview||detail?.poster_url" :title="detail?.title||'封面'"/></div>
    <input ref="posterInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="choosePoster"/>
    <PButton variant="secondary" :disabled="busy" @click="posterInput?.click()">选择图片</PButton>
    <PInput v-model="posterAttribution" label="来源及授权署名" maxlength="1000" placeholder="作者 / 来源链接 / 许可"/>
    <PCheckbox v-model="posterRights" label="确认有权在本站公开展示此图片"/>
    <PActionFeedback :message="posterError"/>
    </div>
    <template #footer><PButton v-if="detail?.poster_url" variant="ghost" :disabled="busy" @click="removePoster">移除封面</PButton><PButton variant="secondary" :disabled="busy" @click="posterOpen=false">取消</PButton><PButton :disabled="!posterPreview||!posterRights||!posterAttribution.trim()" :loading="busy" @click="savePoster">保存封面</PButton></template>
  </PModal>
    </section>
  </div>
  </CatalogRouteSheet>
</template>
<script setup lang="ts">
import MovieDataAttribution from "./MovieDataAttribution.vue"
import {computed,ref,watch,reactive} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import CatalogRouteSheet from '@/components/shared/CatalogRouteSheet.vue'
import RatingControl from '@/components/shared/RatingControl.vue'
import PModal from '@/components/ui/PModal.vue'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import MovieTagLinks from './MovieTagLinks.vue'
import MovieTagEditor from './MovieTagEditor.vue'
import {safeMovieReturn} from './movieNavigation'
import {coverFromFile} from '@/utils/bookCoverCandidates'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PSectionHeader from '@/components/ui/PSectionHeader.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import MoviePoster from './MoviePoster.vue'
import {useReferenceCovers} from './useReferenceCovers'
import MovieSourceDetails from './MovieSourceDetails.vue'
import {useAuthStore} from '@/stores/auth'
import {movieRequest,workPath,personPath,targetPath,categoryText,movieCountryText,movieLanguageText,movieDisplayTitle,movieAlternateTitle,type Detail,type Person,type SeasonWithEpisodes,type Rating,type Watch,type Review,type LongReview,type MovieList,type Movie,type Metadata,type Revision} from '@/api/movies'
const auth=useAuthStore(),route=useRoute(),router=useRouter()
const referenceCovers=useReferenceCovers()
const canEdit=computed(()=>['owner','admin'].includes(auth.user?.role||''))
const mode=computed(()=>route.path.split('/')[2])
const id=computed(()=>String(route.params.id||''))
const sheetTitle=computed(()=>mode.value==='person'?'人物详情':mode.value==='list'?'片单详情':'影视详情')
const detail=ref<Detail|null>(null),person=ref<Person|null>(null),list=ref<MovieList|null>(null),listWorks=ref<Movie[]>([]),bookmarked=ref(false),loading=ref(false),busy=ref(false),error=ref(''),message=ref('')
const selectedSeason=ref(''),season=ref<SeasonWithEpisodes|null>(null)
const targetID=computed(()=>selectedSeason.value||id.value)
const targetKind=computed<'work'|'season'>(()=>selectedSeason.value?'season':'work')
const rating=ref<Rating|null>(null),reviews=ref<Review[]>([]),longReviews=ref<LongReview[]>([]),revisions=ref<Revision[]>([])
const wikiPlotSource=computed(()=>detail.value?.sources?.find(s=>s.provider==='zhwiki_plot'))
const ownReview=computed(()=>reviews.value.find(r=>r.user_id===auth.user?.uuid))
const sourceLabels:Record<string,string>={wikidata:'Wikidata',aidb:'AIDb',commons_poster:'海报来源 · Wikimedia Commons',zhwiki_plot:'剧情资料 · 中文维基百科',wikidata_snapshot:'Wikidata 离线快照',imdb:'IMDb',tmdb:'TMDB'}
const watchLabels={want:'想看',watching:'在看',watched:'看过'},roles:Record<string,string>={actor:'演员',director:'导演',writer:'编剧',screenplay:'编剧',creator:'主创',producer:'制片人',voice_actor:'配音',composer:'作曲'}
const watchForm=reactive({status:'' as Watch['status']|'',watched_on:'',public:false}),watchTags=ref(''),reviewForm=reactive({body:'',spoiler:false,public:true}),myLists=ref<MovieList[]>([]),addListID=ref('')
const blogLink=ref(''),blogSpoiler=ref(false),showEdit=ref(false),metadata=reactive<Metadata>({title:'',original_title:'',description:'',release_date:'',source:''})
let loadVersion=0,targetVersion=0
function fail(e:unknown){error.value=e instanceof Error?e.message:'操作失败，请重试'}
// Follow the book detail rule: an explicit from route is the close destination,
// independent of stale history after a mobile shell reload or direct deep link.
function close(){void router.replace(safeMovieReturn(route.query.from)||'/movies')}
const ratingBusy=ref(false),ratingError=ref('')
const reportOpen=ref(false),reportID=ref(''),reportReason=ref('')
const tagOpen=ref(false),tagDraft=ref<string[]>([])
const posterOpen=ref(false),posterPreview=ref(''),posterAttribution=ref(''),posterRights=ref(false),posterError=ref(''),posterInput=ref<HTMLInputElement|null>(null)
const posterCredit=computed(()=>revisions.value.find(r=>r.is_current)?.metadata.poster_credit||'')
function currentMetadata():Metadata{const d=detail.value;if(!d)throw new Error('作品资料尚未加载');return {title:d.title,original_title:d.original_title||'',description:d.description||'',release_date:d.release_date||'',source:'',base_revision:metadata.base_revision}}
function openTags(){tagDraft.value=[...(detail.value?.genres||[])];error.value='';tagOpen.value=true}
async function saveTags(){await action(async()=>{await movieRequest('/works/'+id.value+'/metadata','PUT',{...currentMetadata(),genres:tagDraft.value,source:'更新作品标签'});tagOpen.value=false;await load();message.value='标签已保存。'})}
function openPoster(){posterPreview.value='';posterAttribution.value=posterCredit.value;posterRights.value=false;posterError.value='';posterOpen.value=true}
async function choosePoster(e:Event){const input=e.target as HTMLInputElement;const f=input.files?.[0];if(!f)return;posterError.value='';try{posterPreview.value=await coverFromFile(f)}catch(err){posterError.value=err instanceof Error?err.message:'图片读取失败'}finally{input.value=''}}
async function savePoster(){await action(async()=>{try{await movieRequest('/works/'+id.value+'/poster','POST',{image_data:posterPreview.value,credit:posterAttribution.value,rights_confirmed:posterRights.value,base_revision:metadata.base_revision});posterOpen.value=false;await load();message.value='封面已保存。'}catch(e){posterError.value=e instanceof Error?e.message:'封面保存失败'}})}
async function removePoster(){await action(async()=>{await movieRequest('/works/'+id.value+'/metadata','PUT',{...currentMetadata(),poster_url:'',poster_credit:'',source:'移除封面'});posterOpen.value=false;await load();message.value='封面已移除。'})}

async function load(){
 const v=++loadVersion;targetVersion++;loading.value=true;error.value='';message.value='';detail.value=null;revisions.value=[];metadata.base_revision=undefined;tagOpen.value=false;posterOpen.value=false;reportOpen.value=false;person.value=null;list.value=null;selectedSeason.value='';showEdit.value=false;watchForm.status='';watchForm.public=false;watchForm.watched_on='';watchTags.value='';addListID.value='';myLists.value=[]
 try{
  if(mode.value==='work'){
   const d=await movieRequest<Detail>('/works/'+id.value);if(v!==loadVersion)return;detail.value=d
   Object.assign(metadata,{title:d.title,original_title:d.original_title||'',description:d.description||'',release_date:d.release_date||'',source:''})
   await Promise.all([loadTarget(),loadHistory(),loadPersonal(v)])
  }else if(mode.value==='person'){const p=await movieRequest<Person>('/people/'+id.value);if(v===loadVersion)person.value=p}
  else if(mode.value==='list'){
   const l=await movieRequest<MovieList>('/lists/'+id.value);if(v!==loadVersion)return;list.value=l
   const works=await Promise.all((l.work_ids||[]).map(async wid=>{try{return await movieRequest<Movie>('/works/'+wid)}catch{return null}}))
   if(v!==loadVersion)return;listWorks.value=works.filter((m):m is Movie=>m!==null)
   if(auth.isAuthenticated){const marks=await movieRequest<MovieList[]>('/me/bookmarks');if(v===loadVersion)bookmarked.value=marks.some(m=>m.id===l.id)}
  }
 }catch(e){if(v===loadVersion)fail(e)}finally{if(v===loadVersion)loading.value=false}
}
async function loadPersonal(v:number){
 if(!auth.isAuthenticated)return
 const [w,l]=await Promise.all([movieRequest<Watch[]>('/me/watches'),movieRequest<MovieList[]>('/me/lists')]);if(v!==loadVersion)return
 myLists.value=l;const current=w.find(w=>w.work_id===id.value)
 if(current){watchForm.status=current.status;watchForm.watched_on=current.watched_on||'';watchForm.public=current.public;watchTags.value=(current.tags||[]).join(', ')}
}
async function loadHistory(){const v=loadVersion,r=await movieRequest<Revision[]>('/works/'+id.value+'/revisions');if(v===loadVersion){revisions.value=r;metadata.base_revision=r.find(r=>r.is_current)?.id}}
async function loadTarget(){
 const v=++targetVersion,tid=targetID.value,tk=targetKind.value,wid=id.value
 rating.value=null;ratingError.value='';reviews.value=[];longReviews.value=[];season.value=null
 Object.assign(reviewForm,{body:'',spoiler:false,public:true})
 try{
  const [r,rv,lv,ss]=await Promise.all([movieRequest<Rating>(targetPath(tid,'rating',tk)),movieRequest<Review[]>(targetPath(tid,'reviews',tk)),movieRequest<LongReview[]>(targetPath(tid,'long-reviews',tk)),tk==='season'?movieRequest<SeasonWithEpisodes>('/works/'+wid+'/seasons/'+tid):Promise.resolve(null)])
  if(v!==targetVersion)return;rating.value=r;reviews.value=rv;longReviews.value=lv;season.value=ss
  if(ownReview.value)Object.assign(reviewForm,{body:ownReview.value.body,spoiler:ownReview.value.spoiler,public:ownReview.value.public})
 }catch(e){if(v===targetVersion)fail(e)}
}
watch(()=>route.path,()=>{void load()},{immediate:true})
watch(()=>auth.isAuthenticated,()=>{void load()})
async function action(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';message.value='';try{await fn()}catch(e){fail(e)}finally{busy.value=false}}
async function rate(score:number|null){if(ratingBusy.value||!auth.isAuthenticated)return;const v=targetVersion;ratingBusy.value=true;ratingError.value='';try{const result=await movieRequest<Rating>(targetPath(targetID.value,'rating',targetKind.value),score===null?'DELETE':'PUT',score===null?undefined:{score});if(v===targetVersion)rating.value=result}catch(e){if(v===targetVersion)ratingError.value=e instanceof Error?e.message:'评分保存失败'}finally{ratingBusy.value=false}}
function chooseWatch(status:Watch['status']){watchForm.status=status;if(status!=='watched')watchForm.watched_on=''}
async function saveWatch(){await action(async()=>{await movieRequest('/me/watches/'+id.value,'PUT',{...watchForm,tags:watchTags.value.split(/[,，]/).map(s=>s.trim()).filter(Boolean)});message.value='观影记录已保存。'})}
async function clearWatch(){await action(async()=>{await movieRequest('/me/watches/'+id.value,'DELETE');Object.assign(watchForm,{status:'',watched_on:'',public:false});watchTags.value='';message.value='已清除观影记录。'})}
async function addToList(){await action(async()=>{const l=myLists.value.find(l=>l.id===addListID.value);if(!l)return;await movieRequest('/me/lists/'+l.id,'PUT',{title:l.title,description:l.description,public:l.public,work_ids:[...new Set([...(l.work_ids||[]),id.value])]});message.value='已添加至片单。';await loadPersonal(loadVersion)})}
async function saveReview(){await action(async()=>{await movieRequest(targetPath(targetID.value,'reviews',targetKind.value),'PUT',reviewForm);message.value='短评已保存。';await loadTarget()})}
async function deleteReview(){await action(async()=>{await movieRequest(targetPath(targetID.value,'reviews',targetKind.value),'DELETE');await loadTarget()})}
function reportReview(reviewID:string){reportID.value=reviewID;reportReason.value='';error.value='';reportOpen.value=true}
async function submitReport(){if(!reportReason.value.trim())return;await action(async()=>{await movieRequest('/reviews/'+reportID.value+'/report','POST',{reason:reportReason.value.trim()});reportOpen.value=false;message.value='举报已提交。'})}
async function linkReview(){await action(async()=>{const match=blogLink.value.trim().match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i);if(!match)throw new Error('请输入有效文章链接或 UUID');await movieRequest(targetPath(targetID.value,'long-reviews/'+match[1],targetKind.value),'PUT',{spoiler:blogSpoiler.value});blogLink.value='';message.value='关联已保存，已发布的公开博客才会展示。';await loadTarget()})}
async function saveMetadata(){await action(async()=>{await movieRequest('/works/'+id.value+'/metadata','PUT',metadata);showEdit.value=false;await load();message.value='资料已保存。'})}
async function bookmarkList(){await action(async()=>{await movieRequest('/lists/'+id.value+'/bookmark',bookmarked.value?'DELETE':'PUT');bookmarked.value=!bookmarked.value})}
</script>
<style src="./movies.css"></style>
