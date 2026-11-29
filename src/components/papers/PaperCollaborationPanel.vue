<template>
 <section class="papers-collab" aria-label="实时协作">
  <div class="papers-collab__bar">
   <strong>实时协作</strong>
   <span role="status">{{ statusLabel }}</span>
   <PButton size="sm" variant="secondary" v-if="view?.text" type="button" @click="copySource">复制源码</PButton>
   <PButton size="sm" variant="secondary" type="button" :disabled="operationBusy" @click="requestExit">退出协作</PButton>
  </div>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-if="view?.message" role="alert">{{ view.message }}</p>
  <p v-if="view?.pending" class="papers-collab__warning">{{ draftSaved?'尚有服务器未确认的修改，当前内容已备份至本机。':'尚有服务器未确认的修改，当前内容未完整备份。请勿刷新或关闭网页。' }}</p>
  <details v-if="scope()&&capabilityChecked" class="papers-collab__drafts">
   <summary>本机协作草稿{{ otherDrafts.length?'（'+otherDrafts.length+'）':'' }}</summary>
   <p>仅备份未确认的修改，明文保存在当前浏览器，不上传云端。请勿在公共设备开启；关闭保护不会删除已有草稿。</p>
   <PCheckbox :model-value="draftEnabled" :disabled="props.role==='viewer'" @update:model-value="toggleDraftProtection">启用本机协作草稿保护</PCheckbox>
   <PCheckbox v-if="view?.epoch&&props.role!=='viewer'" :model-value="view.offlineEnabled" :disabled="!draftEnabled||view.status==='stopped'" @update:model-value="toggleOffline">允许重连期间离线编辑（需本机草稿保护）</PCheckbox>
   <p v-if="view?.offlineEditable">离线修改尚未提交；仅在原协作版本和权限验证通过后同步。重连失败、存储失败或超限时暂停编辑。</p>
   <p v-if="draftNotice" role="status">{{ draftNotice }}</p>
   <p v-if="!otherDrafts.length">当前文件没有其他会话留下的协作草稿。</p>
   <div v-for="row in otherDrafts" :key="collabDraftKey(row)" class="papers-collab__draft">
    <PButton size="sm" variant="secondary" type="button" :aria-pressed="selectedDraftKey===collabDraftKey(row)" @click="selectedDraftKey=collabDraftKey(row)">{{ new Date(row.updatedAt).toLocaleString() }} · v{{row.payload.fileRevision}} · {{ compatible(row)?'可恢复':'需手动合并' }}</PButton>
   </div>
   <div v-if="selectedDraft" class="papers-collab__draft">
    <PTextarea readonly :model-value="selectedDraft.payload.source" aria-label="本机协作草稿源码" :rows="5" spellcheck="false" />
    <p>{{ compatible(selectedDraft)?'已匹配原协作版本。恢复会合并未确认的增量，并等待服务器提交确认。':'服务器版本、权限或草稿状态不匹配。仅允许复制，不会直接覆盖服务器。' }}</p>
    <div class="papers-collab__draft-actions">
     <PButton size="sm" variant="secondary" type="button" :disabled="!compatible(selectedDraft)" @click="restoreDraft(selectedDraft)">恢复协作草稿</PButton>
     <PButton size="sm" variant="secondary" type="button" @click="copyDraft(selectedDraft)">复制协作草稿</PButton>
     <PButton size="sm" variant="secondary" type="button" :disabled="!!view?.pending" @click="discardDraft(selectedDraft)">删除协作草稿</PButton>
    </div>
   </div>
  </details>
  <div v-if="view?.connectionId" class="papers-collab__peers" aria-label="在线成员">
   <strong>在线 {{ onlineCount }} 人</strong>
   <span v-for="peer in view.peers" :key="peer.connection_id" class="papers-collab__peer" :title="peer.role==='viewer'?'阅读者':peer.role==='owner'?'所有者':'编辑者'">
    <span class="papers-collab__dot" :style="{backgroundColor:peerColor(peer.connection_id)}" />{{ peer.name }}{{peer.connection_id===view.connectionId?'（我）':''}}
   </span>
  </div>
  <details v-if="view?.text" class="papers-collab__help"><summary>协作说明</summary><p class="papers-collab__hint">仅同步当前文件。普通保存与项目结构修改暂停；所有者可编译及快照已确认版本。断线默认暂停编辑；可开启本机草稿保护和离线编辑。撤销只影响本地操作。</p></details>
  <LatexEditor v-if="view?.text" ref="editorRef" :key="view.epoch" :model-value="view.source" :editor-preferences="editorPreferences" :collaborative-text="view.text" :citations="citations" :file-path="file.path" :completion-files="completionFiles" :project-symbols="projectSymbols" :readonly="!editable" :can-edit-collaboration="canEditNow" :remote-peers="remotePeers" @presence-selection="selectionChanged" />
  <div v-else class="papers-collab__empty">
   <p v-if="view?.status==='stopped'||message">连接未建立。普通编辑模式仍可使用。</p>
   <p v-else>正在验证项目权限并读取服务端文档…</p>
   <div v-if="view?.status==='stopped'||message" class="papers-collab__draft-actions"><PButton size="sm" variant="secondary" type="button" @click="retryInitialConnection">重新连接</PButton><PButton size="sm" variant="secondary" type="button" :disabled="operationBusy" @click="requestExit">返回普通编辑</PButton></div>
   <pre class="papers-collab__source-preview" aria-label="连接前已保存的源码">{{ file.content }}</pre>
  </div>
  <PTextarea v-if="copyFallback" readonly :model-value="view?.source||''" aria-label="可手动复制的协作源码" />
  <PConfirm :show="!!confirmationMessage" title="请确认操作" :message="confirmationMessage" danger @confirm="resolveConfirmation(true)" @cancel="resolveConfirmation(false)" />
 </section>
</template>
<script setup lang="ts">
import PButton from '@/components/ui/PButton.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import {computed,onBeforeUnmount,onMounted,onUnmounted,ref,shallowRef,watch} from 'vue'
import {getPaperCollaborationCapability,type PaperFile,type PaperProjectRole} from '@/api/papers'
import {useApiWebSocketUrl} from '@/composables/useApiUrl'
import {paperSocketProtocols} from './collaborationSocketAuth'
import {collaborationCapabilityError,collaborationUnavailableReason} from './collaborationCapability'
import {useAuthStore} from '@/stores/auth'
import PConfirm from '@/components/ui/PConfirm.vue'
import {usePaperConfirmation} from '@/components/papers/usePaperConfirmation'
import LatexEditor from './LatexEditor.vue'
import type {PaperEditorPreferences} from './editorPreferences'
import type {LatexFile,LatexSymbol} from './latexSymbols'
import {sharedAIEditMatches,type PaperAISharedState,type PaperAIEdit} from './aiSuggestion'
import {DurablePaperCollaboration,type CollaborationView} from './durableCollaboration'
import {peerColor,type LocalSelection} from './paperPresence'
import {collabDraftKey,collaborationDraftEnabled,setCollaborationDraftEnabled,listCollaborationDrafts,writeCollaborationDraft,sameCollaborationDraft,removeCollaborationDraft,type PaperCollaborationDraft} from './collaborationDrafts'

const props=defineProps<{projectId:string;file:PaperFile;role:PaperProjectRole;accountId:string;editorPreferences?:PaperEditorPreferences;citations?:readonly string[];completionFiles?:readonly LatexFile[];projectSymbols?:(refresh:boolean)=>readonly LatexSymbol[]|Promise<readonly LatexSymbol[]>;operationBusy?:boolean}>()
const emit=defineEmits<{exit:[];confirmed:[revision:number|null];unavailable:[reason:string];'ai-state':[state:PaperAISharedState|null]}>()
const auth=useAuthStore()
const view=shallowRef<CollaborationView|null>(null)
const editorRef=ref<InstanceType<typeof LatexEditor>|null>(null)
const message=ref(''),copyFallback=ref(false)
let session:DurablePaperCollaboration|null=null
let disposed=false
const writerId=globalThis.crypto.randomUUID()
const capabilityChecked=ref(false),draftEnabled=ref(false),draftSaved=ref(false),draftNotice=ref('')
const draftRows=shallowRef<PaperCollaborationDraft[]>([]),selectedDraftKey=ref('')
let ownBackup:PaperCollaborationDraft|null=null,recoveringBackup:PaperCollaborationDraft|null=null
let suppressDraftSync=false
const otherDrafts=computed(()=>draftRows.value.filter(row=>row.writerId!==writerId))
const selectedDraft=computed(()=>otherDrafts.value.find(row=>collabDraftKey(row)===selectedDraftKey.value)||otherDrafts.value[0]||null)
const scope=()=>!disposed&&auth.isAuthenticated&&auth.user?.uuid===props.accountId
const {confirmationMessage,ask,resolveConfirmation}=usePaperConfirmation()
const confirmPaper=(message:string)=>ask(message,()=>[
 scope(),props.projectId,props.accountId,props.file.id,props.file.path,props.role,session,
 props.operationBusy,view.value?.epoch,view.value?.status,view.value?.fileRevision,view.value?.pending,
 view.value?.source,draftSaved.value,selectedDraft.value,
])
const editable=computed(()=>scope()&&view.value?.role!=='viewer'&&
 (view.value?.status==='ready'||view.value?.status==='saving'||(view.value?.offlineEditable&&draftEnabled.value)))
const canEditNow=()=>scope()&&!!session?.canEdit()&&(!session.view.offlineEditable||draftEnabled.value)
function toggleOffline(enabled:boolean){
 if(!scope()||!session)return
 if(enabled&&(!draftEnabled.value||!view.value?.epoch))return
 if(enabled){
  try{
   // Probe write access without writing manuscript content.
   const key='atoman.papers.collab-draft-probe:'+writerId
   localStorage.setItem(key,'1');localStorage.removeItem(key)
   if(view.value?.pending&&!draftSaved.value){
    draftNotice.value='当前修改尚未完整备份，不能开启离线编辑。';return
   }
  }catch{draftNotice.value='本机存储不可用，不能开启离线编辑。';return}
 }
 session.setOfflineEditing(enabled)
}
const remotePeers=computed(()=>view.value?.peers.filter(p=>p.connection_id!==view.value?.connectionId)||[])
const onlineCount=computed(()=>new Set(view.value?.peers.map(p=>p.user_id)||[]).size)
function selectionChanged(selection:LocalSelection|null){if(scope())session?.setSelection(selection)}
const statusLabel=computed(()=>{
 const state=view.value
 if(message.value&&!state)return '不可用'
 if(!state||state.status==='connecting')return '连接中'
 if(state.status==='reconnecting')return state.offlineEditable?'正在重连 · 离线编辑（未提交）':'正在重连 · 暂停编辑'
 if(state.status==='stopped')return state.pending?'已断开 · 未确认修改':'已断开'
 if(state.role==='viewer')return '在线 · 只读'
 return state.pending?'正在同步…':'服务器已保存 · 版本 '+state.fileRevision
})
function refreshDrafts(){
 if(!scope()||!capabilityChecked.value)return
 try{
  draftEnabled.value=collaborationDraftEnabled(localStorage,props.accountId)
  draftRows.value=listCollaborationDrafts(localStorage,props.accountId,props.projectId,props.file.id)
 }catch{draftSaved.value=false;draftNotice.value='无法访问本机协作草稿存储。'}
}
function sameScope(row:PaperCollaborationDraft){
 return scope()&&row.owner===props.accountId&&row.projectId===props.projectId&&row.fileId===props.file.id
}
function compatible(row:PaperCollaborationDraft){
 return sameScope(row)&&row.path===props.file.path&&props.role!=='viewer'&&!!view.value&&!view.value.pending&&
  view.value.status==='ready'&&!!session?.canRecoverDraft(row.payload)
}
function syncCollaborationDraft(next:CollaborationView){
 if(!scope()||!capabilityChecked.value||suppressDraftSync)return
 try{
  if(!next.pending){
   draftSaved.value=false
   // Only a live authoritative acknowledgement may clear an existing
   // backup. Never clear on connecting/stopped/destroy.
   if(next.status==='ready'&&next.epoch&&(ownBackup||recoveringBackup)){
    const recovered=!!recoveringBackup
    let unchanged=true
    if(ownBackup){unchanged=removeCollaborationDraft(localStorage,ownBackup)&&unchanged;ownBackup=null}
    if(recoveringBackup){unchanged=removeCollaborationDraft(localStorage,recoveringBackup)&&unchanged;recoveringBackup=null}
    refreshDrafts()
    if(recovered)draftNotice.value=unchanged?'草稿已由服务器确认并清除本机备份。':'草稿已由服务器确认；其他会话修改过的备份仍保留。'
   }
   return
  }
  draftEnabled.value=collaborationDraftEnabled(localStorage,props.accountId)
  if(!draftEnabled.value){draftSaved.value=false;session?.setOfflineEditing(false);return}
  const payload=session?.captureDraft()
  if(!payload){draftSaved.value=false;session?.setOfflineEditing(false);return}
  if(ownBackup&&JSON.stringify(ownBackup.payload)===JSON.stringify(payload)&&sameCollaborationDraft(localStorage,ownBackup)){
   draftSaved.value=true;return
  }
  const row:PaperCollaborationDraft={version:1,owner:props.accountId,projectId:props.projectId,fileId:props.file.id,
    writerId,path:props.file.path,updatedAt:Date.now(),payload}
  writeCollaborationDraft(localStorage,row)
  ownBackup=row;draftSaved.value=true;draftNotice.value=''
 }catch{
  draftSaved.value=false
  draftNotice.value='本机协作草稿备份失败（容量或浏览器限制）。离线编辑已暂停，请复制当前源码；已有备份不会自动删除。'
  session?.setOfflineEditing(false)
 }
}
function toggleDraftProtection(enabled:boolean){
 if(!scope()||props.role==='viewer')return
 try{
  setCollaborationDraftEnabled(localStorage,props.accountId,enabled)
  draftEnabled.value=enabled
  if(!enabled){draftSaved.value=false;session?.setOfflineEditing(false)}
  if(view.value)syncCollaborationDraft(view.value)
  if(!enabled||!view.value?.pending||draftSaved.value)draftNotice.value=enabled?'本机协作草稿保护已开启。':'保护已关闭，既有草稿保留。'
 }catch{draftNotice.value='无法更新本机保护设置。'}
}
async function restoreDraft(row:PaperCollaborationDraft){
 if(!compatible(row)||!session||!await confirmPaper('将这份本机协作草稿合并到原协作会话？只有服务器确认后才会清除备份。')||!compatible(row)||!session)return
 try{
  if(!sameCollaborationDraft(localStorage,row)){refreshDrafts();draftNotice.value='草稿已经变化，请重新选择。';return}
  recoveringBackup=row
  if(!session.recoverDraft(row.payload)){recoveringBackup=null;draftNotice.value='草稿无法安全合并。请复制后手动处理。';return}
  draftNotice.value='草稿已合并至编辑器，等待服务器确认。'
 }catch{recoveringBackup=null;draftNotice.value='恢复失败，原备份仍保留。'}
}
async function discardDraft(row:PaperCollaborationDraft){
 if(!sameScope(row)||view.value?.pending||!await confirmPaper('删除该本机协作草稿？不会修改服务器文件。')||!sameScope(row)||view.value?.pending)return
 try{if(!removeCollaborationDraft(localStorage,row))draftNotice.value='草稿已变化，请重新选择。';else draftNotice.value='本机草稿已删除。';refreshDrafts()}
 catch{draftNotice.value='无法删除本机草稿。'}
}
async function copyDraft(row:PaperCollaborationDraft){
 if(!sameScope(row))return
 try{await navigator.clipboard.writeText(row.payload.source);draftNotice.value='草稿已复制。'}
 catch{draftNotice.value='无法访问剪贴板，请手动复制上方源码。'}
}
function storageChanged(event:StorageEvent){
 if(!scope()||!capabilityChecked.value)return
 if(event.key===null||event.key.startsWith('atoman.papers.collab-draft')){
  refreshDrafts()
  if(view.value?.pending){
   // Do not recreate a draft that another tab explicitly deleted as a
   // side effect of publishing the new offline-edit permission.
   try{draftSaved.value=!!ownBackup&&draftEnabled.value&&sameCollaborationDraft(localStorage,ownBackup)}catch{draftSaved.value=false}
  }
  if(!draftEnabled.value||(view.value?.pending&&!draftSaved.value)){
   suppressDraftSync=true
   try{session?.setOfflineEditing(false)}finally{suppressDraftSync=false}
  }
 }
}
function confirmedRevision():number|null{
 const current=session?.view
 return scope()&&props.role==='owner'&&current?.role==='owner'&&current.status==='ready'&&!current.pending&&
  !!current.epoch&&Number.isSafeInteger(current.projectRevision)&&current.projectRevision>0?current.projectRevision:null
}
function currentAIState():PaperAISharedState|null{
 const current=session?.view
 if(!scope()||props.role!=='owner'||current?.role!=='owner'||!current.epoch||!current.text||
    !Number.isSafeInteger(current.fileRevision)||current.fileRevision<=0)return null
 const source=current.text.toString()
 return {epoch:current.epoch,revision:current.fileRevision,source,ready:current.status==='ready'&&!current.pending&&
    current.source===source&&canEditNow()&&!props.operationBusy}
}
function getAISelection(){
 const state=currentAIState()
 if(!state?.ready)return null
 const selection=editorRef.value?.getAISelection()
 return selection?.baseline===state.source?selection:null
}
function acceptAIEdit(edit:PaperAIEdit){
 if(!sharedAIEditMatches(currentAIState(),props.file.id,edit))return false
 return editorRef.value?.acceptAIEdit(edit)===true
}
watch(()=>props.operationBusy,()=>{if(scope())emit('ai-state',currentAIState())})
function hasUnconfirmed(){return !!session?.view.pending}
async function requestExit(){
 if(props.operationBusy||!scope())return
 if(hasUnconfirmed()&&!await confirmPaper(draftSaved.value?'仍有未确认的修改，本机备份已保留。确定退出协作？':'仍有未确认且未完整备份的修改。请先复制源码，确定退出？'))return
 if(!scope()||props.operationBusy)return
 emit('exit')
}
async function copySource(){
 const source=view.value?.source
 if(source===undefined||!scope())return
 try{await navigator.clipboard.writeText(source);message.value='当前协作源码已复制。'}
 catch{copyFallback.value=true;message.value='请从下方文本框手动复制。'}
}
async function connectInitial(){
 try{
  const capability=await getPaperCollaborationCapability(props.projectId,props.file.id)
  if(!scope())return
  capabilityChecked.value=true;refreshDrafts()
  const reason=collaborationUnavailableReason(capability,props.role)
  if(reason){emit('unavailable',reason);return}
  const path='papers/projects/'+encodeURIComponent(props.projectId)+'/files/'+encodeURIComponent(props.file.id)+'/collaboration/ws'
  session=new DurablePaperCollaboration({
   url:useApiWebSocketUrl(path)+(capability.presence===true?'?presence=1':''),expectedRole:props.role,presence:capability.presence===true,reconnect:true,
   createSocket:url=>{
    if(!scope())throw Error('collaboration account changed')
    const protocols=paperSocketProtocols(auth.token)
    return protocols?new WebSocket(url,protocols):new WebSocket(url)
   },
   onChange:next=>{if(scope()){view.value=next;syncCollaborationDraft(next);emit('confirmed',confirmedRevision());emit('ai-state',currentAIState())}},
  })
  session.start()
 }catch(error){if(scope()){
  if(!session)emit('unavailable',collaborationCapabilityError(error))
  else message.value='无法建立协作连接，请检查网络后重试。'
 }}
}
function retryInitialConnection(){
 if(!scope()||props.operationBusy||view.value?.epoch||view.value?.pending)return
 session?.destroy();session=null;view.value=null;message.value='';emit('ai-state',null)
 void connectInitial()
}
onMounted(()=>{window.addEventListener('storage',storageChanged);void connectInitial()})
onBeforeUnmount(()=>{disposed=true;window.removeEventListener('storage',storageChanged);draftRows.value=[]})
onUnmounted(()=>{session?.destroy();session=null;view.value=null})
defineExpose({hasUnconfirmed,requestExit,confirmedRevision,getAISelection,acceptAIEdit})
</script>
<style scoped>
.papers-collab{display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden}
.papers-collab__bar{--a-control-height-sm:28px;display:flex;align-items:center;flex-wrap:wrap;gap:4px;padding:3px 6px;border-bottom:1px solid var(--a-color-border-soft,#ddd);font-size:12px}
.papers-collab__bar strong{overflow-wrap:anywhere}
.papers-collab__bar button{font:inherit;background:transparent;border:1px solid var(--a-color-border-soft,#ddd);border-radius:4px;padding:3px 5px;color:inherit}
.papers-collab p{font-size:12px;margin:0;padding:6px 10px;overflow-wrap:anywhere}
.papers-collab__hint{color:var(--a-color-text-secondary,#64748b)}
.papers-collab__warning{font-weight:600}
.papers-collab__drafts{padding:4px 7px;max-height:40%;overflow:auto;border-bottom:1px solid var(--a-color-border-soft,#ddd);font-size:12px}
.papers-collab__drafts summary{cursor:pointer}
.papers-collab__draft{display:grid;gap:5px;margin-top:6px}
.papers-collab__draft-actions{display:flex;flex-wrap:wrap;gap:6px}
.papers-collab__drafts button{font:inherit;border:1px solid var(--a-color-border-soft,#ddd);background:transparent;color:inherit;border-radius:4px;padding:4px 7px}
.papers-collab__drafts button:disabled{opacity:.5}
.papers-collab__drafts textarea{max-height:120px;min-height:70px}
.papers-collab__peers{display:flex;flex-wrap:wrap;align-items:center;gap:4px 7px;padding:4px 7px;border-bottom:1px solid var(--a-color-border-soft,#ddd);font-size:12px}
.papers-collab__peer{display:inline-flex;align-items:center;gap:5px;overflow-wrap:anywhere;max-width:100%}
.papers-collab__dot{width:8px;height:8px;flex-shrink:0;border-radius:50%}
.papers-collab :deep(.papers-latex-editor){flex:1;min-height:0}
.papers-collab textarea{min-height:100px;max-height:25%;width:100%;font:12px monospace;box-sizing:border-box}
 .papers-collab__bar>button:first-of-type{margin-left:auto}
.papers-collab__help{padding:3px 7px;font-size:11px;color:var(--a-color-text-secondary,#64748b)}
.papers-collab__help summary{cursor:pointer}
.papers-collab__empty{display:flex;flex:1;min-height:0;flex-direction:column;padding:8px 10px;gap:8px;overflow:hidden}
.papers-collab__empty p{padding:0}
.papers-collab__empty button{font:inherit;font-size:12px;border:1px solid var(--a-color-border-soft,#ddd);border-radius:4px;background:transparent;color:inherit;padding:5px 8px}
.papers-collab__source-preview{flex:1;min-height:0;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.65 monospace;color:var(--a-color-text-secondary,#64748b);margin:0;padding:12px;background:var(--a-color-bg-subtle,#f4f6f8)}
</style>
