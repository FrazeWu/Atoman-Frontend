<template>
  <section class="oracle-page">
    <PPageHeader :title="title" :sub="subtitle" />
    <PActionFeedback :message="store.error || error" />
    <p v-if="!store.ready" class="oracle-muted">个人档案加载中。<PButton v-if="store.error" variant="secondary" size="sm" @click="reloadProfile">重试</PButton></p>
    <p v-else-if="store.saving" role="status" class="oracle-muted">正在保存学习档案</p>
    <div v-else-if="store.dirty" class="oracle-toolbar">
      <span>存在尚未同步的记录，请先导出备份。</span>
      <PButton size="sm" variant="secondary" @click="exportProfile">导出</PButton>
      <PButton size="sm" variant="secondary" @click="store.flush">重试保存</PButton>
    </div>
    <template v-if="mode==='learn'||mode==='catalog'">
      <div v-if="mode==='learn'" class="oracle-toolbar">
        <PButton v-for="s in stages" :key="s.value" :variant="stage===s.value?'primary':'secondary'" @click="setStage(s.value)">{{s.label}}</PButton>
        <PButton :to="{path:'/oracle/practice',query:{stage}}" variant="secondary">开始练习</PButton>
      </div>
      <p v-if="stats" class="oracle-muted">{{stats.entries.toLocaleString()}} 条字形目录 · {{stats.samples.toLocaleString()}} 个字例。来源标注不等于独立考释。</p>
      <PSearchInput v-model="query" placeholder="现代汉字、字形编号或拓片编号（如 H2）" :loading="loading" @search="search" @clear="search"/>
      <div class="oracle-toolbar" v-if="mode==='catalog'">
        <PSelect v-model="status" :options="statusOptions" label="标注状态" @update:model-value="resetList"/>
        <PSelect v-model="origin" :options="originOptions" label="来源" @update:model-value="resetList"/>
        <PSelect v-model="sort" :options="sortOptions" label="排序" @update:model-value="resetList"/>
      </div>
      <p v-if="mode==='learn'" class="oracle-muted">本阶段已学 {{learnedCount}} / {{stage==='all'?(stats?.entries||0):stageSize}} 字形</p>
      <p v-if="loading" role="status">正在检索字形…</p>
      <div v-if="items.length" class="oracle-grid">
        <RouterLink v-for="item in items" :key="item.id" class="oracle-glyph" :to="oracleEntryLink(item.id)">
          <OracleGlyphImage :src="oracleImage(item.id)" alt="原始字形" width="128" height="128" :fallback-text="item.display || item.label" />
          <strong>{{item.display || item.label}}</strong>
          <small>{{oracleLabels[item.status] || item.status}}</small>
          <small>{{item.occurrence_count}} 字例 <span v-if="store.profile.learned.includes(item.id)">· 已学</span></small>
        </RouterLink>
      </div>
      <PEmpty v-else-if="!loading&&!error" title="未找到字形" description="试试其他汉字或拓片编号。" />
      <PaginationBar :meta="pageMeta" :loading="loading" @change="changePage"/>
    </template>
    <template v-else-if="mode==='entry'">
      <PButton variant="ghost" :to="{path:'/oracle/catalog'}">返回字形库</PButton>
      <p v-if="loading" role="status">正在加载字形…</p>
      <template v-if="entry">
        <div class="oracle-detail">
          <OracleGlyphImage image-class="oracle-detail-image" :src="oracleImage(entry.id,ordinal,kind,'medium')" alt="字形原始图像" width="340" height="340" loading="eager" :fallback-text="entry.display || entry.label" />
          <div>
            <h2>{{entry.display || entry.label}}</h2>
            <p>{{oracleLabels[entry.status]}}</p>
            <p class="oracle-muted">{{entry.id}} · {{entry.occurrence_count}} 字例 · {{entry.document_count}} 图像记录</p>
            <p v-if="entry.references.length">参考释文：{{entry.references.join('、')}}</p>
            <p>{{entry.note}}</p>
            <div class="oracle-toolbar">
              <PButton :disabled="!store.ready" :variant="store.profile.favorites.includes(entry.id)?'primary':'secondary'" @click="toggle('favorites')">{{store.profile.favorites.includes(entry.id)?'已收藏':'收藏'}}</PButton>
              <PButton :disabled="!store.ready" :variant="store.profile.learned.includes(entry.id)?'primary':'secondary'" @click="toggle('learned')">{{store.profile.learned.includes(entry.id)?'已学':'标为已学'}}</PButton>
            </div>
            <PTextarea v-model="note" label="观察笔记" :rows="4" maxlength="1000" :disabled="!store.ready"/>
            <PButton :disabled="!store.ready" @click="saveNote">保存笔记</PButton>
          </div>
        </div>
        <div class="oracle-section">
          <PSectionHeader title="原始字例"/>
          <p class="oracle-muted">第 {{ordinal+1}} / {{entry.image_count}} 个字例 · {{sample?.token_id || sample?.member || sample?.rubbing_name}}</p>
          <div class="oracle-toolbar">
            <PButton size="sm" variant="secondary" :disabled="ordinal<=0" @click="selectSample(ordinal-1)">上一字例</PButton>
            <PButton size="sm" variant="secondary" :disabled="ordinal>=entry.image_count-1" @click="selectSample(ordinal+1)">下一字例</PButton>
            <template v-if="entry.origin!=='hust'">
              <PButton size="sm" :variant="kind==='rubbing'?'primary':'secondary'" @click="kind='rubbing'">拓片</PButton>
              <PButton size="sm" :variant="kind==='facsimile'?'primary':'secondary'" @click="kind='facsimile'">摹本</PButton>
              <PButton size="sm" variant="secondary" @click="whole=!whole">{{whole?'收起原图':'查看整版'}}</PButton>
            </template>
          </div>
          <div class="oracle-samples">
            <PButton v-for="s in samples" :key="s.ordinal" variant="secondary" :aria-label="'字例 '+(s.ordinal+1)" :class="{'oracle-selected':s.ordinal===ordinal}" @click="selectSample(s.ordinal)"><OracleGlyphImage :src="oracleImage(entry.id,s.ordinal,kind)" alt="字例" width="64" height="64" :fallback-text="`#${s.ordinal+1}`" /></PButton>
          </div>
          <OracleGlyphImage v-if="whole&&entry.origin!=='hust'" image-class="oracle-context" :src="oracleImage(entry.id,ordinal,kind,'large',true)" alt="整版原始图像" fallback-text="整版图像暂不可用" />
          <p v-if="inscription" class="oracle-muted">{{inscription.sentence_id}} · 以下为数据集参考标注，并非已验证的完整释文。</p>
          <div v-if="inscription" class="oracle-token-row"><span v-for="token in inscription.tokens" :key="token.token_id" :class="{'oracle-selected':token.selected}">{{token.reference_candidates.join('/')||'□'}}</span></div>
        </div>
        <div v-if="uncertain" class="oracle-section">
          <PSectionHeader title="个人研究档案"/>
          <p class="oracle-muted">研究草案仅对自己可见，不修改学术释文。支持或反证记录均为待核查判断。</p>
          <PSelect v-model="dossierState" label="研究进度" :options="dossierStates"/>
          <PTextarea v-model="claim" label="候选假设 / 待验证问题" maxlength="1500"/>
          <PButton :disabled="!store.ready" @click="saveDossier(false)">保存草案</PButton>
          <PTextarea v-model="evidenceNote" label="当前字例的观察或反证理由" maxlength="1000"/>
          <div class="oracle-toolbar">
            <PSelect v-model="evidenceKind" label="证据类型" :options="evidenceKinds"/>
            <PButton :disabled="!store.ready||!sample||!evidenceNote.trim()" @click="saveDossier(true)">保存当前字例证据</PButton>
          </div>
          <article v-for="(ev,i) in store.profile.dossiers[entry.id]?.evidence||[]" :key="i" class="oracle-record">
            <strong>{{evidenceKinds.find(x=>x.value===ev.kind)?.label}}</strong><p>{{ev.note}}</p>
            <RouterLink :to="oracleEntryLink(ev.id,ev.n)">{{ev.source}}</RouterLink>
          </article>
        </div>
      </template>
    </template>
    <template v-else-if="mode==='practice'">
      <div class="oracle-toolbar">
        <PSelect v-model="quizStage" label="练习范围" :options="stages"/>
        <PButton :disabled="!store.ready||loading" @click="startQuiz('normal')">开始练习</PButton>
        <PButton variant="secondary" :disabled="!store.ready||!dueCount||loading" @click="startQuiz('due')">到期复习 ({{dueCount}})</PButton>
        <PButton variant="secondary" :disabled="!store.ready||!wrongCount||loading" @click="startQuiz('wrong')">错题专项 ({{wrongCount}})</PButton>
      </div>
      <p class="oracle-muted">仅依据数据集参考标签进行识字练习，答错10分钟后复习，答对逐步延长间隔。</p>
      <div v-if="question" class="oracle-quiz">
        <p>{{questionIndex+1}} / {{questions.length}} · 已答对 {{correct}}</p>
        <OracleGlyphImage :src="oracleImage(question.id,0,'preview','medium')" alt="请选择此字形的参考释文" width="260" height="260" loading="eager" :fallback-text="question.reference || '字形'" />
        <div class="oracle-options">
          <PButton v-for="opt in question.options" :key="opt" :variant="answer===opt?'primary':'secondary'" :disabled="answer!==null||!store.ready" @click="chooseAnswer(opt)">{{opt}}</PButton>
        </div>
        <p v-if="answer!==null" role="status">{{answer===question.reference?'正确':'参考答案：'+question.reference}}</p>
        <PButton v-if="answer!==null" @click="advanceQuiz">{{questionIndex+1===questions.length?'完成':'下一题'}}</PButton>
      </div>
      <div v-else-if="questions.length" class="oracle-quiz"><h2>完成练习</h2><p>答对 {{correct}} / {{questions.length}} 题</p><PButton @click="startQuiz(quizMode)">再来一轮</PButton></div>
      <PEmpty v-else-if="!loading" title="选择练习范围开始"/>
    </template>
    <template v-else-if="mode==='research'">
      <p class="oracle-muted">30个优先核查标签来自2026-11-22的语料审计。缺少参考释文不代表真正未释；上下文相似不是同字或释义的证明。</p>
      <PSearchInput v-model="researchQuery" placeholder="筛选候选编号" :show-action-button="false"/>
      <div class="oracle-research-grid">
        <article v-for="c in filteredCandidates.slice(0,researchLimit)" :key="c.id" class="oracle-record">
          <RouterLink :to="oracleEntryLink(c.id)" class="oracle-candidate-title">
            <OracleGlyphImage :src="oracleImage(c.id)" width="84" height="84" alt="候选字形" :fallback-text="c.label" />
            <div><strong>#{{c.rank}} · {{c.label}}</strong><small>身份未核实</small></div>
          </RouterLink>
          <p>{{c.documents}} 图像记录 · {{c.occurrences}} 字例 · {{c.sentences}} 辞例组</p>
          <p class="oracle-muted">抽检框内图像 {{c.in_bounds}}/{{c.sampled}} · 对照标签 {{c.comparison_count}}</p>
          <details v-if="c.pairs?.length"><summary>{{c.pairs.length}} 组原始上下文对照</summary>
            <div v-for="p in c.pairs" :key="p.comparison_token" class="oracle-record">
              <p>{{p.references?.join('、')||'缺参考释文'}} · {{p.patterns}} 相同邻字模式</p>
              <RouterLink :to="oracleEntryLink(c.id,p.target_ordinal)">{{p.target_token}}</RouterLink><br/>
              <RouterLink :to="oracleEntryLink(p.comparison_id,p.comparison_ordinal)">{{p.comparison_token}}</RouterLink>
            </div>
          </details>
        </article>
      </div>
      <PButton v-if="researchLimit<filteredCandidates.length" variant="secondary" @click="researchLimit+=12">加载更多</PButton>
      <PEmpty v-if="!loading&&!filteredCandidates.length&&!error" title="没有匹配候选"/>
    </template>
    <template v-else>
      <p>{{auth.isAuthenticated?'学习档案保存在你的 AToMAN 账户中。':'当前为访客模式，档案仅保存在本浏览器。'}}</p>
      <div class="oracle-toolbar">
        <PButton v-if="!auth.isAuthenticated" :to="{path:'/login',query:{redirect:'/oracle/profile'}}">登录同步</PButton>
        <PButton v-else :disabled="!store.ready" variant="secondary" @click="importGuest">合并访客记录</PButton>
        <PButton :disabled="!store.ready" variant="secondary" @click="exportProfile">导出备份</PButton>
        <PButton :disabled="!store.ready" variant="secondary" @click="fileInput?.click()">导入备份</PButton>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importFile"/>
      </div>
      <p class="oracle-muted">支持旧版 OracleGraph JSON。导入保留已有冲突笔记，不累计重复练习次数。并发修改会被服务端拒绝，不静默覆盖其他设备。</p>
      <PActionFeedback :message="feedback"/>
      <p>已学 {{store.profile.learned.length}} · 收藏 {{store.profile.favorites.length}} · 笔记 {{Object.keys(store.profile.notes).length}} · 研究 {{Object.keys(store.profile.dossiers).length}}</p>
      <p>累计答题 {{attempts}} · 正确率 {{attempts?Math.round((attempts-errors)*100/attempts)+'%':'—'}} · 到期 {{dueCount}}</p>
      <div class="oracle-toolbar">
        <PSelect v-model="profileFilter" :options="profileOptions" label="档案类别"/>
        <PSearchInput v-model="profileQuery" placeholder="搜索编号、释文或笔记" :show-action-button="false"/>
      </div>
      <div class="oracle-research-grid">
        <article v-for="id in personalIds.slice(0,personalLimit)" :key="id" class="oracle-record">
          <RouterLink :to="oracleEntryLink(id)" class="oracle-candidate-title">
            <OracleGlyphImage :src="oracleImage(id)" width="72" height="72" alt="原始字形" :fallback-text="store.profile.meta[id]?.display || id" />
            <div><strong>{{store.profile.meta[id]?.display||store.profile.reviews[id]?.question.reference||id}}</strong><small>{{id}}</small></div>
          </RouterLink>
          <p v-if="store.profile.notes[id]">{{store.profile.notes[id]}}</p>
          <p v-if="store.profile.dossiers[id]">{{store.profile.dossiers[id].claim}} · {{store.profile.dossiers[id].evidence.length}} 条证据</p>
          <p v-if="store.profile.reviews[id]" class="oracle-muted">答题 {{store.profile.reviews[id].attempts}} 次 · 错 {{store.profile.reviews[id].errors}} 次</p>
        </article>
      </div>
      <PButton v-if="personalLimit<personalIds.length" variant="secondary" @click="personalLimit+=24">加载更多</PButton>
      <PEmpty v-if="!personalIds.length" title="暂无记录"/>
    </template>
    <footer class="oracle-attribution">语料来源：HUST-OBC、OBIMD。所有数据集参考释文、分区及研究候选均须独立核查；不代表新的学术考释成果。</footer>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useOracleStore } from '@/stores/oracle'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSectionHeader from '@/components/ui/PSectionHeader.vue'
import PButton from '@/components/ui/PButton.vue'
import PSearchInput from '@/components/ui/PSearchInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import OracleGlyphImage from '@/components/oracle/OracleGlyphImage.vue'
import { oracleGet, oracleImage, oracleEntryLink, oracleLabels, type OracleEntry, type OraclePage, type OracleStats, type OracleSample, type OracleInscription, type OracleQuestion, type OracleCandidate, type OracleDossier, type OracleEvidence } from '@/api/oracle'
import { nextReview } from './profileData'
const route=useRoute(),router=useRouter(),auth=useAuthStore(),store=useOracleStore()
const mode=computed(()=>route.path.split('/')[2]||'learn')
const titles:Record<string,string>={learn:'甲骨文学习',catalog:'全量字形库',entry:'字形档案',practice:'识字练习',research:'待核查字形',profile:'我的学习档案'}
const title=computed(()=>titles[mode.value]||titles.learn)
const subtitle=computed(()=>mode.value==='learn'?'从入门字形到完整历史语料':mode.value==='research'?'原始字例、上下文与可追溯证据':'OracleGraph · 古文字学习与研究')
const stages=[{value:'intro',label:'入门字 · 13'},{value:'essential',label:'必学字 · 120'},{value:'frequent',label:'常用字 · 500'},{value:'all',label:'全部字形'}]
const statusOptions=[{value:'all',label:'全部状态'},...Object.entries(oracleLabels).map(([value,label])=>({value,label}))]
const originOptions=[{value:'all',label:'全部来源'},{value:'obimd',label:'OBIMD'},{value:'hust',label:'HUST-OBC'},{value:'unlabeled',label:'无主标签'}]
const sortOptions=[{value:'popular',label:'出现频度'},{value:'rare',label:'低频优先'},{value:'alpha',label:'释文字序'},{value:'id',label:'编号'}]
const query=ref(''),status=ref('all'),origin=ref('all'),sort=ref('popular'),stage=ref('intro'),page=ref(1),total=ref(0),limit=24,items=ref<OracleEntry[]>([]),stats=ref<OracleStats|null>(null)
const pageMeta=computed(()=>({page:page.value,page_size:limit,total:total.value,has_more:page.value*limit<total.value}))
const stageSize=computed(()=>((({intro:13,essential:120,frequent:500}) as Record<string,number>)[stage.value]||0))
const stageIds=ref<string[]>([]),learnedCount=computed(()=>stage.value==='all'?store.profile.learned.length:stageIds.value.filter(id=>store.profile.learned.includes(id)).length)
const loading=ref(false),error=ref(''),feedback=ref('')
const entry=ref<OracleEntry|null>(null),samples=ref<OracleSample[]>([]),ordinal=ref(0),kind=ref('rubbing'),whole=ref(false),inscription=ref<OracleInscription|null>(null)
const sample=computed(()=>samples.value.find(x=>x.ordinal===ordinal.value))
const uncertain=computed(()=>entry.value&&!['editorial_reference','dataset_reference'].includes(entry.value.status))
const note=ref(''),claim=ref(''),dossierState=ref<OracleDossier['state']>('pending'),evidenceNote=ref(''),evidenceKind=ref<OracleEvidence['kind']>('neutral')
const dossierStates=[{value:'pending',label:'待核查'},{value:'investigating',label:'核查中'},{value:'rejected',label:'暂不采纳'}]
const evidenceKinds=[{value:'neutral',label:'观察'},{value:'support',label:'可能支持'},{value:'counter',label:'可能反证'}]
const quizStage=ref('intro'),questions=ref<OracleQuestion[]>([]),questionIndex=ref(0),answer=ref<string|null>(null),correct=ref(0),quizMode=ref<'normal'|'due'|'wrong'>('normal')
const question=computed(()=>questions.value[questionIndex.value])
const reviewRows=computed(()=>Object.values(store.profile.reviews))
const dueCount=computed(()=>reviewRows.value.filter(r=>r.due<=Date.now()).length),wrongCount=computed(()=>reviewRows.value.filter(r=>r.errors>0).length)
const attempts=computed(()=>reviewRows.value.reduce((n,r)=>n+r.attempts,0)),errors=computed(()=>reviewRows.value.reduce((n,r)=>n+r.errors,0))
const candidates=ref<OracleCandidate[]>([]),researchQuery=ref(''),researchLimit=ref(12)
const filteredCandidates=computed(()=>candidates.value.filter(c=>c.label.toLowerCase().includes(researchQuery.value.trim().toLowerCase())))
const fileInput=ref<HTMLInputElement|null>(null),profileFilter=ref('favorites'),profileQuery=ref(''),personalLimit=ref(24)
const profileOptions=[{value:'favorites',label:'收藏'},{value:'learned',label:'已学'},{value:'notes',label:'笔记'},{value:'wrong',label:'错题本'},{value:'due',label:'到期复习'},{value:'research',label:'研究档案'}]
const personalIds=computed(()=>{const p=store.profile;const f=profileFilter.value;const ids=f==='favorites'?p.favorites:f==='learned'?p.learned:f==='notes'?Object.keys(p.notes):f==='research'?Object.keys(p.dossiers):Object.keys(p.reviews).filter(id=>f==='wrong'?p.reviews[id].errors>0:p.reviews[id].due<=Date.now());const q=profileQuery.value.trim().toLowerCase();return ids.filter(id=>[id,p.meta[id]?.display,p.notes[id],p.dossiers[id]?.claim,p.reviews[id]?.question.reference].join(' ').toLowerCase().includes(q))})
let request:AbortController|undefined
function errText(e:unknown){return e instanceof Error?e.message:'请求失败，请重试'}
async function run(task:(signal:AbortSignal)=>Promise<void>){request?.abort();const a=new AbortController();request=a;loading.value=true;error.value='';try{await task(a.signal)}catch(e){if(!a.signal.aborted)error.value=errText(e)}finally{if(request===a)loading.value=false}}
function userScope(){return auth.isAuthenticated?(auth.user?.uuid||auth.user?.username||'') : ''}
function reloadProfile(){return store.load(userScope(),true)}
watch(()=>[auth.isAuthenticated,auth.user?.uuid,auth.user?.username],()=>{void store.load(userScope())},{immediate:true})
function syncDraft(){const id=entry.value?.id;if(!id)return;note.value=store.profile.notes[id]||'';claim.value=store.profile.dossiers[id]?.claim||'';dossierState.value=store.profile.dossiers[id]?.state||'pending';evidenceNote.value=''}
watch(()=>[store.scope,store.ready],()=>{if(store.ready)syncDraft()})
async function loadList(){const learning=mode.value==='learn';const selectedStage=learning?stage.value:'all';await run(async signal=>{
 const data=await oracleGet<OraclePage<OracleEntry>>('/entries',{q:query.value,stage:selectedStage,origin:learning?'all':origin.value,status:learning?'all':status.value,sort:learning?'popular':sort.value,page:page.value,limit},signal)
 if(signal.aborted)return;items.value=data.items;total.value=data.total
 if(learning&&selectedStage!=='all'){const ids:string[]=[];const pages=Math.ceil(stageSize.value/60);for(let n=1;n<=pages;n++){const group=await oracleGet<OraclePage<OracleEntry>>('/entries',{stage:selectedStage,page:n,limit:60},signal);ids.push(...group.items.map(e=>e.id))}if(!signal.aborted)stageIds.value=ids}
 });}
function search(){page.value=1;void loadList()}
function resetList(){search()}
function changePage(p:number){page.value=p;void loadList()}
function setStage(s:string){stage.value=s;search()}
function selectSample(n:number){if(entry.value&&n>=0&&n<entry.value.image_count)void router.replace(oracleEntryLink(entry.value.id,n))}
async function loadEntry(){const id=String(route.query.id||'');const n=Number(route.query.n||0);const old=entry.value?.id;if(old!==id){entry.value=null;whole.value=false;kind.value='rubbing'}inscription.value=null;samples.value=[]
 await run(async signal=>{const e=await oracleGet<OracleEntry>('/entry',{id},signal);const o=Number.isSafeInteger(n)?Math.max(0,Math.min(e.image_count-1,n)):0;const data=await oracleGet<OraclePage<OracleSample>>('/samples',{id,page:Math.floor(o/12)+1,limit:12},signal);if(signal.aborted)return;entry.value=e;ordinal.value=o;samples.value=data.items;if(old!==id)syncDraft();if(e.origin!=='hust'){try{const r=await oracleGet<OracleInscription>('/inscription',{id,n:o},signal);if(!signal.aborted)inscription.value=r}catch{/* Some source records lack a sentence. */}}})
}
function toggle(key:'favorites'|'learned'){const e=entry.value;if(!e)return;store.edit(p=>{p[key]=p[key].includes(e.id)?p[key].filter(id=>id!==e.id):[...p[key],e.id];p.meta[e.id]={display:e.display}})}
function saveNote(){const e=entry.value;if(!e)return;store.edit(p=>{if(note.value.trim())p.notes[e.id]=note.value;else delete p.notes[e.id];p.meta[e.id]={display:e.display}})}
function saveDossier(pin:boolean){const e=entry.value;if(!e)return;const current=sample.value;store.edit(p=>{const d:OracleDossier={state:dossierState.value,claim:claim.value,evidence:[...(p.dossiers[e.id]?.evidence||[])]};if(pin&&current&&evidenceNote.value.trim()&&d.evidence.length<100){const v:OracleEvidence={id:e.id,n:current.ordinal,source:(current.token_id||current.member||current.rubbing_name).slice(0,200),note:evidenceNote.value.trim(),kind:evidenceKind.value};if(!d.evidence.some(x=>JSON.stringify(x)===JSON.stringify(v)))d.evidence.push(v);evidenceNote.value=''}p.dossiers[e.id]=d;p.meta[e.id]={display:e.display}})}
function shuffle<T>(arr:T[]){const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
async function startQuiz(m:'normal'|'due'|'wrong'){quizMode.value=m;questions.value=[];questionIndex.value=0;answer.value=null;correct.value=0;if(m!=='normal'){questions.value=reviewRows.value.filter(r=>m==='due'?r.due<=Date.now():r.errors>0).sort((a,b)=>a.due-b.due).slice(0,8).map(r=>({...r.question,options:shuffle(r.question.options)}));if(!questions.value.length)error.value='暂无符合条件的复习题';return}
 await run(async signal=>{const data=await oracleGet<{items:OracleQuestion[]}>('/quiz',{stage:quizStage.value,count:8},signal);if(!signal.aborted)questions.value=data.items})}
function chooseAnswer(opt:string){const q=question.value;if(!q||answer.value!==null||!store.ready)return;answer.value=opt;const ok=opt===q.reference;if(ok)correct.value++;store.edit(p=>{p.reviews[q.id]=nextReview(q,p.reviews[q.id],ok);p.meta[q.id]={display:q.reference}})}
function advanceQuiz(){questionIndex.value++;answer.value=null}
function exportProfile(){const blob=new Blob([JSON.stringify(store.profile,null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='oraclegraph-study.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function importGuest(){try{store.importGuest();feedback.value='访客档案已合并'}catch(e){feedback.value=errText(e)}}
async function importFile(e:Event){const input=e.target as HTMLInputElement;const f=input.files?.[0];if(!f)return;try{if(f.size>4*1024*1024)throw Error('备份超过4 MB');store.importBackup(JSON.parse(await f.text()));feedback.value='已合并备份，保留已有冲突记录'}catch(e){feedback.value=errText(e)}finally{input.value=''}}
watch([researchQuery],()=>researchLimit.value=12)
watch([profileQuery,profileFilter],()=>personalLimit.value=24)
watch(()=>route.fullPath,()=>{request?.abort();error.value='';if(mode.value==='learn'||mode.value==='catalog'){query.value=String(route.query.q||'');status.value=String(route.query.status||'all');page.value=1;void loadList()}else if(mode.value==='entry')void loadEntry();else if(mode.value==='research')void run(async signal=>{const result=await oracleGet<OracleCandidate[]>('/research',{},signal);if(!signal.aborted)candidates.value=result});else if(mode.value==='practice'){quizStage.value=String(route.query.stage||'intro');questions.value=[];questionIndex.value=0;answer.value=null}},{immediate:true})
void oracleGet<OracleStats>('/stats').then(v=>stats.value=v).catch(()=>{})
onBeforeUnmount(()=>request?.abort())
</script>
<style scoped>
.oracle-page{min-width:0;padding-bottom:2rem}
.oracle-toolbar{display:flex;flex-wrap:wrap;gap:.75rem;align-items:flex-end;margin:1rem 0}
.oracle-toolbar :deep(.p-field){min-width:0;flex:1 1 9rem;max-width:20rem}
.oracle-muted,.oracle-attribution{color:var(--a-color-text-secondary);font-size:.85rem;overflow-wrap:anywhere;line-height:1.65}
.oracle-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:.75rem;margin:1rem 0}
.oracle-glyph,.oracle-record{border:1px solid var(--a-color-border);border-radius:.4rem;padding:.75rem;min-width:0;overflow-wrap:anywhere}
.oracle-glyph{display:grid;justify-items:center;gap:.35rem;text-decoration:none;color:inherit;text-align:center}
.oracle-glyph img,.oracle-candidate-title img,.oracle-detail-image,.oracle-quiz img,.oracle-samples img{object-fit:contain;background:#fff;max-width:100%;height:auto}
.oracle-glyph small,.oracle-candidate-title small{display:block;color:var(--a-color-text-secondary);font-size:.75rem}
.oracle-detail{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:1.5rem;margin-top:1rem;align-items:start}
.oracle-detail-image{width:100%;aspect-ratio:1;object-fit:contain}
.oracle-section{border-top:1px solid var(--a-color-border);margin-top:1.5rem;padding-top:1.5rem;display:grid;gap:.75rem}
.oracle-samples,.oracle-token-row{display:flex;flex-wrap:wrap;gap:.5rem}
.oracle-context{max-width:100%;height:auto;background:white;justify-self:center}
.oracle-token-row span{border:1px solid var(--a-color-border);padding:.5rem}
.oracle-selected{outline:2px solid currentColor;outline-offset:1px}
.oracle-quiz{display:grid;justify-items:center;gap:1rem;margin:1.5rem auto;max-width:34rem;text-align:center}
.oracle-options{display:grid;grid-template-columns:repeat(2,minmax(5rem,1fr));gap:.75rem;width:100%}
.oracle-options :deep(.p-button){min-height:44px;font-size:1.3rem}
.oracle-research-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:.75rem;margin:1rem 0}
.oracle-candidate-title{display:flex;gap:.75rem;align-items:center;color:inherit;text-decoration:none}
.oracle-candidate-title img{flex-shrink:0}.oracle-record p{white-space:pre-wrap;margin:.5rem 0}.oracle-record details{font-size:.85rem}.oracle-record summary{cursor:pointer}
.oracle-attribution{margin-top:2rem;border-top:1px solid var(--a-color-border);padding-top:1rem}
@media(max-width:640px){.oracle-detail{grid-template-columns:1fr}.oracle-detail-image{max-height:260px}.oracle-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.oracle-toolbar :deep(.p-field){max-width:100%}}
</style>
