<template>
  <main class="papers-workspace" :class="{ 'papers-workspace--compact': compactLayout, 'papers-workspace--rail': desktopRail, 'papers-workspace--focus': focusMode }">
    <header class="papers-workspace__header">
      <RouterLink to="/papers" class="papers-workspace__back" title="返回我的论文" aria-label="返回我的论文"><ArrowLeft :size="16" aria-hidden="true"/><span>我的论文</span></RouterLink>
      <div class="papers-workspace__project-title"><strong :title="project?.name">{{ project?.name || '论文工作台' }}</strong><span v-if="project" class="papers-workspace__project-meta">{{roleLabel}}</span></div>
      <span class="papers-workspace__status papers-workspace__save-state" role="status" :title="saveStatus">
        <CloudCheck v-if="saveStatus==='已保存'" :size="16" aria-hidden="true"/><span v-else class="papers-workspace__save-dot" aria-hidden="true"/><span>{{saveStatus}}</span>
      </span>
      <div class="papers-workspace__header-actions">
        <PButton v-if="project&&!loading&&!error&&ownerAccess" size="sm" variant="ghost" type="button" :disabled="activeFile?.kind!=='text'||(collaborationOpen&&!aiSharedState?.ready)" :aria-pressed="aiPanelOpen" @click="toggleTool('ai')" aria-label="AI 助手" title="AI 助手"><Sparkles :size="18" aria-hidden="true"/></PButton>
        <details class="papers-workspace__menu" ref="layoutMenu">
          <summary aria-label="布局" title="布局"><Columns2 :size="18" aria-hidden="true"/><ChevronDown :size="11" aria-hidden="true"/></summary>
          <div class="papers-workspace__menu-list" @click="closeHeaderMenus">
            <PButton size="sm" variant="ghost" type="button" aria-label="文件栏" :aria-pressed="showFiles" @click="toggleFilePane"><PanelLeft :size="16"/> 文件栏</PButton>
            <PButton v-if="!compactLayout" size="sm" variant="ghost" type="button" aria-label="分栏" :aria-pressed="layoutMode==='split'" @click="setWorkspaceLayout('split')"><Columns2 :size="16"/> 分栏</PButton>
            <PButton size="sm" variant="ghost" type="button" aria-label="源码" :aria-pressed="layoutMode==='editor'" @click="setWorkspaceLayout('editor')"><FileCode :size="16"/> 源码</PButton>
            <PButton size="sm" variant="ghost" type="button" aria-label="预览" :aria-pressed="layoutMode==='pdf'" @click="setWorkspaceLayout('pdf')"><FileOutput :size="16"/> 预览</PButton>
            <PButton v-if="!compactLayout" size="sm" variant="ghost" type="button" :disabled="!focusMode&&(auxiliaryOpen||collaborationOpen||!project||loading||!!error)" :aria-label="focusMode?'退出专注模式':'专注模式'" @click="toggleFocus"><Maximize2 :size="16"/> {{focusMode?'退出专注模式':'专注模式'}}</PButton>
          </div>
        </details>
        <PButton v-if="!collaborationOpen&&activeFile?.kind==='text'&&accountId" size="sm" variant="ghost" type="button" :disabled="!canStartCollaboration" :title="collaborationGateMessage||'实时协作'" aria-label="实时协作" @click="startCollaboration"><Users :size="18" aria-hidden="true"/></PButton>
        <PButton v-if="ownerAccess" type="button" size="sm" :disabled="collaborationOpen||memberMutating||snapshotMutating" @click="toggleTool('members')">分享</PButton>
        <details v-if="project&&!loading&&!error" ref="moreMenu" class="papers-workspace__menu">
          <summary aria-label="更多项目操作" title="更多项目操作"><Ellipsis :size="19" aria-hidden="true"/></summary>
          <div class="papers-workspace__menu-list" @click="closeHeaderMenus">
            <PButton size="sm" variant="ghost" type="button" :disabled="!canSwitchWorkspaceFile" @click="openQuick"><Search :size="16"/> 快速打开文件</PButton>
            <PButton v-if="writeAccess&&!collaborationOpen" size="sm" variant="ghost" type="button" :disabled="!activeFile||activeFile.kind!=='text'||saving" @click="saveNow"><Save :size="16"/> 保存</PButton>
            <PButton v-if="ownerAccess" size="sm" variant="ghost" type="button" :disabled="collaborationOpen||exporting||saving" @click="exportProject"><Download :size="16"/> 导出 ZIP</PButton>
            <PButton v-if="ownerAccess&&!collaborationOpen" size="sm" variant="ghost" type="button" @click="toggleTool('git')"><GitBranch :size="16"/> GitHub</PButton>
            <PButton v-if="ownerAccess&&!collaborationOpen" size="sm" variant="ghost" type="button" @click="toggleTool('submission')"><ClipboardCheck :size="16"/> 投稿检查</PButton>
            <PButton v-if="ownerAccess&&compileEnabled&&!collaborationOpen" size="sm" variant="ghost" type="button" aria-label="编译记录" @click="toggleTool('compileHistory')"><History :size="16"/> 编译记录</PButton>
            <PButton v-if="!collaborationOpen" size="sm" variant="ghost" type="button" :disabled="snapshotMutating" @click="toggleTool('drafts')"><FileClock :size="16"/> 草稿恢复{{draftRows.length?' ('+draftRows.length+')':''}}</PButton>
            <PButton v-if="!collaborationOpen" size="sm" variant="ghost" type="button" :disabled="switchingFile||navigating||saving||uploadBusy||snapshotMutating||memberMutating||compiling||hasActiveCompile" @click="refreshServerProject"><RefreshCw :size="16"/> 刷新项目</PButton>
            <PButton v-if="!collaborationOpen" size="sm" variant="ghost" type="button" @click="toggleTool('members')"><Users :size="16"/> 项目成员</PButton>
            <PButton v-if="ownerAccess&&compileEnabled&&(layoutMode==='editor'||sideToolOpen)" size="sm" type="button" variant="ghost" :disabled="compiling||saving||switchingFile||navigating||uploadBusy||snapshotMutating||memberMutating||hasActiveCompile||aiRepairActive||aiApplying||(collaborationOpen&&collaborationRevision===null)" @click="compileAndShowPDF"><FileOutput :size="16"/> 编译</PButton>
          </div>
        </details>
      </div>
    </header>
    <nav v-if="project&&!loading&&!error&&!focusMode" class="papers-workspace__toolnav papers-workspace__activity-rail" aria-label="项目工具">
      <PButton size="sm" variant="ghost" type="button" :aria-pressed="showFiles&&!leftToolOpen" aria-label="资源管理器" title="资源管理器" @click="openExplorer"><FolderTree :size="20" aria-hidden="true"/></PButton>
      <PButton size="sm" variant="ghost" type="button" :disabled="collaborationOpen" :aria-pressed="toolMode==='search'&&showFiles" aria-label="全项目搜索" title="全项目搜索" @click="toggleTool('search')"><Search :size="20" aria-hidden="true"/></PButton>
      <PButton v-if="ownerAccess" size="sm" variant="ghost" type="button" :disabled="collaborationOpen" :aria-pressed="(toolMode==='history'||toolMode==='snapshots')&&showFiles" aria-label="版本历史" title="版本历史" @click="toggleTool('history')"><History :size="20" aria-hidden="true"/></PButton>
      <PButton size="sm" variant="ghost" type="button" class="papers-workspace__settings-button" :disabled="aiApplying||snapshotMutating||memberMutating" aria-label="设置" title="设置" @click="settingsOpen=true"><Settings :size="20" aria-hidden="true"/></PButton>
    </nav>
    <p v-if="loading" class="papers-workspace__message">正在打开项目...</p>
    <p v-else-if="error" role="alert" class="papers-workspace__error">{{ error }}</p>
    <div v-else ref="workspaceRoot" class="papers-workspace__content" :class="{ 'files-hidden': !showFiles, 'editor-only': layoutMode === 'editor', 'pdf-only': layoutMode === 'pdf', 'ai-expanded': aiPanelOpen&&aiExpanded, 'tool-open': sideToolOpen, 'ai-open': aiPanelOpen, 'ai-collapsed': aiPanelOpen&&aiCollapsed }" :style="{ '--preview-grow': previewWidth, '--editor-grow': 100-previewWidth, '--files-width': filesWidth+'px', '--ai-width': aiWidth+'px', '--outline-height': outlineHeight+'%' }">
      <button v-if="compactLayout && showFiles" type="button" class="papers-workspace__files-backdrop" aria-label="关闭文件栏" @click="showFiles=false" />
      <aside class="papers-workspace__files" :class="{'papers-workspace__files--dropping':draggingFiles}" aria-label="论文文件" @dragenter="onFigureDragOver" @dragover="onFigureDragOver" @dragleave="onFigureDragLeave" @drop="onFigureDrop">
        <div v-show="!leftToolOpen" class="papers-workspace__explorer">
        <div class="papers-workspace__files-heading"><h2>资源管理器</h2><div v-if="ownerAccess&&!collaborationOpen" class="papers-workspace__file-actions">
          <PButton size="sm" variant="secondary" type="button" aria-label="新建文本文件" title="新建文本文件" :aria-expanded="fileAction==='create'" :disabled="!canManageFileTree" @click="fileAction==='create'?fileAction='':startCreateFile()"><FilePlus :size="16" aria-hidden="true" /><span class="papers-workspace__sr">新建</span></PButton>
          <PButton size="sm" variant="secondary" type="button" aria-label="上传文件" title="上传文件" :aria-expanded="fileAction==='upload'" :disabled="!canManageFileTree" @click="fileAction==='upload'?fileAction='':startUploadFile()"><Upload :size="16" aria-hidden="true" /><span class="papers-workspace__sr">上传</span></PButton>
          <details class="papers-workspace__menu papers-workspace__file-extra"><summary aria-label="更多文件操作" title="更多文件操作"><Ellipsis :size="16"/></summary><div class="papers-workspace__menu-list"><PButton size="sm" variant="ghost" type="button" @click="toggleTool('references')"><BookOpen :size="16"/> 文献导入</PButton><PButton size="sm" variant="ghost" type="button" @click="toggleTool('figures')"><ImageIcon :size="16"/> 插图管理</PButton></div></details>
        </div><PButton size="sm" variant="secondary" type="button" class="papers-workspace__close-files" aria-label="关闭文件面板" @click="showFiles=false"><PanelLeftClose :size="15" aria-hidden="true" /></PButton></div>
        <div class="papers-workspace__tree" aria-label="文件列表">
        <p v-if="!visibleTreeRows.length" class="papers-workspace__tree-empty">没有匹配的文件</p>
        <div v-for="entry in visibleTreeRows" :key="entry.key" class="papers-workspace__file-row" :style="{paddingLeft:Math.min(entry.depth,8)*10+'px'}">
          <template v-if="entry.kind==='folder'"><PButton size="sm" variant="ghost" type="button" class="papers-workspace__folder" :aria-expanded="!!fileFilter||!closedFolders.has(entry.path)" :disabled="!!fileFilter" @contextmenu.prevent="openFolderMenu(entry.path)" @dragover="folderDragOver" @drop="dropIntoFolder($event,entry.path)" @click="selectedDirectory=entry.path;toggleFolder(entry.path)"><ChevronRight v-if="!fileFilter&&closedFolders.has(entry.path)" :size="12" aria-hidden="true" /><ChevronDown v-else :size="12" aria-hidden="true" /><PaperFileIcon :path="entry.path" folder :expanded="!closedFolders.has(entry.path)" /><span class="papers-workspace__filename">{{ entry.name }}</span></PButton><PButton v-if="ownerAccess&&!collaborationOpen" size="sm" variant="ghost" type="button" class="papers-workspace__file-menu" :aria-label="'管理目录 '+entry.path" :disabled="!canManageFileTree" @click="openFolderMenu(entry.path)"><Ellipsis :size="16"/></PButton></template>
          <template v-else>
            <PButton size="sm" variant="ghost" type="button" :draggable="canManageFileTree&&entry.file.id!==project?.main_file_id" @dragstart="beginFileDrag($event,entry.file)" @dragend="draggedFile=null" @keydown.f2.stop.prevent="openFileMenu(entry.file,true)" @contextmenu.prevent="openFileMenu(entry.file)" :title="entry.path" :class="{active:activeFile?.id===entry.file.id}" :disabled="!canChooseTreeFile" @click="selectedDirectory=entry.path.split('/').slice(0,-1).join('/');selectTreeFile(entry.file)"><PaperFileIcon :path="entry.path" /><span class="papers-workspace__filename">{{ entry.name }}</span></PButton>
            <PButton size="sm" variant="ghost" v-if="ownerAccess&&!collaborationOpen" type="button" class="papers-workspace__file-menu" :aria-label="'管理 '+entry.path" :disabled="uploadBusy||navigating||switchingFile" @click="openFileMenu(entry.file)"><Ellipsis :size="16"/></PButton>
          </template>
        </div>
        </div>
        <div v-if="ownerAccess&&!collaborationOpen&&managedFolder" class="papers-workspace__manage">
          <strong>{{managedFolder}}</strong>
          <PButton size="sm" variant="secondary" :disabled="!canManageFileTree" @click="startCreateFile(managedFolder)">在此新建文件</PButton>
          <PButton size="sm" variant="secondary" :disabled="!canManageFileTree" @click="startUploadFile(managedFolder)">上传到此目录</PButton>
          <PButton size="sm" variant="ghost" @click="copyRelativePath(managedFolder)">复制相对路径</PButton>
          <template v-if="folderManagementV2">
           <PInput v-model.trim="managedPath" label="新目录路径" maxlength="512" @keydown.enter.prevent="manageFolder('rename_folder')" @keydown.esc.prevent="managedFolder=''"/>
           <PButton size="sm" variant="secondary" :disabled="!canManageFileTree||!managedPath||managedPath===managedFolder" @click="manageFolder('rename_folder')">重命名 / 移动目录</PButton>
           <PButton size="sm" variant="danger" :disabled="!canManageFileTree" @click="manageFolder('delete_folder')">删除目录</PButton>
          </template>
          <PButton size="sm" variant="ghost" @click="managedFolder=''">关闭</PButton>
        </div>
        <div v-if="ownerAccess&&!collaborationOpen&&managedFile" class="papers-workspace__manage">
          <strong>{{ managedFile.path }}</strong>
          <label>新路径<PInput v-model.trim="managedPath" maxlength="512" aria-label="文件新路径" @keydown.enter.prevent="changeFile('rename')" @keydown.esc.prevent="managedFile=null" /></label>
          <PButton size="sm" variant="secondary" :disabled="uploadBusy||!managedPath||managedPath===managedFile.path" @click="changeFile('rename')">重命名 / 移动</PButton>
          <PButton size="sm" variant="ghost" :disabled="!canManageFileTree" @click="copyRelativePath(managedFile.path)">复制相对路径</PButton>
          <PButton size="sm" variant="ghost" :disabled="!canManageFileTree" @click="downloadProjectFile(managedFile)">下载文件</PButton>
          <template v-if="folderManagementV2">
           <PButton v-if="managedPath===managedFile.path" size="sm" variant="ghost" :disabled="!canManageFileTree" @click="suggestCopyPath(managedFile)">生成副本路径</PButton>
           <PButton v-else size="sm" variant="secondary" :disabled="!canManageFileTree||!managedPath" @click="changeFile('copy')">复制文件到此路径</PButton>
          </template>
          <PButton v-if="managedFile.kind==='text'&&/^[^/]+\.tex$/i.test(managedFile.path)&&managedFile.id!==project?.main_file_id" size="sm" variant="secondary" :disabled="uploadBusy" @click="changeFile('set_main')">设为主文件</PButton>
          <PButton v-if="managedFile.id!==project?.main_file_id" size="sm" variant="secondary" :disabled="uploadBusy" @click="changeFile('delete')">删除文件</PButton>
          <PButton size="sm" variant="ghost" :disabled="addingFile" @click="managedFile=null">关闭</PButton>
        </div>
        <div v-if="ownerAccess&&!collaborationOpen" v-show="fileAction==='upload'" class="papers-workspace__manage">
          <label>上传到目录（可选）<PInput v-model.trim="uploadDir" placeholder="figures" maxlength="255" /></label>
          <input ref="uploadInput" type="file" multiple hidden :disabled="uploadBusy" @change="uploadFiles" />
          <PButton size="sm" variant="secondary" :disabled="uploadBusy||switchingFile||navigating" @click="uploadInput?.click()">{{ uploadBusy?'处理中…':'上传文件' }}</PButton>
          <div class="papers-workspace__drop-zone" :class="{'active':draggingFiles}" aria-label="图片拖放上传区域">
            <strong>{{ draggingFiles?'松开鼠标上传插图':'拖放图片至此' }}</strong>
            <small>PNG、JPEG、PDF · {{ uploadDir.trim()||'figures' }}/</small>
          </div>
        </div>
        <form v-if="ownerAccess&&!collaborationOpen" v-show="fileAction==='create'" class="papers-workspace__add" @submit.prevent="addFile">
          <label for="papers-new-file">新建文本文件</label>
          <PInput id="papers-new-file" v-model.trim="newFilePath" placeholder="chapters/intro.tex" maxlength="512" required @keydown.esc.prevent="fileAction=''" />
          <PButton type="submit" size="sm" :disabled="!newFilePath || uploadBusy || switchingFile || navigating">添加文件</PButton>
        </form>
        <p v-if="fileError" class="papers-workspace__error" role="alert">{{ fileError }}</p>
        <p v-if="fileNotice" role="status" class="papers-workspace__message">{{fileNotice}}</p>
        </div>
        <div v-show="leftToolOpen" ref="leftToolHost" class="papers-workspace__left-tool-host"></div>
        <div v-if="outlineOpen&&!collaborationOpen" class="papers-workspace__outline-divider" role="separator" aria-label="调整大纲高度" aria-orientation="horizontal" tabindex="0" :aria-valuenow="outlineHeight" @pointerdown="beginOutlineResize" @pointermove="moveOutlineResize" @pointerup="endOutlineResize" @pointercancel="endOutlineResize" @lostpointercapture="endOutlineResize" @keydown.up.prevent="resizeOutline(outlineHeight+5)" @keydown.down.prevent="resizeOutline(outlineHeight-5)"/>
        <section v-if="!collaborationOpen" class="papers-workspace__outline papers-workspace__outline-fixed" :class="{collapsed:!outlineOpen}" aria-label="论文结构大纲">
          <div class="papers-workspace__files-heading"><PButton size="sm" variant="ghost" type="button" :aria-expanded="outlineOpen" aria-label="大纲" @click="toggleOutline"><ChevronDown v-if="outlineOpen" :size="14"/><ChevronRight v-else :size="14"/> 大纲</PButton><span class="papers-workspace__flex-spacer"/><PButton v-if="outlineOpen" size="sm" variant="ghost" type="button" aria-label="刷新全项目大纲" title="读取或刷新全项目大纲" :disabled="outlineLoading" @click="loadOutline"><RefreshCw :size="14"/></PButton></div>
          <div v-show="outlineOpen" class="papers-workspace__outline-scroll">
            <p v-if="outlineLoading&&!outlineRows.length">正在读取章节…</p>
            <p v-else-if="!outlineRows.length">未找到章节标题。</p>
            <small v-if="!outlineFull" class="papers-workspace__outline-hint">当前文件 · <PButton size="sm" variant="ghost" type="button" @click="loadOutline">读取全项目大纲</PButton></small>
            <PButton size="sm" variant="ghost" v-for="item in outlineRows" :key="item.fileId+':'+item.line+':'+item.title" type="button" :style="{paddingLeft:Math.max(0,item.level-1)*10+'px'}" :title="item.path+':'+item.line" :class="{active:activeOutline===item}" @click="jumpOutline(item)">{{item.title}}</PButton>
          </div>
        </section>
      </aside>
      <div v-if="showFiles&&!compactLayout" class="papers-workspace__files-divider" role="separator" aria-label="调整文件栏宽度" aria-orientation="vertical" tabindex="0" :aria-valuenow="filesWidth" title="拖动调整宽度，双击恢复默认" @dblclick="resetPanelWidths" @pointerdown="beginFilesResize" @pointermove="moveFilesResize" @pointerup="endFilesResize" @pointercancel="endFilesResize" @lostpointercapture="endFilesResize" @keydown.left.prevent="resizeFiles(filesWidth-16)" @keydown.right.prevent="resizeFiles(filesWidth+16)" />
      <div ref="sourceColumn" class="papers-workspace__editor-column" :style="{'--ai-height':aiHeight+'%'}">
      <section class="papers-workspace__editor" aria-label="源码编辑">
        <nav v-if="openTabs.length" class="papers-workspace__tabs" aria-label="已打开文件">
          <div v-for="file in openTabs" :key="file.id" class="papers-workspace__tab" :class="{active:file.id===activeFile?.id}">
            <PButton type="button" size="sm" variant="ghost" :aria-label="'切换到 '+file.path" :title="'切换到 '+file.path" :aria-current="file.id===activeFile?.id?'page':undefined" :disabled="!canSwitchWorkspaceFile" @click="openWorkspaceFile(file)">
              <PaperFileIcon :path="file.path" />
              <span>{{file.path.split('/').at(-1)}}</span><span v-if="file.id===activeFile?.id&&file.kind==='text'&&draft!==activeFile?.content" class="papers-workspace__dirty" aria-label="未保存">●</span>
            </PButton>
            <PButton v-if="openTabs.length>1" type="button" size="sm" variant="ghost" class="papers-workspace__tab-close" :aria-label="'关闭标签 '+file.path" :title="'关闭标签 '+file.path" :disabled="!canSwitchWorkspaceFile" @click="closeWorkspaceTab(file)"><X :size="12" aria-hidden="true" /></PButton>
          </div>
          <PButton class="papers-workspace__tab-add" type="button" size="sm" variant="ghost" aria-label="快速查找其他文件" title="快速打开 (Ctrl/Cmd+P)" :disabled="!canSwitchWorkspaceFile" @click="openQuick"><Plus :size="15" aria-hidden="true"/></PButton>
        </nav>
        <div class="papers-workspace__editor-header">
          <span :title="activeFile?.path">{{ activeFile?.path || '请选择文件' }}</span>
          <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync papers-workspace__editor-icon" aria-label="定位 PDF" title="定位当前源码行对应的 PDF 内容 (Ctrl/Cmd+Shift+J)" :disabled="!syncReady || activeFile?.kind !== 'text'" @click="jumpToPDF"><ArrowRight :size="15" aria-hidden="true"/><span class="papers-workspace__sr">定位 PDF →</span></PButton>
          <PButton v-if="collaborationOpen&&ownerAccess" type="button" size="sm" variant="secondary" :disabled="snapshotMutating||compiling" @click="toggleTool('snapshots')">项目快照</PButton>
        </div>
        <p v-if="!collaborationOpen&&collaborationScope&&collaborationGateMessage" class="papers-workspace__stale" role="status">{{ collaborationGateMessage }} <PButton size="sm" variant="ghost" v-if="collaborationGate.scope===collaborationScope&&collaborationGate.state==='unavailable'" type="button" class="papers-workspace__sync" :disabled="navigating||switchingFile" @click="checkCollaborationCapability">重新检查</PButton></p>

        <p v-if="!ownerAccess&&!collaborationOpen" class="papers-workspace__stale" role="status">{{ writeAccess?(collaborationGate.state==='available'?'共享编辑：普通保存会检查文件版本；可使用实时协作。':'共享编辑：保存时检查文件版本，暂不支持实时共同编辑。'):'共享阅读：当前账号无编辑权限。' }}</p>
        <p v-if="refreshMessage" class="papers-workspace__stale" role="status">{{ refreshMessage }}</p>


        <section v-if="aiEditorReview" class="papers-workspace__source-review" aria-label="源码修改差异">
          <div><strong>{{aiEditorReview.path}}</strong><PButton size="sm" variant="ghost" type="button" @click="clearEditorReview">返回源码</PButton></div>
          <PaperAIDiff :before="aiEditorReview.before" :after="aiEditorReview.after"/>
          <small>仅预览，尚未写入。请在 AI 对话中确认或丢弃。</small>
        </section>
        <PaperCollaborationPanel v-if="collaborationOpen&&activeFile?.kind==='text'&&collaborationAccount===accountId" :key="projectId+':'+activeFile.id+':'+accountId" ref="collaborationRef" :editor-preferences="editorPreferences" :project-id="projectId" :file="activeFile" :role="ownerAccess?'owner':writeAccess?'editor':'viewer'" :account-id="accountId" :citations="citationKeys" :completion-files="files" :project-symbols="getCompletionSymbols" :operation-busy="snapshotMutating||compiling" @confirmed="onCollaborationConfirmed" @ai-state="onCollaborationAIState" @exit="exitCollaboration" @unavailable="onCollaborationUnavailable" />
        <LatexEditor v-else-if="!collaborationOpen&&activeFile?.kind === 'text'" :key="activeFile.id" ref="editorRef" :editor-preferences="editorPreferences" :polish-enabled="ownerAccess&&!collaborationOpen&&!aiApplying&&!aiRepairActive" @polish-selection="openPolish"  :model-value="draft" @update:model-value="updateDraft" :citations="citationKeys" :file-path="activeFile.path" :completion-files="files" :project-symbols="getCompletionSymbols" :check-project-references="writeAccess&&(activeFile.project_head_revision??0)<=(project?.head_revision??0)?checkProjectReferences:undefined" :compile-diagnostics="currentFileCompileDiagnostics" :readonly="!writeAccess || switchingFile || navigating || addingFile" @cursor-line="cursorLine=$event" @show-pdf="jumpToPDF" />
        <PaperAssetPreview v-else-if="activeFile?.kind === 'binary'" :key="activeFile.id+':'+activeFile.revision" :file="activeFile" />
        <p v-else class="papers-workspace__message">在左侧选择一个文件开始编辑。</p>
        <p v-if="draftWarning" class="papers-workspace__error" role="alert">{{ draftWarning }} <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync" @click="toggleTool('drafts')">草稿管理</PButton></p>
        <p v-if="exportError" class="papers-workspace__error" role="alert">{{ exportError }}</p>
        <p v-if="saveError" class="papers-workspace__error" role="alert">
          {{ saveError }} 当前输入已保留。
          <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync" @click="copyDraft">复制当前源码</PButton>
          <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync" :disabled="saving" @click="saveNow">重试保存</PButton>
        </p>
      </section>

      </div>
      <div v-if="layoutMode === 'split'&&!compactLayout" class="papers-workspace__divider" role="separator" aria-label="调整编辑器和预览宽度" aria-orientation="vertical" tabindex="0" :aria-valuenow="Math.round(previewWidth)" title="拖动调整宽度，双击恢复默认" @dblclick="resetPanelWidths" @pointerdown="beginResize" @pointermove="resizeMove" @pointerup="endResize" @pointercancel="endResize" @lostpointercapture="endResize" @keydown.left.prevent="resizePreview(previewWidth+3)" @keydown.right.prevent="resizePreview(previewWidth-3)" />

      <Teleport :to="leftToolHost||'body'" :disabled="!leftToolOpen||!leftToolHost">
      <aside v-if="projectToolOpen" class="papers-workspace__tools-panel" :class="leftToolOpen?'papers-workspace__tools-left':'papers-workspace__preview'" aria-label="项目工具工作区">
        <section v-if="projectToolOpen" class="papers-workspace__toolpanel" :aria-label="toolMode==='search'?'项目搜索':toolMode==='references'?'参考文献':toolMode==='figures'?'插图管理':toolMode==='snapshots'?'项目快照':toolMode==='drafts'?'草稿恢复':toolMode==='members'?'项目成员':toolMode==='submission'?'投稿检查':toolMode==='git'?'GitHub':toolMode==='compileHistory'?'编译记录':'文件历史'">
          <div class="papers-workspace__tool-heading">
            <strong>{{ toolMode==='search'?'全项目搜索与替换':toolMode==='references'?'参考文献库':toolMode==='figures'?'插图管理':toolMode==='snapshots'?'项目快照':toolMode==='drafts'?'草稿恢复':toolMode==='members'?'项目成员':toolMode==='submission'?'投稿前检查':toolMode==='git'?'GitHub 分支发布':toolMode==='compileHistory'?'编译记录':'当前文件版本历史' }}</strong>
            <PButton size="sm" variant="ghost" v-if="['search','references','history','snapshots','drafts','members'].includes(toolMode)" type="button" class="papers-workspace__sync"  :disabled="toolBusy||snapshotMutating||memberMutating" @click="refreshTool">刷新</PButton>
            <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync" :disabled="snapshotMutating||memberMutating" @click="closeProjectTool">关闭</PButton>
          </div>
          <div v-if="toolMode==='history'||toolMode==='snapshots'" class="papers-workspace__history-switch">
            <PButton size="sm" type="button" :variant="toolMode==='history'?'primary':'ghost'" @click="toolMode!=='history'&&toggleTool('history')">当前文件</PButton>
            <PButton size="sm" type="button" :variant="toolMode==='snapshots'?'primary':'ghost'" @click="toolMode!=='snapshots'&&toggleTool('snapshots')">项目历史</PButton>
          </div>
          <div class="papers-workspace__tool-body">
          <p v-if="toolError" role="alert" class="papers-workspace__error">{{ toolError }}</p>
          <p v-if="toolBusy" role="status">正在读取…</p>
          <template v-if="toolMode==='search'">
            <div class="papers-workspace__search-input"><PButton v-if="ownerAccess" size="sm" variant="ghost" type="button" aria-label="展开替换" :aria-expanded="replaceOpen" @click="replaceOpen=!replaceOpen"><ChevronDown v-if="replaceOpen" :size="14"/><ChevronRight v-else :size="14"/></PButton><PInput v-model="searchQuery" :aria-label="searchCase?'查找（区分大小写）':'查找（不区分大小写）'" maxlength="250" placeholder="查找文本…" /></div>
            <div class="papers-workspace__search-options">
              <PButton size="sm" variant="ghost" type="button" :aria-pressed="searchCase" aria-label="区分大小写" title="区分大小写" @click="searchCase=!searchCase">Aa</PButton>
              <PButton size="sm" variant="ghost" type="button" :aria-pressed="searchWhole" aria-label="全词匹配" title="全词匹配" @click="searchWhole=!searchWhole">全词</PButton>
              <PButton size="sm" variant="ghost" type="button" :aria-pressed="searchRegex" aria-label="正则表达式" title="正则表达式（单行）" @click="searchRegex=!searchRegex">.*</PButton>
              <PButton size="sm" variant="ghost" type="button" :aria-expanded="searchFilters" @click="searchFilters=!searchFilters">范围</PButton>
            </div>
            <template v-if="searchFilters"><PInput v-model.trim="searchInclude" label="包含路径" placeholder="sections/, .tex" maxlength="200"/><PInput v-model.trim="searchExclude" label="排除路径" placeholder="appendix/, .bib" maxlength="200"/><small>逗号分隔路径片段，不区分大小写。</small></template>
            <label v-if="ownerAccess" v-show="replaceOpen">替换为<PInput v-model="replaceQuery" maxlength="1000" placeholder="留空表示删除匹配文字" /></label>
            <small v-if="searchRegex">单行正则；替换文本按原样插入。</small>
            <p v-if="regexError" role="alert" class="papers-workspace__error">{{regexError}}</p>
            <p v-else-if="regexBusy" role="status">正在匹配…</p>
            <template v-else>
             <p v-if="!searchReady">项目版本已变化，请刷新搜索。</p>
             <p v-else>{{ searchResult.total }} 处匹配<span v-if="searchResult.total>200">（显示前 200 处）</span></p>
             <small v-if="searchStale&&searchReady">包含当前未保存稿；保存后可执行替换。</small>
            </template>
            <PButton v-if="ownerAccess" v-show="replaceOpen" size="sm" variant="secondary" :disabled="!canReplaceSearch" @click="replaceProject()">全部替换</PButton>
            <div v-for="group in searchGroups" :key="group.fileId" class="papers-workspace__search-group">
             <div class="papers-workspace__search-group-heading"><PaperFileIcon :path="group.path"/><strong :title="group.path">{{group.path}}</strong><PButton v-if="ownerAccess&&replaceOpen" type="button" size="sm" variant="ghost" :disabled="!canReplaceSearch" title="替换此文件的匹配项" @click="replaceProject({fileId:group.fileId})">替换</PButton></div>
             <div v-for="(hit,index) in group.matches" :key="hit.offset+':'+index" class="papers-workspace__search-hit">
              <PButton size="sm" variant="ghost" type="button" class="papers-workspace__toolrow" :disabled="!searchReady" @click="jumpSearch(hit)"><strong>{{ hit.path }}:{{ hit.line }}:{{ hit.column }}</strong><code>{{hit.before}}<mark>{{hit.matched}}</mark>{{hit.after}}</code></PButton>
              <PButton v-if="ownerAccess&&replaceOpen" type="button" size="sm" variant="ghost" :disabled="!canReplaceSearch" aria-label="替换此处" title="替换此处" @click="replaceProject({fileId:hit.fileId,offset:hit.offset,length:hit.length,revision:hit.revision})">替换</PButton>
             </div>
            </div>
          </template>
          <template v-else-if="toolMode==='references'">
            <PaperReferenceImport v-if="ownerAccess" :key="projectId+':'+accountId" :project-id="projectId" :account-id="accountId" :files="files" :disabled="saving||navigating||switchingFile||uploadBusy||snapshotMutating||compiling||hasActiveCompile||(activeFile?.kind==='text'&&draft!==activeFile.content)" :append="appendReferences" />
            <label>查找引用键或标题<PInput v-model="referenceQuery" placeholder="例如 smith2026" maxlength="200" /></label>
            <p v-if="bibError" role="alert">{{ bibError }}</p>
            <p>{{ referenceRows.length }} 条参考文献<span v-if="filteredReferences.length>200">（显示前 200 条）</span>。</p>
            <p v-if="!referenceRows.length">在项目中新建或导入 .bib 文件后即可使用文献检索和引用补全。</p>
            <div v-for="(entry,index) in filteredReferences.slice(0,200)" :key="entry.fileId+':'+entry.key+':'+index" class="papers-workspace__refrow">
              <PButton size="sm" variant="ghost" type="button" class="papers-workspace__toolrow" @click="jumpReference(entry)"><strong>{{ entry.key }}</strong><span>{{ entry.title || entry.path }}</span></PButton>
              <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync" :disabled="!writeAccess||activeFile?.kind!=='text'||!/\.tex$/i.test(activeFile?.path||'')||switchingFile||addingFile||navigating" @click="insertReference(entry.key)">插入引用</PButton>
            </div>
          </template>
          <template v-else-if="toolMode==='figures'">
          <p v-if="fileError" role="alert" class="papers-workspace__error">{{ fileError }}</p>
          <PaperFigureTools :key="projectId" :project-id="projectId" :files="files" :disabled="uploadBusy||switchingFile||navigating" :can-insert="activeFile?.kind==='text'&&/\.tex$/i.test(activeFile.path)" @upload="uploadFigureFiles" @insert="insertFigure" />
          </template>
          <PaperGitHubTools v-else-if="toolMode==='git'&&ownerAccess" :key="projectId+':'+accountId" mode="export" :project-id="projectId" :account-id="accountId" :revision="project?.head_revision||0" :files="files" :disabled="saving||navigating||switchingFile||uploadBusy||snapshotMutating||compiling||hasActiveCompile||(activeFile?.kind==='text'&&draft!==activeFile.content)" />
          <PaperCompileHistory v-else-if="toolMode==='compileHistory'&&ownerAccess&&compileEnabled" :key="projectId+':'+accountId" :project-id="projectId" :account-id="accountId" :revision="project?.head_revision||0" :current-job="compileJob" :preview-job-id="previewJob?.id" />
          <PaperSubmissionTools v-else-if="toolMode==='submission'&&ownerAccess" :key="projectId+':'+accountId" :project-id="projectId" :account-id="accountId" :revision="project?.head_revision||0" :files="files" :disabled="saving||navigating||switchingFile||uploadBusy||snapshotMutating||compiling||hasActiveCompile||(activeFile?.kind==='text'&&draft!==activeFile.content)" :compile-job="compileJob" :pdf="previewStale?null:submissionPDF" />
          <PaperSnapshotTools v-else-if="toolMode==='snapshots'" :key="projectId" :project-id="projectId" :account-id="accountId" :rows="snapshots" :detail="snapshotDetail" :busy="toolBusy||snapshotMutating" :disabled="uploadBusy||switchingFile||navigating||saving||hasActiveCompile||compiling||(collaborationOpen&&collaborationRevision===null)" :restore-disabled="collaborationOpen" :message="snapshotMessage" @create="createSnapshot" @preview="previewSnapshot" @remove="deleteSnapshot" @restore="restoreSnapshot" />
          <PaperDraftTools v-else-if="toolMode==='drafts'" :key="projectId+':'+accountId" :available="draftAvailable" :enabled="draftEnabled" :rows="draftRows" :files="files" :disabled="uploadBusy||switchingFile||navigating||saving" :can-recover="canRecoverDraft" :message="draftMessage" @toggle="toggleDraftProtection" @recover="recoverDraft" @remove="discardDraft" />
          <template v-else-if="toolMode==='members'">
            <PaperShareLinks v-if="ownerAccess" :key="'share:'+projectId+':'+accountId" :project-id="projectId" :account-id="accountId" :disabled="navigating||memberMutating||snapshotMutating" />
            <PaperMemberTools v-if="ownerAccess" :key="projectId+':'+accountId" :rows="members" :account-id="accountId" :busy="toolBusy||memberMutating" :disabled="navigating||uploadBusy||snapshotMutating" :message="memberMessage" @set="changeMember" @remove="deleteMember" />
            <div v-else><p>项目权限：{{ roleLabel }}。仅所有者可以管理共享成员。</p><p v-if="accountId">我的账号 UUID：<code>{{ accountId }}</code></p></div>
          </template>
          <template v-else-if="toolMode==='history'">
            <p v-if="activeFile?.kind!=='text'">请选择文本文件。</p>
            <PButton size="sm" variant="ghost" v-for="version in fileVersions" :key="version.revision" type="button" class="papers-workspace__toolrow" :disabled="toolBusy" @click="previewVersion(version)"><strong>版本 {{ version.revision }}{{ activeFile?.revision===version.revision?' · 当前':'' }}</strong><span>{{ formatVersionDate(version.created_at) }} · {{ version.path }}</span></PButton>
            <PButton size="sm" variant="ghost" v-if="moreVersions" type="button" class="papers-workspace__sync" :disabled="toolBusy" @click="loadVersions(true)">加载更早版本</PButton>
            <div v-if="selectedVersion" class="papers-workspace__version-preview">
              <strong>版本 {{ selectedVersion.revision }} 与当前编辑内容对比</strong>
              <p v-if="versionDifference">差异范围：旧版第 {{ versionDifference.from }}–{{ Math.max(versionDifference.from,versionDifference.oldTo) }} 行；当前第 {{ versionDifference.from }}–{{ Math.max(versionDifference.from,versionDifference.newTo) }} 行。</p>
              <p v-else>源码一致。</p>
              <div class="papers-workspace__compare"><label>历史源码<PTextarea readonly :model-value="selectedVersion.content" /></label><label>当前源码<PTextarea readonly :model-value="draft" /></label></div>
              <PButton size="sm" variant="secondary" :disabled="toolBusy||addingFile||switchingFile||preparingUpload||!versionDifference" @click="restoreVersion">恢复源码为此版本</PButton>
            </div>
          </template>
          </div>
        </section>
      </aside>
      </Teleport>
      <aside v-show="!sideToolOpen&&layoutMode!=='editor'" class="papers-workspace__preview papers-workspace__pdf-panel" aria-label="编译预览">
        <div class="papers-workspace__preview-heading">
          <div class="papers-workspace__preview-left">
            <strong>PDF 预览</strong>
            <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync papers-workspace__preview-icon" aria-label="跳到源码" title="跳到预览对应源码（也可双击 PDF）" :disabled="!syncReady" @click="jumpToCode"><ArrowLeft :size="15" aria-hidden="true" /><span class="papers-workspace__sr">源码</span></PButton>
          </div>
          <div class="papers-workspace__compile-status" role="status" aria-live="polite">
            <template v-if="compileEnabled && compileJob">
              <span class="papers-workspace__compile-label" :class="'status-'+compileJob.status" :title="compileStateLabel+' · '+compilerLabel(compileJob.compiler)+' · 版本 '+compileJob.source_revision"><strong>{{ compileStateLabel }}</strong> · {{ compileJob.compile_mode==='fast'?'快速预览':'完整编译' }} · {{ compilerLabel(compileJob.compiler) }} · 版本 {{ compileJob.source_revision }}</span>
              <span v-if="previewStale" class="papers-workspace__stale" title="当前 PDF 是上一次编译成功的版本">预览为上次成功版本</span>
              <PButton v-if="canCancelCompile" type="button" size="sm" variant="ghost" class="papers-workspace__cancel-compile" :aria-label="canceling?'取消中…':'取消任务'" :title="canceling?'取消中…':'取消任务'" :disabled="canceling" @click="cancelCompile"><X :size="13" aria-hidden="true" /><span class="papers-workspace__sr">{{ canceling ? '取消中…' : '取消任务' }}</span></PButton>
              <span v-else-if="compileJob.cancel_requested && hasActiveCompile">取消中…</span>
              <PButton size="sm" variant="ghost" v-if="compileJob.failure_code" type="button" class="papers-workspace__sync" :aria-expanded="showDiagnostics" @click="showDiagnostics=!showDiagnostics">错误详情{{ diagnostics.length ? ' ('+diagnostics.length+')' : '' }}</PButton>
            </template>
            <span v-else-if="compileEnabled">准备编译</span>
            <span v-else-if="!ownerAccess&&previewJob">共享 PDF · 版本 {{ previewJob.source_revision }}<template v-if="previewJob.source_revision!==project?.head_revision">（上次成功版本）</template></span>
          </div>
          <div class="papers-workspace__preview-right">
            <PButton v-if="!ownerAccess" type="button" size="sm" variant="secondary" :disabled="sharedPreviewBusy" @click="loadSharedPreview">{{ sharedPreviewBusy?'刷新中…':'刷新预览' }}</PButton>
            <div class="papers-workspace__compiler" title="选择此任务的 TeX 编译器"><span>编译器</span><PSelect :model-value="selectedCompiler" placeholder="TeX 编译器" size="sm" :options="compilerOptions.map(value=>({value,label:compilerLabel(value)}))"  :disabled="!compileEnabled||compiling||hasActiveCompile||saving||uploadBusy||navigating||aiRepairActive||aiApplying" @update:model-value="selectedCompiler=$event as PaperCompiler;compilerChanged()" /></div>
            <PButton v-if="ownerAccess&&fastPreviewEnabled" size="sm" type="button" variant="secondary" :disabled="!compileEnabled||compiling||hasActiveCompile||saving||switchingFile||navigating||uploadBusy||snapshotMutating||!project||aiRepairActive||aiApplying||(collaborationOpen&&collaborationRevision===null)" title="仅执行一轮 TeX，不运行 BibTeX；只用于草稿预览" @click="compileFast">快速预览</PButton>
            <PCheckbox v-model="autoCompile" class="papers-workspace__auto" :title="autoStatus" :disabled="collaborationOpen||!compileEnabled||recommendedUnavailable||aiRepairActive||aiApplying">自动编译</PCheckbox>
            <PButton type="button" size="sm" :disabled="(collaborationOpen&&collaborationRevision===null) || !compileEnabled || compiling || saving || switchingFile || navigating || uploadBusy || snapshotMutating || !project || hasActiveCompile || aiRepairActive || aiApplying" @click="compileNow">{{ compiling ? '提交中...' : hasActiveCompile ? '编译中' : fastPreviewEnabled?'完整编译':'编译' }}</PButton>
          </div>
        </div>
        <p v-if="collaborationOpen&&compileEnabled" class="papers-workspace__stale" role="status">{{collaborationRevision!==null?'编译已确认的项目版本 '+collaborationRevision+'，不会包含尚未提交的修改。':'等待当前协作修改确认后可编译。'}} 协作期间暂不开放自动编译及源码定位。</p>
        <p v-if="previewJob?.compile_mode==='fast'" class="papers-workspace__stale" role="status">快速预览 · 仅一轮 TeX，参考文献、目录和交叉引用可能不完整。正式 PDF 请使用完整编译。</p>
        <p v-if="syncMessage" class="papers-workspace__sync-message" role="status">{{ syncMessage }}</p>
        <p v-if="recommendedUnavailable&&!collaborationOpen" class="papers-workspace__stale" role="status">源码建议使用 {{ compilerLabel(recommendedCompiler) }}，当前编译环境尚未开放此编译器；可继续编辑源码。</p>
        <p v-if="compileError" class="papers-workspace__error" role="alert">{{ compileError }}</p>
        <section v-if="showDiagnostics && compileJob?.failure_code" class="papers-workspace__diagnostics" aria-label="编译错误详情">
          <div class="papers-workspace__diagnostics-header">
            <strong>{{ failureMessage(compileJob.failure_code) }}</strong>
            <div class="papers-workspace__diagnostic-actions"><PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync" @click="copyCompileReport">复制诊断</PButton>
            <PButton size="sm" variant="ghost" type="button" class="papers-workspace__sync" @click="showDiagnostics=false">收起</PButton></div>
          </div>
          <p>{{compileFailureHint(compileJob.failure_code)}}</p>
          <p v-if="diagnostics.length && diagnosticStale" class="papers-workspace__stale">源码已发生变化。以下行号对应编译版本 {{ compileJob.source_revision }}，重新编译后可准确定位。</p>
          <div v-for="(item,index) in diagnostics" :key="index" class="papers-workspace__diagnostic">
            <PButton size="sm" variant="ghost" v-if="item.file && item.line" type="button" class="papers-workspace__diagnostic-location" :disabled="diagnosticStale" @click="jumpDiagnostic(item)">{{ item.file }}:{{ item.line }}</PButton>
            <span v-else>{{ item.tool==='bibtex' ? 'BibTeX' : 'LaTeX' }}</span>
            <code>{{ item.message }}</code>
            <p v-if="compileDiagnosticHint(item)" class="papers-workspace__diagnostic-hint">建议：{{compileDiagnosticHint(item)}}</p>
          </div>
          <p v-if="!diagnostics.length">本次任务没有可用的源码错误详情。旧版编译结果需要重新编译，系统环境错误不会提供宿主机日志。</p>
          <p v-if="diagnosticCopyMessage" role="status">{{diagnosticCopyMessage}}</p>
          <small>错误代码：{{ compileJob.failure_code }} · 源码版本 {{ compileJob.source_revision }}</small>
        </section>
        <p v-if="!ownerAccess&&sharedPreviewError" class="papers-workspace__error" role="alert">{{ sharedPreviewError }}</p>
        <div v-if="!ownerAccess&&!previewJob" class="papers-workspace__preview-empty"><p>{{ sharedPreviewBusy?'正在读取共享 PDF…':'暂无可查看的已编译 PDF。请等待拥有者编译后刷新预览。' }}</p></div>
        <div v-else-if="ownerAccess&&!compileEnabled" class="papers-workspace__preview-empty">
          <strong>编译尚未开放</strong>
          <p>可继续编辑、保存或导出源码。</p>
        </div>
        <div v-else-if="ownerAccess&&!compileJob" class="papers-workspace__preview-empty">
          <p>点击编译生成 PDF。</p>
        </div>
        <p v-else-if="ownerAccess&&compileJob?.status === 'succeeded' && (!pdfEnabled || !compileJob.pdf_available)" class="papers-workspace__message">编译已完成，暂无可验证的 PDF 产物。</p>
        <PaperPDFPreview
          v-if="pdfEnabled && previewJob"
          ref="pdfRef"
          :key="projectId+':'+accountId"
          :project-id="projectId"
          :job-id="previewJob.id"
          :revision="previewJob.source_revision"
          :preview-only="previewJob.compile_mode==='fast'"
          @pdf-position="jumpFromPDF"
          @displayed-job="displayedPDFJob = $event"
          @page-count="submissionPDF = $event"
        />
      </aside>
      <div v-if="aiPanelOpen&&!aiCollapsed&&!compactLayout" class="papers-workspace__ai-divider" role="separator" aria-label="调整 AI 面板宽度" aria-orientation="vertical" tabindex="0" :aria-valuemin="260" :aria-valuemax="600" :aria-valuenow="aiWidth" title="拖动调整宽度，双击恢复默认" @dblclick="resizeAIWidth(340)" @pointerdown="beginAIResize" @pointermove="moveAIResize" @pointerup="endAIResize" @pointercancel="endAIResize" @lostpointercapture="endAIResize" @keydown.left.prevent="resizeAIWidth(aiWidth+16)" @keydown.right.prevent="resizeAIWidth(aiWidth-16)" />
      <aside v-if="aiPanelOpen&&aiFile" class="papers-workspace__ai-panel" :class="{collapsed:aiCollapsed}" aria-label="AI 论文助手">
        <div class="papers-workspace__ai-heading">
          <Sparkles :size="16" aria-hidden="true"/><strong>AI 助手</strong>
          <span class="papers-workspace__ai-subtitle" :title="aiFile.path">{{aiFile.path}}</span>
          <PButton size="sm" variant="ghost" type="button" :disabled="aiApplying" aria-label="关闭 AI" title="关闭 AI；本项目内模型配置保留" @click="closeAI"><X :size="15" aria-hidden="true"/></PButton>
        </div>
        <div v-show="!aiCollapsed" class="papers-workspace__ai-scroll">
          <PaperAITools ref="aiToolsRef" :external-settings="true" :model-settings-host="settingsOpen&&settingsTab==='ai'?aiSettingsHost:null" @configure="openAIFromSettings" @configured="settingsOpen=false" @preview-edit="previewAIInEditor" :key="projectId+':'+accountId+':'+aiFile.id+':'+(collaborationOpen?aiSharedState?.epoch:'ordinary')" :project-id="projectId" :account-id="accountId" :saved-connection="aiConnection" :saved-conversation="aiConversation" @conversation="rememberAIConversation" @connection="rememberAIConnection" :file="aiFile" :source="collaborationOpen?(aiSharedState?.source||''):draft" :files="files" :collaboration-epoch="collaborationOpen?aiSharedState?.epoch:undefined" :disabled="saving||navigating||switchingFile||uploadBusy||addingFile||snapshotMutating||compiling||hasActiveCompile||(collaborationOpen&&!aiSharedState?.ready)" :capture-selection="captureAISelection" :apply-edit="applyAIEdit" :project-revision="project?.head_revision" :apply-project="applyAIProject" :rollback-activity="rollbackAIActivity" :compile-enabled="compileEnabled" :compile-job="compileJob" :compiler="selectedCompiler" :compile-repair="compileForAI" @repair-active="setAIRepairActive" :prompt-diagnostics="currentFileCompileDiagnostics.map(item=>(item.line?'第 '+item.line+' 行：':'')+item.message).join('\n')" :diagnostics="diagnostics.map(item=>(item.file?item.file+(item.line?':'+item.line:'')+' ':'')+item.message).join('\n')" />
        </div>
      </aside>
    </div>
  <PModal v-model:show="settingsOpen" title="设置" size="lg">
    <div class="papers-workspace__settings-layout">
      <nav aria-label="设置分类">
        <PButton size="sm" variant="ghost" type="button" :aria-pressed="settingsTab==='editor'" @click="settingsTab='editor'">编辑器</PButton>
        <PButton size="sm" variant="ghost" type="button" :aria-pressed="settingsTab==='compile'" @click="settingsTab='compile'">编译</PButton>
        <PButton v-if="ownerAccess" size="sm" variant="ghost" type="button" :aria-pressed="settingsTab==='ai'" @click="openAIFromSettings()">AI 模型</PButton>
        <PButton size="sm" variant="ghost" type="button" :aria-pressed="settingsTab==='project'" @click="settingsTab='project'">项目</PButton>
      </nav>
      <div class="papers-workspace__settings-content">
        <template v-if="settingsTab==='editor'">
          <PSelect label="字号" :model-value="editorPreferences.fontSize" :options="[12,13,14,15,16,18,20,22].map(value=>({value,label:value+' px'}))" @update:model-value="editorPreferences.fontSize=Number($event)"/>
          <PCheckbox v-model="editorPreferences.wrap">自动换行</PCheckbox>
          <PCheckbox v-model="editorPreferences.lineNumbers">显示行号</PCheckbox>
          <PCheckbox v-model="editorPreferences.autoCompletion">输入时自动补全</PCheckbox>
          <small>仅保存在当前浏览器和登录账号中。</small>
          <PButton size="sm" variant="secondary" type="button" @click="editorPreferences={...defaultEditorPreferences}">恢复默认</PButton>
        </template>
        <template v-else-if="settingsTab==='compile'">
          <PSelect label="LaTeX 编译器" :model-value="selectedCompiler" :options="compilerOptions.map(value=>({value,label:compilerLabel(value)}))" :disabled="!compileEnabled||compiling||hasActiveCompile||saving||uploadBusy||navigating||aiRepairActive||aiApplying" @update:model-value="selectedCompiler=$event as PaperCompiler;compilerChanged()"/>
          <PCheckbox v-model="autoCompile" :disabled="collaborationOpen||!compileEnabled||recommendedUnavailable||aiRepairActive||aiApplying">自动编译</PCheckbox>
        </template>
        <template v-else-if="settingsTab==='ai'">
          <p v-if="!aiFile">请先打开可编辑的文本文件。</p>
          <div v-else ref="aiSettingsHost" class="papers-workspace__ai-settings-host"></div>
        </template>
        <template v-else><p>项目名称：{{project?.name}}</p><p>主文件：{{files.find(f=>f.id===project?.main_file_id)?.path||'—'}}</p><p>项目权限：{{roleLabel}}</p></template>
      </div>
    </div>
  </PModal>
  <PaperQuickOpen v-if="project&&!loading&&!error" v-model:show="quickOpen" :files="files" :recent="recentFileIds" :active-id="activeFile?.id" :disabled="!canSwitchWorkspaceFile" @choose="openWorkspaceFile" />
  <PConfirm :show="!!confirmationMessage" title="请确认操作" :message="confirmationMessage" danger @confirm="resolveConfirmation(true)" @cancel="resolveConfirmation(false)" />
  </main>
</template>

<script setup lang="ts">
import PModal from '@/components/ui/PModal.vue'
import PaperFileIcon from '@/components/papers/PaperFileIcon.vue'
import {defaultEditorPreferences,loadEditorPreferences,saveEditorPreferences} from '@/components/papers/editorPreferences'
import PaperAIDiff from '@/components/papers/PaperAIDiff.vue'
import PInput from '@/components/ui/PInput.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { usePlayerPresentationLease } from '@/composables/music/usePlayerPresentation'
import { useDetailsMenuAutoClose } from '@/composables/useDetailsMenuAutoClose'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { ApiErrorResponseError } from '@/api/client'
import { ChevronDown, ChevronRight, Folder, FolderOpen, FileCode2, FileText, Image as ImageIcon, Plus, Upload, PanelLeftClose, Sparkles, Search, BookOpen, History, Layers, GitBranch, ClipboardCheck, FileClock, Users, RefreshCw, X, Maximize2, Minimize2, ArrowLeft, ArrowRight, PanelLeft, Columns2, FileCode, FileOutput, Download, Save, ListTree, FolderTree, Settings, FilePlus, Ellipsis, CloudCheck } from 'lucide-vue-next'
import {useAuthStore} from '@/stores/auth'
import { buildCanonicalUrl, usePageMeta } from '@/composables/usePageMeta'
import type PaperAIToolsType from '@/components/papers/PaperAITools.vue'
import PaperSnapshotTools from '@/components/papers/PaperSnapshotTools.vue'
import PaperDraftTools from '@/components/papers/PaperDraftTools.vue'
import PaperMemberTools from '@/components/papers/PaperMemberTools.vue'
const PaperShareLinks = defineAsyncComponent(() => import('@/components/papers/PaperShareLinks.vue'))
const PaperAITools = defineAsyncComponent(() => import('@/components/papers/PaperAITools.vue'))
import type {PaperAIConnection} from '@/components/papers/aiProvider'
import type {PaperAIEdit,PaperAISharedState} from '@/components/papers/aiSuggestion'
import {validRepairApplyFence,type RepairApplyFence} from '@/components/papers/aiRepair'
import type {PaperAIActivity} from '@/api/papersAI'
import PaperCollaborationPanel from '@/components/papers/PaperCollaborationPanel.vue'
import {collaborationCapabilityError,collaborationUnavailableReason} from '@/components/papers/collaborationCapability'
import {draftKey,listLocalDrafts,localDraftEnabled,setLocalDraftEnabled,writeLocalDraft,readLocalDraft,removeLocalDraft,sameLocalDraft,matchesLocalDraftBase,type PaperLocalDraft} from '@/components/papers/localDrafts'
import PConfirm from '@/components/ui/PConfirm.vue'
import PaperQuickOpen from '@/components/papers/PaperQuickOpen.vue'
import {rememberPaperTab} from '@/components/papers/workbenchNavigation'
import {usePaperConfirmation} from '@/components/papers/usePaperConfirmation'
import PButton from '@/components/ui/PButton.vue'
import LatexEditor from '@/components/papers/LatexEditor.vue'
import PaperAssetPreview from '@/components/papers/PaperAssetPreview.vue'
import PaperFigureTools from '@/components/papers/PaperFigureTools.vue'
import {prepareFigureUploads,type FigureInsertion} from '@/components/papers/figureTools'
import {paperFileTree,preparePaperUploads,paperResourceBlob} from '@/components/papers/fileTools'
import {searchProject,planProjectReplacement,bibtexReferences,changedLineRange,type ProjectMatch,type ProjectSearch,type ProjectReplaceScope,type PaperReference} from '@/components/papers/projectTools'
import {runProjectSearch} from '@/components/papers/projectSearchWorker'
import {latexHeadings,recommendedTexCompiler,type LatexHeading} from '@/components/papers/latexLanguage'
import PaperPDFPreview from '@/components/papers/PaperPDFPreview.vue'
import PaperCompileHistory from '@/components/papers/PaperCompileHistory.vue'
import {compileDiagnosticHint,compileFailureHint,compileReport,compileFailureLabel as failureMessage,compileEngineLabel as compilerLabel,compileStatusLabel} from '@/components/papers/compileDiagnostics'
import PaperSubmissionTools from '@/components/papers/PaperSubmissionTools.vue'
const PaperReferenceImport = defineAsyncComponent(() => import('@/components/papers/PaperReferenceImport.vue'))
const PaperGitHubTools = defineAsyncComponent(() => import('@/components/papers/PaperGitHubTools.vue'))
import {planBibtexAppend,existingBibtexKeys} from '@/components/papers/referenceImport'
import {readProjectText,projectFileFence} from '@/components/papers/projectRead'
import {ProjectLatexIndex,isLatexSymbolFile,type LatexSymbol} from '@/components/papers/latexSymbols'
import {buildReferenceCatalog,type ReferenceCatalog} from '@/components/papers/latexDiagnostics'
import {automaticCompileDelay,compileInputIdentity,needsAutomaticCompile} from '@/components/papers/autoCompile'
import { decodeSourceMap, sourceToPDF, pdfToSource, type PaperSourceMap } from '@/components/papers/sourceMap'
import {
  createPaperFile, managePaperFiles, getPaperFile, getPaperProject, listPaperFiles, savePaperFile, getPaperProjectZIP, downloadPaperZIP,
  getPaperSharedPreview, getPaperCollaborationCapability, getPaperCompileCapability, getPaperCompileJob, listPaperCompileJobs, submitPaperCompile, cancelPaperCompile, getPaperCompileSourceMap,
  listPaperFileVersions, getPaperFileVersion,
  listPaperProjectSnapshots,getPaperProjectSnapshot,createPaperProjectSnapshot,restorePaperProjectSnapshot,deletePaperProjectSnapshot,
  listPaperMembers,setPaperMember,removePaperMember,type PaperProjectMember,type PaperMemberRole,
  type PaperProjectSnapshot,type PaperSnapshotDetail,type PaperProjectRole,
  type PaperCompiler, type PaperCompileCapability, type PaperFileVersion, type PaperVersionSummary, type PaperFile, type PaperProject, type PaperCompileJob, type PaperCompileDiagnostic, type PaperUpload, type PaperTextReplacement,
} from '@/api/papers'

defineOptions({name:'PaperWorkspaceView'})
const route = useRoute()
const router=useRouter()
const auth=useAuthStore()
const {confirmationMessage,ask,resolveConfirmation}=usePaperConfirmation()
const accountId=computed(()=>auth.isAuthenticated?auth.user?.uuid||'':'')
const projectId = computed(() => String(route.params.projectId || ''))
const loading = ref(true)
const error = ref('')
const fileError = ref('')
const switchingFile=ref(false)
const navigating=ref(false)
const saveError = ref('')
const saving = ref(false)
const exporting = ref(false)
const exportError = ref('')
const addingFile = ref(false)
const snapshotMutating=ref(false)
const aiApplying=ref(false)
const aiRepairActive=ref(false)
function setAIRepairActive(active:boolean){aiRepairActive.value=active;if(active)clearAuto();else scheduleAuto()}
const project = ref<PaperProject | null>(null)
const { setPageMeta, restorePageMeta } = usePageMeta()
watch(
  project,
  (current) => {
    if (!current) {
      restorePageMeta()
      return
    }
    setPageMeta({
      title: `${current.name} - 论文写作`,
      description: `${current.name} LaTeX 论文协作项目`,
      canonical: buildCanonicalUrl(`/papers/${encodeURIComponent(String(current.id))}`),
      updatedAt: current.updated_at,
      ogType: 'website',
      schemaType: 'WebPage',
    })
  },
  { immediate: true },
)
const folderManagementV2=ref(false)
const ownerAccess=computed(()=>!!project.value&&(project.value.access_role===undefined||project.value.access_role==='owner'))
const aiConnection=shallowRef<PaperAIConnection|null>(null)
type AIConversation=NonNullable<InstanceType<typeof PaperAIToolsType>['$props']['savedConversation']>
const aiConversation=shallowRef<AIConversation|null>(null)
function rememberAIConversation(value:AIConversation|null){
 if(!value){aiConversation.value=null;return}
 if(ownerAccess.value&&value.accountId===accountId.value&&value.projectId===projectId.value)aiConversation.value=value
}
watch([accountId,projectId,ownerAccess],()=>{aiConnection.value=null;aiConversation.value=null},{flush:'sync'})
function rememberAIConnection(value:PaperAIConnection|null){
 if(!value){aiConnection.value=null;aiConversation.value=null;return}
 if(ownerAccess.value&&value.accountId===accountId.value&&value.projectId===projectId.value)aiConnection.value=value
}
const writeAccess=computed(()=>ownerAccess.value||project.value?.access_role==='editor')
const roleLabel=computed(()=>ownerAccess.value?'所有者':writeAccess.value?'编辑者':'阅读者')
const confirmPaper=(message:string)=>ask(message,()=>[
 !disposed&&!navigating.value,accountId.value,projectId.value,project.value?.id,project.value?.head_revision,
 ownerAccess.value,writeAccess.value,activeFile.value?.id,activeFile.value?.revision,draft.value,
 collaborationOpen.value,toolMode.value,aiOpen.value,managedFile.value?.id,managedFolder.value,managedPath.value,selectedVersion.value,
 searchBase.value,searchQuery.value,replaceQuery.value,searchCase.value,searchWhole.value,searchRegex.value,searchInclude.value,searchExclude.value,
])
const members=shallowRef<PaperProjectMember[]>([])
const memberMessage=ref('')
const memberMutating=ref(false)
let memberSerial=0

const files = ref<PaperFile[]>([])
const closedFolders=ref(new Set<string>())
const fileFilter=ref('')
const fileAction=ref<''|'create'|'upload'>('')
const selectedDirectory=ref(''),managedFolder=ref(''),fileNotice=ref('')
const draggedFile=shallowRef<{id:string;path:string;revision:number;projectId:string;accountId:string}|null>(null)
function startCreateFile(directory=selectedDirectory.value){managedFile.value=null;managedFolder.value='';selectedDirectory.value=directory;fileAction.value='create';newFilePath.value=directory?directory+'/':'';void nextTick(()=>workspaceRoot.value?.querySelector<HTMLInputElement>('#papers-new-file')?.focus())}
function startUploadFile(directory=selectedDirectory.value){managedFile.value=null;managedFolder.value='';uploadDir.value=directory;fileAction.value='upload';void nextTick(()=>uploadInput.value?.click())}
watch([projectId,accountId],()=>{folderManagementV2.value=false;selectedDirectory.value='';managedFolder.value='';fileAction.value='';fileFilter.value='';draggedFile.value=null;fileNotice.value=''})

const treeRows=computed(()=>paperFileTree(files.value,closedFolders.value))
const visibleTreeRows=computed(()=>{
 const query=fileFilter.value.toLocaleLowerCase()
 if(!query)return treeRows.value
 return paperFileTree(files.value.filter(file=>file.path.toLocaleLowerCase().includes(query)),new Set<string>())
})
function toggleFolder(path:string){const next=new Set(closedFolders.value);if(next.has(path))next.delete(path);else next.add(path);closedFolders.value=next}
const managedFile=ref<PaperFile|null>(null),managedPath=ref('')
const uploadDir=ref(''),uploadInput=ref<HTMLInputElement|null>(null)
const preparingUpload=ref(false),draggingFiles=ref(false)
const uploadBusy=computed(()=>addingFile.value||preparingUpload.value)
let uploadSerial=0
const canManageFileTree=computed(()=>ownerAccess.value&&!collaborationOpen.value&&!aiApplying.value&&!aiRepairActive.value&&!snapshotMutating.value&&!memberMutating.value&&!uploadBusy.value&&!switchingFile.value&&!navigating.value)
function openFileMenu(file:PaperFile,focus=false){
 if(!canManageFileTree.value)return
 fileAction.value='';managedFolder.value='';managedFile.value=focus?file:managedFile.value?.id===file.id?null:file;managedPath.value=file.path;fileNotice.value=''
 if(focus)void nextTick(()=>workspaceRoot.value?.querySelector<HTMLInputElement>('input[aria-label="文件新路径"]')?.focus())
}
function openFolderMenu(path:string){
 if(!canManageFileTree.value)return
 fileAction.value='';managedFile.value=null;managedFolder.value=managedFolder.value===path?'':path;managedPath.value=path;selectedDirectory.value=path;fileNotice.value=''
}
async function copyRelativePath(path:string){
 const pid=projectId.value,owner=accountId.value
 try{await navigator.clipboard.writeText(path);if(pid===projectId.value&&owner===accountId.value)fileNotice.value='已复制相对路径。'}
 catch{if(pid===projectId.value&&owner===accountId.value)fileNotice.value='请手动复制相对路径：'+path}
}
async function downloadProjectFile(file:PaperFile){
 if(!canManageFileTree.value)return
 const pid=projectId.value,owner=accountId.value
 try{
  const saved=activeFile.value?.id===file.id?{...activeFile.value,content:activeFile.value.kind==='text'?draft.value:activeFile.value.content}:await getPaperFile(pid,file.id)
  if(disposed||pid!==projectId.value||owner!==accountId.value||!ownerAccess.value||!files.value.some(f=>f.id===saved.id&&f.revision===saved.revision&&f.path===saved.path))return
  const blob=saved.kind==='text'?new Blob([saved.content],{type:'text/plain;charset=utf-8'}):paperResourceBlob(saved)
  if(!blob)throw Error('无法识别文件格式。')
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=saved.path.split('/').at(-1)||'file';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }catch{if(pid===projectId.value&&owner===accountId.value)fileError.value='文件下载失败，请刷新后重试。'}
}
function suggestCopyPath(file:PaperFile){
 const dot=file.path.lastIndexOf('.'),base=dot>=0?file.path.slice(0,dot):file.path,ext=dot>=0?file.path.slice(dot):''
 const existing=new Set(files.value.map(f=>f.path.toLowerCase()))
 let path=base+'-copy'+ext
 for(let i=2;existing.has(path.toLowerCase())&&i<=100;i++)path=base+'-copy-'+i+ext
 managedPath.value=path
}
async function manageFolder(action:'rename_folder'|'delete_folder'){
 const folder=managedFolder.value,path=managedPath.value
 if(!folderManagementV2.value||!folder||!canManageFileTree.value)return
 const count=files.value.filter(f=>f.path.startsWith(folder+'/')).length
 if(!count||action==='rename_folder'&&(!path||path===folder))return
 const label=action==='rename_folder'?'移动目录 '+folder+' 至 '+path+'？涉及 '+count+' 个文件，引用路径需要手动更新。':'删除目录 '+folder+' 及其中 '+count+' 个文件？将先建立可恢复的项目快照。'
 if(!await confirmPaper(label)||!canManageFileTree.value||managedFolder.value!==folder||managedPath.value!==path)return
 await mutateFiles({action,folder,...(action==='rename_folder'?{path}:{})})
}
function beginFileDrag(event:DragEvent,file:PaperFile){
 if(!canManageFileTree.value||!event.dataTransfer||file.id===project.value?.main_file_id){event.preventDefault();return}
 draggedFile.value={id:file.id,path:file.path,revision:file.revision,projectId:projectId.value,accountId:accountId.value}
 event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-atoman-paper-file',file.id)
}
function folderDragOver(event:DragEvent){
 const types=Array.from(event.dataTransfer?.types||[])
 if(!canManageFileTree.value||!types.some(t=>t==='Files'||t==='application/x-atoman-paper-file'))return
 event.preventDefault();event.stopPropagation()
 if(event.dataTransfer)event.dataTransfer.dropEffect=draggedFile.value?'move':'copy'
}
async function dropIntoFolder(event:DragEvent,directory:string){
 const transfer=event.dataTransfer;if(!transfer||!canManageFileTree.value)return
 const moving=draggedFile.value
 if(moving&&Array.from(transfer.types).includes('application/x-atoman-paper-file')){
  event.preventDefault();event.stopPropagation();draggedFile.value=null
  const f=files.value.find(f=>f.id===moving.id&&f.revision===moving.revision&&f.path===moving.path)
  if(!f||f.id===project.value?.main_file_id||moving.projectId!==projectId.value||moving.accountId!==accountId.value||transfer.getData('application/x-atoman-paper-file')!==moving.id)return
  const path=(directory?directory+'/':'')+f.path.split('/').at(-1)
  if(path===f.path)return
  managedFile.value=f;managedFolder.value='';managedPath.value=path
  await changeFile('rename')
 }else if(transfer.files.length){
  event.preventDefault();event.stopPropagation();draggingFiles.value=false
  await uploadPicked(Array.from(transfer.files),directory)
 }
}
function revealFile(path:string){const next=new Set(closedFolders.value);const parts=path.split('/');for(let i=1;i<parts.length;i++)next.delete(parts.slice(0,i).join('/'));closedFolders.value=next}
function managementError(cause:unknown){
 if(cause instanceof ApiErrorResponseError){
  const labels:Record<string,string>={
   'papers.invalid_main_file':'主文件必须是根目录 .tex；若存在 main.tex，请先重命名它，再切换主文件。',
   'papers.file_exists':'与现有文件或文件夹路径冲突，请换一个名称。',
   'papers.revision_conflict':'项目已被修改，请刷新后重试。',
   'papers.main_file_required':'不能删除主文件，请先设置另一个主文件。',
   'papers.compile_source_limit':'超出项目容量或编译兼容性限制。',
   'papers.file_limit':'超过项目文件数量限制。',
   'papers.snapshot_limit':'恢复点数量已达上限，请先在项目历史中清理不需要的快照。'
  }
  return labels[cause.code]||'操作失败，请检查文件路径、格式及项目容量。'
 }
 return cause instanceof Error?cause.message:'文件操作失败，请重试。'
}
async function mutateFiles(change:{action:'upload'|'rename'|'delete'|'set_main'|'copy'|'rename_folder'|'delete_folder';file_id?:string;path?:string;folder?:string;uploads?:PaperUpload[]}){
 if(!ownerAccess.value||collaborationOpen.value||aiApplying.value||aiRepairActive.value||snapshotMutating.value||memberMutating.value||addingFile.value||switchingFile.value||navigating.value||!project.value)return
 const pid=projectId.value,owner=accountId.value
 const valid=()=>!disposed&&pid===projectId.value&&owner===accountId.value&&ownerAccess.value&&!navigating.value&&!collaborationOpen.value
 addingFile.value=true;fileError.value='';fileNotice.value=''
 try{
  await nextTick()
  if(!await persist()||!valid()||!project.value)return
  const base=project.value.head_revision
  const result=await managePaperFiles(pid,{...change,base_revision:base})
  if(!valid())return
  if(result.project.id!==pid||result.project.head_revision!==base+1||project.value.head_revision!==base)throw Error('文件操作提交状态需刷新核对。')
  project.value=result.project;files.value=result.files
  if(result.project.file_management_v2===true)folderManagementV2.value=true
  const prior=activeFile.value
  if(prior){
   const updated=result.files.find(f=>f.id===prior.id)
   if(updated){activeFile.value={...updated,content:prior.content};revealFile(updated.path)}
   else{activeFile.value=null;draft.value='';const main=result.files.find(f=>f.id===result.project.main_file_id);if(main)await selectFile(main)}
  }
  if(change.path)revealFile(change.path)
  if(change.uploads)for(const u of change.uploads)revealFile(u.path)
  if(change.folder&&(selectedDirectory.value===change.folder||selectedDirectory.value.startsWith(change.folder+'/')))selectedDirectory.value=change.action==='rename_folder'?(change.path||''):''
  managedFile.value=null;managedFolder.value='';fileAction.value=''
  fileNotice.value=change.action==='delete_folder'||change.action==='delete'?(folderManagementV2.value?'已删除，删除前版本可在项目历史中恢复。':'已删除文件。'):'操作成功。'
  if(outlineOpen.value&&outlineFull.value)void loadOutline()
 }catch(cause){if(valid())fileError.value=managementError(cause)}
 finally{if(pid===projectId.value&&owner===accountId.value){addingFile.value=false;scheduleAuto()}}
}
async function changeFile(action:'rename'|'delete'|'set_main'|'copy'){
 const f=managedFile.value;if(!ownerAccess.value||!f||uploadBusy.value)return
 const path=managedPath.value
 if(action==='copy'&&(!folderManagementV2.value||!path||path===f.path))return
 if(action==='delete'&&!await confirmPaper('删除 '+f.path+'？请确认源码中没有仍依赖它的引用。'))return
 if(action==='rename'&&!await confirmPaper('修改文件路径？引用该文件的 LaTeX 命令需要手动更新。'))return
 if(disposed||navigating.value||collaborationOpen.value||!ownerAccess.value||managedFile.value?.id!==f.id||managedPath.value!==path||uploadBusy.value)return
 await mutateFiles({action,file_id:f.id,path:action==='rename'||action==='copy'?path:undefined})
}
async function uploadPicked(picked:File[],directory:string,figuresOnly=false){
 if(!ownerAccess.value||!picked.length||uploadBusy.value||switchingFile.value||navigating.value||!project.value||disposed)return
 const pid=projectId.value,serial=++uploadSerial
 const valid=()=>!disposed&&pid===projectId.value&&serial===uploadSerial&&!navigating.value
 preparingUpload.value=true;fileError.value=''
 try{
  const uploads=await (figuresOnly?prepareFigureUploads(picked,directory):preparePaperUploads(picked,directory))
  if(valid())await mutateFiles({action:'upload',uploads})
 }catch(cause){if(valid())fileError.value=managementError(cause)}
 finally{if(pid===projectId.value&&serial===uploadSerial){preparingUpload.value=false;scheduleAuto()}}
}
function uploadFiles(event:Event){
 const input=event.target as HTMLInputElement
 const picked=Array.from(input.files||[]);input.value=''
 void uploadPicked(picked,uploadDir.value)
}
function uploadFigureFiles(picked:File[]){
 // File errors must remain visible even in compact mode when the sidebar is closed.
 void uploadPicked(picked,uploadDir.value.trim()||'figures',true)
}
function onFigureDragOver(event:DragEvent){
 if(!event.dataTransfer)return
 if(draggedFile.value&&Array.from(event.dataTransfer.types||[]).includes('application/x-atoman-paper-file')){folderDragOver(event);return}
 if(!Array.from(event.dataTransfer.types||[]).includes('Files'))return
 event.preventDefault()
 const busy=!ownerAccess.value||uploadBusy.value||switchingFile.value||navigating.value
 event.dataTransfer.dropEffect=busy?'none':'copy'
 draggingFiles.value=!busy
}
function onFigureDragLeave(event:DragEvent){
 const target=event.currentTarget,related=event.relatedTarget
 if(target instanceof Element&&related instanceof Node&&target.contains(related))return
 draggingFiles.value=false
}
function onFigureDrop(event:DragEvent){
 const transfer=event.dataTransfer
 draggingFiles.value=false
 if(transfer&&draggedFile.value&&Array.from(transfer.types).includes('application/x-atoman-paper-file')){void dropIntoFolder(event,'');return}
 if(!transfer||(!transfer.files.length&&!Array.from(transfer.types||[]).includes('Files')))return
 event.preventDefault()
 uploadFigureFiles(Array.from(transfer.files))
}
function insertFigure(figure:FigureInsertion){
 if(!ownerAccess.value||uploadBusy.value||switchingFile.value||navigating.value||!activeFile.value||activeFile.value.kind!=='text'||!/\.tex$/i.test(activeFile.value.path))return
 if(!files.value.some(f=>f.kind==='binary'&&f.id===figure.id&&f.revision===figure.revision&&f.path===figure.path))return
 if(editorRef.value?.insertBlock(figure.code))closeTool()
}

const collaborationOpen=ref(false)
const collaborationRevision=ref<number|null>(null)
const aiSharedState=shallowRef<PaperAISharedState|null>(null)
function onCollaborationAIState(state:PaperAISharedState|null){
 if(collaborationOpen.value&&collaborationAccount.value===accountId.value)aiSharedState.value=state
}
function onCollaborationConfirmed(revision:number|null){
 if(collaborationOpen.value&&collaborationAccount.value===accountId.value)collaborationRevision.value=revision
}
function currentCollaborationRevision():number|null{
 if(!collaborationOpen.value||!ownerAccess.value||collaborationAccount.value!==accountId.value)return null
 return collaborationRef.value?.confirmedRevision()??null
}
const collaborationRef=ref<InstanceType<typeof PaperCollaborationPanel>|null>(null)
const collaborationAccount=ref('')
const activeFile = ref<PaperFile | null>(null)
const draft = ref('')
const completionIndex=new ProjectLatexIndex()
const fileContentCache=new Map<string,PaperFile>()
const emptyTextHash='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
function workspaceFileCacheKey(pid:string,file:Pick<PaperFile,'id'|'path'|'kind'|'revision'|'sha256'>,head=project.value?.head_revision){
 return JSON.stringify([accountId.value,pid,head,file.id,file.path,file.kind,file.revision,file.sha256||''])
}
function hasWorkspaceText(file:PaperFile){
 return file.kind==='text'&&typeof file.content==='string'&&(file.content.length>0||file.sha256===emptyTextHash)
}
// Keep the inline source snapshot scoped to a single authenticated project
// head. A file's unchanged content/revision does not establish a fresh
// project head, path or membership. Drop it on scope changes.
watch([accountId,projectId,()=>project.value?.head_revision],()=>fileContentCache.clear(),{flush:'sync'})
function rememberWorkspaceFiles(pid:string,rows:PaperFile[]):PaperFile[]{
 const head=project.value?.head_revision
 return rows.map(row=>{
  if(hasWorkspaceText(row)){
   if(head&&accountId.value&&pid===projectId.value&&(row.project_head_revision===undefined||row.project_head_revision===head)){
    fileContentCache.set(workspaceFileCacheKey(pid,row,head),{...row})
   }
   return {...row,content:''}
  }
  return row
 })
}
async function readWorkspaceFile(pid:string,file:PaperFile):Promise<PaperFile>{
 const head=project.value?.head_revision,owner=accountId.value,generation=loadSerial
 const key=workspaceFileCacheKey(pid,file,head)
 const cached=fileContentCache.get(key)
 if(cached&&owner&&pid===projectId.value&&head)return {...cached}
 const loaded=await getPaperFile(pid,file.id)
 if(!disposed&&owner&&owner===accountId.value&&pid===projectId.value&&project.value?.id===pid&&generation===loadSerial&&head===project.value.head_revision&&head&&hasWorkspaceText(loaded)&&loaded.id===file.id&&loaded.path===file.path&&loaded.kind===file.kind&&loaded.revision===file.revision&&(!file.sha256||loaded.sha256===file.sha256)&&(loaded.project_head_revision===undefined||loaded.project_head_revision===head)){
  if(fileContentCache.size>=100&&!fileContentCache.has(key))fileContentCache.delete(fileContentCache.keys().next().value!)
  fileContentCache.set(key,{...loaded})
 }
 return loaded
}
function fetchProjectFilesForLoad(pid:string):Promise<PaperFile[]>{
 // Fetch a small manifest before opening the selected source. Do not
 // hydrate all file bodies or let an oversized context block editing.
 return listPaperFiles(pid)
}

function getCompletionSymbols(refresh:boolean):readonly LatexSymbol[]|Promise<readonly LatexSymbol[]>{
 const pid=projectId.value,owner=accountId.value,active=activeFile.value?.id,head=project.value?.head_revision
 if(disposed||!owner||!head||project.value?.id!==pid||!writeAccess.value||navigating.value)return []
 const manifest=files.value
 if(!refresh)return completionIndex.available(manifest,active)
 const fence=projectFileFence(manifest),generation=loadSerial
 const valid=()=>!disposed&&!navigating.value&&loadSerial===generation&&owner===accountId.value&&pid===projectId.value&&project.value?.id===pid&&head===project.value?.head_revision&&active===activeFile.value?.id&&writeAccess.value&&fence===projectFileFence(files.value)
 return completionIndex.ensure(manifest,active,async id=>{
  const target=manifest.find(item=>item.id===id)
  const file=target?await readWorkspaceFile(pid,target):await getPaperFile(pid,id)
  if(file.project_head_revision!==undefined&&file.project_head_revision!==head)throw Error('Project changed')
  return file
 },valid).then(symbols=>valid()?symbols:[])
}
async function checkProjectReferences():Promise<ReferenceCatalog>{
 const pid=projectId.value,owner=accountId.value,active=activeFile.value?.id,head=project.value?.head_revision
 if(disposed||!owner||!head||!active||!writeAccess.value||collaborationOpen.value||navigating.value||switchingFile.value||project.value?.id!==pid)throw Error('Project unavailable')
 const manifest=files.value,fence=projectFileFence(manifest),generation=loadSerial
 const valid=()=>!disposed&&!navigating.value&&!switchingFile.value&&!collaborationOpen.value&&loadSerial===generation&&owner===accountId.value&&pid===projectId.value&&project.value?.id===pid&&head===project.value?.head_revision&&active===activeFile.value?.id&&writeAccess.value&&fence===projectFileFence(files.value)
 const targets=manifest.filter(file=>file.id!==active&&(isLatexSymbolFile(file)||file.kind==='text'&&/\.bib$/i.test(file.path)))
 const rows=await readProjectText(targets,head,id=>{
  const target=targets.find(item=>item.id===id)
  return target?readWorkspaceFile(pid,target):getPaperFile(pid,id)
 },valid)
 const latest=await getPaperProject(pid)
 if(!valid()||latest.id!==pid||latest.head_revision!==head||latest.access_role==='viewer')throw Error('Project changed')
 return buildReferenceCatalog(rows)
}
watch([accountId,projectId],()=>completionIndex.clear(),{flush:'sync'})
const tabIds=ref<string[]>([]),recentFileIds=ref<string[]>([])
const quickOpen=ref(false)
const openTabs=computed(()=>tabIds.value.map(id=>files.value.find(file=>file.id===id)).filter((file):file is PaperFile=>!!file))
const canChooseTreeFile=computed(()=>!!project.value&&!!activeFile.value&&!loading.value&&!error.value&&!collaborationOpen.value&&!navigating.value&&!uploadBusy.value&&!snapshotMutating.value&&!memberMutating.value&&!aiApplying.value&&!aiRepairActive.value&&!confirmationMessage.value)
const canSwitchWorkspaceFile=computed(()=>canChooseTreeFile.value&&!switchingFile.value)
watch(()=>activeFile.value?.id,id=>{
 if(!id)return
 tabIds.value=rememberPaperTab(tabIds.value,id)
 recentFileIds.value=[id,...recentFileIds.value.filter(value=>value!==id)].slice(0,32)
},{flush:'sync'})
watch(()=>files.value.map(file=>file.id).join('|'),()=>{
 const ids=new Set(files.value.map(file=>file.id))
 tabIds.value=tabIds.value.filter(id=>ids.has(id))
 recentFileIds.value=recentFileIds.value.filter(id=>ids.has(id))
 if(activeFile.value&&ids.has(activeFile.value.id))tabIds.value=rememberPaperTab(tabIds.value,activeFile.value.id)
})
watch([accountId,projectId],()=>{tabIds.value=[];recentFileIds.value=[];quickOpen.value=false},{flush:'sync'})
watch(canSwitchWorkspaceFile,allowed=>{if(!allowed)quickOpen.value=false})
function openQuick(){if(canSwitchWorkspaceFile.value)quickOpen.value=true}
async function openWorkspaceFile(file:PaperFile){
 if(!canSwitchWorkspaceFile.value||!files.value.some(f=>f.id===file.id&&f.path===file.path))return
 const pid=projectId.value,account=accountId.value
 await selectFile(file)
 if(pid===projectId.value&&account===accountId.value&&activeFile.value?.id===file.id){
  aiExpanded.value=false
  if(compactLayout.value||layoutMode.value==='pdf')setWorkspaceLayout('editor')
  await nextTick()
  editorRef.value?.focusEditor?.()
 }
}
async function closeWorkspaceTab(file:PaperFile){
 if(!canSwitchWorkspaceFile.value||openTabs.value.length<2)return
 const pid=projectId.value,account=accountId.value
 if(activeFile.value?.id===file.id){
  const i=openTabs.value.findIndex(row=>row.id===file.id)
  const other=openTabs.value[i-1]||openTabs.value[i+1]
  if(!other)return
  await openWorkspaceFile(other)
  if(pid!==projectId.value||account!==accountId.value||activeFile.value?.id!==other.id)return
 }
 tabIds.value=tabIds.value.filter(id=>id!==file.id)
}
function updateDraft(value:string){if(writeAccess.value&&!collaborationOpen.value)draft.value=value}
const refreshMessage=ref('')

type ToolMode='search'|'references'|'history'|'figures'|'snapshots'|'drafts'|'members'|'ai'|'submission'|'git'|'compileHistory'
const toolMode=ref<ToolMode|''>(''),toolBusy=ref(false),toolError=ref('')
const aiOpen=ref(false),settingsOpen=ref(false),settingsTab=ref<'editor'|'compile'|'ai'|'project'>('editor'),replaceOpen=ref(false)
const leftToolHost=ref<HTMLElement|null>(null),layoutMenu=ref<HTMLDetailsElement|null>(null),moreMenu=ref<HTMLDetailsElement|null>(null)
function closeHeaderMenus(){if(layoutMenu.value)layoutMenu.value.open=false;if(moreMenu.value)moreMenu.value.open=false}
const leftToolOpen=computed(()=>['search','history','snapshots','drafts'].includes(toolMode.value)&&projectToolOpen.value)
function openExplorer(){if(leftToolOpen.value){closeProjectTool();showFiles.value=true}else toggleFilePane()}
function openAIFromSettings(){if(!ownerAccess.value||!aiFile.value)return;settingsTab.value='ai';settingsOpen.value=true;if(!aiOpen.value)toggleTool('ai')}
watch([projectId,accountId],()=>{settingsOpen.value=false;closeHeaderMenus();searchQuery.value='';replaceQuery.value='';searchInclude.value='';searchExclude.value='';searchRegex.value=false;searchWhole.value=false;searchCase.value=true})

const aiFile=computed<PaperFile|null>(()=>{
 const file=activeFile.value
 if(!file||file.kind!=='text')return null
 if(!collaborationOpen.value)return file
 const state=aiSharedState.value
 return state?{...file,revision:state.revision,content:state.source}:null
})
const aiPanelOpen=computed(()=>aiOpen.value&&ownerAccess.value&&!!aiFile.value)
const projectToolOpen=computed(()=>!!toolMode.value&&(!collaborationOpen.value||toolMode.value==='snapshots'))
const sideToolOpen=computed(()=>projectToolOpen.value&&!leftToolOpen.value)
const auxiliaryOpen=computed(()=>aiPanelOpen.value||sideToolOpen.value)
const aiExpanded=ref(false),aiCollapsed=ref(false)
watch(aiPanelOpen,open=>{if(!open){aiExpanded.value=false;aiCollapsed.value=false}})
function toggleAICollapse(){
 if(aiApplying.value)return
 aiCollapsed.value=!aiCollapsed.value
 if(aiCollapsed.value)aiExpanded.value=false
}
const searchQuery=ref(''),replaceQuery=ref(''),referenceQuery=ref('')
const searchSources=shallowRef<PaperFile[]>([]),searchBase=ref(0)
const searchStale=computed(()=>!searchBase.value||searchBase.value!==project.value?.head_revision||(activeFile.value?.kind==='text'&&draft.value!==activeFile.value.content))
const searchCase=ref(true),searchWhole=ref(false),searchRegex=ref(false),searchFilters=ref(false),searchInclude=ref(''),searchExclude=ref('')
const searchOptions=computed(()=>({caseSensitive:searchCase.value,wholeWord:searchWhole.value,regex:searchRegex.value,include:searchInclude.value,exclude:searchExclude.value}))
const liveSearchSources=computed(()=>searchSources.value.map(f=>activeFile.value?.id===f.id&&activeFile.value.revision===f.revision?{...f,content:draft.value}:f))
const asyncSearch=computed(()=>searchRegex.value||liveSearchSources.value.reduce((n,f)=>n+f.content.length,0)>65536)
const regexResult=shallowRef<ProjectSearch>({total:0,matches:[]}),regexBusy=ref(false),regexError=ref('')
let regexAbort:AbortController|null=null,regexTimer:ReturnType<typeof setTimeout>|null=null
function clearRegexSearch(){
 if(regexTimer!==null){clearTimeout(regexTimer);regexTimer=null}
 regexAbort?.abort();regexAbort=null;regexBusy.value=false;regexResult.value={total:0,matches:[]};regexError.value=''
}
watch([searchQuery,searchOptions,liveSearchSources,toolMode,searchBase],()=>{
 clearRegexSearch()
 if(toolMode.value!=='search'||!asyncSearch.value||!searchQuery.value||!searchBase.value)return
 regexBusy.value=true
 const controller=new AbortController();regexAbort=controller
 const request={kind:'search' as const,files:liveSearchSources.value,query:searchQuery.value,options:searchOptions.value}
 regexTimer=setTimeout(async()=>{
  regexTimer=null
  try{const result=await runProjectSearch(request,controller.signal);if(!controller.signal.aborted)regexResult.value=result}
  catch(e){if(!controller.signal.aborted)regexError.value=e instanceof Error?e.message:'搜索失败。'}
  finally{if(!controller.signal.aborted)regexBusy.value=false}
 },180)
},{flush:'sync'})
const searchResult=computed(()=>asyncSearch.value?regexResult.value:searchProject(liveSearchSources.value,searchQuery.value,searchOptions.value))
const searchGroups=computed(()=>{
 const groups=new Map<string,{path:string;fileId:string;matches:ProjectMatch[]}>()
 for(const hit of searchResult.value.matches){
  let group=groups.get(hit.fileId)
  if(!group){group={path:hit.path,fileId:hit.fileId,matches:[]};groups.set(hit.fileId,group)}
  group.matches.push(hit)
 }
 return [...groups.values()]
})
const searchReady=computed(()=>!!searchBase.value&&searchBase.value===project.value?.head_revision&&!toolBusy.value&&!regexBusy.value&&!regexError.value)
const canReplaceSearch=computed(()=>ownerAccess.value&&searchReady.value&&!searchStale.value&&!uploadBusy.value&&!switchingFile.value&&!navigating.value&&!aiApplying.value&&!aiRepairActive.value&&!snapshotMutating.value&&!memberMutating.value&&!!searchResult.value.total)
let searchRefreshTimer:ReturnType<typeof setTimeout>|null=null
watch(()=>project.value?.head_revision,()=>{
 if(searchRefreshTimer!==null){clearTimeout(searchRefreshTimer);searchRefreshTimer=null}
 if(toolMode.value==='search'&&searchBase.value&&!toolBusy.value&&searchBase.value!==project.value?.head_revision){
  searchRefreshTimer=setTimeout(()=>{searchRefreshTimer=null;if(toolMode.value==='search'&&!toolBusy.value)void loadSearchSources()},250)
 }
})
const bibSources=shallowRef<PaperFile[]>([]),bibError=ref('')
const referenceRows=computed(()=>{
 const current=activeFile.value
 const editingBib=!!current&&bibSources.value.some(f=>f.id===current.id)
 if(!editingBib)return bibtexReferences(bibSources.value)
 const liveDraft=draft.value
 return bibtexReferences(bibSources.value.map(f=>f.id===current.id?{...f,content:liveDraft}:f))
})
const citationKeys=computed(()=>[...new Set(referenceRows.value.map(r=>r.key))])
const filteredReferences=computed(()=>{const q=referenceQuery.value.trim().toLowerCase();return referenceRows.value.filter(r=>(r.key+' '+r.title).toLowerCase().includes(q))})
const fileVersions=shallowRef<PaperVersionSummary[]>([]),selectedVersion=shallowRef<PaperFileVersion|null>(null),moreVersions=ref(false)
const versionDifference=computed(()=>selectedVersion.value?changedLineRange(selectedVersion.value.content,draft.value):null)
const snapshots=shallowRef<PaperProjectSnapshot[]>([])
const snapshotDetail=shallowRef<PaperSnapshotDetail|null>(null)
const snapshotMessage=ref('')
const draftScopeOwner=ref('')
const draftRows=shallowRef<PaperLocalDraft[]>([])
const draftEnabled=ref(false),draftMessage=ref(''),draftWarning=ref('')
const draftAvailable=computed(()=>!!draftScopeOwner.value&&draftScopeOwner.value===accountId.value&&project.value?.id===projectId.value)
const canRecoverDraft=computed(()=>writeAccess.value&&draftAvailable.value&&!saving.value&&(!activeFile.value||activeFile.value.kind!=='text'||draft.value===activeFile.value.content))
const writerId=globalThis.crypto?.randomUUID?.()||('writer-'+Date.now()+'-'+Math.random().toString(36).slice(2))
const ownBackups=new Map<string,PaperLocalDraft>()
const recoveredBackups=new Map<string,PaperLocalDraft>()
function resetLocalDraftScope(){
 draftScopeOwner.value='';draftEnabled.value=false;draftRows.value=[];draftMessage.value='';draftWarning.value=''
 ownBackups.clear();recoveredBackups.clear()
}
watch(accountId,resetLocalDraftScope)
function refreshLocalDrafts(){
 if(!draftAvailable.value){draftRows.value=[];return}
 try{draftEnabled.value=localDraftEnabled(localStorage,draftScopeOwner.value);draftRows.value=listLocalDrafts(localStorage,draftScopeOwner.value,projectId.value)}
 catch{draftWarning.value='无法读取本机草稿存储，请复制未保存的源码。'}
}
function initializeLocalDrafts(owner:string){
 resetLocalDraftScope()
 if(!owner||owner!==accountId.value)return
 draftScopeOwner.value=owner
 refreshLocalDrafts()
}
function recordLocalDraft(row:PaperLocalDraft){
 draftRows.value=[row,...draftRows.value.filter(item=>draftKey(item)!==draftKey(row))]
}
function deleteUnchangedLocalDraft(row:PaperLocalDraft){
 if(removeLocalDraft(localStorage,row))draftRows.value=draftRows.value.filter(item=>draftKey(item)!==draftKey(row))
}
function syncLocalDraft(){
 if(!draftAvailable.value)return
 const file=activeFile.value
 if(!file||file.kind!=='text')return
 try{
  const previous=ownBackups.get(file.id)
  if(draft.value===file.content){
   if(previous){deleteUnchangedLocalDraft(previous);ownBackups.delete(file.id)}
   return
  }
  if(!draftEnabled.value)return
  const row:PaperLocalDraft={version:1,owner:draftScopeOwner.value,projectId:projectId.value,fileId:file.id,writerId,path:file.path,baseRevision:file.revision,baseSHA:file.sha256||'',content:draft.value,updatedAt:Date.now()}
  writeLocalDraft(localStorage,row)
  ownBackups.set(file.id,row);recordLocalDraft(row);draftWarning.value=''
 }catch{draftWarning.value='本机草稿备份失败：存储空间不足或浏览器限制。请复制当前源码后继续。'}
}
function acknowledgeLocalDraft(saved:PaperFile){
 if(!draftAvailable.value)return
 try{
  const own=ownBackups.get(saved.id)
  if(own&&own.content===saved.content){deleteUnchangedLocalDraft(own);ownBackups.delete(saved.id)}
  const recovered=recoveredBackups.get(saved.id)
  if(recovered&&recovered.content===saved.content){deleteUnchangedLocalDraft(recovered);recoveredBackups.delete(saved.id)}
 }catch{draftWarning.value='无法清理已提交的本机草稿，请手动检查。'}
 syncLocalDraft()
}
function toggleDraftProtection(enabled:boolean){
 if(!draftAvailable.value)return
 try{
  setLocalDraftEnabled(localStorage,draftScopeOwner.value,enabled);draftEnabled.value=enabled
  draftMessage.value=enabled?'本机保护已开启，仅备份未保存源码。':'本机保护已关闭，已有草稿仍可查看和删除。'
  if(enabled)syncLocalDraft()
 }catch{draftWarning.value='无法更新本机草稿设置。'}
}
async function discardDraft(row:PaperLocalDraft){
 if(!draftAvailable.value||row.owner!==draftScopeOwner.value||row.projectId!==projectId.value)return
 if(!await confirmPaper('删除这份本机草稿？此操作不会修改服务器文件。'))return
 try{
  if(!removeLocalDraft(localStorage,row)){refreshLocalDrafts();draftMessage.value='草稿已变化，请重新选择。';return}
  if(draftKey(ownBackups.get(row.fileId)||row)===draftKey(row))ownBackups.delete(row.fileId)
  if(draftKey(recoveredBackups.get(row.fileId)||row)===draftKey(row))recoveredBackups.delete(row.fileId)
  refreshLocalDrafts();draftMessage.value='本机草稿已删除。'
 }catch{draftWarning.value='无法删除本机草稿，请检查浏览器设置。'}
}
async function recoverDraft(row:PaperLocalDraft){
 if(!canRecoverDraft.value||uploadBusy.value||switchingFile.value||navigating.value||row.owner!==draftScopeOwner.value||row.projectId!==projectId.value)return
 const target=files.value.find(f=>matchesLocalDraftBase(row,f))
 if(!target){draftMessage.value='服务器版本已变化，请复制草稿并手动合并。';return}
 if(!await confirmPaper('将本机草稿恢复至编辑器？基础版本一致时才可恢复，恢复后将按正常流程保存。'))return
 try{
  await selectFile(target)
  const file=activeFile.value
  if(!draftAvailable.value||disposed||row.owner!==draftScopeOwner.value||row.projectId!==projectId.value||!file||!matchesLocalDraftBase(row,file)||draft.value!==file.content||!sameLocalDraft(readLocalDraft(localStorage,row),row)){
   refreshLocalDrafts();draftMessage.value='文件或草稿已变化，请重新选择并手动合并。';return
  }
  recoveredBackups.set(file.id,row)
  if(row.content===file.content){acknowledgeLocalDraft(file);refreshLocalDrafts();draftMessage.value='草稿内容已存在于服务器。';return}
  draft.value=row.content
  draftMessage.value='草稿已恢复到编辑器，等待保存确认。'
  closeTool()
 }catch{draftWarning.value='无法恢复草稿，请复制草稿并手动合并。'}
}
function onDraftStorage(event:StorageEvent){
 if(draftAvailable.value&&(event.key===null||event.key.startsWith('atoman.papers.local-draft')))refreshLocalDrafts()
}

let toolSerial=0,bibSerial=0
function formatVersionDate(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toLocaleString()}
function closeAI(){if(aiApplying.value)return;aiOpen.value=false;aiExpanded.value=false;aiCollapsed.value=false}
function closeProjectTool(){if(aiApplying.value)return;toolSerial++;toolMode.value='';toolBusy.value=false;toolError.value='';selectedVersion.value=null;snapshotDetail.value=null;if(compactLayout.value&&layoutMode.value==='split')layoutMode.value='editor'}
function closeTool(){closeAI();closeProjectTool()}
function toggleTool(mode:ToolMode){
 if(aiApplying.value||mode==='compileHistory'&&!compileEnabled.value)return
 if((collaborationOpen.value&&mode!=='snapshots'&&(mode!=='ai'||!aiSharedState.value?.ready))||snapshotMutating.value||memberMutating.value||(!ownerAccess.value&&['history','snapshots','figures','ai','submission','git','compileHistory'].includes(mode)))return
 if(mode==='ai'){
  if(aiOpen.value){closeAI();return}
  leaveFocus();aiOpen.value=true;aiExpanded.value=false;aiCollapsed.value=false
  if(compactLayout.value){showFiles.value=false;layoutMode.value='editor'}
  return
 }
 if(toolMode.value===mode){if(leftToolOpen.value&&!showFiles.value){showFiles.value=true;return}closeProjectTool();return}
 leaveFocus();closeProjectTool();toolMode.value=mode
 if(leftToolOpen.value){showFiles.value=true}
 else {layoutMode.value='split';if(compactLayout.value)showFiles.value=false}
 refreshTool()
}
function refreshTool(){if(toolMode.value==='search')void loadSearchSources();else if(toolMode.value==='references')void refreshBib();else if(toolMode.value==='history')void loadVersions();else if(toolMode.value==='snapshots')void loadSnapshots();else if(toolMode.value==='drafts')refreshLocalDrafts();else if(toolMode.value==='members'&&ownerAccess.value)void loadMembers()}
function memberError(cause:unknown){
 const code=cause instanceof ApiErrorResponseError?cause.code:''
 return code==='papers.member_ineligible'?'该账号未获得 Papers 模块访问资格或授权已过期。':code==='papers.member_limit'?'项目成员已达 20 人上限。':'成员操作失败，请确认账号 UUID、权限和网络后重试。'
}
async function loadMembers(){
 if(!ownerAccess.value)return
 const pid=projectId.value,owner=accountId.value,serial=++toolSerial
 const valid=()=>!disposed&&pid===projectId.value&&owner===accountId.value&&serial===toolSerial&&toolMode.value==='members'&&ownerAccess.value
 toolBusy.value=true;toolError.value=''
 try{const rows=await listPaperMembers(pid);if(valid())members.value=Array.isArray(rows)?rows:[]}
 catch(cause){if(valid())toolError.value=memberError(cause)}
 finally{if(valid())toolBusy.value=false}
}
async function mutateMember(action:(pid:string)=>Promise<unknown>,success:string){
 if(!ownerAccess.value||memberMutating.value||toolBusy.value||navigating.value||disposed)return
 const pid=projectId.value,owner=accountId.value,serial=++memberSerial
 const valid=()=>!disposed&&pid===projectId.value&&owner===accountId.value&&serial===memberSerial&&ownerAccess.value
 memberMutating.value=true;toolError.value='';memberMessage.value=''
 try{
  await action(pid)
  if(valid()){memberMessage.value=success;await loadMembers()}
 }catch(cause){if(valid())toolError.value=memberError(cause)}
 finally{if(valid())memberMutating.value=false}
}
async function changeMember(uid:string,role:PaperMemberRole){
 if(!ownerAccess.value||!await confirmPaper('将此账号设为'+(role==='editor'?'编辑者':'阅读者')+'？该成员将能够读取当前项目的全部源码和资源。'))return
 await mutateMember(pid=>setPaperMember(pid,uid,role),'成员权限已更新。')
}
async function deleteMember(uid:string){
 if(!ownerAccess.value||!await confirmPaper('撤销该成员的项目访问权限？'))return
 await mutateMember(pid=>removePaperMember(pid,uid),'成员访问权限已撤销。')
}
function snapshotError(cause:unknown){
 const code=cause instanceof ApiErrorResponseError?cause.code:''
 if(code==='papers.snapshot_limit')return '快照已达 30 个上限，请先删除不需要的快照。'
 if(code==='papers.revision_conflict')return collaborationOpen.value?'项目版本已变化，请等待协作同步完成后重试。':'项目版本已变化，请刷新项目后重试。'
 if(code==='papers.snapshot_unavailable')return '快照引用的历史版本缺失或损坏，操作已停止。'
 return '快照操作失败，请检查权限、网络或服务版本。'
}
async function loadSnapshots(){
 const pid=projectId.value,owner=accountId.value,serial=++toolSerial
 const valid=()=>!disposed&&pid===projectId.value&&owner===accountId.value&&ownerAccess.value&&serial===toolSerial&&toolMode.value==='snapshots'
 toolBusy.value=true;toolError.value='';snapshotDetail.value=null
 try{const rows=await listPaperProjectSnapshots(pid);if(valid())snapshots.value=Array.isArray(rows)?rows:[]}
 catch(cause){if(valid())toolError.value=snapshotError(cause)}
 finally{if(valid())toolBusy.value=false}
}
async function previewSnapshot(id:string){
 if(snapshotMutating.value)return
 const pid=projectId.value,owner=accountId.value,serial=++toolSerial
 const valid=()=>!disposed&&pid===projectId.value&&owner===accountId.value&&ownerAccess.value&&serial===toolSerial&&toolMode.value==='snapshots'
 toolBusy.value=true;toolError.value='';snapshotDetail.value=null
 try{const row=await getPaperProjectSnapshot(pid,id);if(valid()&&row.id===id)snapshotDetail.value=row}
 catch(cause){if(valid())toolError.value=snapshotError(cause)}
 finally{if(valid())toolBusy.value=false}
}
function snapshotBlocked(){
 return !ownerAccess.value||(collaborationOpen.value&&currentCollaborationRevision()===null)||snapshotMutating.value||uploadBusy.value||toolBusy.value||switchingFile.value||navigating.value||saving.value||hasActiveCompile.value||compiling.value||!project.value||disposed
}
async function runSnapshotMutation(action:(pid:string,revision:number)=>Promise<void>,flush=true){
 if(snapshotBlocked())return
 const pid=projectId.value,owner=accountId.value,collaborating=collaborationOpen.value
 snapshotMutating.value=true;addingFile.value=true;toolError.value='';snapshotMessage.value=''
 try{
  await nextTick()
  if(!collaborating&&flush&&!await persist()){toolError.value='请先解决未保存源码或版本冲突，未执行快照操作。';return}
  if(disposed||pid!==projectId.value||owner!==accountId.value||collaborating!==collaborationOpen.value||navigating.value||!project.value||!ownerAccess.value)return
  const revision=collaborating?currentCollaborationRevision():project.value.head_revision
  if(!revision){toolError.value='请等待协作修改得到服务器确认后重试。';return}
  await action(pid,revision)
 }catch(cause){if(!disposed&&pid===projectId.value&&owner===accountId.value)toolError.value=snapshotError(cause)}
 finally{if(pid===projectId.value&&owner===accountId.value){snapshotMutating.value=false;addingFile.value=false;scheduleAuto()}}
}
async function createSnapshot(name:string){
 const owner=accountId.value
 await runSnapshotMutation(async (pid,revision)=>{
  await createPaperProjectSnapshot(pid,name,revision)
  if(disposed||pid!==projectId.value||owner!==accountId.value)return
  snapshotMessage.value=collaborationOpen.value?'项目快照已创建 · 版本 '+revision+'。':'项目快照已创建。'
  await loadSnapshots()
 })
}
async function deleteSnapshot(row:PaperProjectSnapshot){
 if(snapshotBlocked()||!await confirmPaper('删除快照「'+row.name+'」？不会删除文件历史或当前源码。'))return
 const owner=accountId.value
 await runSnapshotMutation(async pid=>{
  await deletePaperProjectSnapshot(pid,row.id)
  if(disposed||pid!==projectId.value||owner!==accountId.value)return
  snapshotMessage.value='快照已删除。'
  await loadSnapshots()
 },false)
}
async function restoreSnapshot(row:PaperSnapshotDetail){
 if(collaborationOpen.value||snapshotBlocked()||!await confirmPaper('恢复整个项目至「'+row.name+'」？将恢复文件、资源、路径和主文件设置。当前服务器状态会先保存为自动备份，其他窗口的本机草稿不会被覆盖。'))return
 await runSnapshotMutation(async pid=>{
  const result=await restorePaperProjectSnapshot(pid,row.id,project.value!.head_revision)
  if(disposed||pid!==projectId.value)return
  // The transaction has committed. Clear the old editor immediately so no
  // stale local content can be written against the new server revisions.
  fileSerial++;searchBase.value=0;searchSources.value=[];outlineCache.value=[];managedFile.value=null
  pendingSubmission=null;clearAuto();autoCompile.value=false
  project.value=result.project;files.value=result.files;activeFile.value=null;draft.value=''
  saveStatus.value='已恢复项目';saveError.value='';recommendedCompiler.value=undefined
  snapshotMessage.value='项目已恢复，回滚前状态已自动保存为快照。'
  refreshLocalDrafts()
  const main=result.files.find(f=>f.id===result.project.main_file_id)
  try{
   if(main){
    const content=await getPaperFile(pid,main.id)
    if(disposed||pid!==projectId.value)return
    if(content.id!==main.id||content.revision!==main.revision)throw new Error('Restored file changed')
    activeFile.value=content;draft.value=content.kind==='text'?content.content:'';revealFile(content.path)
    if(content.kind==='text'){recommendedCompiler.value=recommendedTexCompiler(content.content);if(recommendedCompiler.value&&compilerOptions.value.includes(recommendedCompiler.value))selectedCompiler.value=recommendedCompiler.value}
   }
  }catch{if(!disposed&&pid===projectId.value)fileError.value='项目已恢复，但重新读取主文件失败。请从文件栏重新打开文件。'}
  if(!disposed&&pid===projectId.value)await loadSnapshots()
 })
}
async function readToolFiles(targets:PaperFile[],pid:string,valid:()=>boolean){
 const owner=accountId.value,head=project.value?.head_revision,generation=loadSerial
 const stillCurrent=()=>valid()&&owner===accountId.value&&generation===loadSerial&&head===project.value?.head_revision&&pid===projectId.value&&project.value?.id===pid
 if(!owner||!head||!stillCurrent())return null
 const output:PaperFile[]=[]
 const encoder=new TextEncoder();let bytes=0
 for(let i=0;i<targets.length;i+=4){
  const group=await Promise.all(targets.slice(i,i+4).map(f=>readWorkspaceFile(pid,f)))
  if(!stillCurrent())return null
  for(const [index,file] of group.entries()){
   const expected=targets[i+index]
   if(!expected||file.id!==expected.id||file.path!==expected.path||file.kind!=='text'||file.revision!==expected.revision||(expected.sha256&&file.sha256!==expected.sha256)||(file.project_head_revision!==undefined&&file.project_head_revision!==head))throw new Error('项目已有变化，请刷新页面后重试。')
   bytes+=encoder.encode(file.content).byteLength
   if(bytes>4*1024*1024)throw new Error('源码超过项目工具读取容量限制。')
   completionIndex.remember(file)
   output.push(file)
  }
 }
 return output
}
async function refreshBib(){
 const serial=++bibSerial,pid=projectId.value
 const targets=files.value.filter(f=>f.kind==='text'&&/\.bib$/i.test(f.path))
 bibError.value='';bibSources.value=bibSources.value.filter(f=>targets.some(t=>t.id===f.id&&t.revision===f.revision))
 try{
  const rows=await readToolFiles(targets,pid,()=>!disposed&&serial===bibSerial&&pid===projectId.value)
  if(rows&&!disposed&&serial===bibSerial&&pid===projectId.value)bibSources.value=rows
 }catch{if(!disposed&&serial===bibSerial&&pid===projectId.value){bibSources.value=[];bibError.value='参考文献读取失败，请刷新。'}}
}
watch(()=>files.value.filter(f=>f.kind==='text'&&/\.bib$/i.test(f.path)).map(f=>f.id+':'+f.revision).join('|'),()=>void refreshBib())
async function loadSearchSources(){
 if(toolMode.value!=='search')return
 const serial=++toolSerial,pid=projectId.value
 const valid=()=>!disposed&&serial===toolSerial&&pid===projectId.value&&toolMode.value==='search'
 toolBusy.value=true;toolError.value='';searchBase.value=0;searchSources.value=[]
 try{
  if(!await persist())throw new Error('请先解决源码保存问题。')
  if(!valid()||!project.value)return
  const base=project.value.head_revision
  const rows=await readToolFiles(files.value.filter(f=>f.kind==='text'),pid,valid)
  if(!rows||!valid())return
  if(base!==project.value.head_revision)throw new Error('项目已有变化，请刷新搜索。')
  searchSources.value=rows;searchBase.value=base
 }catch(cause){if(valid())toolError.value=cause instanceof Error?cause.message:'项目搜索失败，请重试。'}
 finally{if(valid())toolBusy.value=false}
}
async function jumpSearch(hit:ProjectMatch){
 if(!searchReady.value||!searchResult.value.matches.includes(hit))return
 const live=liveSearchSources.value.find(f=>f.id===hit.fileId&&f.revision===hit.revision)
 if(!live||live.content.slice(hit.offset,hit.offset+hit.length)!==hit.matched)return
 if(hit.fileId===activeFile.value?.id){revealSource();await nextTick();editorRef.value?.goToMatch(hit.line,hit.column,hit.length);return}
 if(searchStale.value)return
 const file=files.value.find(f=>f.id===hit.fileId&&f.revision===hit.revision)
 if(!file)return
 await selectFile(file);await nextTick()
 if(activeFile.value?.id===hit.fileId&&activeFile.value.revision===hit.revision){revealSource();await nextTick();editorRef.value?.goToMatch(hit.line,hit.column,hit.length)}
}
async function appendReferences(targetId:string,raw:string):Promise<boolean>{
 const pid=projectId.value,owner=accountId.value,base=project.value?.head_revision,prior=activeFile.value,manifest=projectFileFence(files.value)
 if(!base||!prior)return false
 const valid=()=>!disposed&&!!owner&&owner===accountId.value&&pid===projectId.value&&project.value?.id===pid&&project.value?.head_revision===base&&manifest===projectFileFence(files.value)&&ownerAccess.value&&toolMode.value==='references'&&!collaborationOpen.value&&!navigating.value&&!saving.value&&!savePromise&&!switchingFile.value&&!snapshotMutating.value&&!memberMutating.value&&!compiling.value&&!hasActiveCompile.value&&!preparingUpload.value&&activeFile.value?.id===prior.id&&activeFile.value.revision===prior.revision&&(prior.kind!=='text'||draft.value===prior.content)
 if(!valid()||uploadBusy.value)return false
 const bibFiles=files.value.filter(f=>f.kind==='text'&&/\.bib$/i.test(f.path))
 if(targetId==='new'?(bibFiles.length!==0||files.value.some(f=>f.path==='references.bib')):!bibFiles.some(f=>f.id===targetId))return false
 toolError.value=''
 try{
  const rows=await readProjectText(bibFiles,base,id=>{
   const target=bibFiles.find(item=>item.id===id)
   return target?readWorkspaceFile(pid,target):getPaperFile(pid,id)
  },valid)
  if(!valid()||uploadBusy.value)return false
  const current=rows.find(f=>f.id===targetId)
  if(targetId!=='new'&&!current)return false
  const plan=planBibtexAppend(current?.content||'',raw,rows.flatMap(r=>existingBibtexKeys(r.content)))
  if(!await confirmPaper('将 '+plan.keys.length+' 条 BibTeX 文献导入 '+(current?.path||'references.bib')+'？仅追加条目，不自动插入正文引用。'))return false
  if(!valid()||uploadBusy.value)return false
  addingFile.value=true;clearAuto()
  try{
   await nextTick()
   if(!valid())return false
   const result=current?await managePaperFiles(pid,{action:'replace_text',base_revision:base,replacements:[{file_id:current.id,base_revision:current.revision,content:plan.content}]}):await managePaperFiles(pid,{action:'upload',base_revision:base,uploads:[{path:'references.bib',kind:'text',content:plan.content}]})
   if(!valid())return false
   const saved=result.files.find(f=>f.path===(current?.path||'references.bib')&&f.kind==='text')
   if(result.project.id!==pid||result.project.head_revision!==base+1||!saved||(current&&(saved.id!==current.id||saved.revision!==current.revision+1)))throw Error('Unexpected import result')
   const updated=result.files.find(f=>f.id===prior.id)
   if(!updated)throw Error('Active file missing')
   project.value={...result.project,access_role:'owner'};files.value=result.files
   const content=updated.id===saved.id?plan.content:prior.content
   activeFile.value={...updated,content};draft.value=content;saveStatus.value='已保存'
   await refreshBib()
   return true
  }finally{if(pid===projectId.value&&owner===accountId.value){addingFile.value=false;scheduleAuto()}}
 }catch(e){if(pid===projectId.value&&owner===accountId.value&&!disposed)toolError.value=e instanceof Error&&e.message.startsWith('项目已有引用键')?e.message:'参考文献导入未确认，请刷新项目并检查引用键。';return false}
}
async function jumpReference(entry:PaperReference){
 const file=files.value.find(f=>f.id===entry.fileId)
 if(!file)return
 await selectFile(file);await nextTick()
 if(activeFile.value?.id===entry.fileId){revealSource();await nextTick();editorRef.value?.goToLine(entry.line)}
}
async function replaceProject(scope?:ProjectReplaceScope){
 if(!canReplaceSearch.value||!project.value)return
 const pid=projectId.value,base=searchBase.value,owner=accountId.value,sources=searchSources.value,query=searchQuery.value,replacement=replaceQuery.value,options=searchOptions.value
 const valid=()=>!disposed&&pid===projectId.value&&owner===accountId.value&&toolMode.value==='search'&&base===searchBase.value&&base===project.value?.head_revision&&sources===searchSources.value&&query===searchQuery.value&&replacement===replaceQuery.value&&options===searchOptions.value&&!searchStale.value&&!navigating.value&&!aiApplying.value&&!aiRepairActive.value
 let replacements
 try{
  if(options.regex||sources.reduce((n,f)=>n+f.content.length,0)>65536){
   const controller=new AbortController()
   toolBusy.value=true
   try{replacements=await runProjectSearch({kind:'replace',files:sources,query,replacement,options,scope},controller.signal)}
   finally{if(pid===projectId.value&&owner===accountId.value)toolBusy.value=false}
  }else replacements=planProjectReplacement(sources,query,replacement,options,scope)
 }
 catch(cause){if(valid())toolError.value=cause instanceof Error?cause.message:'替换内容无效。';return}
 if(!valid()||!replacements.length)return
 const description=scope?.offset!==undefined?'此处匹配':scope?'所选文件中的匹配':'当前范围内的匹配'
 if(!await confirmPaper('将替换 '+replacements.length+' 个文件中'+description+'。原版本将保留在历史中。')||!valid())return
 addingFile.value=true;toolError.value=''
 try{
  await nextTick()
  if(!valid())return
  const result=await managePaperFiles(pid,{action:'replace_text',base_revision:base,replacements})
  if(disposed||pid!==projectId.value||owner!==accountId.value||!ownerAccess.value)return
  if(result.project.id!==pid||result.project.head_revision!==base+1||project.value?.head_revision!==base)throw Error('替换提交状态需刷新核对。')
  project.value=result.project;files.value=result.files
  const prior=activeFile.value
  if(prior){
   const updated=result.files.find(f=>f.id===prior.id)
   const change=replacements.find(f=>f.file_id===prior.id)
   if(updated){const content=change?.content??prior.content;activeFile.value={...updated,content};draft.value=content;saveStatus.value='已保存'}
  }

  if(outlineOpen.value&&outlineFull.value)void loadOutline()
 }catch(cause){if(!disposed&&pid===projectId.value&&owner===accountId.value){toolError.value=managementError(cause);searchBase.value=0}}
 finally{if(pid===projectId.value&&owner===accountId.value){addingFile.value=false;scheduleAuto();if(searchBase.value&&toolMode.value==='search')void loadSearchSources()}}
}
async function loadVersions(append=false){
 const file=activeFile.value,pid=projectId.value,serial=++toolSerial
 if(toolMode.value!=='history'||file?.kind!=='text'){fileVersions.value=[];selectedVersion.value=null;moreVersions.value=false;toolBusy.value=false;return}
 const valid=()=>!disposed&&serial===toolSerial&&pid===projectId.value&&activeFile.value?.id===file.id&&toolMode.value==='history'
 toolBusy.value=true;toolError.value=''
 if(!append){fileVersions.value=[];selectedVersion.value=null;moreVersions.value=false}
 try{
  const rows=await listPaperFileVersions(pid,file.id,append?fileVersions.value.at(-1)?.revision:undefined)
  if(valid()){fileVersions.value=append?[...fileVersions.value,...rows]:rows;moreVersions.value=rows.length===50}
 }catch{if(valid())toolError.value='无法读取文件历史，请重试。'}
 finally{if(valid())toolBusy.value=false}
}
async function previewVersion(version:PaperVersionSummary){
 const file=activeFile.value,pid=projectId.value,serial=++toolSerial
 if(!file||toolMode.value!=='history')return
 const valid=()=>!disposed&&serial===toolSerial&&pid===projectId.value&&activeFile.value?.id===file.id&&toolMode.value==='history'
 toolBusy.value=true;toolError.value='';selectedVersion.value=null
 try{const row=await getPaperFileVersion(pid,file.id,version.revision);if(valid()&&row.file_id===file.id&&row.revision===version.revision)selectedVersion.value=row}
 catch{if(valid())toolError.value='无法读取历史源码。'}
 finally{if(valid())toolBusy.value=false}
}
watch(()=>activeFile.value?.id,()=>{if(toolMode.value==='history')void loadVersions()})
async function restoreVersion(){
 const version=selectedVersion.value,file=activeFile.value,pid=projectId.value
 if(!ownerAccess.value||!version||!file||version.file_id!==file.id||uploadBusy.value||toolBusy.value||switchingFile.value||navigating.value)return
 if(!await confirmPaper('恢复历史源码？当前已保存版本会继续保留，恢复将创建一个新版本，不修改文件路径。'))return
 addingFile.value=true;toolError.value=''
 try{
  await nextTick()
  if(!await persist()||disposed||pid!==projectId.value||activeFile.value?.id!==file.id||navigating.value)return
  draft.value=version.content
  if(await persist()&&toolMode.value==='history')await loadVersions()
 }finally{if(pid===projectId.value){addingFile.value=false;scheduleAuto()}}
}

type OutlineRow=LatexHeading&{fileId:string;path:string;revision:number}
const outlineOpen=ref(true),outlineFull=ref(false),outlineLoading=ref(false),cursorLine=ref(1)
watch([accountId,projectId],()=>{outlineFull.value=false;outlineSerial++;outlineCache.value=[];outlineLoading.value=false},{flush:'sync'})
watch(()=>activeFile.value?.id,()=>{cursorLine.value=1})
const outlineCache=shallowRef<OutlineRow[]>([])
let outlineSerial=0
const outlineRows=computed(()=>{
 const a=activeFile.value
 const rest=outlineCache.value.filter(x=>x.fileId!==a?.id&&files.value.some(f=>f.id===x.fileId&&f.revision===x.revision))
 const local=a?.kind==='text'&&/\.tex$/i.test(a.path)?latexHeadings(draft.value).map(h=>({...h,fileId:a.id,path:a.path,revision:a.revision})):[]
 const main=project.value?.main_file_id
 return [...rest,...local].sort((x,y)=>(x.fileId===main?-1:0)-(y.fileId===main?-1:0)||x.path.localeCompare(y.path)||x.line-y.line).slice(0,600)
})
const activeOutline=computed(()=>outlineRows.value.filter(row=>row.fileId===activeFile.value?.id&&row.line<=cursorLine.value).at(-1))
async function loadOutline(){
 outlineFull.value=true
 const serial=++outlineSerial,pid=projectId.value,owner=accountId.value,generation=loadSerial
 outlineLoading.value=true
 const collected:OutlineRow[]=[]
 try{
  const active=activeFile.value
  if(active?.kind==='text'&&/\.tex$/i.test(active.path)){
   for(const h of latexHeadings(active.content).slice(0,600))collected.push({...h,fileId:active.id,path:active.path,revision:active.revision})
  }
  const targets=files.value.filter(f=>f.kind==='text'&&/\.tex$/i.test(f.path)&&f.id!==active?.id)
  for(let i=0;i<targets.length;i+=4){
   const group=await Promise.allSettled(targets.slice(i,i+4).map(f=>readWorkspaceFile(pid,f)))
   if(disposed||serial!==outlineSerial||pid!==projectId.value||owner!==accountId.value||generation!==loadSerial)return
   for(const result of group)if(result.status==='fulfilled'){
    const f=result.value
    if(f.project_head_revision!==undefined&&f.project_head_revision!==project.value?.head_revision||!files.value.some(row=>row.id===f.id&&row.path===f.path&&row.revision===f.revision&&row.kind===f.kind&&row.sha256===f.sha256))continue
    completionIndex.remember(f)
    for(const h of latexHeadings(f.content)){if(collected.length>=600)break;collected.push({...h,fileId:f.id,path:f.path,revision:f.revision})}
   }
  }
  if(serial===outlineSerial)outlineCache.value=collected
 }finally{if(serial===outlineSerial)outlineLoading.value=false}
}
function toggleOutline(){outlineOpen.value=!outlineOpen.value;if(outlineOpen.value&&outlineFull.value)void loadOutline()}
const outlineHeight=ref(readOutlineHeight())
function readOutlineHeight(){try{const value=JSON.parse(localStorage.getItem('atoman.papers.layout.v1')||'null')?.outline;return typeof value==='number'&&Number.isFinite(value)?Math.max(15,Math.min(70,Math.round(value))):35}catch{return 35}}
function resizeOutline(value:number){outlineHeight.value=Math.max(15,Math.min(70,Math.round(value)))}
let outlineDrag:{pointer:number;y:number;value:number;height:number}|null=null
function beginOutlineResize(e:PointerEvent){
 if(e.button!==0)return
 const el=e.currentTarget as HTMLElement,height=el.parentElement?.getBoundingClientRect().height||0
 if(!height)return
 outlineDrag={pointer:e.pointerId,y:e.clientY,value:outlineHeight.value,height};el.setPointerCapture(e.pointerId)
}
function moveOutlineResize(e:PointerEvent){const d=outlineDrag;if(!d||d.pointer!==e.pointerId)return;resizeOutline(d.value-(e.clientY-d.y)/d.height*100)}
function endOutlineResize(){outlineDrag=null}
async function jumpOutline(item:OutlineRow){
 const target=files.value.find(f=>f.id===item.fileId)
 if(!target)return
 if(target.id!==activeFile.value?.id&&target.revision!==item.revision){fileError.value='大纲已过期，请刷新。';return}
 if(layoutMode.value==='pdf')layoutMode.value=compactLayout.value?'editor':'split'
 if(aiPanelOpen.value)aiExpanded.value=false
 await selectFile(target);await nextTick()
 if(activeFile.value?.id===target.id&&activeFile.value.revision===item.revision){revealSource();await nextTick();editorRef.value?.goToLine(item.line)}
}

const newFilePath = ref('')
const saveStatus = ref('尚未打开文件')
const compileEnabled = ref(false)
const fastPreviewEnabled=ref(false)
const compilerOptions=ref<PaperCompiler[]>(['pdflatex'])
const selectedCompiler=ref<PaperCompiler>('pdflatex')
const recommendedCompiler=ref<PaperCompiler|undefined>(undefined)
const recommendedUnavailable=computed(()=>!!recommendedCompiler.value&&(!compileEnabled.value||!compilerOptions.value.includes(recommendedCompiler.value)))
let compilerChangedByUser=false
function compilerChanged(){compilerChangedByUser=true;scheduleAuto()}

const pdfEnabled = ref(false)
const compileJob = ref<PaperCompileJob | null>(null)
const previewJob = ref<PaperCompileJob | null>(null)
const submissionPDF=ref<{jobId:string;revision:number;pages:number}|null>(null)
const sharedPreviewBusy=ref(false),sharedPreviewError=ref('')
let sharedPreviewSerial=0
async function loadSharedPreview(){
 if(disposed||ownerAccess.value||!project.value||sharedPreviewBusy.value)return
 const pid=projectId.value,account=accountId.value,n=++sharedPreviewSerial,load=loadSerial
 const valid=()=>!disposed&&n===sharedPreviewSerial&&load===loadSerial&&pid===projectId.value&&account===accountId.value&&!ownerAccess.value
 sharedPreviewBusy.value=true;sharedPreviewError.value=''
 try{
  const job=await getPaperSharedPreview(pid)
  if(!valid())return
  previewJob.value=job?.project_id===pid&&job.status==='succeeded'&&job.pdf_available&&job.compile_mode!=='fast'?job:null
  pdfEnabled.value=!!previewJob.value
 }catch{
  if(valid()){previewJob.value=null;pdfEnabled.value=false;sharedPreviewError.value='暂时无法读取共享 PDF，请检查项目权限后刷新。'}
 }finally{if(n===sharedPreviewSerial)sharedPreviewBusy.value=false}
}
function resetSharedPreview(){sharedPreviewSerial++;sharedPreviewBusy.value=false;sharedPreviewError.value=''}
const showDiagnostics=ref(false),diagnosticCopyMessage=ref('')
async function copyCompileReport(){
 const job=compileJob.value,owner=accountId.value,pid=projectId.value
 if(!job||!ownerAccess.value||disposed)return
 const valid=()=>!disposed&&owner===accountId.value&&pid===projectId.value&&compileJob.value?.id===job.id
 try{await navigator.clipboard.writeText(compileReport(job));if(valid())diagnosticCopyMessage.value='已复制编译诊断。'}catch{if(valid())diagnosticCopyMessage.value='剪贴板不可用，请手动复制。'}
}
const diagnostics=computed(()=>(compileJob.value?.diagnostics||[]).slice(0,12))
const diagnosticStale=computed(()=>collaborationOpen.value||compileJob.value?.source_revision!==project.value?.head_revision || (activeFile.value?.kind==='text'&&(draft.value!==activeFile.value.content||(activeFile.value.project_head_revision??0)>(compileJob.value?.source_revision??0))))
const currentFileCompileDiagnostics=computed(()=>!diagnosticStale.value&&ownerAccess.value&&compileJob.value?.status==='failed'&&activeFile.value?.kind==='text'?diagnostics.value.filter(row=>row.file===activeFile.value?.path&&row.line):[])
watch(()=>[compileJob.value?.id,compileJob.value?.status],()=>{showDiagnostics.value=compileJob.value?.status==='failed';diagnosticCopyMessage.value=''})
async function jumpDiagnostic(item:PaperCompileDiagnostic){
 if(aiApplying.value||aiRepairActive.value||!item.file||!item.line||diagnosticStale.value)return
 const target=files.value.find(f=>f.path===item.file&&f.kind==='text')
 if(!target){syncMessage.value='当前项目中找不到对应源文件。';return}
 const jobId=compileJob.value?.id
 if(layoutMode.value==='pdf')layoutMode.value=compactLayout.value?'editor':'split'
 if(aiPanelOpen.value)aiExpanded.value=false
 await selectFile(target)
 await nextTick()
 if(jobId===compileJob.value?.id&&!diagnosticStale.value&&activeFile.value?.id===target.id)editorRef.value?.goToLine(item.line)
}

const previewStale = computed(() => !!previewJob.value && (previewJob.value.id !== compileJob.value?.id ||
 previewJob.value.source_revision !== (collaborationOpen.value?collaborationRevision.value:project.value?.head_revision) ||
 (previewJob.value.compiler||'pdflatex')!==selectedCompiler.value ||
 (!collaborationOpen.value&&activeFile.value?.kind === 'text' && draft.value !== activeFile.value.content)))
const editorPreferences=ref({...defaultEditorPreferences})
function refreshEditorPreferences(){try{editorPreferences.value=loadEditorPreferences(localStorage,accountId.value)}catch{editorPreferences.value={...defaultEditorPreferences}}}
refreshEditorPreferences()
watch(accountId,refreshEditorPreferences,{flush:'sync'})
watch(editorPreferences,value=>{try{saveEditorPreferences(localStorage,accountId.value,value)}catch{/* Storage unavailable. */}},{deep:true,flush:'sync'})
const aiSettingsHost=ref<HTMLElement|null>(null)
const aiEditorReview=shallowRef<{path:string;before:string;after:string;fileId:string;revision:number}|null>(null)
function clearEditorReview(){aiEditorReview.value=null;editorRef.value?.previewAIEdit?.(null)}
function previewAIInEditor(review:{path:string;before:string;after:string;fileId:string;revision:number;edit?:PaperAIEdit}|null){
 clearEditorReview()
 if(!review||!ownerAccess.value||!aiPanelOpen.value||!files.value.some(f=>f.id===review.fileId&&f.revision===review.revision&&f.path===review.path))return
 if(layoutMode.value==='pdf')setWorkspaceLayout(compactLayout.value?'editor':'split')
 if(compactLayout.value)showFiles.value=false
 if(review.edit&&activeFile.value?.id===review.fileId&&!collaborationOpen.value&&review.edit.baseline===draft.value&&editorRef.value?.previewAIEdit?.(review.edit))return
 aiEditorReview.value={path:review.path,before:review.before,after:review.after,fileId:review.fileId,revision:review.revision}
}
watch([projectId,accountId,()=>activeFile.value?.id,()=>activeFile.value?.revision,draft,()=>project.value?.head_revision,aiPanelOpen],clearEditorReview)
const editorRef=ref<InstanceType<typeof LatexEditor>|null>(null)
const aiToolsRef=ref<InstanceType<typeof PaperAIToolsType>|null>(null)
async function openPolish(range:import('@/components/papers/aiSuggestion').PaperAISourceRange){
 if(!ownerAccess.value||collaborationOpen.value||aiApplying.value||aiRepairActive.value||switchingFile.value||navigating.value||range.baseline!==draft.value)return
 const id=activeFile.value?.id,pid=projectId.value,owner=accountId.value
 aiOpen.value=true
 await nextTick()
 if(pid===projectId.value&&owner===accountId.value&&id===activeFile.value?.id&&ownerAccess.value&&range.baseline===draft.value)aiToolsRef.value?.preparePolish(range)
}
function captureAISelection(){return collaborationOpen.value?(collaborationRef.value?.getAISelection?.()??null):(editorRef.value?.getAISelection?.()??null)}
async function applyAIProject(base:number,replacements:PaperTextReplacement[],repairFence?:RepairApplyFence,proposalId?:string):Promise<boolean>{
 const pid=projectId.value,owner=accountId.value
 const prior=activeFile.value
 const valid=()=>!disposed&&!!owner&&owner===accountId.value&&pid===projectId.value&&project.value?.id===pid&&ownerAccess.value&&aiOpen.value&&!collaborationOpen.value&&!navigating.value&&!saving.value&&!savePromise&&!switchingFile.value&&!snapshotMutating.value&&!memberMutating.value&&!compiling.value&&!hasActiveCompile.value&&
  project.value?.head_revision===base&&(!repairFence||(aiRepairActive.value&&validRepairApplyFence(compileJob.value,{projectId:pid,revision:base,compiler:selectedCompiler.value},repairFence)))&&!!prior&&activeFile.value?.id===prior.id&&activeFile.value.revision===prior.revision&&draft.value===prior.content&&activeFile.value.content===prior.content&&replacements.every(change=>files.value.some(f=>f.id===change.file_id&&f.kind==='text'&&f.revision===change.base_revision))
 if(!valid()||uploadBusy.value||aiApplying.value||!replacements.length||replacements.length>5||new Set(replacements.map(row=>row.file_id)).size!==replacements.length)return false
 if(!await confirmPaper('将原子提交 '+replacements.length+' 个已审阅文件的修改？原版本会保留；普通文件管理写入可能使其他协作者的旧会话失效。'))return false
 if(!valid()||uploadBusy.value)return false
 aiApplying.value=true;addingFile.value=true;clearAuto()
 try{
  await nextTick()
  if(!valid())return false
  const result=await managePaperFiles(pid,{action:proposalId?'ai_apply':'replace_text',base_revision:base,replacements,...(proposalId?{ai_event_id:proposalId}:{})})
  if(disposed||pid!==projectId.value||owner!==accountId.value)return false
  if((proposalId&&!result.ai_event_id)||result.project.id!==pid||result.project.head_revision!==base+1||replacements.some(change=>!result.files.some(f=>f.id===change.file_id&&f.revision===change.base_revision+1)))throw Error('Unexpected project response')
  if(!valid())return false
  const updated=result.files.find(f=>f.id===prior?.id)
  if(prior&&!updated)throw Error('Active file missing')
  project.value={...result.project,access_role:'owner'};files.value=result.files
  if(prior&&updated){
   const change=replacements.find(row=>row.file_id===prior.id)
   const content=change?.content??prior.content
   activeFile.value={...updated,content};draft.value=content
   saveStatus.value='已保存';saveError.value=''
  }

  return true
 }catch{return false}
 finally{if(pid===projectId.value&&owner===accountId.value){aiApplying.value=false;addingFile.value=false;scheduleAuto()}}
}
async function rollbackAIActivity(event:PaperAIActivity):Promise<boolean>{
 const pid=projectId.value,owner=accountId.value,base=project.value?.head_revision,prior=activeFile.value
 if(!base||!prior||event.action!=='papers.ai.applied'||!event.id||!event.files.length||event.files.length>5||new Set(event.files.map(f=>f.file_id)).size!==event.files.length)return false
 const valid=()=>!disposed&&!!owner&&owner===accountId.value&&pid===projectId.value&&project.value?.id===pid&&project.value?.head_revision===base&&ownerAccess.value&&aiOpen.value&&!collaborationOpen.value&&!aiRepairActive.value&&!navigating.value&&!saving.value&&!savePromise&&!switchingFile.value&&!snapshotMutating.value&&!memberMutating.value&&!compiling.value&&!hasActiveCompile.value&&!preparingUpload.value&&activeFile.value?.id===prior.id&&activeFile.value.revision===prior.revision&&draft.value===prior.content&&activeFile.value.content===prior.content&&event.files.every(change=>files.value.some(f=>f.id===change.file_id&&f.kind==='text'&&f.revision===change.after_revision))
 if(!valid()||aiApplying.value||addingFile.value)return false
 if(!await confirmPaper('回滚这次 AI 操作涉及的 '+event.files.length+' 个文件？仅在这些文件之后没有修改时恢复原版本，并创建新的版本记录；其他文件不受影响。普通文件管理写入可能使协作会话失效。'))return false
 if(!valid()||aiApplying.value||addingFile.value)return false
 aiApplying.value=true;addingFile.value=true;clearAuto()
 try{
  await nextTick()
  if(!valid())return false
  const affected=event.files.find(f=>f.file_id===prior.id)
  // Read the immutable before-version for the currently visible file only.
  const original=affected?await getPaperFileVersion(pid,prior.id,affected.before_revision):null
  if(!valid()||(affected&&(!original||original.file_id!==prior.id||original.revision!==affected.before_revision||original.path!==prior.path)))return false
  const result=await managePaperFiles(pid,{action:'ai_rollback',base_revision:base,ai_event_id:event.id})
  if(disposed||pid!==projectId.value||owner!==accountId.value)return false
  if(!result.ai_event_id||result.project.id!==pid||result.project.head_revision!==base+1||event.files.some(change=>!result.files.some(f=>f.id===change.file_id&&f.revision===change.after_revision+1)))throw Error('Unexpected rollback response')
  if(!valid())return false
  const updated=result.files.find(f=>f.id===prior.id)
  if(!updated||(original&&updated.sha256!==original.sha256))throw Error('Unexpected rollback file')
  project.value={...result.project,access_role:'owner'};files.value=result.files
  const content=original?.content??prior.content
  activeFile.value={...updated,content};draft.value=content
  saveStatus.value='已回滚为新版本';saveError.value=''

  return true
 }catch{return false}
 finally{if(pid===projectId.value&&owner===accountId.value){aiApplying.value=false;addingFile.value=false;scheduleAuto()}}
}
function applyAIEdit(edit:PaperAIEdit){
 if(disposed||!ownerAccess.value||saving.value||navigating.value||switchingFile.value||uploadBusy.value||addingFile.value||snapshotMutating.value||compiling.value||
    activeFile.value?.kind!=='text'||activeFile.value.id!==edit.fileId)return false
 if(collaborationOpen.value){
  if(collaborationAccount.value!==accountId.value)return false
  return collaborationRef.value?.acceptAIEdit?.(edit)===true
 }
 if(edit.collaborationEpoch||activeFile.value.revision!==edit.revision||draft.value!==edit.baseline)return false
 return editorRef.value?.acceptAIEdit?.(edit)===true
}
const pdfRef=ref<InstanceType<typeof PaperPDFPreview>|null>(null)
const sourceMap=shallowRef<PaperSourceMap|null>(null)
const mapJob=ref('')
const displayedPDFJob=ref('')
const syncMessage=ref('')
let mapAbort:AbortController|undefined
let mapSerial=0
const syncReady=computed(()=>ownerAccess.value&&!collaborationOpen.value&&!aiRepairActive.value&&!aiApplying.value&&!!sourceMap.value&&!!previewJob.value&&mapJob.value===previewJob.value.id&&displayedPDFJob.value===mapJob.value&&previewJob.value.source_revision===project.value?.head_revision&&draft.value===activeFile.value?.content)
watch(()=>[projectId.value,previewJob.value?.id] as const,async ([pid,jid])=>{
 const serial=++mapSerial;mapAbort?.abort();mapAbort=new AbortController()
 sourceMap.value=null;mapJob.value='';syncMessage.value=''
 if(!jid||!ownerAccess.value)return
 try{
  const raw=await getPaperCompileSourceMap(pid,jid,mapAbort.signal)
  if(serial!==mapSerial||disposed||projectId.value!==pid)return
  sourceMap.value=decodeSourceMap(raw);mapJob.value=sourceMap.value?jid:''
 }catch{if(serial===mapSerial&&!disposed)sourceMap.value=null}
})
function checkSync(){
 if(!syncReady.value){syncMessage.value=previewJob.value?.source_revision!==project.value?.head_revision||draft.value!==activeFile.value?.content?'源码已更新，请重新编译后再定位。':'此 PDF 尚无定位数据，请重新编译。';return false}
 return true
}
async function jumpToPDF(){
 if(!checkSync()||!sourceMap.value||!activeFile.value)return
 const p=sourceToPDF(sourceMap.value,activeFile.value.path,editorRef.value?.getLine?.()||1, pdfRef.value?.page||1)
 if(!p){syncMessage.value='当前源码行没有对应的 PDF 内容。';return}
 if(sideToolOpen.value||layoutMode.value==='editor')setWorkspaceLayout(compactLayout.value?'pdf':'split')
 await nextTick()
 if(!await pdfRef.value?.showPosition(p[2],p[3]/10,p[4]/10,mapJob.value)){syncMessage.value='PDF 正在更新，请稍后再定位。';return}
 syncMessage.value=''
}
async function jumpFromPDF(pos:{jobId:string;page:number;x:number;y:number}){
 if(!checkSync()||!sourceMap.value||pos.jobId!==mapJob.value)return
 const p=pdfToSource(sourceMap.value,pos.page,pos.x,pos.y)
 if(!p){syncMessage.value='这个位置没有可定位的源码。';return}
 const target=files.value.find(f=>f.path===sourceMap.value?.files[p[0]]&&f.kind==='text')
 if(!target){syncMessage.value='没有找到对应的项目源文件。';return}
 if(layoutMode.value==='pdf')layoutMode.value=compactLayout.value?'editor':'split'
 if(aiPanelOpen.value)aiExpanded.value=false
 await selectFile(target)
 await nextTick()
 if(activeFile.value?.id===target.id&&syncReady.value&&pos.jobId===mapJob.value){editorRef.value?.goToLine?.(p[1]);syncMessage.value=''}
}
function jumpToCode(){const pos=pdfRef.value?.currentPosition();if(pos)void jumpFromPDF(pos)}

const workspaceRoot=ref<HTMLElement|null>(null)
const sourceColumn=ref<HTMLElement|null>(null)
const PANEL_PREFS_KEY='atoman.papers.layout.v1'
function readPanelPrefs():{files:number;preview:number;ai:number;aiWidth:number}{
 try{
  const data=JSON.parse(localStorage.getItem(PANEL_PREFS_KEY)||'null')
  return {files:typeof data?.files==='number'&&Number.isFinite(data.files)?Math.max(180,Math.min(420,data.files)):240,preview:typeof data?.preview==='number'&&Number.isFinite(data.preview)?Math.max(25,Math.min(75,data.preview)):49,ai:typeof data?.ai==='number'&&Number.isFinite(data.ai)?Math.max(25,Math.min(70,Math.round(data.ai))):43,aiWidth:typeof data?.aiWidth==='number'&&Number.isFinite(data.aiWidth)?Math.max(260,Math.min(600,Math.round(data.aiWidth))):340}
 }catch{return {files:240,preview:49,ai:43,aiWidth:340}}
}
const panelPrefs=readPanelPrefs()
const previewWidth=ref(panelPrefs.preview)
const filesWidth=ref(panelPrefs.files)
const aiHeight=ref(panelPrefs.ai)
const aiWidth=ref(panelPrefs.aiWidth)
function resizeAIWidth(value:number){aiWidth.value=Math.max(260,Math.min(600,Math.round(value)))}
type WidthDrag={pointer:number;x:number;value:number}
let aiDrag:WidthDrag|null=null
function beginAIResize(e:PointerEvent){if(e.button!==0)return;aiDrag={pointer:e.pointerId,x:e.clientX,value:aiWidth.value};(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}
function moveAIResize(e:PointerEvent){const d=aiDrag;if(!d||d.pointer!==e.pointerId)return;resizeAIWidth(d.value-(e.clientX-d.x))}
function endAIResize(){aiDrag=null}
const maxFilesWidth=()=>Math.max(180,Math.min(420,(workspaceRoot.value?.clientWidth||1200)-600))
function resizeFiles(value:number){filesWidth.value=Math.max(180,Math.min(maxFilesWidth(),value))}
function resizePreview(value:number){
 const full=workspaceRoot.value?.clientWidth||1200
 const sidebar=showFiles.value?(workspaceRoot.value?.querySelector('.papers-workspace__files')?.clientWidth||filesWidth.value):0
 const assistant=aiPanelOpen.value?(workspaceRoot.value?.querySelector('.papers-workspace__ai-panel')?.clientWidth||aiWidth.value):0
 const available=Math.max(1,full-sidebar-assistant-12)
 const min=Math.max(25,Math.min(50,280/available*100))
 previewWidth.value=Math.max(min,Math.min(100-min,value))
}
function resetPanelWidths(){filesWidth.value=240;previewWidth.value=49;resizeFiles(240);resizePreview(49)}
watch([filesWidth,previewWidth,aiHeight,aiWidth,outlineHeight],([files,preview,ai,aiWidth,outline])=>{try{localStorage.setItem(PANEL_PREFS_KEY,JSON.stringify({files,preview,ai,aiWidth,outline}))}catch{/* layout storage is optional */}})
let filesDrag:WidthDrag|null=null
function beginFilesResize(e:PointerEvent){if(e.button!==0)return;filesDrag={pointer:e.pointerId,x:e.clientX,value:filesWidth.value};(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}
function moveFilesResize(e:PointerEvent){const d=filesDrag;if(!d||d.pointer!==e.pointerId)return;resizeFiles(d.value+e.clientX-d.x)}
function endFilesResize(){filesDrag=null}
const isCompactViewport=()=>typeof window!=='undefined'&&(window.innerWidth<900||document.documentElement.dataset.atomanApp==='mobile')
const compactLayout=ref(isCompactViewport())
const moreToolsOpen=ref(false)
const showFiles=ref(!compactLayout.value)
const layoutMode=ref<'split'|'editor'|'pdf'>(compactLayout.value?'editor':'split')
const focusMode=ref(false)
usePlayerPresentationLease(()=>"background",()=>focusMode.value)
let previousFocusLayout:{mode:'split'|'editor'|'pdf';files:boolean}|null=null
const desktopRail=computed(()=>!compactLayout.value&&!focusMode.value&&!!project.value&&!loading.value&&!error.value)
function leaveFocus(){
 if(!focusMode.value)return
 focusMode.value=false
 if(previousFocusLayout){layoutMode.value=previousFocusLayout.mode;showFiles.value=previousFocusLayout.files}
 previousFocusLayout=null
}
function toggleFocus(){
 if(focusMode.value){leaveFocus();return}
 if(compactLayout.value||auxiliaryOpen.value||collaborationOpen.value||!project.value||loading.value||error.value)return
 previousFocusLayout={mode:layoutMode.value,files:showFiles.value}
 focusMode.value=true;showFiles.value=false;layoutMode.value='editor'
}
function toggleFilePane(){if(focusMode.value){leaveFocus();showFiles.value=true}else showFiles.value=!showFiles.value}
watch([projectId,accountId],leaveFocus)
function setWorkspaceLayout(mode:'split'|'editor'|'pdf'){
 if(aiApplying.value||snapshotMutating.value||memberMutating.value)return
 leaveFocus();if(sideToolOpen.value)closeProjectTool();aiExpanded.value=false
 layoutMode.value=compactLayout.value&&mode==='split'?'editor':mode
 if(compactLayout.value)showFiles.value=false
}
async function compileAndShowPDF(){setWorkspaceLayout(compactLayout.value?'pdf':'split');await nextTick();await compileNow()}
function revealSource(){if(compactLayout.value){setWorkspaceLayout('editor');showFiles.value=false}}
async function insertReference(key:string){if(!writeAccess.value)return;if(compactLayout.value){revealSource();await nextTick()}editorRef.value?.insertCitation(key)}
function onViewportChange(){const small=isCompactViewport();if(small===compactLayout.value){if(!small){resizeFiles(filesWidth.value);resizePreview(previewWidth.value)}return;}if(small)leaveFocus();compactLayout.value=small;showFiles.value=!small;moreToolsOpen.value=false;if(small&&!sideToolOpen.value&&layoutMode.value==='split')layoutMode.value='editor';if(!small&&auxiliaryOpen.value&&layoutMode.value!=='pdf')layoutMode.value='split';aiExpanded.value=false}
const autoCompile=ref(false),serverAutoCompile=ref(false),autoAttempted=ref(''),autoWaiting=ref(false)
let previewDrag:(WidthDrag&{available:number})|null=null
let autoTimer:ReturnType<typeof setTimeout>|null=null
let lastAutoCompile:number|null=null
let lastAutoChange=Date.now()
let autoDue:number|null=null
function beginResize(e:PointerEvent){
 if(e.button!==0||!workspaceRoot.value)return
 const root=workspaceRoot.value
 const sidebar=showFiles.value?(root.querySelector('.papers-workspace__files')?.clientWidth||0):0
 const assistant=aiPanelOpen.value?(root.querySelector('.papers-workspace__ai-panel')?.clientWidth||0):0
 previewDrag={pointer:e.pointerId,x:e.clientX,value:previewWidth.value,available:Math.max(1,root.clientWidth-sidebar-assistant-12)}
 ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function resizeMove(e:PointerEvent){const d=previewDrag;if(!d||d.pointer!==e.pointerId)return;resizePreview(d.value-(e.clientX-d.x)/d.available*100)}
function endResize(){previewDrag=null}

const needsAuto=computed(()=>needsAutomaticCompile({
 dirty:activeFile.value?.kind==='text'&&draft.value!==activeFile.value.content,
 projectId:projectId.value,revision:project.value?.head_revision,compiler:selectedCompiler.value,mode:fastPreviewEnabled.value?'fast':'full',
 current:compileJob.value,preview:previewJob.value,attempted:autoAttempted.value
}))
const autoStatus=computed(()=>!autoCompile.value?'自动编译：停止输入后合并修改，至少间隔 60 秒；启用快速预览时自动编译使用快速模式，手动完整编译始终可用。':!needsAuto.value?'当前版本已编译或已尝试；如失败可手动重试。':autoWaiting.value?'已合并修改，等待自动编译。':'等待保存、当前编译任务或网络恢复。')
function clearAuto(){if(autoTimer)clearTimeout(autoTimer);autoTimer=null;autoDue=null;autoWaiting.value=false}
function canAutoStart(){
 return !disposed&&autoCompile.value&&needsAuto.value&&compileEnabled.value&&ownerAccess.value&&!collaborationOpen.value&&!recommendedUnavailable.value&&!aiRepairActive.value&&!aiApplying.value&&!hasActiveCompile.value&&!compiling.value&&!switchingFile.value&&!navigating.value&&!uploadBusy.value&&!snapshotMutating.value&&!memberMutating.value&&!saving.value&&!saveError.value&&!loading.value&&navigator.onLine!==false&&document.visibilityState!=='hidden'
}
function scheduleAuto(){
 if(!canAutoStart()){clearAuto();return}
 const now=Date.now(),delay=automaticCompileDelay(now,lastAutoChange,lastAutoCompile),due=now+delay
 // Status polling and save completion must not postpone an existing deadline.
 if(autoTimer!==null&&autoDue===due)return
 clearAuto();autoDue=due;autoWaiting.value=true
 autoTimer=setTimeout(()=>{
  autoTimer=null;autoDue=null;autoWaiting.value=false
  if(canAutoStart())void submitCompile(undefined,true)
 },delay)
}
function resetAutoScope(){
 clearAuto();autoCompile.value=false;serverAutoCompile.value=false;autoAttempted.value='';lastAutoCompile=null;lastAutoChange=Date.now()
}
watch(autoCompile,enabled=>{if(enabled){lastAutoChange=Date.now();scheduleAuto()}else clearAuto()})
watch([draft,()=>project.value?.head_revision,selectedCompiler],()=>{lastAutoChange=Date.now();scheduleAuto()})
watch([needsAuto,compileEnabled,ownerAccess,collaborationOpen,recommendedUnavailable,aiRepairActive,aiApplying,loading,saving,snapshotMutating,memberMutating,uploadBusy],scheduleAuto)
watch(compileJob,job=>{if(job?.status==='succeeded'&&job.pdf_available)previewJob.value=job})

const compileError = ref('')
const compiling = ref(false)
const canceling = ref(false)
const compileStateLabel = computed(()=>compileStatusLabel(compileJob.value?.status))
const hasActiveCompile = computed(() => !!compileJob.value &&
  ['queued', 'running', 'recovering'].includes(compileJob.value.status))
watch([hasActiveCompile,compiling,switchingFile,navigating,addingFile,saveError],()=>scheduleAuto())
const canCancelCompile = computed(() => hasActiveCompile.value && !compileJob.value?.cancel_requested)
let compilePollTimer: ReturnType<typeof setTimeout> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null
let saveRetryTimer: ReturnType<typeof setTimeout> | null = null
let saveRetryAttempt=0
let retryableSave=false
let savePromise: Promise<boolean> | null = null
let loadSerial = 0
let fileSerial = 0
let disposed = false
let pollSerial=0
let historySerial=0
let pendingSubmission:{projectId:string;revision:number;compiler:PaperCompiler;key:string;automatic?:boolean;mode?:'full'|'fast'}|null=null

async function loadProject() {
  fileContentCache.clear();completionIndex.clear()
  const serial = ++loadSerial
  const requestedProjectId = projectId.value
  const ownerAtStart=accountId.value
  loading.value = true
  error.value = ''
  try {
    let [currentProject, currentFiles, capability] = await Promise.all([
      getPaperProject(requestedProjectId), fetchProjectFilesForLoad(requestedProjectId),
      Promise.resolve().then(() => getPaperCompileCapability(requestedProjectId)).catch(():PaperCompileCapability => ({ enabled: false, pdf_available: false })),
    ])
    if (disposed || serial !== loadSerial || requestedProjectId !== projectId.value || ownerAtStart!==accountId.value) return
    const manifestMatches=()=>currentProject.id===requestedProjectId&&!currentFiles.some(file=>file.project_head_revision!==undefined&&file.project_head_revision!==currentProject.head_revision)
    if(!manifestMatches()){
      // A concurrent save may occur between the project and file-list
      // requests. Retry once; never accept a mixed manifest.
      currentProject=await getPaperProject(requestedProjectId)
      currentFiles=await fetchProjectFilesForLoad(requestedProjectId)
      if(disposed||serial!==loadSerial||requestedProjectId!==projectId.value||ownerAtStart!==accountId.value)return
      if(!manifestMatches())throw Error('Project manifest changed during load')
    }
    project.value = currentProject
    folderManagementV2.value=currentProject.file_management_v2===true
    files.value = rememberWorkspaceFiles(requestedProjectId, currentFiles)
    initializeLocalDrafts(ownerAtStart)
    compileEnabled.value = ownerAccess.value && capability?.enabled === true
    pdfEnabled.value = compileEnabled.value && capability?.pdf_available === true
    serverAutoCompile.value=compileEnabled.value&&capability?.automatic_compile===true
    fastPreviewEnabled.value=compileEnabled.value&&capability?.fast_preview===true
    compilerOptions.value=['pdflatex']
    if(compileEnabled.value&&capability.compilers?.includes('xelatex'))compilerOptions.value.push('xelatex')
    if(compileEnabled.value&&capability.compilers?.includes('lualatex'))compilerOptions.value.push('lualatex')
    if(!compilerOptions.value.includes(selectedCompiler.value))selectedCompiler.value='pdflatex'

    const main = currentFiles.find((file) => file.id === currentProject.main_file_id) || currentFiles[0]
    if (main) await selectFile(main)
    if(disposed||serial!==loadSerial||requestedProjectId!==projectId.value)return
    if(main&&activeFile.value?.id===main.id&&activeFile.value.kind==='text'){
      recommendedCompiler.value=recommendedTexCompiler(activeFile.value.content)
      if(compileEnabled.value&&recommendedCompiler.value&&compilerOptions.value.includes(recommendedCompiler.value))selectedCompiler.value=recommendedCompiler.value
    }

    if(!ownerAccess.value&&!disposed&&serial===loadSerial&&ownerAtStart===accountId.value){
      resetSharedPreview()
      void loadSharedPreview()
    }
    if (compileEnabled.value && !disposed && serial === loadSerial) {
      // Do not hold the editor's loading state hostage to queue history.
      const historyRequest=++historySerial
      void listPaperCompileJobs(requestedProjectId).then((history) => {
        if (!disposed && serial === loadSerial && historyRequest===historySerial && requestedProjectId === projectId.value) {
          compileJob.value = history[0] ?? null
          const priorCompiler=compileJob.value?.compiler||recommendedCompiler.value||'pdflatex'
          if(!compilerChangedByUser&&compilerOptions.value.includes(priorCompiler))selectedCompiler.value=priorCompiler

          previewJob.value = history.find(job => job.status === 'succeeded' && job.pdf_available) ?? null
          scheduleCompilePoll()
        }
      }).catch(() => {})
    }
  } catch {
    if (!disposed && serial === loadSerial) {
      error.value = '无法打开论文。请确认项目存在且当前账号具有访问权限。'
    }
  } finally {
    if (!disposed && serial === loadSerial){loading.value = false;if(!error.value&&project.value&&outlineOpen.value&&outlineFull.value)void loadOutline()}
  }
}

function clearSaveRetry(){if(saveRetryTimer)clearTimeout(saveRetryTimer);saveRetryTimer=null}
function scheduleSaveRetry(){
 clearSaveRetry()
 if(!retryableSave||saveRetryAttempt>=3||navigator.onLine===false||disposed)return
 const delay=2000*2**saveRetryAttempt++
 saveRetryTimer=setTimeout(()=>{saveRetryTimer=null;if(retryableSave&&!disposed&&!navigating.value)void persist()},delay)
}
function reconnectSave(){if(!disposed&&activeFile.value?.kind==='text'&&draft.value!==activeFile.value.content&&retryableSave){saveRetryAttempt=0;clearSaveRetry();void persist()}}
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  clearSaveRetry();saveRetryAttempt=0
  saveStatus.value = navigator.onLine===false?'离线 · 尚未保存':'尚未保存'
  saveTimer = setTimeout(() => { void persist() }, 800)
}

watch(draft,()=>syncLocalDraft(),{flush:'sync'})
watch(draft, (content) => {
  if (!collaborationOpen.value && writeAccess.value && activeFile.value?.kind === 'text' && content !== activeFile.value.content) { scheduleSave();scheduleAuto() }
})

// All consumers share one drain promise. In particular a debounce callback
// and a file/route transition cannot issue concurrent optimistic-lock writes.
function persist(): Promise<boolean> {
  // The live Y.Doc owns text updates while this file is collaborative.
  if(collaborationOpen.value)return Promise.resolve(false)
  if(saveTimer){clearTimeout(saveTimer);saveTimer=null}
  clearSaveRetry()
  if(savePromise)return savePromise
  const pid=project.value?.id,owner=accountId.value,generation=loadSerial
  const initial=activeFile.value
  if(!pid||pid!==projectId.value||!initial||initial.kind!=='text')return Promise.resolve(true)
  if(!owner)return Promise.resolve(false)
  const currentScope=()=>!disposed&&owner===accountId.value&&generation===loadSerial&&project.value?.id===pid&&projectId.value===pid&&activeFile.value?.id===initial.id
  if(draft.value===initial.content){saveError.value='';retryableSave=false;saveRetryAttempt=0;saveStatus.value='已保存';return Promise.resolve(true)}
  if(!writeAccess.value){saveStatus.value='只读 · 尚未保存';saveError.value='当前账号已无编辑权限，请复制当前源码。';return Promise.resolve(false)}
  if(navigator.onLine===false){retryableSave=true;saveStatus.value='离线 · 尚未保存';saveError.value='当前网络已断开，恢复连接后将自动保存。';return Promise.resolve(false)}
  saving.value=true;saveStatus.value='保存中...'
  const work=(async()=>{
    while(currentScope()){
      const file=activeFile.value!,content=draft.value,priorHead=project.value!.head_revision
      if(content===file.content){saveStatus.value='已保存';saveError.value='';retryableSave=false;saveRetryAttempt=0;return true}
      try{
        const saved=await savePaperFile(pid,file.id,content,file.revision)
        if(!currentScope())return false
        if(saved.id!==file.id||saved.kind!=='text'||saved.path!==file.path||saved.content!==content||!Number.isSafeInteger(saved.revision)||saved.revision<file.revision||(saved.project_head_revision!==undefined&&(!Number.isSafeInteger(saved.project_head_revision)||saved.project_head_revision<priorHead)))throw new Error('Invalid saved file')
        activeFile.value=saved
        acknowledgeLocalDraft(saved)
        files.value=files.value.map(item=>item.id===saved.id?{...item,...saved,content:''}:item)
        const expectedHead=priorHead+(saved.revision>file.revision?1:0)
        const observedHead=saved.project_head_revision??expectedHead
        if(observedHead===expectedHead)project.value!.head_revision=observedHead
        else{
          // Do not advance the project CAS against a stale file manifest.
          // File-level saves remain safe; project-wide writes must refresh.
          refreshMessage.value='当前文件已保存，但其他窗口也更新了项目。请刷新项目后再执行全文检索、编译、文件管理或跨文件修改。'
        }
        saveError.value='';retryableSave=false;saveRetryAttempt=0
        if(saveTimer){clearTimeout(saveTimer);saveTimer=null}
      }catch(cause){
        if(currentScope()){
          saveStatus.value='保存失败'
          const code=cause instanceof ApiErrorResponseError?cause.code:''
          retryableSave=!(cause instanceof ApiErrorResponseError)||cause.status>=500||cause.status===429
          if(code==='papers.revision_conflict')retryableSave=false
          if(retryableSave)scheduleSaveRetry()

          if(code==='papers.read_only'||code==='papers.project_not_found'||code==='papers.invite_required'){if(project.value)project.value.access_role='viewer';compileEnabled.value=false;pdfEnabled.value=false;stopCompilePoll();clearAuto();closeTool();retryableSave=false}
          saveError.value=code==='papers.read_only'||code==='papers.project_not_found'||code==='papers.invite_required'?'项目编辑权限已变化，请复制当前源码。':code==='papers.revision_conflict'?'文件已被其他窗口或协作者修改。请复制当前源码，刷新后手动合并。':code==='papers.compile_source_limit'?'超过项目源码容量限制，请缩减内容后重试。':retryableSave?'网络或服务暂时不可用，恢复连接后将尝试保存。':'保存失败，请检查网络后重试。'
        }
        return false
      }
    }
    return false
  })()
  savePromise=work
  void work.finally(()=>{if(savePromise===work){savePromise=null;saving.value=false}})
  return work
}

async function copyDraft(){
  try{await navigator.clipboard.writeText(draft.value);saveStatus.value='当前源码已复制'}
  catch{saveStatus.value='请在编辑器中手动复制源码'}
}

async function selectFile(file:PaperFile){
  if(collaborationOpen.value)return
  if(navigating.value||preparingUpload.value||snapshotMutating.value)return
  const serial=++fileSerial
  const pid=projectId.value,owner=accountId.value,generation=loadSerial
  const valid=()=>!disposed&&serial===fileSerial&&pid===projectId.value&&owner===accountId.value&&generation===loadSerial&&!navigating.value
  if(activeFile.value?.id===file.id){switchingFile.value=false;if(compactLayout.value){showFiles.value=false;if(layoutMode.value==='pdf')layoutMode.value='editor'}return}
  switchingFile.value=true
  try{
    // Read-only is applied before saving or fetching another file. Keep
    // the active draft intact until the requested file actually arrives.
    await nextTick()
    if(activeFile.value&&!await persist())return
    if(!valid())return
    fileError.value=''
    const content=await readWorkspaceFile(pid,file)
    if(content.id!==file.id||content.kind!==file.kind||!Number.isSafeInteger(content.revision)||content.revision<1)throw Error('Unexpected file response')
    if(!valid())return
    // A change emitted just before CodeMirror became read-only must also
    // be saved. Never overwrite a dirty draft with an incoming response.
    if(!await persist())return
    if(!valid())return
    if(content.revision!==file.revision||content.path!==file.path||(file.sha256&&content.sha256!==file.sha256)||(content.project_head_revision!==undefined&&content.project_head_revision!==project.value?.head_revision)){
      const [latest,manifest]=await Promise.all([getPaperProject(pid),listPaperFiles(pid)])
      if(!valid())return
      const row=manifest.find(item=>item.id===content.id)
      if(latest.id!==pid||!row||row.path!==content.path||row.kind!==content.kind||row.revision!==content.revision||(row.sha256&&row.sha256!==content.sha256)||(content.project_head_revision!==undefined&&latest.head_revision!==content.project_head_revision)||manifest.some(item=>item.project_head_revision!==undefined&&item.project_head_revision!==latest.head_revision)){
        fileError.value='项目在读取过程中发生变化，请刷新后重试。';return
      }
      project.value=latest;files.value=manifest
      refreshMessage.value=''
    }
    files.value=files.value.map(item=>item.id===content.id?{...item,...content,content:''}:item)
    // Index the saved file when leaving it, not on every autosave or
    // initial load. The open editor uses its live CodeMirror document.
    if(activeFile.value)completionIndex.remember(activeFile.value)
    activeFile.value=content;draft.value=content.kind==='text'?content.content:'';revealFile(content.path)
    saveStatus.value=content.kind==='binary'?'资源文件':'已保存'
    saveError.value=''
    if(compactLayout.value){showFiles.value=false;if(layoutMode.value==='pdf')layoutMode.value='editor'}
  }catch{if(valid())fileError.value='无法读取该文件，请重试。'}
  finally{if(serial===fileSerial)switchingFile.value=false}
}

async function selectTreeFile(file:PaperFile){
 if(!canChooseTreeFile.value)return
 await selectFile(file)
 if(activeFile.value?.id===file.id){aiExpanded.value=false;if(compactLayout.value||layoutMode.value==='pdf')setWorkspaceLayout('editor')}
}
async function addFile(){
  if(!ownerAccess.value||!newFilePath.value||uploadBusy.value||switchingFile.value||navigating.value)return
  const pid=projectId.value
  addingFile.value=true;fileError.value=''
  try{
    await nextTick()
    if(!await persist()||disposed||pid!==projectId.value||navigating.value)return
    const created=await createPaperFile(pid,newFilePath.value)
    if(disposed||pid!==projectId.value||navigating.value)return
    files.value=[...files.value,created].sort((a,b)=>a.path.localeCompare(b.path))
    if(project.value){
      const expected=project.value.head_revision+1
      if(created.project_head_revision===undefined||created.project_head_revision===expected)project.value.head_revision=expected
      else refreshMessage.value='文件已创建，但其他窗口也更新了项目。正在核对项目文件清单。'
    }
    newFilePath.value=''

    await selectFile(created)
  }catch(cause){
    if(!disposed&&pid===projectId.value)fileError.value=cause instanceof ApiErrorResponseError&&cause.code==='papers.file_exists'?'文件名与现有文件或文件夹冲突。':'无法创建文件，请检查路径、格式或项目容量。'
  }finally{if(pid===projectId.value){addingFile.value=false;scheduleAuto()}}
}

function stopCompilePoll() {
  if (compilePollTimer) clearTimeout(compilePollTimer)
  compilePollTimer = null
}

function scheduleCompilePoll() {
  stopCompilePoll()
  if (disposed || !compileEnabled.value || !compileJob.value ||
      !['queued', 'running', 'recovering'].includes(compileJob.value.status)) return
  compilePollTimer = setTimeout(() => { void refreshCompileStatus() }, 2500)
}

async function refreshCompileStatus() {
  const current = compileJob.value
  const requestedProjectId = projectId.value
  if (!current || disposed || !compileEnabled.value || canceling.value) return
  const serial=++pollSerial
  if (document.visibilityState === 'hidden') { scheduleCompilePoll(); return }
  try {
    const latest = await getPaperCompileJob(requestedProjectId, current.id)
    if (disposed || serial!==pollSerial || requestedProjectId !== projectId.value || compileJob.value?.id !== current.id) return
    compileJob.value = latest
    compileError.value = ''
  } catch {
    if (!disposed && serial===pollSerial && requestedProjectId === projectId.value) compileError.value = '暂时无法更新编译状态，请检查网络。'
  } finally {
    if (!disposed && serial===pollSerial && requestedProjectId === projectId.value) scheduleCompilePoll()
  }
}

async function compileNow(){if(aiRepairActive.value||aiApplying.value)return;return submitCompile()}
async function compileFast(){if(!fastPreviewEnabled.value||aiRepairActive.value||aiApplying.value)return;return submitCompile(undefined,false,'fast')}
async function compileForAI(revision:number,compiler:PaperCompiler):Promise<PaperCompileJob|null>{
 if(!aiRepairActive.value||!aiOpen.value||collaborationOpen.value||project.value?.head_revision!==revision||selectedCompiler.value!==compiler||draft.value!==activeFile.value?.content||saving.value||savePromise||saveError.value||!activeFile.value)return null
 return await submitCompile({revision,compiler})??null
}
async function submitCompile(expected?:{revision:number;compiler:PaperCompiler},automatic=false,requestedMode:'full'|'fast'='full'):Promise<PaperCompileJob|undefined> {
  if (!compileEnabled.value || !ownerAccess.value || compiling.value || snapshotMutating.value || hasActiveCompile.value || !project.value || switchingFile.value || navigating.value || uploadBusy.value || disposed) return
  const collaborating=collaborationOpen.value
  if(collaborating&&currentCollaborationRevision()===null)return
  const requestedProjectId = projectId.value,owner=accountId.value
  compileError.value = ''
  clearAuto()
  compiling.value = true
  historySerial++
  try {
    // Do not compile an unsaved draft, even if a debounce timer is pending.
    if (!collaborating&&!await persist()) {
      compileError.value = '请先解决源码保存失败或版本冲突。'
      return
    }
    const revision=collaborating?currentCollaborationRevision():project.value?.head_revision
    if(disposed||requestedProjectId!==projectId.value||owner!==accountId.value||collaborating!==collaborationOpen.value||!revision)return
    const mode=expected?'full':automatic&&fastPreviewEnabled.value?'fast':requestedMode
    if(mode==='fast'&&!fastPreviewEnabled.value)return
    if(automatic){
      if(!autoCompile.value||collaborating||aiRepairActive.value||aiApplying.value||document.visibilityState==='hidden'||navigator.onLine===false||!needsAuto.value)return
      autoAttempted.value=compileInputIdentity(revision,selectedCompiler.value,mode)
    }
    lastAutoCompile=Date.now()
    const useServerAuto=automatic&&serverAutoCompile.value
    if(expected&&(!aiRepairActive.value||!aiOpen.value||revision!==expected.revision||selectedCompiler.value!==expected.compiler||draft.value!==activeFile.value?.content||collaborationOpen.value))return
    if(!pendingSubmission||pendingSubmission.projectId!==requestedProjectId||pendingSubmission.revision!==revision||pendingSubmission.compiler!==selectedCompiler.value||Boolean(pendingSubmission.automatic)!==useServerAuto||(pendingSubmission.mode||'full')!==mode){
      pendingSubmission={projectId:requestedProjectId,revision,compiler:selectedCompiler.value,automatic:useServerAuto,mode,key:globalThis.crypto?.randomUUID?.()??('compile-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))}
    }
    const job=await (mode==='fast'?submitPaperCompile(requestedProjectId,revision,pendingSubmission.key,pendingSubmission.compiler,useServerAuto,'fast'):useServerAuto?submitPaperCompile(requestedProjectId,revision,pendingSubmission.key,pendingSubmission.compiler,true):pendingSubmission.compiler==='pdflatex'?submitPaperCompile(requestedProjectId,revision,pendingSubmission.key):submitPaperCompile(requestedProjectId,revision,pendingSubmission.key,pendingSubmission.compiler))
    if(disposed||requestedProjectId!==projectId.value||owner!==accountId.value)return
    if((job.compile_mode||'full')!==mode)throw Error('Unexpected compile mode')
    pendingSubmission=null
    compileJob.value = job
    scheduleCompilePoll()
    return job
  } catch(cause) {
    if (!disposed && requestedProjectId === projectId.value&&owner===accountId.value){
      const code=cause instanceof ApiErrorResponseError?cause.code:''

      compileError.value=code==='papers.compile_revision_conflict'||code==='papers.revision_conflict'?(collaborating?'项目版本已变化，请等待协作同步完成后重新编译。':'项目版本已在其他窗口发生变化，请复制未保存内容后刷新。'):code==='papers.compile_quota_exceeded'?'已达到编译频率或存储限制，请稍后重试。':code==='papers.compiler_unavailable'?'当前编译环境尚未开放此编译器，请刷新项目或切换编译器。':'无法提交编译任务，请检查网络或编译环境后重试。'
    }
  } finally {
    if(requestedProjectId===projectId.value&&owner===accountId.value)compiling.value = false
  }
}

async function cancelCompile() {
  if (!canCancelCompile.value || canceling.value || !compileJob.value) return
  const requestedProjectId = projectId.value
  const jobId = compileJob.value.id
  canceling.value = true
  pollSerial++;stopCompilePoll()
  try {
    const updated = await cancelPaperCompile(requestedProjectId, jobId)
    if (disposed || requestedProjectId !== projectId.value || compileJob.value?.id !== jobId) return
    compileJob.value = updated
    scheduleCompilePoll()
  } catch {
    if (!disposed && requestedProjectId === projectId.value)
      compileError.value = '取消请求失败，请重新检查任务状态。'
  } finally {
    if(requestedProjectId===projectId.value){canceling.value=false;scheduleCompilePoll()}
  }
}

function onCompileVisibilityChange() {
  if (document.visibilityState === 'visible') { void refreshCompileStatus();scheduleAuto() }else clearAuto()
}

async function exportProject() {
  if (collaborationOpen.value || !ownerAccess.value || exporting.value || !project.value) return
  exporting.value = true
  exportError.value = ''
  const id = projectId.value
  const name = project.value.name
  try {
    if (!await persist()) { exportError.value = '请先解决保存失败或版本冲突再导出。'; return }
    if (disposed || id !== projectId.value) return
    const blob = await getPaperProjectZIP(id)
    if (!disposed && id === projectId.value) downloadPaperZIP(blob, name)
  } catch {
    if (!disposed && id === projectId.value) exportError.value = '导出失败，请稍后重试。'
  } finally { if(id===projectId.value)exporting.value = false }
}

function saveNow() { if(!collaborationOpen.value&&writeAccess.value){saveRetryAttempt=0;void persist()} }

// A separate editor session owns the collaborative document. Never promote
// its local text into the ordinary full-text PUT/autosave path. On exit,
 // reload the accepted canonical source and revision from the server.
const collaborationRole=computed<PaperProjectRole>(()=>ownerAccess.value?'owner':writeAccess.value?'editor':'viewer')
const collaborationScope=computed(()=>{
 const file=activeFile.value
 if(!accountId.value||project.value?.id!==projectId.value||file?.kind!=='text')return ''
 return JSON.stringify([accountId.value,projectId.value,file.id,collaborationRole.value])
})
type CollaborationGate={scope:string;state:'idle'|'checking'|'available'|'unavailable';message:string}
const collaborationGate=ref<CollaborationGate>({scope:'',state:'idle',message:''})
let collaborationGateSerial=0
const collaborationGateMessage=computed(()=>{
 if(!collaborationScope.value)return ''
 if(collaborationGate.value.scope!==collaborationScope.value)return '正在检查实时协作能力…'
 return collaborationGate.value.message
})
async function checkCollaborationCapability(){
 const scope=collaborationScope.value,serial=++collaborationGateSerial
 const file=activeFile.value,pid=projectId.value,role=collaborationRole.value
 if(!scope||!file||disposed||collaborationOpen.value){
  collaborationGate.value={scope:'',state:'idle',message:''}
  return
 }
 collaborationGate.value={scope,state:'checking',message:'正在检查实时协作能力…'}
 let reason:string
 try{reason=collaborationUnavailableReason(await getPaperCollaborationCapability(pid,file.id),role)}
 catch(error){reason=collaborationCapabilityError(error)}
 if(disposed||serial!==collaborationGateSerial||scope!==collaborationScope.value||collaborationOpen.value)return
 collaborationGate.value={scope,state:reason?'unavailable':'available',message:reason}
}
watch(collaborationScope,()=>{if(!collaborationOpen.value)void checkCollaborationCapability()},{immediate:true})
function onCollaborationUnavailable(reason:string){
 // The panel only emits this before creating a collaborative session.
 // Preserve the clean ordinary buffer; do not reload, clear or write it.
 if(!collaborationOpen.value||collaborationAccount.value!==accountId.value||collaborationRef.value?.hasUnconfirmed())return
 ++collaborationGateSerial
 collaborationGate.value={scope:collaborationScope.value,state:'unavailable',message:reason}
 collaborationOpen.value=false;collaborationAccount.value='';collaborationRevision.value=null;aiSharedState.value=null
 saveStatus.value='普通编辑 · 未进入协作'
}
const canStartCollaboration=computed(()=>!collaborationOpen.value&&!disposed&&!!accountId.value&&
 collaborationGate.value.scope===collaborationScope.value&&collaborationGate.value.state==='available'&&
 activeFile.value?.kind==='text'&&draft.value===activeFile.value.content&&
 !loading.value&&!saving.value&&!switchingFile.value&&!navigating.value&&!uploadBusy.value&&
 !snapshotMutating.value&&!memberMutating.value&&!toolBusy.value&&!compiling.value&&!hasActiveCompile.value&&!exporting.value&&!saveError.value)
function startCollaboration(){
 if(!canStartCollaboration.value||savePromise||!activeFile.value)return
 if(saveTimer){clearTimeout(saveTimer);saveTimer=null}
 clearSaveRetry();retryableSave=false
 leaveFocus();closeTool();outlineOpen.value=false;managedFile.value=null;clearAuto();autoCompile.value=false;historySerial++
 collaborationAccount.value=accountId.value;collaborationRevision.value=null;aiSharedState.value=null
 collaborationOpen.value=true;saveStatus.value='实时协作模式'
 if(layoutMode.value==='pdf')layoutMode.value='editor'
}
async function exitCollaboration(){
 if(!collaborationOpen.value||snapshotMutating.value||compiling.value)return
 const pid=projectId.value,owner=accountId.value,fid=activeFile.value?.id
 // Do not reveal the pre-collaboration source even if a compile-history
 // response raced the exit or the canonical reload fails.
 loading.value=true
 activeFile.value=null;draft.value=''
 collaborationOpen.value=false;collaborationAccount.value='';collaborationRevision.value=null;aiSharedState.value=null
 closeTool();clearAuto();stopCompilePoll();pollSerial++;historySerial++;fileSerial++
 compileJob.value=null;previewJob.value=null;compileEnabled.value=false;pdfEnabled.value=false
 searchSources.value=[];searchBase.value=0;bibSources.value=[];outlineCache.value=[];members.value=[];managedFile.value=null
 saveStatus.value='正在重新读取服务器版本'
 await loadProject()
 if(disposed||pid!==projectId.value||owner!==accountId.value||error.value)return
 const previous=files.value.find(file=>file.id===fid)
 if(previous)await selectFile(previous)
}
watch(accountId,(next,previous)=>{
 if(next!==previous)resolveConfirmation(false)
 if(next===previous)return
 resetSharedPreview()
 // A different account must never inherit another account's live Y.Doc,
 // canonical source or previously authorized PDF.
 collaborationOpen.value=false;collaborationAccount.value='';collaborationRevision.value=null;aiSharedState.value=null
 loadSerial++;fileSerial++;pollSerial++;historySerial++;mapSerial++
 pendingSubmission=null;compiling.value=false;canceling.value=false;snapshotMutating.value=false;addingFile.value=false;aiApplying.value=false;aiRepairActive.value=false;savePromise=null;saving.value=false;clearSaveRetry();retryableSave=false;if(saveTimer){clearTimeout(saveTimer);saveTimer=null}
 resetAutoScope();stopCompilePoll();mapAbort?.abort()
 activeFile.value=null;draft.value='';files.value=[];project.value=null
 previewJob.value=null;compileJob.value=null;sourceMap.value=null
 compileEnabled.value=false;pdfEnabled.value=false
 closeTool();resetLocalDraftScope()
 error.value='登录账号已变化，请重新打开论文项目。';loading.value=false
},{flush:'sync'})

// A manual refresh is deliberately clean-only. Never silently discard a
// conflicting local draft or change its base revision to force a save.
async function refreshServerProject(){
 if(collaborationOpen.value)return
 if(disposed||loading.value||switchingFile.value||navigating.value||saving.value||uploadBusy.value||snapshotMutating.value||memberMutating.value||compiling.value||hasActiveCompile.value)return
 if(activeFile.value?.kind==='text'&&draft.value!==activeFile.value.content){refreshMessage.value='当前源码尚未保存，请先复制并处理冲突；未刷新项目。';return}
 switchingFile.value=true
 const pid=projectId.value,serial=++fileSerial
 try{
  await nextTick()
  if(activeFile.value?.kind==='text'&&draft.value!==activeFile.value.content){refreshMessage.value='存在未保存源码，未刷新项目。';return}
  if(disposed||pid!==projectId.value||serial!==fileSerial)return
  closeTool();clearAuto();stopCompilePoll();pollSerial++;historySerial++
  compileJob.value=null;previewJob.value=null;compileEnabled.value=false;pdfEnabled.value=false
  activeFile.value=null;draft.value='';searchSources.value=[];searchBase.value=0;bibSources.value=[];outlineCache.value=[];members.value=[];managedFile.value=null
  switchingFile.value=false
  await loadProject()
  if(!disposed&&pid===projectId.value&&!error.value)refreshMessage.value='已刷新服务器版本。'
 }finally{if(pid===projectId.value)switchingFile.value=false}
}


function beforeUnload(event: BeforeUnloadEvent) {
  if(collaborationOpen.value){if(collaborationRef.value?.hasUnconfirmed()){event.preventDefault();event.returnValue=''};return}
  syncLocalDraft()
  if (savePromise || (activeFile.value?.kind === 'text' && draft.value !== activeFile.value.content)) {
    event.preventDefault();event.returnValue=''
  }
}

async function beforeNavigate(){
 resolveConfirmation(false)
 if(collaborationOpen.value){refreshMessage.value='请先退出实时协作，再离开项目。';return false}
 if(snapshotMutating.value||memberMutating.value||aiApplying.value)return false
 navigating.value=true
 fileSerial++;switchingFile.value=false
 clearAuto()
 await nextTick()
 const saved=await persist()
 if(!saved)navigating.value=false
 return saved
}
onBeforeRouteLeave(beforeNavigate)
onBeforeRouteUpdate(beforeNavigate)
const removeNavigationHook=router.afterEach(()=>{navigating.value=false})

watch(projectId, () => {
  resetSharedPreview()
  collaborationOpen.value=false;collaborationAccount.value='';collaborationRevision.value=null;aiSharedState.value=null
  loadSerial++
  uploadSerial++;preparingUpload.value=false;draggingFiles.value=false
  memberSerial++;members.value=[];memberMessage.value='';memberMutating.value=false;refreshMessage.value=''
  resetLocalDraftScope();snapshots.value=[];snapshotDetail.value=null;snapshotMessage.value='';snapshotMutating.value=false
  closeTool();bibSerial++;bibSources.value=[];bibError.value='';searchBase.value=0;searchSources.value=[];fileVersions.value=[];clearSaveRetry();retryableSave=false;saveRetryAttempt=0
  fileSerial++;pollSerial++;historySerial++;pendingSubmission=null
  switchingFile.value=false;addingFile.value=false;compiling.value=false;canceling.value=false;exporting.value=false;saveError.value='';fileError.value=''
  stopCompilePoll()
  compileJob.value = null
  previewJob.value = null
  displayedPDFJob.value='';sourceMap.value=null;mapJob.value='';mapAbort?.abort();mapSerial++;syncMessage.value=''
  resetAutoScope()
  compileEnabled.value = false
  fastPreviewEnabled.value=false
  selectedCompiler.value='pdflatex';compilerOptions.value=['pdflatex'];compilerChangedByUser=false;recommendedCompiler.value=undefined
  pdfEnabled.value = false
  compileError.value = ''
  exportError.value = ''
  activeFile.value = null
  draft.value = ''
  files.value = []
  closedFolders.value=new Set();managedFile.value=null;uploadDir.value='';outlineSerial++;outlineCache.value=[];outlineOpen.value=true;outlineLoading.value=false
  project.value = null
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  void loadProject()
})

function onShortcut(e:KeyboardEvent){
 if(e.defaultPrevented||e.isComposing||e.repeat)return
 if(quickOpen.value||confirmationMessage.value||settingsOpen.value)return
 if((e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='s'&&writeAccess.value&&!collaborationOpen.value){e.preventDefault();saveNow();return}
 if((e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='p'&&canSwitchWorkspaceFile.value){e.preventDefault();openQuick();return}
 if(e.key==='Escape'&&focusMode.value){e.preventDefault();leaveFocus();return}
 if(e.key==='Escape'&&compactLayout.value&&showFiles.value){e.preventDefault();showFiles.value=false;return}
 if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();void compileNow()}
}
useDetailsMenuAutoClose('.papers-workspace__menu[open]')
onMounted(() => {
  window.addEventListener('keydown',onShortcut)
  window.addEventListener('resize',onViewportChange)
  void loadProject()
  window.addEventListener('beforeunload', beforeUnload)
  window.addEventListener('online', reconnectSave)
  window.addEventListener('online',scheduleAuto)
  window.addEventListener('offline',clearAuto)
  window.addEventListener('storage',onDraftStorage)
  document.addEventListener('visibilitychange', onCompileVisibilityChange)
})

onBeforeUnmount(() => {
  fileContentCache.clear()
  disposed = true
  clearRegexSearch();if(searchRefreshTimer!==null)clearTimeout(searchRefreshTimer)
  completionIndex.clear()
  resetSharedPreview()
  memberSerial++;uploadSerial++;draggingFiles.value=false
  closeTool();bibSerial++;clearSaveRetry()
  loadSerial++
  fileSerial++
  if (saveTimer) clearTimeout(saveTimer)
  clearAuto()
  mapAbort?.abort();mapSerial++
  window.removeEventListener('beforeunload', beforeUnload)
  window.removeEventListener('online', reconnectSave)
  window.removeEventListener('online',scheduleAuto)
  window.removeEventListener('offline',clearAuto)
  window.removeEventListener('storage',onDraftStorage)
  window.removeEventListener('keydown',onShortcut)
  window.removeEventListener('resize',onViewportChange)
  document.removeEventListener('visibilitychange', onCompileVisibilityChange)
  stopCompilePoll()
  removeNavigationHook()
  // Router guards drain before leaving; never start a save after disposal.
})
</script>


<style scoped src="./PaperWorkspaceLayout.css"></style>
