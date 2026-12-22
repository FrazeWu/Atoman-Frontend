<template>
  <main class="a-page-md papers-home">
    <PPageHeader title="论文" sub="LaTeX 写作与项目管理" />
    <p v-if="loading" aria-live="polite">正在加载论文项目...</p>
    <section v-else-if="!auth.isAuthenticated" class="papers-home__notice" data-testid="papers-guest-landing">
      <h2>Atoman Papers</h2>
      <p>面向科研与长文写作的在线 LaTeX 工作区，支持项目管理、模板库与 ZIP/文件夹导入。</p>
      <p>登录后可提交内测使用申请，审核通过即可创建私有论文项目。</p>
      <PButton size="sm" to="/login?redirect=/papers">登录并申请使用</PButton>
    </section>
    <section v-else-if="!allowed" class="papers-home__notice">
      <h2>{{ application?.status === 'pending' ? '申请审核中' : application?.status === 'rejected' ? '申请未通过' : application?.status === 'approved' ? '访问权限暂未开放' : '申请使用 Atoman Papers' }}</h2>
      <p v-if="application?.status === 'pending'">申请已提交，请等待管理员审核。通过后会向你的 Atoman 账号邮箱发送通知。</p>
      <template v-else-if="application?.status === 'rejected'">
        <p>{{ application.review_note || '申请暂未通过。' }}</p>
        <p>审核完成七天后可重新申请。</p>
      </template>
      <p v-else-if="application?.status === 'approved'">请联系管理员恢复权限。</p>
      <p v-else>提交使用申请，审核通过后即可创建私有论文项目。通知邮件将发送到你当前账号绑定的邮箱。</p>
      <form v-if="canApply && !accessError" class="papers-home__apply" @submit.prevent="apply">
        <label for="paper-application-reason">申请理由</label>
        <PTextarea id="paper-application-reason" v-model.trim="reason" :rows="4" maxlength="1000" minlength="5" required :disabled="applying" placeholder="简要说明你的科研、写作或 LaTeX 使用需求（至少 5 字）" />
        <PButton type="submit" :disabled="applying || reason.length < 5">提交申请</PButton>
      </form>
      <PButton v-else size="sm" variant="secondary" @click="load">刷新状态</PButton>
      <p v-if="error" role="alert" class="papers-home__error">{{ error }}</p>
    </section>
    <section v-else class="papers-home__body">
      <p v-if="error" role="alert" class="papers-home__error">{{ error }}</p>
      <div class="papers-home__dashboard" :class="{'templates-open':showTemplates}">
       <section class="papers-home__library" aria-label="我的论文项目">
      <div class="papers-home__list-heading">
        <div class="papers-home__list-title"><h2>{{showTrash?'回收站':'我的论文'}}</h2></div>
        <PInput v-model.trim="query" aria-label="搜索论文项目" placeholder="搜索项目名称" />
        <PSelect v-if="!showTrash" v-model="sortBy" label="排序" size="sm" :options="sortOptions"/>
        <PButton size="sm" variant="secondary" type="button" @click="focusImport">导入项目</PButton>
        <PButton size="sm" type="button" @click="focusCreate">新建项目</PButton>
        <PButton size="sm" variant="secondary" @click="toggleTrash">{{ showTrash?'返回项目':'回收站' }}</PButton>
      </div>
      <nav v-if="!showTrash" class="papers-home__filters" aria-label="论文项目分类">
       <PButton size="sm" variant="ghost" type="button" :aria-pressed="projectFilter==='all'" @click="projectFilter='all'">全部</PButton>
       <PButton size="sm" variant="ghost" type="button" :aria-pressed="projectFilter==='shared'" @click="projectFilter='shared'">与我共享</PButton>
      </nav>
      <section v-if="showTrash" class="papers-home__create">
        <h3>回收站</h3>
        <p>项目删除后保留在这里，可恢复；暂不自动清理。</p>
        <p v-if="trashLoading">正在加载…</p>
        <p v-else-if="!trashed.length">暂无已删除项目。</p>
        <div v-for="item in trashed" :key="item.id" class="papers-home__trash-row">
          <span>{{ item.name }} · {{ new Date(item.trashed_at).toLocaleDateString() }}</span>
          <PButton size="sm" variant="secondary" :disabled="!!managing" @click="restore(item)">恢复</PButton>
        </div>
      </section>
      <template v-else>
      <div v-if="!visibleProjects.length" class="papers-home__empty"><FileText :size="30" aria-hidden="true" /><strong>{{query?'没有匹配的论文':'还没有论文项目'}}</strong><p>{{query?'尝试其他关键词。':'创建项目、选择模板或导入现有 LaTeX 文件开始写作。'}}</p><PButton size="sm" type="button" variant="secondary" @click="query?query='':focusCreate()">{{query?'清空搜索':'创建第一个项目'}}</PButton></div>
      <div v-else class="papers-home__grid">
        <article v-for="project in visibleProjects" :key="project.id" class="papers-home__card">
          <RouterLink :to="'/papers/' + project.id" class="papers-home__project-link">
            <div class="papers-home__project-icon"><FileText :size="19" aria-hidden="true" /></div>
            <div class="papers-home__project-info"><strong>{{ project.name }}</strong><span>{{ projectRoleLabel(project) }}</span><time :datetime="project.updated_at">{{ new Date(project.updated_at).toLocaleString() }}</time></div>
            <ChevronRight :size="17" aria-hidden="true" class="papers-home__project-chevron" />
          </RouterLink>
          <div v-if="isOwner(project)&&renaming===project.id" class="papers-home__rename">
            <PInput v-model.trim="renameValue" maxlength="100" aria-label="新的项目名称" @keydown.enter.prevent="rename(project)" />
            <PButton size="sm" :disabled="!renameValue||!!managing" @click="rename(project)">确认</PButton>
            <PButton size="sm" variant="secondary" :disabled="!!managing" @click="renaming=''">取消</PButton>
          </div>
          <details v-if="isOwner(project)" class="papers-home__project-menu"><summary :aria-label="'更多操作：'+project.name" title="更多操作"><Ellipsis :size="20"/></summary><div class="papers-home__project-actions">
            <PButton type="button" size="sm" variant="secondary" :disabled="!!exporting" @click="exportProject(project)">{{ exporting === project.id ? '正在导出…' : '导出 ZIP' }}</PButton>
            <PButton size="sm" variant="secondary" :disabled="!!managing" @click="renaming=project.id;renameValue=project.name">重命名</PButton>
            <PButton size="sm" variant="secondary" :disabled="!!managing" @click="deleteProject(project)">删除</PButton>
          </div></details>
        </article>
      </div>
      </template>
       </section>
       <aside id="paper-create-panel" ref="createPanel" class="papers-home__creation" aria-label="新建或导入项目">
      <form class="papers-home__create" @submit.prevent="create()">
        <h2>新建论文项目</h2><p class="papers-home__create-hint">选择来源，创建你的私有 LaTeX 工作区。</p>
        <div class="papers-home__import-actions">
          <PButton type="button" size="sm" :variant="!importSource && !selectedTemplate && !showTemplates ? 'primary' : 'secondary'" :disabled="creating" @click="clearImport">空白项目</PButton>
          <PButton type="button" size="sm" :variant="showTemplates||selectedTemplate?'primary':'secondary'" :disabled="creating" :aria-expanded="showTemplates" @click="showTemplates=!showTemplates">模板库</PButton>
          <PButton type="button" size="sm" variant="secondary" :disabled="creating" @click="folderInput?.click()">上传文件夹</PButton>
          <PButton type="button" size="sm" variant="secondary" :disabled="creating" @click="zipInput?.click()">上传 ZIP</PButton>
          <input ref="folderInput" type="file" webkitdirectory multiple hidden :disabled="creating" @change="chooseImport($event, 'folder')" />
          <input ref="zipInput" type="file" accept=".zip,application/zip" hidden :disabled="creating" @change="chooseImport($event, 'zip')" />
        </div>
        <PaperTemplateLibrary v-if="showTemplates" :selected-id="templateId" :disabled="creating" @select="chooseTemplate" />
        <div v-if="selectedTemplate" class="papers-home__template-selection" role="status">
          <div><strong>{{ selectedTemplate.name }}</strong><p>{{ selectedTemplate.compiler==='xelatex'?'需 XeLaTeX 中文环境 · ':'' }}{{ selectedTemplate.official?'写作稿，非正式投稿格式。':'包含章节源码与 BibTeX 文献库。' }}</p></div>
          <PButton type="button" size="sm" variant="ghost" :disabled="creating" @click="clearImport">取消选择</PButton>
        </div>
        <div v-if="importSource" class="papers-home__selected">
          <span>{{ importSource.label }} · {{ importSource.kind === 'folder' ? importSource.files.length + ' 个文件' : (importSource.files[0].size / 1048576).toFixed(2) + ' MiB' }}</span>
          <PButton size="sm" variant="ghost" :disabled="creating" @click="clearImport">取消选择</PButton>
        </div>
        <label for="paper-project-name">项目名称</label>
        <div class="papers-home__actions">
          <PInput id="paper-project-name" v-model.trim="projectName" maxlength="100" placeholder="例如：Jailbreak Defense" required :disabled="creating" />
          <PButton type="submit" :disabled="creating || !projectName || !!exclusion">{{ creating ? '处理中…' : selectedTemplate ? '从模板创建' : importSource ? '创建并导入' : '创建' }}</PButton>
        </div>
        <div v-if="importSource" class="papers-home__main-file">
          <label for="paper-main-file">主 TeX 文件（可选）</label>
          <PInput id="paper-main-file" v-model.trim="mainFile" maxlength="255" :disabled="creating" placeholder="自动识别，例如 paper.tex" />
          <p>支持 TeX、BibTeX、样式及 PNG/JPG/PDF 资源。ZIP 最大 5 MiB，编译源文件最多 64 个、编码后总计 4 MiB。忽略常见系统和 Git 元数据。</p>
        </div>
        <section v-if="exclusion" class="papers-home__exclusion" aria-label="不支持的项目文件">
          <h3>发现 {{ exclusion.files.length }} 个不支持的文件</h3>
          <p>以下文件类型或路径暂不支持。是否将它们从本次导入中排除？原始文件夹和 ZIP 压缩包不会被修改。</p>
          <ul class="papers-home__exclusion-list">
            <li v-for="file in exclusion.files" :key="file">{{ file }}</li>
          </ul>
          <p>其余论文源码、图片和参考文献仍将正常导入。排除的文件不会出现在项目或导出的 ZIP 中。</p>
          <div class="papers-home__exclusion-actions">
            <PButton type="button" variant="secondary" :disabled="creating" @click="cancelExclusion">取消导入</PButton>
            <PButton type="button" :disabled="creating || !projectName" @click="create(true)">排除这些文件并继续导入</PButton>
          </div>
        </section>
      </form>
      <PaperGitHubTools mode="import" :account-id="auth.isAuthenticated?auth.user?.uuid||'':''" :disabled="creating||!allowed" @imported="router.push('/papers/'+$event.id)" />
       </aside>
      </div>
    </section>
  <PConfirm :show="!!confirmationMessage" title="请确认操作" :message="confirmationMessage" danger @confirm="resolveConfirmation(true)" @cancel="resolveConfirmation(false)" />
  </main>
</template>

<script setup lang="ts">
import PInput from '@/components/ui/PInput.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import { onMounted, ref, computed, nextTick } from 'vue'
import { FileText, ChevronRight, Ellipsis } from 'lucide-vue-next'
import PSelect from '@/components/ui/PSelect.vue'
import { useRouter } from 'vue-router'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import { useDetailsMenuAutoClose } from '@/composables/useDetailsMenuAutoClose'
import {usePaperConfirmation} from '@/components/papers/usePaperConfirmation'
import {useAuthStore} from '@/stores/auth'
import PButton from '@/components/ui/PButton.vue'
import { paperAccess, listPaperProjects, createPaperProject, getPaperApplication, submitPaperApplication, importPaperProject, getPaperProjectZIP, downloadPaperZIP, paperImportZIPLimit, renamePaperProject, trashPaperProject, listTrashedPaperProjects, restorePaperProject, type TrashedPaperProject, type PaperProject, type PaperApplication } from '@/api/papers'
import { packPaperFolder, packPaperTemplate, suggestPaperProjectName, unsupportedPaperFolderFiles, paperArchiveExclusion } from '@/components/papers/projectArchive'
import PaperTemplateLibrary from '@/components/papers/PaperTemplateLibrary.vue'
import PaperGitHubTools from '@/components/papers/PaperGitHubTools.vue'
import { getPaperTemplate } from '@/components/papers/templateCatalog'

defineOptions({name:'PapersHomeView'})
const router = useRouter()
const auth=useAuthStore()
const {confirmationMessage,ask,resolveConfirmation}=usePaperConfirmation()
const loading = ref(true)
const allowed = ref(false)
const creating = ref(false)
const projectName = ref('')
const projects = ref<PaperProject[]>([])
function isOwner(p:PaperProject){return p.access_role===undefined||p.access_role==='owner'}
function projectRoleLabel(p:PaperProject){return isOwner(p)?'所有者':p.access_role==='editor'?'编辑者':'阅读者'}

const query=ref('')
const projectFilter=ref<'all'|'shared'>('all')
const sortBy=ref('updated')
const sortOptions=[{value:'updated',label:'最近修改'},{value:'name',label:'名称'},{value:'created',label:'创建时间'}]
async function focusImport(){await focusCreate();zipInput.value?.click()}
const createPanel=ref<HTMLElement|null>(null)
async function focusCreate(){
 await nextTick()
 createPanel.value?.scrollIntoView?.({block:'start',behavior:'smooth'})
 createPanel.value?.querySelector<HTMLInputElement>('#paper-project-name')?.focus({preventScroll:true})
}
const visibleProjects=computed(()=>projects.value.filter(p=>(projectFilter.value==='all'||!isOwner(p))&&p.name.toLocaleLowerCase().includes(query.value.toLocaleLowerCase())).sort((a,b)=>sortBy.value==='name'?a.name.localeCompare(b.name):sortBy.value==='created'?b.created_at.localeCompare(a.created_at):b.updated_at.localeCompare(a.updated_at)))
const showTrash=ref(false),trashLoading=ref(false)
const trashed=ref<TrashedPaperProject[]>([])
const managing=ref(''),renaming=ref(''),renameValue=ref('')
async function toggleTrash(){
 showTrash.value=!showTrash.value
 if(!showTrash.value)return
 trashLoading.value=true;error.value=''
 try{trashed.value=await listTrashedPaperProjects()}catch{error.value='无法加载回收站，请重试。'}finally{trashLoading.value=false}
}
async function rename(p:PaperProject){
 if(!isOwner(p)||managing.value||!renameValue.value)return
 managing.value=p.id;error.value=''
 try{const updated=await renamePaperProject(p.id,renameValue.value,p.head_revision);projects.value=projects.value.map(x=>x.id===p.id?updated:x);renaming.value=''}
 catch{error.value='重命名失败，请刷新项目列表后重试。'}finally{managing.value=''}
}
async function deleteProject(p:PaperProject){
 if(!isOwner(p))return
 if(managing.value||!await ask('将「'+p.name+'」移入回收站？可以恢复，源码不会立即删除。',()=>[
  auth.isAuthenticated,auth.user?.uuid,allowed.value,managing.value,projects.value.find(x=>x.id===p.id),
 ])||managing.value||!allowed.value||!projects.value.some(x=>x.id===p.id&&isOwner(x)&&x.head_revision===p.head_revision))return
 managing.value=p.id;error.value=''
 try{await trashPaperProject(p.id);projects.value=projects.value.filter(x=>x.id!==p.id);renaming.value=''}
 catch{error.value='删除失败，请刷新后重试。'}finally{managing.value=''}
}
async function restore(p:TrashedPaperProject){
 if(managing.value)return
 managing.value=p.id;error.value=''
 try{const restored=await restorePaperProject(p.id);projects.value=[restored,...projects.value];trashed.value=trashed.value.filter(x=>x.id!==p.id)}
 catch{error.value='恢复失败，请检查项目数量或等待旧编译任务结束。'}finally{managing.value=''}
}

const error = ref('')
const folderInput = ref<HTMLInputElement | null>(null)
const zipInput = ref<HTMLInputElement | null>(null)
const importSource = ref<{kind:'folder'|'zip'; files:File[]; label:string} | null>(null)
const mainFile = ref('')
const showTemplates=ref(false),templateId=ref('')
const selectedTemplate=computed(()=>getPaperTemplate(templateId.value))
function chooseTemplate(id:string){
  if(creating.value)return
  const template=getPaperTemplate(id)
  if(!template)return
  if(!projectName.value||projectName.value===selectedTemplate.value?.name||projectName.value===importSource.value?.label)projectName.value=template.name
  cancelExclusion();importSource.value=null;mainFile.value='';templateId.value=id;error.value=''
}
type Exclusion = {kind:'folder'; files:string[]} | {kind:'zip'; files:string[]; confirmation:string; archive:Blob}
const exclusion = ref<Exclusion | null>(null)
function cancelExclusion() {
  exclusion.value = null
  error.value = ''
}
const exporting = ref('')
function clearImport() {
  cancelExclusion()
  importSource.value = null
  templateId.value=''
  showTemplates.value=false
  mainFile.value = ''
  error.value = ''
}
function chooseImport(event: Event, kind: 'folder'|'zip') {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  if (!files.length) return
  if (kind === 'zip' && (!/\.zip$/i.test(files[0].name) || files[0].size > paperImportZIPLimit || !files[0].size)) {
    error.value = '请选择不超过 5 MiB 的有效 ZIP 压缩包。'
    return
  }
  const name = suggestPaperProjectName(files[0], kind === 'folder')
  if (!name) { error.value = '无法识别项目名称，请改用 ZIP 导入。'; return }
  cancelExclusion()
  templateId.value=''
  showTemplates.value=false
  importSource.value = { kind, files, label: kind === 'folder' ? name : files[0].name }
  projectName.value = name
  mainFile.value = ''
  error.value = ''
}
async function exportProject(project: PaperProject) {
  if (!isOwner(project)||exporting.value) return
  exporting.value = project.id
  error.value = ''
  try { downloadPaperZIP(await getPaperProjectZIP(project.id), project.name) }
  catch { error.value = '导出失败，请检查项目权限或网络后重试。' }
  finally { exporting.value = '' }
}
const application = ref<PaperApplication | null>(null)
const reason = ref('')
const applying = ref(false)
const accessError = ref(false)
const canApply = computed(() => !application.value || (application.value.status === 'rejected' && !!application.value.reviewed_at && Date.now() - new Date(application.value.reviewed_at).getTime() >= 7 * 86400000))
async function apply(){
  if (applying.value || reason.value.length < 5) return
  applying.value=true;error.value=''
  try {application.value=await submitPaperApplication(reason.value);reason.value=''}
  catch {error.value='提交申请失败，请刷新状态后重试。'}
  finally {applying.value=false}
}
useDetailsMenuAutoClose('.papers-home__project-menu[open]')

async function load() {
  loading.value = true
  accessError.value = false
  error.value = ''
  if (!auth.isAuthenticated) {
    allowed.value = false
    projects.value = []
    application.value = null
    loading.value = false
    return
  }
  try {
    allowed.value = (await paperAccess()).allowed
    if (allowed.value) projects.value = await listPaperProjects()
    else application.value = (await getPaperApplication()).application
  } catch {
    allowed.value = false
    accessError.value = true
    error.value = '无法确认 Papers 访问权限，请稍后重试。'
  } finally {
    loading.value = false
  }
}

async function create(confirmed = false) {
  if (creating.value || !projectName.value || (confirmed ? !exclusion.value : !!exclusion.value)) return
  const acknowledged = confirmed ? exclusion.value : null
  exclusion.value = null
  creating.value = true
  error.value = ''
  let archive: Blob | undefined
  try {
    const source = importSource.value
    let project: PaperProject
    if (selectedTemplate.value) {
      archive=await packPaperTemplate(selectedTemplate.value.id)
      project=await importPaperProject(projectName.value,archive,'main.tex')
    } else if (!source) project = await createPaperProject(projectName.value)
    else {
      if (source.kind === 'folder' && !acknowledged) {
        const files = unsupportedPaperFolderFiles(source.files)
        if (files.length) {
          exclusion.value = {kind:'folder',files}
          return
        }
      }
      archive = acknowledged?.kind === 'zip' ? acknowledged.archive :
        source.kind === 'folder' ? await packPaperFolder(source.files, acknowledged?.kind === 'folder') : source.files[0]
      project = acknowledged?.kind === 'zip'
        ? await importPaperProject(projectName.value, archive, mainFile.value, acknowledged.confirmation)
        : await importPaperProject(projectName.value, archive, mainFile.value)
    }
    await router.push('/papers/' + project.id)
  } catch (cause) {
    const challenge = archive && !selectedTemplate.value && paperArchiveExclusion(cause)
    if (challenge && archive) {
      exclusion.value = {kind:'zip',...challenge,archive}
    } else {
      error.value = selectedTemplate.value ? '模板创建失败，请检查网络、访问权限和项目数量后重试。' : importSource.value ? (cause instanceof Error && cause.message ? '导入失败：' + cause.message : '导入失败，请检查 ZIP 内容。') : '创建失败。请检查项目名称、访问权限或当前项目数量。'
    }
  } finally {
    creating.value = false
  }
}

onMounted(load)
</script>


<style scoped>
.papers-home {max-width:1280px; margin-inline:auto; padding:24px clamp(14px,2.8vw,34px) 64px; color:var(--a-color-text,#20242c); min-width:0}
.papers-home__body {display:grid; gap:16px; min-width:0; container-type:inline-size}
.papers-home__dashboard {display:grid; grid-template-columns:minmax(0,1fr) minmax(300px,360px); align-items:start; gap:18px; min-width:0}
.papers-home__library,.papers-home__creation {display:flex; flex-direction:column; gap:12px; min-width:0}
.papers-home__notice,.papers-home__create,.papers-home__card {border:1px solid var(--a-color-border-soft,#d9dce2); border-radius:9px; padding:16px; background:var(--a-color-bg,#fff); min-width:0}
.papers-home__notice {max-width:760px}
.papers-home__notice p,.papers-home__empty p,.papers-home__project-info span,.papers-home__project-info time,.papers-home__create-hint {color:var(--a-color-text-secondary,#697281)}
.papers-home__notice h2,.papers-home__create h2,.papers-home__list-title h2 {font-size:1.05rem;font-weight:650;margin:0}
.papers-home__create {display:grid;gap:10px}
.papers-home__create-hint {font-size:.83rem;line-height:1.5;margin:0 0 2px}
.papers-home__create label {display:block;font-weight:550;font-size:.83rem}
.papers-home__actions {display:flex;gap:8px;align-items:flex-end}
.papers-home__actions :deep(.p-field),.papers-home__rename :deep(.p-field){flex:1;min-width:0}
.papers-home__actions>button {flex:none}
.papers-home__import-actions {display:flex;gap:6px;flex-wrap:wrap}
.papers-home__import-actions button {flex:1 1 calc(50% - 6px);min-width:0}
.papers-home__selected,.papers-home__template-selection {display:flex;gap:8px;align-items:center;justify-content:space-between;padding:9px;border:1px solid var(--a-color-border-soft,#ddd);border-radius:6px;background:var(--a-color-bg-soft,#f4f6f8);overflow-wrap:anywhere;font-size:.83rem}
.papers-home__template-selection p,.papers-home__main-file p {font-size:.8rem;color:var(--a-color-text-secondary,#697281);margin:4px 0 0;line-height:1.6}
.papers-home__main-file {display:grid;gap:6px}
.papers-home__list-heading {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.papers-home__list-title {flex:1;min-width:90px;display:flex;flex-direction:column;gap:2px}
.papers-home__list-title small {font-size:11px;color:var(--a-color-text-secondary,#64748b)}
.papers-home__list-heading :deep(.p-field) {flex:0 1 190px;min-width:120px}
.papers-home__list-heading :deep(.p-input) {min-height:var(--a-control-height-sm);font-size:13px}
.papers-home__grid {display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0}
.papers-home__card {display:flex;align-items:center;gap:12px;padding:11px 12px;min-width:0}
.papers-home__card:hover {border-color:var(--a-color-text-secondary,#64748b)}
.papers-home__project-link {flex:1;min-width:0;display:flex;align-items:center;gap:10px;color:inherit;text-decoration:none}
.papers-home__project-icon {flex:none;display:grid;place-items:center;width:38px;height:43px;border:1px solid var(--a-color-border-soft,#ddd);border-radius:7px;background:var(--a-color-bg-soft,#f4f6f8);color:var(--a-color-primary,#26784b)}
.papers-home__project-info {display:grid;gap:3px;min-width:0;flex:1}
.papers-home__project-info strong {font-size:14px;font-weight:650;overflow-wrap:anywhere}
.papers-home__project-info span,.papers-home__project-info time {font-size:11px;overflow-wrap:anywhere}
.papers-home__project-link:hover strong {color:var(--a-color-primary,#26784b)}
.papers-home__project-chevron {flex:none;color:var(--a-color-text-secondary,#64748b)}
.papers-home__project-actions,.papers-home__trash-row,.papers-home__rename {display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
.papers-home__project-actions button {font-size:11px}
.papers-home__trash-row {justify-content:space-between;padding:8px 0;border-top:1px solid var(--a-color-border-soft,#ddd);overflow-wrap:anywhere}
.papers-home__rename {flex:1 1 200px}
.papers-home__empty {min-height:170px;display:grid;place-items:center;place-content:center;gap:8px;padding:20px;text-align:center;border:1px solid var(--a-color-border-soft,#ddd);border-radius:9px;color:var(--a-color-text-secondary,#64748b)}
.papers-home__empty p {font-size:13px;margin:0}
.papers-home__error {color:var(--a-color-danger,#b91c1c);font-size:13px;overflow-wrap:anywhere;margin:0}
.papers-home__apply {display:grid;gap:10px;margin-top:16px;max-width:620px}
.papers-home__exclusion {display:grid;gap:10px;padding:12px;border:1px solid var(--a-color-border-soft,#d9dce2);border-radius:8px;background:var(--a-color-bg-soft,#f4f6f8)}
.papers-home__exclusion h3 {font-size:.93rem;font-weight:650;margin:0}
.papers-home__exclusion p {font-size:.83rem;line-height:1.6;margin:0;color:var(--a-color-text-secondary,#697281)}
.papers-home__exclusion-list {max-height:220px;overflow:auto;margin:0;padding-left:22px;font-size:.83rem;line-height:1.7;overflow-wrap:anywhere}
.papers-home__exclusion-actions {display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.papers-home__dashboard.templates-open {grid-template-columns:minmax(0,1fr)}
.papers-home__dashboard.templates-open .papers-home__creation {grid-row:1}
.papers-home__dashboard.templates-open .papers-home__import-actions button {flex:0 1 auto}
.papers-home__creation :deep(.paper-github) {background:var(--a-color-bg,#fff)}
@container(max-width:930px) {.papers-home__card {flex-wrap:wrap;gap:6px}.papers-home__project-link{flex-basis:100%}.papers-home__project-actions{padding-left:48px}}
@container(max-width:720px) {.papers-home__dashboard {grid-template-columns:minmax(0,1fr)}.papers-home__list-heading :deep(.p-field){flex:1 1 100%;order:2}.papers-home__card {padding:10px}.papers-home__project-actions {padding-left:0}.papers-home__import-actions button {flex:0 1 auto}}
@media(max-width:480px) {.papers-home {padding-top:16px}.papers-home__actions {flex-direction:column;align-items:stretch}.papers-home__actions>button {width:100%}}
.papers-home__grid{gap:0;border-top:1px solid var(--a-color-border-soft,#ddd)}
.papers-home__card{border-width:0 0 1px;border-radius:0;padding:12px 6px;gap:8px;background:transparent}
.papers-home__card:hover{background:var(--a-color-bg-soft,#f4f6f8);border-color:var(--a-color-border-soft,#ddd)}
.papers-home__project-icon{border:0;background:none;width:28px;height:30px}
.papers-home__filters{display:flex;gap:8px}
.papers-home__filters button[aria-pressed="true"]{color:var(--a-color-primary);background:var(--a-color-bg-soft)}
.papers-home__project-menu{position:relative;flex:none}
.papers-home__project-menu summary{list-style:none;cursor:pointer;padding:6px;color:var(--a-color-text-secondary)}
.papers-home__project-menu summary::-webkit-details-marker{display:none}
.papers-home__project-menu .papers-home__project-actions{position:absolute;right:0;top:100%;z-index:4;min-width:128px;padding:5px;background:var(--a-color-bg,#fff);border:1px solid var(--a-color-border-soft,#ddd);border-radius:4px;display:grid}
.papers-home__project-menu .papers-home__project-actions button{justify-content:flex-start}
.papers-home__list-heading :deep(.p-select){max-width:140px}
@container(max-width:930px){.papers-home__project-link{flex-basis:auto}.papers-home__card{flex-wrap:nowrap}}
</style>
