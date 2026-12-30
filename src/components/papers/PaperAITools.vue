<template>
 <section class="paper-ai" :class="{'paper-ai--chat':externalSettings&&!advanced&&capability?.enabled}" aria-label="AI 论文对话与修改建议">
  <div v-if="capability?.enabled" class="paper-ai__chat-toolbar">
   <span class="paper-ai__chat-file" :title="file.path">{{file.path}}</span>
   <PButton size="sm" variant="ghost" type="button" :disabled="busy||contextBusy||repairActive||!!pendingEdit||chatHistoryWriting" @click="clearHistory">新对话</PButton>
   <PButton v-if="!advanced&&connectionReady" size="sm" variant="ghost" type="button" aria-label="会话历史" :aria-expanded="chatHistoryOpen" :disabled="busy||contextBusy||repairActive||!!pendingEdit" @click="chatHistoryOpen=!chatHistoryOpen"><History :size="15"/></PButton>
   <PButton size="sm" variant="ghost" type="button" :disabled="busy||contextBusy||repairActive" :aria-expanded="advanced" @click="advanced=!advanced">{{advanced?'返回对话':'高级工具'}}</PButton>
  </div>
  <section v-if="chatHistoryOpen&&!advanced&&connectionReady" class="paper-ai__history-panel" aria-label="会话历史管理">
   <div class="paper-ai__provider-heading"><strong>会话历史</strong><PButton size="sm" variant="ghost" type="button" @click="chatHistoryOpen=false">关闭</PButton></div>
   <PCheckbox :model-value="chatHistoryData.enabled" :disabled="historyActionsLocked" @update:model-value="toggleChatHistory($event)">在本机保存会话</PCheckbox>
   <small>按账户、项目和服务隔离，加密保存在此浏览器。历史仅用于对话，旧修改建议不可直接应用。最多 12 个会话，每个最近 40 轮（512 KB）。</small>
   <p v-if="chatHistoryMessage" role="status">{{chatHistoryMessage}}</p>
   <div v-if="!chatHistoryData.threads.length&&!chatHistoryLoading" class="paper-ai__history-empty">还没有保存的会话。</div>
   <div v-for="thread in chatHistoryData.threads" :key="thread.id" class="paper-ai__history-item" :class="{'paper-ai__history-item--active':thread.id===chatThreadId}">
    <template v-if="renamingThread===thread.id">
     <PInput v-model="threadTitle" aria-label="会话名称" maxlength="80" :disabled="historyActionsLocked"/>
     <PButton size="sm" type="button" :disabled="historyActionsLocked||!threadTitle.trim()" @click="renameThread(thread.id)">保存名称</PButton>
     <PButton size="sm" variant="ghost" type="button" @click="renamingThread=''">取消</PButton>
    </template>
    <template v-else>
     <PButton size="sm" variant="ghost" type="button" class="paper-ai__history-title" :disabled="historyActionsLocked" :title="thread.title" @click="openThread(thread.id)">{{thread.title}}</PButton><small class="paper-ai__history-meta">{{thread.turns.length}} 轮</small>
     <PButton size="sm" variant="ghost" type="button" :disabled="historyActionsLocked" aria-label="重命名会话" @click="renamingThread=thread.id;threadTitle=thread.title"><Pencil :size="13"/></PButton>
     <PButton size="sm" variant="ghost" type="button" :disabled="historyActionsLocked" aria-label="删除会话" @click="deletingThread=thread.id"><Trash2 :size="13"/></PButton>
    </template>
    <div v-if="deletingThread===thread.id" class="paper-ai__row paper-ai__history-confirm"><small>删除此会话的本机记录？</small><PButton size="sm" variant="secondary" type="button" :disabled="historyActionsLocked" @click="deleteThread(thread.id)">确认删除</PButton><PButton size="sm" variant="ghost" type="button" @click="deletingThread=''">取消</PButton></div>
   </div>
  </section>
  <nav v-show="advanced" class="paper-ai__navigation" aria-label="AI 工作区导航">
   <PButton size="sm" type="button" variant="ghost" :disabled="!capability?.enabled" @click="jumpAISection('settings')"><Settings2 :size="14" aria-hidden="true"/> 配置</PButton>
   <PButton size="sm" type="button" variant="ghost" :disabled="!capability?.enabled" @click="jumpAISection('task')"><MessageSquare :size="14" aria-hidden="true"/> 任务</PButton>
   <PButton size="sm" type="button" variant="ghost" :disabled="!suggestion" @click="jumpAISection('review')"><FileDiff :size="14" aria-hidden="true"/> 审阅{{suggestion?.changes?.length?' ('+suggestion.changes.length+')':''}}</PButton>
   <PButton v-if="capability?.activity" size="sm" type="button" variant="ghost" @click="jumpAISection('activity')"><History :size="14" aria-hidden="true"/> 记录</PButton>
  </nav>
  <header v-show="advanced" class="paper-ai__workbench" aria-label="当前 AI 任务">
   <div class="paper-ai__identity"><strong>{{capability?.agent?.id==='papers-agent'?capability.agent.display_name:'Papers Agent'}}</strong><small>拥有者审批</small></div>
   <p class="paper-ai__task-summary" :title="file.path">当前任务：{{task==='project'?'跨文件修改':task==='explain'?'解释与分析':'源码修改'}} · v{{file.revision}}</p>
   <p role="status" class="paper-ai__task-status">{{taskStatus}}</p>
   <div v-if="capability?.connection_test&&connectionReady&&!settingsOpen" class="paper-ai__row">
    <small>{{chatTested?'聊天连接已验证':'模型已选定，聊天尚未验证'}}</small>
    <PButton v-if="!chatTested" type="button" size="sm" variant="secondary" :loading="testingConnection" :disabled="!canTestConnection" title="只发送固定测试文本，可能产生 API 费用" @click="testConnection">测试聊天（可能计费）</PButton>
   </div>
   <p v-if="testMessage&&!settingsOpen" role="status" class="paper-ai__connection-message">{{testMessage}}</p>
   <details class="paper-ai__workflow"><summary>流程 {{taskStep+1}} / {{taskSteps.length}} · 审批说明</summary>
   <div class="paper-ai__steps" aria-label="任务进度">
    <span v-for="(step,index) in taskSteps" :key="step" :aria-current="index===taskStep?'step':undefined" :class="{current:index===taskStep,done:index<taskStep}">{{index+1}}. {{step}}</span>
   </div>
   <small>AI 不作为可登录成员，不能自主提交。跨文件任务的提交者仍是拥有者；实时协作编辑继续使用你的身份。</small>
   </details>
  </header>
  <Teleport v-if="modelSettingsHost&&(loading||!capability?.enabled)" :to="modelSettingsHost">
   <p v-if="loading" role="status">正在检查 AI 服务…</p>
   <div v-else class="paper-ai__notice"><p>{{message||'AI 助手尚未开放。'}}</p><PButton size="sm" variant="secondary" type="button" @click="loadCapability">重新检查</PButton></div>
  </Teleport>
  <p v-if="loading" role="status">正在检查 AI 服务…</p>
  <div v-else-if="!capability?.enabled" class="paper-ai__notice">
   <strong>AI 助手尚未开放</strong><p>{{ message||'源码编辑不受影响。' }}</p>
   <PButton size="sm" variant="secondary" type="button" @click="loadCapability">重新检查</PButton>
  </div>
  <template v-else>
   <Teleport :to="modelSettingsHost||'body'" :disabled="!modelSettingsHost">
   <details v-show="advanced||!externalSettings||!!modelSettingsHost" ref="settingsPanel" class="paper-ai__settings" :open="settingsOpen" @toggle="settingsOpen=($event.target as HTMLDetailsElement).open">
    <summary><span>连接 AI 模型</span><small :title="connectionSummary">{{connectionSummary}}</small></summary>
    <div class="paper-ai__settings-body">
     <section class="paper-ai__provider-manager" aria-label="服务与密钥管理">
      <div class="paper-ai__provider-heading"><strong>服务与密钥管理</strong><PButton size="sm" type="button" variant="ghost" :disabled="profileLocked" @click="newServiceProfile">新增配置</PButton></div>
      <PSelect v-if="deviceProfiles.profiles.length" :model-value="selectedProfileId||'__new__'" :options="serviceOptions" label="已保存的服务" size="sm" :disabled="profileLocked" @update:model-value="chooseServiceProfile" />
      <PInput v-model.trim="profileName" label="配置名称" aria-label="API 配置名称" maxlength="80" placeholder="例如：我的科研模型" :disabled="profileLocked" />
      <div v-if="selectedProfileId" class="paper-ai__row">
       <PButton size="sm" variant="ghost" type="button" :disabled="profileLocked" @click="deleteConfirm=!deleteConfirm">{{deleteConfirm?'取消删除':'删除此配置'}}</PButton>
       <PButton v-if="deleteConfirm" size="sm" variant="secondary" type="button" :disabled="profileLocked" @click="deleteServiceProfile">确认删除</PButton>
      </div>
      <small v-if="profileMessage" role="status">{{profileMessage}}</small>
     </section>
     <PInput v-if="capability?.custom_base_urls" v-model.trim="baseURL" label="API 地址" aria-label="AI API 地址" maxlength="512" placeholder="输入服务商域名或完整 API 地址" spellcheck="false" autocomplete="off" :disabled="busy" :error="baseURL&&!baseValid?'请输入公开 HTTPS API 地址':''" />
     <PSelect v-else :model-value="normalizePaperAIBase(baseURL)" label="AI API 地址" size="sm" :options="capability!.base_urls.map(value=>({value,label:value}))" :disabled="busy" @update:model-value="baseURL=String($event)" />
     <PInput v-model="key" label="API Key" type="password" autocomplete="off" spellcheck="false" aria-label="AI API Key" maxlength="2048" :disabled="busy" placeholder="粘贴你的 API Key" />
     <div v-if="capability?.model_discovery" class="paper-ai__connect-actions">
      <PButton type="button" size="sm" :variant="connectionVerified?'secondary':'primary'" :loading="modelsLoading" :disabled="!canDiscoverModels" @click="discoverModels">获取模型列表</PButton>
      <PButton v-if="connectionVerified" type="button" size="sm" variant="ghost" :disabled="busy" @click="clearConnection">清除配置</PButton>
      <PButton v-if="modelList.length&&!manualModel" type="button" size="sm" variant="ghost" :disabled="busy||modelsLoading" @click="manualModel=true">手动指定模型</PButton>
     </div>
     <p v-if="modelsMessage" class="paper-ai__connection-message" role="status">{{modelsMessage}}</p>
     <PInput v-if="modelList.length>25&&!manualModel" v-model.trim="modelFilter" aria-label="搜索可用模型" placeholder="搜索模型…" maxlength="128" :disabled="busy||modelsLoading" />
     <PSelect v-if="modelList.length" v-show="!manualModel" :model-value="model" :options="modelOptions" label="可用模型" placeholder="请选择模型" size="sm" :disabled="busy||modelsLoading||testingConnection" @update:model-value="selectModel" />
     <PInput v-show="manualModel||!modelList.length||!capability?.model_discovery" v-model.trim="model" label="模型 ID" aria-label="AI 模型" maxlength="128" placeholder="输入服务商提供的模型 ID" :disabled="busy||modelsLoading||testingConnection" />
     <PButton v-if="manualModel&&modelList.length" type="button" size="sm" variant="ghost" :disabled="busy||modelsLoading" @click="manualModel=false">从模型列表选择</PButton>
     <PCheckbox v-model="rememberOnDevice" :disabled="profileLocked">使用时保存在此浏览器（无需重复输入密钥）</PCheckbox>
     <PButton v-if="connectionReady" type="button" size="sm" :disabled="busy||modelsLoading||testingConnection||profileSaving" @click="finishManualConnection">{{rememberOnDevice?'保存并使用':'仅本次使用'}}</PButton>
     <small v-if="rememberOnDevice">配置按登录账户分开，在本机浏览器加密保存；清除网站数据会丢失，不跨设备同步。</small>
     <div v-if="capability?.connection_test&&connectionReady" class="paper-ai__row">
      <PButton type="button" size="sm" variant="secondary" :loading="testingConnection" :disabled="!canTestConnection" @click="testConnection">测试聊天（可能计费）</PButton>
      <small>{{chatTested?'聊天连接已验证':'自动检测兼容接口，仅发送固定测试文本，不发送论文。'}}</small>
     </div>
     <p v-if="testMessage" class="paper-ai__connection-message" role="status">{{testMessage}}</p>
     <small class="paper-ai__connection-hint">{{connectionVerified?'模型已选定，建议先测试聊天。':'填写地址、密钥及模型 ID，也可获取模型列表。'}} 模型列表请求不发送论文内容。</small>
     <PaperAIVault :advanced="true" :account-id="accountId" :project-id="projectId" :file-id="file.id" :revision="file.revision" v-bind="{baseURL}" :model="model" :api-key="key" :task="task" :instruction="instruction" :history="history" :disabled="busy||commitBusy||repairActive||disabled" @profile="restoreProfile" @restore="restoreCheckpoint" @lock="lockVault" />
    </div>
   </details>
   </Teleport>
   <div v-if="externalSettings&&!advanced&&!(connectionVerified&&connectionReady)" class="paper-ai__model-status">
    <PButton size="sm" type="button" :disabled="busy||repairActive" @click="jumpAISection('settings')">连接 AI 模型</PButton><small>选择模型，或使用此前保存的 API 配置。</small>
   </div>
   <section v-if="repairAvailable||repair" v-show="advanced||repairActive||!!repair" class="paper-ai__context paper-ai__repair" aria-label="Agent 编译修复">
    <strong>编译修复</strong>
    <p v-show="advanced">复用当前编译器，最多三轮。每轮检查已保存版本的错误，审阅并应用修复后自动重新编译。模型请求仍需逐轮确认发送范围。</p>
    <p v-if="repair" role="status">{{repair.message}} · 已应用 {{repair.rounds}} / {{MAX_REPAIR_ROUNDS}} 轮 · {{repair.compiler}}</p>
    <p v-if="repair?.phase==='review'&&repair.files.length" v-show="advanced">涉及文件：{{repair.files.join('、')}}。如有其他源码文件，请在下方勾选并预览。</p>
    <div class="paper-ai__row">
     <PButton v-if="!repairActive" type="button" size="sm" :disabled="!canStartRepair||(!advanced&&!connectionReady)" @click="startRepair">开始编译修复</PButton>
     <PButton v-else type="button" size="sm" variant="secondary" :disabled="commitBusy" @click="endRepair('已停止修复。已提交的编译仍可在 PDF 面板查看或取消。')">停止修复</PButton>
    </div>
   </section>
   <div ref="chatViewport" @scroll="onChatScroll" class="paper-ai__chat-viewport" :class="{'paper-ai__chat-viewport--advanced':advanced}">
   <div v-show="!advanced" class="paper-ai__chat-log" aria-label="论文对话" role="log" aria-live="polite">
    <div v-if="!displayHistory.length&&!suggestion&&!activeChatPrompt&&!chatFailure" class="paper-ai__welcome">
     <Sparkles :size="25" aria-hidden="true"/><strong>和你的论文对话</strong>
     <p>可以询问研究内容、润色文字、检查公式，或直接告诉我如何修改。先选中文字可限定范围。</p>
     <small v-if="!connectionReady">连接模型后即可发送消息。</small>
    </div>
    <div v-for="(turn,index) in chatHistory" :key="index" class="paper-ai__chat-turn">
     <div class="paper-ai__chat-user">{{turn.instruction}}</div>
     <div class="paper-ai__chat-reply"><small><Sparkles :size="13" aria-hidden="true"/> AI 助手{{turn.task==='explain'?'':' · 历史修改建议'}}</small><pre v-if="turn.task==='revise'" class="paper-ai__chat-source">{{chatReply(turn)}}</pre><PaperAIChatMessage v-else :text="chatReply(turn)"/>
      <div class="paper-ai__message-actions"><PButton size="sm" variant="ghost" type="button" :aria-label="'复制第 '+(index+1)+' 条回复'" @click="copyReply(chatReply(turn))"><Copy :size="13"/></PButton><PButton size="sm" variant="ghost" type="button" :disabled="busy||pendingEdit" aria-label="重新使用此问题" @click="reusePrompt(turn.instruction)"><RotateCcw :size="13"/></PButton></div>
     </div>
    </div>
    <div v-if="suggestion&&latestTurn" class="paper-ai__chat-turn">
     <div class="paper-ai__chat-user">{{latestTurn.instruction}}</div>
     <div v-if="suggestion.task==='explain'" class="paper-ai__chat-reply"><small><Sparkles :size="13" aria-hidden="true"/> {{suggestion.response.model||'AI 助手'}}</small><PaperAIChatMessage :text="latestTurn.reply"/><div class="paper-ai__message-actions"><PButton size="sm" variant="ghost" type="button" aria-label="复制回复" @click="copyReply(latestTurn.reply)"><Copy :size="13"/></PButton><PButton size="sm" variant="ghost" type="button" :disabled="busy" aria-label="重新使用此问题" @click="reusePrompt(latestTurn.instruction)"><RotateCcw :size="13"/></PButton></div></div>
    </div>
    <div v-if="activeChatPrompt" class="paper-ai__chat-turn" aria-label="当前对话请求">
     <div class="paper-ai__chat-user">{{activeChatPrompt}}</div>
     <div class="paper-ai__chat-reply"><small><Sparkles :size="13" aria-hidden="true"/> AI 助手</small><template v-if="streamedAnswer"><PaperAIChatMessage :text="streamedAnswer"/><small class="paper-ai__stream-status" aria-live="off">正在生成<span class="paper-ai__stream-cursor" aria-hidden="true">▍</span></small></template><p v-else class="paper-ai__thinking" role="status">正在思考… <template v-if="elapsedSeconds>0">{{elapsedSeconds}} 秒</template></p></div>
    </div>
    <div v-if="chatFailure&&!activeChatPrompt" class="paper-ai__chat-turn" aria-label="发送失败">
     <div class="paper-ai__chat-user">{{chatFailure.prompt}}</div>
     <div class="paper-ai__chat-reply paper-ai__chat-error"><small>请求未完成</small><p>{{chatFailure.message}}</p><div class="paper-ai__message-actions"><PButton size="sm" variant="secondary" type="button" :disabled="busy||!connectionReady" @click="retryChat"><RotateCcw :size="13"/> 重试</PButton><PButton size="sm" variant="ghost" type="button" @click="chatFailure=null">关闭</PButton></div></div>
    </div>
   </div>
   <section v-if="suggestion&&(advanced||suggestion.task!=='explain')" ref="resultPanel" class="paper-ai__result" aria-label="审阅 AI 建议">
    <strong>{{ suggestion.task==='project'?(advanced?'Agent 跨文件修改计划':'跨文件修改建议'):suggestion.task==='revise'?'修改建议':'AI 助手' }}</strong>
    <small v-show="advanced">提议者：Papers Agent · {{suggestion.task==='explain'?'仅供分析':resultStale?'版本已变化，需重新生成':'尚未提交，请审阅'}}{{suggestion.response.proposal_id?' · '+suggestion.response.proposal_id.slice(0,8):''}}</small>
    <small v-if="suggestion.response.input_tokens||suggestion.response.output_tokens" v-show="advanced">输入 {{ suggestion.response.input_tokens||0 }} · 输出 {{ suggestion.response.output_tokens||0 }} tokens</small>
    <PButton v-if="suggestion.task==='revise'&&!advanced" size="sm" variant="ghost" type="button" :disabled="resultStale||busy" @click="reviewCurrentEdit">查看源码差异</PButton>
    <PaperAIDiff v-if="suggestion.task==='revise'" :before="suggestion.target.baseline.slice(suggestion.target.from,suggestion.target.to)" :after="suggestion.response.text" />
    <pre v-else-if="advanced">{{ suggestion.response.text }}</pre>
    <PaperAIChatMessage v-else :text="suggestion.response.text"/>
    <template v-if="suggestion.task==='project'">
     <p v-if="!suggestion.changes?.length">没有需要修改的文件。</p>
     <div v-if="suggestion.changes?.length" class="paper-ai__review-nav" aria-label="修改文件导航">
      <strong>{{approved.length}} / {{suggestion.changes.length}} 个文件已选</strong>
      <PButton size="sm" variant="ghost" type="button" :disabled="reviewIndex===0" @click="moveReview(-1)">上一文件</PButton>
      <PButton size="sm" variant="ghost" type="button" :disabled="reviewIndex>=suggestion.changes.length-1" @click="moveReview(1)">下一文件</PButton>
     </div>
     <div v-for="(change,index) in suggestion.changes||[]" :key="change.file_id" class="paper-ai__review-file" :class="{current:index===reviewIndex}">
      <div class="paper-ai__review-file-heading">
       <PCheckbox class="paper-ai__check" :model-value="approved.includes(change.file_id)" :disabled="busy||disabled||resultStale" @update:model-value="approve(change.file_id,$event)"><PaperFileIcon :path="change.path"/><strong>{{change.path}} · v{{change.base_revision}}</strong></PCheckbox>
       <PButton size="sm" variant="ghost" type="button" :aria-expanded="index===reviewIndex" :aria-label="'审阅 '+change.path" @click="reviewIndex=index;reviewProjectEdit(index)">查看差异</PButton>
      </div>
      <PaperAIDiff v-if="index===reviewIndex" :before="change.before" :after="change.after" />
     </div>
     <div v-if="suggestion.changes?.length" class="paper-ai__review-actions">
      <small>仅提交勾选的完整文件修改，仍需最终确认。</small>
      <PButton type="button" size="sm" :disabled="resultStale||disabled||busy||!approved.length" @click="acceptProject">应用已选修改（{{approved.length}}）</PButton>
     </div>
    </template>
    <p v-if="resultStale">当前源码或文件版本已变化，不能应用旧建议，请重新生成。</p>
    <div class="paper-ai__row">
     <PButton v-if="suggestion.task==='revise'" type="button" size="sm" :disabled="resultStale||disabled||busy" @click="accept">{{advanced?'接受修改':'应用修改'}}</PButton>
     <PButton type="button" size="sm" variant="secondary" @click="discard">{{advanced?'丢弃建议':'丢弃'}}</PButton>
    </div>
   </section>
   </div>
   <PButton v-if="!advanced&&!chatAtBottom" class="paper-ai__latest-button" size="sm" variant="secondary" type="button" @click="scrollChat(true)">查看最新消息 <ArrowDown :size="12"/></PButton>
   <section ref="taskPanel" class="paper-ai__composer" aria-label="任务指令">
    <div v-show="advanced" class="paper-ai__advanced-task">
    <strong class="paper-ai__section-title">任务与指令</strong>
   <PSelect :model-value="task" :options="taskOptions" label="AI 任务类型" size="sm" :disabled="busy||repairActive" @update:model-value="task=$event as PaperAITask" />
   <p v-if="task==='project'">使用已保存的完整文件。每个文件最多一处连续替换，审阅并勾选后才能提交。该操作仅在普通编辑模式开放，可能使其他协作者的旧会话失效，请先协调。</p>
   <p v-if="task==='project'&&!projectReady" role="status">请先保存源码并选择整个文件，再生成跨文件建议。</p>
   <div class="paper-ai__row">
    <PButton size="sm" variant="secondary" type="button" :disabled="busy||repairActive" @click="preset('润色这段论文，保持研究事实、数值、引用键和 LaTeX 结构。','revise')">学术润色</PButton>
    <PButton size="sm" variant="secondary" type="button" :disabled="busy||repairActive" @click="preset('将这段论文翻译为英文，保留 LaTeX 命令、公式和引用。','revise')">英文翻译</PButton>
    <PButton size="sm" variant="secondary" type="button" :disabled="busy||repairActive" @click="preset('检查 LaTeX 语法和学术表达，解释问题并提出具体修改建议。','explain')">源码检查</PButton>
    <PButton size="sm" variant="secondary" v-if="diagnostics" type="button" :disabled="busy||repairActive" @click="diagnosticPreset">分析编译错误</PButton>
   </div>
    </div>
   <PTextarea v-model="instruction" :label="advanced?'给 AI 的指令':''" aria-label="AI 修改指令" :readonly="repairActive" :rows="advanced?3:2" maxlength="4000" :disabled="busy||contextBusy||(!advanced&&!!pendingEdit)" :placeholder="advanced?'描述需要完成的任务…':idlePrompt?.text||'给 AI 发消息…'" @keydown="chatKeydown" @focus="refreshPromptSelection" />
   <template v-if="!advanced">
    <div v-if="preparedChat" class="paper-ai__send-preview" aria-label="本次发送范围">
     <strong>发送范围 · {{preparedChat.task==='project'?'跨文件修改':'相关上下文'}}</strong>
     <small>{{file.path}}（{{target?.from===0&&target?.to===target?.baseline.length?'整个文件':'选区'}}）<template v-if="extras.length"> + {{extras.map(f=>f.path).join('、')}}</template></small>
     <small>源码总量：{{contextBytes.toLocaleString()}} 字节<template v-if="sourceBytes>48*1024"> · 长文分析，请确认发送范围</template></small>
     <small>本次将发送以上源码、当前对话<template v-if="repair?.phase==='review'">及本轮编译诊断</template>至 {{providerHost}}，可能产生 API 费用。</small>
     <PButton size="sm" type="button" :disabled="!canConfirmChat" @click="confirmChat">确认发送</PButton>
     <PButton size="sm" variant="ghost" type="button" @click="cancelPreparedChat">取消</PButton>
    </div>
    <div v-else class="paper-ai__chat-send">
     <div v-if="connectionReady" class="paper-ai__composer-controls">
      <PSelect :model-value="model" :options="composerModelOptions" placeholder="对话模型" class="paper-ai__model-select" size="sm" :disabled="profileLocked||!!pendingEdit" @update:model-value="changeComposerModel(String($event))" />
      <PSelect v-if="capability?.reasoning_effort" :model-value="reasoningEffort" :options="effortOptions" placeholder="推理强度" class="paper-ai__effort-select" size="sm" :disabled="profileLocked||!!pendingEdit||!supportsEffort" @update:model-value="changeEffort(String($event))" />
      <PButton size="sm" variant="ghost" type="button" aria-label="模型设置" :disabled="profileLocked||!!pendingEdit" @click="jumpAISection('settings')"><Settings2 :size="15"/></PButton>
     </div>
     <small v-if="polishRange">选区润色 · {{file.path}}<PButton size="sm" variant="ghost" type="button" class="paper-ai__clear-selection" @click="polishRange=null">取消选区</PButton></small>
     <PButton v-if="idlePrompt" size="sm" variant="ghost" type="button" class="paper-ai__accept-prompt" aria-label="接受提示词建议" :title="idlePrompt.detected?'检测到可能的问题；按 Tab 填入提示词，不会自动发送。':'按 Tab 填入建议，不会自动发送。'" @click="acceptIdlePrompt"><span>{{idlePrompt.detected?'可能存在问题':'建议'}}</span><kbd>Tab</kbd></PButton>
     <small :title="connectionReady?'本次将发送选区或当前文件、最近对话至 '+providerHost+'，可能计费。':'首次使用请先连接模型。'">{{connectionReady?(polishRange?'发送选区':'发送选区或当前文件')+' · '+providerHost+' · 可能计费':'请先连接模型'}}</small>
     <PButton v-if="repairAvailable&&diagnostics&&!repairActive&&!repair" size="sm" variant="ghost" type="button" :disabled="!canStartRepair||!connectionReady" @click="startRepair">修复编译</PButton>
     <PButton v-if="busy&&!commitBusy" size="sm" type="button" class="paper-ai__send-button" aria-label="停止等待" @click="cancel"><Square :size="13" fill="currentColor"/></PButton>
     <PButton v-else size="sm" type="button" class="paper-ai__send-button" :aria-label="contextBusy?'读取相关文件':'发送'" :disabled="!canSendChat" @click="sendChat"><ArrowUp :size="18" aria-hidden="true"/><span class="paper-ai__sr">发送</span></PButton>
    </div>
    <small v-if="pendingEdit">先保留或丢弃当前修改，再继续对话。</small>
    <p v-if="chatHistoryMessage.startsWith('历史未能保存')&&!chatHistoryOpen&&!busy" role="status">{{chatHistoryMessage}}</p>
    <p v-if="message&&!busy&&!chatFailure&&message!=='分析已完成。'" role="status">{{message}}</p>
    <p v-else-if="busy&&!activeChatPrompt" role="status">AI 正在处理请求…</p>
   </template>
   </section>
   <section v-show="advanced" class="paper-ai__scope" aria-label="发送范围">
    <strong class="paper-ai__section-title">源码与上下文</strong>
   <div class="paper-ai__row">
    <PButton type="button" size="sm" variant="secondary" :disabled="busy||disabled||repairActive" @click="capture(true)">使用编辑器选区</PButton>
    <PButton type="button" size="sm" variant="secondary" :disabled="busy||disabled||repairActive" @click="capture(false)">使用整个文件</PButton>
   </div>
   <p v-if="collaborationEpoch">实时协作：仅处理已获服务器确认的当前版本；接受的建议作为你的本地编辑同步，断线或未确认时暂停操作。</p>
   <p v-if="!target">请选择源码范围。也可先在编辑器选中段落，再点击「使用编辑器选区」。</p>
   <div v-else class="paper-ai__context">
    <strong>{{ file.path }} · {{ target.from===0&&target.to===target.baseline.length?'整个文件':'选中文本' }}</strong>
    <small>{{ sourceBytes.toLocaleString() }} 字节 · {{ stale?'原稿已变化，请重新选取':'待发送源码' }}</small>
    <details open><summary>预览待发送源码</summary><pre>{{ selectedSource }}</pre></details>
   </div>
   <details class="paper-ai__context">
    <summary>附加项目文件（{{ extras.length }}/{{ capability!.max_extra_files }}）</summary>
    <p>{{task==='project'?'仅允许 Agent 提议修改当前完整文件及下面勾选、预览的文件。':'仅发送下方主动选择并成功预览的已保存文本文件，不发送图片或其他项目内容。'}}</p>
    <PButton type="button" size="sm" variant="secondary" :disabled="busy||contextBusy||disabled||!target||stale||!instruction.trim()" @click="recommendContext">全项目检索并选择相关文件</PButton>
    <small>在本站读取已保存文本并按任务关键词、LaTeX 引用关系与编译错误推荐，替换下方附加文件选择。不会直接调用模型；仍需检查发送范围。每次受服务的文件数和字节限制。</small>
    <p v-if="recommendMessage" role="status">{{recommendMessage}}</p>
    <div v-for="candidate in recommended" :key="candidate.file.id"><small>{{candidate.file.path}} · {{candidate.reasons.join('；')}}</small></div>
    <PInput v-if="eligibleFiles.length>7" v-model.trim="contextFilter" aria-label="筛选 AI 附加文件" placeholder="按文件名或路径筛选" maxlength="200" :disabled="busy" />
    <p v-if="eligibleFiles.length&&!visibleContextFiles.length">没有匹配的文件；已选择的附加文件保持不变。</p>
    <PCheckbox v-for="item in visibleContextFiles" :key="item.id" class="paper-ai__check" :model-value="extras.some(extra=>extra.id===item.id)" :disabled="busy||contextBusy||(!extras.some(extra=>extra.id===item.id)&&extras.length>=capability!.max_extra_files)" @update:model-value="toggleContext(item,$event)">{{item.path}}</PCheckbox>
    <p v-if="contextBusy">读取文件预览中…</p>
    <details v-for="extra in extras" :key="extra.id"><summary>{{ extra.path }} · v{{ extra.revision }}</summary><pre>{{ extra.content }}</pre></details>
   </details>
   <details v-if="historyAvailable&&history.length" class="paper-ai__context" open>
    <summary>本轮对话（{{history.length}} 轮）</summary>
    <PCheckbox v-model="includeHistory" class="paper-ai__check" :disabled="busy">继续对话：发送以下已预览的历史记录</PCheckbox>
    <div v-for="(turn,index) in history" :key="index" class="paper-ai__turn">
     <strong>你 · 第 {{index+1}} 轮</strong><pre>{{turn.instruction}}</pre>
     <strong>AI 建议（不表示已应用）</strong><pre>{{turn.reply}}</pre>
    </div>
    <small>最多 {{capability!.max_history_turns}} 轮、{{capability!.max_history_bytes}} 字节；仅发送最近的有界历史；同一项目内的聊天记录可继续显示，切换账号或模型时清除。</small>
    <PButton type="button" size="sm" variant="secondary" :disabled="busy" @click="clearHistory">开始新对话</PButton>
   </details>
   </section>
   <section v-show="advanced" class="paper-ai__submit" aria-label="确认并生成">
   <PCheckbox v-model="consent" class="paper-ai__check paper-ai__consent" :disabled="busy">确认将选定源码、附件、指令及勾选的对话历史发送给所选模型服务（按 API 账户计费）。</PCheckbox>
   <p>{{ contextBytes.toLocaleString() }} / {{ paperAIInputLimits(capability!,task).context.toLocaleString() }} 字节 · 每次最多生成 4096 tokens</p>
   <p v-if="generationBlocker&&!busy" class="paper-ai__generation-blocker" role="status">下一步：{{generationBlocker}}</p>
   <div class="paper-ai__row">
    <PButton size="sm" type="button" :disabled="!canGenerate" @click="generate">{{ busy?'生成中…':'生成建议' }}</PButton>
    <PButton v-if="busy&&!commitBusy" size="sm" type="button" variant="secondary" @click="cancel">取消等待</PButton>
   </div>
   <p v-if="message" role="status">{{ message }}</p>
   </section>

  </template>
  <div v-if="capability?.activity" v-show="advanced" ref="activityPanel" class="paper-ai__activity-anchor"><PaperAIActivityPanel :project-id="projectId" :account-id="accountId" :files="files" :refresh="activityRefresh" :disabled="busy||disabled||repairActive||!!collaborationEpoch||source!==file.content" :rollback="rollbackActivity" :historical-changes="capability.historical_changes===true" :pending-proposal="suggestion?.response.proposal_id" /></div>
 </section>
</template>

<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue'
import {Settings2,MessageSquare,FileDiff,History,ArrowUp,ArrowDown,Square,Sparkles,Copy,RotateCcw,Pencil,Trash2} from 'lucide-vue-next'
import {emptyDeviceProfiles,loadDeviceProfiles,updateDeviceProfiles,supportsPaperAIReasoning,validPaperAIReasoning,type PaperAIReasoningEffort,type PaperAIServiceProfiles,type PaperAIServiceProfile} from './aiDeviceProfiles'
import PaperAIChatMessage from './PaperAIChatMessage.vue'
import {paperIdlePrompt} from './aiPromptSuggestions'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import {normalizePaperAIBase,paperAIBaseHost,paperAIRequestBase,paperAIModelBaseCandidates,paperAIErrorDiagnostic,paperAIModelPattern,recommendedPaperAIModel,validPaperAIBase,validPaperAIKey,type PaperAIConnection} from './aiProvider'
import PaperAIActivityPanel from './PaperAIActivityPanel.vue'
import PaperAIDiff from './PaperAIDiff.vue'
import PaperFileIcon from './PaperFileIcon.vue'
import PaperAIVault from './PaperAIVault.vue'
import type {AIProfile,AISessionCheckpoint} from './aiVault'
import {readProjectTextSnapshot,projectFileFence,ProjectSnapshotError} from './projectRead'
import {rankProjectContext,chooseProjectContext,paperAIInputLimits,type ContextCandidate} from './aiProjectContext'
import {getPaperFile,listPaperFilesWithContent,type PaperFile,type PaperTextReplacement,type PaperCompileJob,type PaperCompiler} from '@/api/papers'
import {ApiErrorResponseError} from '@/api/client'
import {getPaperAICapability,requestPaperAISuggestion,requestPaperAIStream,discoverPaperAIModels,testPaperAIConnection,type PaperAICapability,type PaperAISuggestion,type PaperAITask,type PaperAIHistoryTurn,type PaperAIActivity} from '@/api/papersAI'
import {paperAIBytes,validAIRange,type PaperAISourceRange,type PaperAIEdit} from './aiSuggestion'
import {reviewProjectEdits,appendAgentHistory,type ReviewedPaperAIChange} from './aiAgent'
import {paperAIChatIntent} from './aiChatIntent'
import {emptyChatHistory,chatHistoryRecordId,loadChatHistory,updateChatHistory,saveChatThread,type PaperChatHistory} from './aiDeviceChatHistory'
import {MAX_REPAIR_ROUNDS,matchesRepairJob,repairOutcome,validRepairApplyFence,type RepairApplyFence} from './aiRepair'

type Conversation={accountId:string;projectId:string;epoch:string;endpoint:string;model:string;history:PaperAIHistoryTurn[];displayHistory?:PaperAIHistoryTurn[]}
type Captured=PaperAISourceRange&{fileId:string;revision:number;collaborationEpoch?:string}
type Suggestion={target:Captured;task:PaperAITask;response:PaperAISuggestion;changes?:ReviewedPaperAIChange[];context?:PaperFile[];repairJobId?:string}
const props=defineProps<{projectId:string;accountId:string;savedConnection?:PaperAIConnection|null;externalSettings?:boolean;modelSettingsHost?:HTMLElement|null;savedConversation?:Conversation|null;file:PaperFile;source:string;files:PaperFile[];disabled:boolean;captureSelection:()=>PaperAISourceRange|null;applyEdit:(edit:PaperAIEdit)=>boolean;diagnostics?:string;promptDiagnostics?:string;collaborationEpoch?:string;projectRevision?:number;applyProject?:(revision:number,replacements:PaperTextReplacement[],repairFence?:RepairApplyFence,proposalId?:string)=>Promise<boolean>;rollbackActivity?:(event:PaperAIActivity)=>Promise<boolean>;compileEnabled?:boolean;compileJob?:PaperCompileJob|null;compiler?:PaperCompiler;compileRepair?:(revision:number,compiler:PaperCompiler)=>Promise<PaperCompileJob|null>}>()
const emit=defineEmits<{'repair-active':[active:boolean];connection:[value:PaperAIConnection|null];conversation:[value:Conversation|null];configure:[];configured:[];'preview-edit':[review:{path:string;before:string;after:string;fileId:string;revision:number;edit?:PaperAIEdit}|null]}>()
type RepairState={phase:'submitting'|'compiling'|'review'|'applying'|'passed'|'stopped';revision:number;compiler:PaperCompiler;rounds:number;jobId:string;message:string;files:string[]}
const repair=shallowRef<RepairState|null>(null)
const commitBusy=ref(false)
const activityRefresh=ref(0)
let repairSerial=0
const repairActive=computed(()=>!!repair.value&&['submitting','compiling','review','applying'].includes(repair.value.phase))
watch(repairActive,active=>emit('repair-active',active),{flush:'sync'})
const repairAvailable=computed(()=>projectModeAvailable.value&&props.compileEnabled===true&&!!props.compileRepair&&!!props.compiler)
const cleanSource=computed(()=>props.source===props.file.content&&props.source.trim()!==''&&!!capability.value&&paperAIBytes(props.source)<=paperAIInputLimits(capability.value,'project').source)
const canStartRepair=computed(()=>repairAvailable.value&&!repairActive.value&&!busy.value&&!contextBusy.value&&!modelsLoading.value&&!testingConnection.value&&!props.disabled&&cleanSource.value)
function repairCurrent(state:RepairState){
 return repairAvailable.value&&cleanSource.value&&props.projectRevision===state.revision&&props.compiler===state.compiler
}
function repairJobCurrent(state:RepairState){
 return repairCurrent(state)&&validRepairApplyFence(props.compileJob,{projectId:props.projectId,revision:state.revision,compiler:state.compiler},{jobId:state.jobId,compiler:state.compiler})
}
function endRepair(reason:string){
 if(commitBusy.value)return
 repairSerial++
 if(busy.value)stop()
 if(repair.value)repair.value={...repair.value,phase:'stopped',message:reason}
 if(suggestion.value?.repairJobId){suggestion.value=null;approved.value=[]}
 clearConsent()
}
function settleRepair(){
 const state=repair.value
 if(!state||!['compiling','review'].includes(state.phase))return
 if(!repairCurrent(state)||props.compileJob?.id!==state.jobId){
  endRepair('源码、编译器或任务已变化，已停止；请重新开始。');return
 }
 if(state.phase==='review'){
  if(!repairJobCurrent(state))endRepair('编译状态已变化，旧修复计划已失效。')
  return
 }
 const job=props.compileJob
 if(!job)return
 const result=repairOutcome(job,{projectId:props.projectId,revision:state.revision,compiler:state.compiler},state.rounds)
 if(result.kind==='waiting')return
 if(result.kind==='review'){
  if(props.disabled)return
  task.value='project';extras.value=[];recommended.value=[];capture(false);instruction.value=result.instruction
  repair.value={...state,phase:'review',message:result.message,files:result.files}
  clearConsent()
 }else repair.value={...state,phase:result.kind,message:result.message}
}
async function runRepairCompile(revision:number,rounds:number,compiler:PaperCompiler){
 if(disposed||!props.compileRepair||!repairAvailable.value||props.projectRevision!==revision||props.compiler!==compiler||!cleanSource.value||props.disabled){endRepair('源码或编译状态已变化，未重新编译。');return}
 const n=++repairSerial,initial=scope()
 repair.value={phase:'submitting',revision,rounds,compiler,jobId:'',message:'正在提交已保存版本进行编译…',files:[]}
 clearConsent()
 try{
  const job=await props.compileRepair(revision,compiler)
  await nextTick()
  if(disposed||n!==repairSerial||initial!==scope())return
  const state=repair.value
  if(!state||!job||!repairCurrent(state)||!matchesRepairJob(job,{projectId:props.projectId,revision,compiler})||props.compileJob?.id!==job.id){
   endRepair('未确认编译任务成功提交，请核对编译状态后重试。');return
  }
  repair.value={...state,phase:'compiling',jobId:job.id,message:'等待编译结果…'}
  settleRepair()
 }catch{if(!disposed&&n===repairSerial)endRepair('提交编译失败，已停止修复。')}
}
function startRepair(){
 if(!canStartRepair.value||!props.projectRevision||!props.compiler)return
 const revision=props.projectRevision,compiler=props.compiler
 suggestion.value=null;approved.value=[];extras.value=[];recommended.value=[];task.value='project';capture(false);clearConsent()
 const latest=props.compileJob
 if(latest&&latest.status==='failed'&&latest.failure_code==='compile_failed'&&!latest.cancel_requested&&matchesRepairJob(latest,{projectId:props.projectId,revision,compiler})){
  repair.value={phase:'compiling',revision,compiler,rounds:0,jobId:latest.id,message:'读取当前编译错误…',files:[]}
  settleRepair()
 }else void runRepairCompile(revision,0,compiler)
}


const capability=ref<PaperAICapability|null>(null),loading=ref(false),message=ref('')
const baseURL=ref(''),model=ref('gpt-4.1-mini'),key=ref(''),instruction=ref(''),task=ref<PaperAITask>('revise'),consent=ref(false)
const reasoningEffort=ref<PaperAIReasoningEffort>('')
const polishRange=shallowRef<Captured|null>(null)
const target=shallowRef<Captured|null>(null),extras=shallowRef<PaperFile[]>([])
const suggestion=shallowRef<Suggestion|null>(null)
const resultPanel=ref<HTMLElement|null>(null),settingsPanel=ref<HTMLDetailsElement|null>(null),taskPanel=ref<HTMLElement|null>(null),activityPanel=ref<HTMLElement|null>(null)
const settingsOpen=ref(true),advanced=ref(false)
watch(()=>props.modelSettingsHost,host=>{if(host){settingsOpen.value=true;if(settingsPanel.value)settingsPanel.value.open=true}},{flush:'post'})
const reviewIndex=ref(0)
function moveReview(delta:number){reviewIndex.value=Math.max(0,Math.min((suggestion.value?.changes?.length||1)-1,reviewIndex.value+delta))}
function jumpAISection(section:'settings'|'task'|'review'|'activity'){
 const target=section==='settings'?settingsPanel.value:section==='task'?taskPanel.value:section==='review'?resultPanel.value:activityPanel.value
 if(section==='settings'){if(props.externalSettings&&!advanced.value&&!props.modelSettingsHost)emit('configure');settingsOpen.value=true;if(settingsPanel.value)settingsPanel.value.open=true}
 if(section==='activity'){const details=activityPanel.value?.querySelector('details');if(details)details.open=true}
 target?.scrollIntoView?.({block:'start',behavior:'auto'})
}
watch(suggestion,async (value)=>{reviewIndex.value=0;emit('preview-edit',null);if(!value||!advanced.value)return;await nextTick();jumpAISection('review')})
const history=shallowRef<PaperAIHistoryTurn[]>([]),displayHistory=shallowRef<PaperAIHistoryTurn[]>([]),includeHistory=ref(true),approved=ref<string[]>([])
const historyAvailable=computed(()=>Number.isSafeInteger(capability.value?.max_history_turns)&&Number.isSafeInteger(capability.value?.max_history_bytes)&&(capability.value?.max_history_turns||0)>0&&(capability.value?.max_history_bytes||0)>0)
const projectModeAvailable=computed(()=>capability.value?.project_edits===true&&!props.collaborationEpoch&&!!props.applyProject&&Number.isSafeInteger(props.projectRevision)&&(props.projectRevision||0)>0)
const projectReady=computed(()=>projectModeAvailable.value&&!!target.value&&target.value.from===0&&target.value.to===target.value.baseline.length&&target.value.baseline===props.file.content&&props.source===props.file.content)
const busy=ref(false),contextBusy=ref(false)
const recommended=shallowRef<ContextCandidate[]>([]),recommendMessage=ref('')
const modelList=ref<string[]>([]),modelsLoading=ref(false),modelsMessage=ref('')
const deviceProfiles=shallowRef<PaperAIServiceProfiles>(emptyDeviceProfiles()),selectedProfileId=ref(''),profileName=ref(''),rememberOnDevice=ref(true),profileMessage=ref(''),profileSaving=ref(false),deleteConfirm=ref(false)
const profileLocked=computed(()=>busy.value||contextBusy.value||modelsLoading.value||testingConnection.value||repairActive.value||profileSaving.value||props.disabled)
const serviceOptions=computed(()=>[...deviceProfiles.value.profiles.map(p=>({value:p.id,label:p.name+' · '+new URL(p.baseURL).host})),{value:'__new__',label:'新配置'}])
const composerModels=computed(()=>[...new Set([model.value,...modelList.value].filter(Boolean))])
const composerModelOptions=computed(()=>[...composerModels.value.map(value=>({value,label:value})),{value:'__manage__',label:'管理模型…'}])
const effortOptions=[{value:'',label:'默认强度'},{value:'low',label:'低'},{value:'medium',label:'中'},{value:'high',label:'高'},{value:'xhigh',label:'极高'}]

const supportsEffort=computed(()=>supportsPaperAIReasoning(model.value))
function deviceAvailable(){return !!globalThis.indexedDB&&!!globalThis.crypto?.subtle}
function profileSnapshot():PaperAIServiceProfile{
 return {id:selectedProfileId.value||crypto.randomUUID(),name:profileName.value.trim()||new URL(paperAIRequestBase(baseURL.value)).host,baseURL:paperAIRequestBase(baseURL.value),key:key.value.trim(),model:model.value,models:[...modelList.value],effort:reasoningEffort.value}
}
async function persistDeviceProfile(){
 if(!rememberOnDevice.value||!connectionReady.value||profileSaving.value)return false
 if(!deviceAvailable()){profileMessage.value='当前浏览器无法安全保存配置，本次仅临时使用。';return false}
 const initial=scope(),owner=props.accountId,snapshot=profileSnapshot()
 profileSaving.value=true
 const valid=()=>!disposed&&scope()===initial&&props.accountId===owner&&paperAIRequestBase(baseURL.value)===snapshot.baseURL&&key.value.trim()===snapshot.key&&model.value===snapshot.model&&reasoningEffort.value===snapshot.effort
 try{
  const saved=await updateDeviceProfiles(owner,current=>{
   const match=current.profiles.find(p=>p.id===snapshot.id)||current.profiles.find(p=>p.baseURL===snapshot.baseURL&&p.key===snapshot.key)
   const item={...snapshot,id:match?.id||snapshot.id}
   return {profiles:[...current.profiles.filter(p=>p.id!==item.id),item],activeId:item.id}
  },valid)
  if(!valid())return false
  deviceProfiles.value=saved;selectedProfileId.value=saved.activeId;profileName.value=snapshot.name;profileMessage.value='配置已保存，重新打开可直接使用。';rememberConnection()
  return true
 }catch{if(!disposed&&scope()===initial)profileMessage.value='配置未能保存，请检查浏览器网站存储权限或删除不再使用的配置。';return false}
 finally{if(!disposed&&scope()===initial)profileSaving.value=false}
}
function newServiceProfile(){
 if(profileLocked.value||pendingEdit.value)return
 selectedProfileId.value='';profileName.value='';deleteConfirm.value=false;profileMessage.value=''
 clearConnection();baseURL.value=capability.value?.base_urls[0]||'';rememberOnDevice.value=true
}
function activateDeviceProfile(p:PaperAIServiceProfile,cap:PaperAICapability){
 if(!restoreConnection({accountId:props.accountId,projectId:props.projectId,baseURL:p.baseURL,key:p.key,model:p.model,models:p.models,profileId:p.id,effort:p.effort},cap))return false
 selectedProfileId.value=p.id;profileName.value=p.name;rememberOnDevice.value=true;deleteConfirm.value=false;profileMessage.value='已载入本机保存的配置。'
 rememberConnection();return true
}
async function chooseServiceProfile(id:string|number){
 if(profileLocked.value||pendingEdit.value||!capability.value)return
 if(id==='__new__'){newServiceProfile();return}
 const p=deviceProfiles.value.profiles.find(item=>item.id===id)
 if(!p||!activateDeviceProfile(p,capability.value))return
 const initial=scope(),owner=props.accountId
 profileSaving.value=true
 try{
  const saved=await updateDeviceProfiles(owner,data=>({profiles:data.profiles,activeId:p.id}),()=>!disposed&&scope()===initial&&selectedProfileId.value===p.id)
  if(!disposed&&scope()===initial)deviceProfiles.value=saved
 }catch{if(!disposed&&scope()===initial)profileMessage.value='已载入配置，但未能保存当前选择。'}
 finally{if(!disposed&&scope()===initial)profileSaving.value=false}
}
async function deleteServiceProfile(){
 if(profileLocked.value||!deleteConfirm.value||!selectedProfileId.value||pendingEdit.value)return
 const id=selectedProfileId.value,initial=scope(),owner=props.accountId
 profileSaving.value=true
 try{
  const saved=await updateDeviceProfiles(owner,data=>{
   const profiles=data.profiles.filter(p=>p.id!==id)
   return {profiles,activeId:data.activeId===id?'':data.activeId}
  },()=>!disposed&&scope()===initial&&selectedProfileId.value===id)
  if(disposed||scope()!==initial)return
  deviceProfiles.value=saved;selectedProfileId.value='';profileName.value='';deleteConfirm.value=false
  clearConnection();profileMessage.value='已从此浏览器删除配置。'
 }catch{if(!disposed&&scope()===initial)profileMessage.value='未能删除配置，请重试。'}
 finally{if(!disposed&&scope()===initial)profileSaving.value=false}
}
function ensureUsedProfileSaved(){
 if(!rememberOnDevice.value||!deviceAvailable()||profileSaving.value||!connectionReady.value)return
 const prior=deviceProfiles.value.profiles.find(p=>p.id===selectedProfileId.value)
 if(!prior||prior.baseURL!==paperAIRequestBase(baseURL.value)||prior.key!==key.value.trim()||prior.model!==model.value||prior.effort!==reasoningEffort.value||prior.models.join('\n')!==modelList.value.join('\n'))void persistDeviceProfile()
}
function saveComposerSelection(){
 rememberConnection()
 const prior=deviceProfiles.value.profiles.find(p=>p.id===selectedProfileId.value)
 if(prior&&prior.baseURL===paperAIRequestBase(baseURL.value)&&prior.key===key.value.trim()&&rememberOnDevice.value)void persistDeviceProfile()
}
function changeComposerModel(value:string){
 if(profileLocked.value||pendingEdit.value)return
 if(value==='__manage__'){jumpAISection('settings');return}
 if(!composerModels.value.includes(value))return
 model.value=value;manualModel.value=!modelList.value.includes(value);saveComposerSelection()
}
function changeEffort(value:string){
 if(profileLocked.value||pendingEdit.value||!supportsEffort.value||!validPaperAIReasoning(value))return
 reasoningEffort.value=value;saveComposerSelection()
}

let modelsSerial=0,modelsController:AbortController|null=null
let applyingResolvedBase=false,restoringConnection=false,resettingConfig=false
const connectionVerified=ref(false),chatTested=ref(false),testingConnection=ref(false),testMessage=ref(''),manualModel=ref(false),modelFilter=ref('')
const connectionSummary=computed(()=>testingConnection.value?'正在测试聊天…':modelsLoading.value?'正在连接…':chatTested.value?'聊天已验证 · '+model.value:connectionVerified.value?(model.value?'已配置 · '+model.value:'已获取模型 · 请选择'):baseValid.value&&validPaperAIKey(key.value.trim())&&paperAIModelPattern.test(model.value)?'已手动配置 · '+model.value:'待连接')
const modelOptions=computed(()=>{
 const filter=modelFilter.value.toLowerCase()
 const entries=modelList.value.filter(id=>!filter||id.toLowerCase().includes(filter)||id===model.value).map(value=>({value,label:value}))
 return [...entries,{value:'__manual__',label:'手动输入模型 ID…'}]
})
function selectModel(value:string|number){
 if(value==='__manual__'){manualModel.value=true;return}
 manualModel.value=false;model.value=String(value)
 if(!props.externalSettings&&!advanced.value&&connectionVerified.value&&connectionReady.value)void advanceToTask(scope())
}
function forgetConnection(){
 connectionVerified.value=false;chatTested.value=false;testMessage.value=''
 if(!disposed&&!resettingConfig&&!restoringConnection)emit('connection',null)
}
function rememberConnection(){
 if(!connectionVerified.value||disposed||resettingConfig||restoringConnection||!baseValid.value||!validPaperAIKey(key.value.trim())||baseURL.value.includes(key.value.trim())||model.value.includes(key.value.trim())||(model.value&&!paperAIModelPattern.test(model.value)))return
 emit('connection',{accountId:props.accountId,projectId:props.projectId,baseURL:paperAIRequestBase(baseURL.value),key:key.value.trim(),model:model.value,models:[...modelList.value],...(chatTested.value?{chatTested:true}:{}),...(selectedProfileId.value?{profileId:selectedProfileId.value}:{}),...(!rememberOnDevice.value?{rememberOnDevice:false as const}:{}),...(reasoningEffort.value?{effort:reasoningEffort.value}:{})})
}
function clearConnection(){
 if(busy.value)return
 forgetConnection();key.value='';model.value='';manualModel.value=false;modelFilter.value='';resetModels()
 modelsMessage.value='已清除当前项目的 API 配置。'
}
function restoreConnection(value:PaperAIConnection|null|undefined,cap:PaperAICapability){
 if(!value||value.profileId&&deviceAvailable()&&!deviceProfiles.value.profiles.some(p=>p.id===value.profileId)||value.accountId!==props.accountId||value.projectId!==props.projectId||!validPaperAIBase(value.baseURL,cap.custom_base_urls===true,cap.base_urls)||!validPaperAIKey(value.key)||value.baseURL.includes(value.key)||value.models.length>512||value.models.some(id=>!paperAIModelPattern.test(id)||id.includes(value.key))||value.model&&(!paperAIModelPattern.test(value.model)||value.model.includes(value.key)))return false
 restoringConnection=true
 try{
  baseURL.value=paperAIRequestBase(value.baseURL);key.value=value.key;model.value=value.model;modelList.value=[...value.models];reasoningEffort.value=supportsPaperAIReasoning(value.model)&&validPaperAIReasoning(value.effort)?value.effort:''
  rememberOnDevice.value=value.rememberOnDevice!==false;selectedProfileId.value=value.profileId||'';const matched=deviceProfiles.value.profiles.find(p=>p.id===selectedProfileId.value);profileName.value=matched?.name||''
  manualModel.value=!value.models.length||!!value.model&&!modelList.value.includes(value.model)
  connectionVerified.value=true;chatTested.value=value.chatTested===true
  modelsMessage.value='已恢复本项目的模型配置；聊天可用性以连接测试为准。'
 }finally{restoringConnection=false}
 return true
}
watch(model,()=>{
 if(!supportsEffort.value)reasoningEffort.value=''
 if(!restoringConnection){
  chatTested.value=false;testMessage.value=''
  if(testingConnection.value){modelsSerial++;modelsController?.abort();modelsController=null;testingConnection.value=false}
 }
 rememberConnection()
},{flush:'sync'})
const baseValid=computed(()=>!!capability.value&&validPaperAIBase(baseURL.value,capability.value.custom_base_urls===true,capability.value.base_urls))
const connectionReady=computed(()=>baseValid.value&&validPaperAIKey(key.value.trim())&&paperAIModelPattern.test(model.value)&&!baseURL.value.includes(key.value.trim())&&!model.value.includes(key.value.trim()))
const canTestConnection=computed(()=>!!capability.value?.enabled&&capability.value.connection_test===true&&connectionReady.value&&!busy.value&&!modelsLoading.value&&!testingConnection.value&&!repairActive.value&&!props.disabled)
const canDiscoverModels=computed(()=>!!capability.value?.enabled&&capability.value.model_discovery===true&&baseValid.value&&validPaperAIKey(key.value.trim())&&!busy.value&&!modelsLoading.value&&!testingConnection.value&&!repairActive.value&&!props.disabled)
const taskOptions=computed(()=>[{value:'revise',label:'修改源码（可审阅后接受）'},{value:'explain',label:'解释、分析或排查'},...(projectModeAvailable.value?[{value:'project',label:'Agent · 跨文件修改'}]:[])])
let disposed=false,serial=0,contextSerial=0,controller:AbortController|null=null
const scope=()=>props.accountId+':'+props.projectId+':'+props.file.id+':'+(props.collaborationEpoch||'ordinary')
const selectedSource=computed(()=>target.value?target.value.baseline.slice(target.value.from,target.value.to):'')
const sourceBytes=computed(()=>paperAIBytes(selectedSource.value))
const contextBytes=computed(()=>sourceBytes.value+extras.value.reduce((n,item)=>n+paperAIBytes(item.content),0))
const eligibleFiles=computed(()=>props.files.filter(item=>item.kind==='text'&&item.id!==props.file.id))
const contextFilter=ref('')
const visibleContextFiles=computed(()=>eligibleFiles.value.filter(file=>file.path.toLowerCase().includes(contextFilter.value.toLowerCase())))
watch(()=>props.file.id,()=>{contextFilter.value=''})
const staleTarget=(item:Captured|null)=>!item||item.fileId!==props.file.id||item.revision!==props.file.revision||item.baseline!==props.source||item.collaborationEpoch!==props.collaborationEpoch
const stale=computed(()=>staleTarget(target.value))
const contextIsStale=(context:readonly PaperFile[])=>context.some(f=>!props.files.some(current=>current.id===f.id&&current.kind==='text'&&current.revision===f.revision&&current.path===f.path&&(!f.sha256||current.sha256===f.sha256)))
const resultStale=computed(()=>{
 const item=suggestion.value
 if(!item||staleTarget(item.target)||contextIsStale(item.context||[]))return true
 if(item.repairJobId&&(!repair.value||repair.value.phase!=='review'||repair.value.jobId!==item.repairJobId||!repairJobCurrent(repair.value)))return true
 if(item.task!=='project')return false
 return !projectModeAvailable.value||!projectReady.value||item.response.project_revision!==props.projectRevision
})
watch(resultStale,value=>{if(value)emit('preview-edit',null)})
const extraStale=computed(()=>contextIsStale(extras.value))
const missingRepairFiles=computed(()=>{
 if(!repairActive.value||repair.value?.phase!=='review')return []
 const included=new Set([props.file.path,...extras.value.map(f=>f.path)])
 return repair.value.files.map(path=>path.replace(/^\.\//,'')).filter(path=>!included.has(path))
})

// A single source of truth for the disabled button and the actionable hint.
const generationBlocker=computed(()=>{
 const cap=capability.value
 if(!cap?.enabled)return 'AI 服务尚未开放，请重新检查。'
 if(busy.value)return '等待当前请求完成。'
 if(chatHistoryWriting.value)return '正在保存会话。'
 if(modelsLoading.value||testingConnection.value)return '等待模型连接完成。'
 if(props.disabled)return '等待编辑器保存、编译或同步完成。'
 if(!baseValid.value)return '填写有效的 API 地址。'
 if(!validPaperAIKey(key.value.trim()))return '填写有效的 API Key。'
 if(!connectionReady.value)return '选择或手动填写有效的聊天模型。'
 if(contextBusy.value)return '等待附加文件读取完成。'
 if(!target.value)return '选择需要处理的源码。'
 if(stale.value||extraStale.value)return '源码或附件已变化，请重新选择发送范围。'
 if(!selectedSource.value.trim())return '选择非空源码。'
 if(!instruction.value.trim())return '填写给 AI 的任务指令。'
 if(paperAIBytes(instruction.value)>4000)return '缩短任务指令（最多 4000 字节）。'
 const limits=paperAIInputLimits(cap,task.value)
 if(sourceBytes.value>limits.source||contextBytes.value>limits.context||extras.value.some(f=>paperAIBytes(f.content)>limits.extra))return '缩小源码范围或移除部分附件。'
 if(task.value==='project'&&!projectReady.value)return '保存源码并选择整个文件。'
 if(repairActive.value&&(task.value!=='project'||repair.value?.phase!=='review'||!repairJobCurrent(repair.value)))return '等待当前编译修复步骤完成。'
 if(repairActive.value&&repair.value?.phase==='review'){
  if(missingRepairFiles.value.length)return '请先将本轮诊断涉及的文件加入发送范围：'+missingRepairFiles.value.join('、')
  const current=props.compileJob&&repairOutcome(props.compileJob,{projectId:props.projectId,revision:repair.value.revision,compiler:repair.value.compiler},repair.value.rounds)
  if(!current||current.kind!=='review'||current.instruction!==instruction.value)return '本轮编译诊断已变化，请停止修复后重新开始。'
 }
 if(!consent.value)return '勾选发送范围确认。'
 return ''
})
const canGenerate=computed(()=>!generationBlocker.value)
watch([extras,instruction,task,baseURL,key,model,reasoningEffort,includeHistory],clearConsent,{flush:'sync'})
// Both views share the existing server validation, consent and revision
// fences. The default path needs only a natural-language instruction.
const pendingEdit=computed(()=>!!suggestion.value&&(suggestion.value.task==='revise'||(suggestion.value.task==='project'&&!!suggestion.value.changes?.length)))
const providerHost=computed(()=>{try{return new URL(normalizePaperAIBase(baseURL.value)).host}catch{return '模型服务'}})
const latestTurn=shallowRef<PaperAIHistoryTurn|null>(null)
const chatHistoryOpen=ref(false),chatHistoryData=shallowRef<PaperChatHistory>(emptyChatHistory()),chatHistoryLoading=ref(false),chatHistoryWriting=ref(false),chatHistoryMessage=ref(''),chatThreadId=ref(''),renamingThread=ref(''),threadTitle=ref(''),deletingThread=ref('')
let historySerial=0
const historyRecord=ref('')
const historyActionsLocked=computed(()=>!connectionReady.value||!historyRecord.value||chatHistoryLoading.value||chatHistoryWriting.value||busy.value||contextBusy.value||repairActive.value||!!pendingEdit.value||props.disabled)
function resetChatHistoryManager(){
 historySerial++;historyRecord.value='';chatHistoryOpen.value=false;chatHistoryData.value=emptyChatHistory();chatHistoryLoading.value=false;chatHistoryWriting.value=false;chatHistoryMessage.value='';chatThreadId.value='';renamingThread.value='';deletingThread.value=''
}
function restoreThreadTurns(turns:PaperAIHistoryTurn[]){
 clearCurrentChat()
 displayHistory.value=turns.map(t=>({...t}))
 history.value=historyAvailable.value&&capability.value?turns.reduce((all,t)=>appendAgentHistory(all,t,Math.min(capability.value!.max_history_turns||0,6),Math.min(capability.value!.max_history_bytes||0,16384)),[] as PaperAIHistoryTurn[]):[]
 includeHistory.value=true;scrollChat(true)
}
async function refreshChatHistory(){
 resetChatHistoryManager()
 if(disposed||!deviceAvailable()||!connectionReady.value||!capability.value?.enabled)return
 const n=historySerial,initial=scope(),base=baseURL.value,secret=key.value.trim()
 const alive=()=>!disposed&&historySerial===n&&initial===scope()&&base===baseURL.value&&secret===key.value.trim()
 chatHistoryLoading.value=true
 try{
  const record=await chatHistoryRecordId(props.accountId,props.projectId,props.collaborationEpoch||'ordinary',base,secret)
  const data=await loadChatHistory(record)
  if(!alive())return
  historyRecord.value=record;chatHistoryData.value=data
  if(data.enabled){
   const active=data.threads.find(t=>t.id===data.activeId)
   if(active){
    // Don't overwrite a conversation that continued while storage opened.
    if(!displayHistory.value.length&&!busy.value&&!pendingEdit.value)restoreThreadTurns(active.turns)
    if(!displayHistory.value.length||JSON.stringify(displayHistory.value)===JSON.stringify(active.turns))chatThreadId.value=active.id
   }
  }
 }catch{if(alive())chatHistoryMessage.value='本机历史存储不可用，仍可正常对话。'}
 finally{if(alive())chatHistoryLoading.value=false}
}
async function mutateChatHistory(change:(data:PaperChatHistory)=>PaperChatHistory,after?:(data:PaperChatHistory)=>void){
 if(!historyRecord.value||chatHistoryWriting.value)return false
 const id=historyRecord.value,n=historySerial
 chatHistoryWriting.value=true;chatHistoryMessage.value=''
 try{
  const saved=await updateChatHistory(id,change)
  if(!disposed&&n===historySerial&&id===historyRecord.value){chatHistoryData.value=saved;after?.(saved)}
  return true
 }catch{if(!disposed&&n===historySerial&&id===historyRecord.value)chatHistoryMessage.value='历史未能保存，可能达到存储上限或其他窗口已修改记录。当前对话仍保留。';return false}
 finally{if(!disposed&&n===historySerial&&id===historyRecord.value)chatHistoryWriting.value=false}
}
function saveCurrentThread(){
 if(!chatHistoryData.value.enabled||!historyRecord.value||!displayHistory.value.length||chatHistoryWriting.value)return
 const id=chatThreadId.value||crypto.randomUUID(),turns=displayHistory.value.map(t=>({...t})),secret=key.value.trim()
 const previous=chatHistoryData.value.threads.find(t=>t.id===id)?.updatedAt
 chatThreadId.value=id
 // Refuse to overwrite a divergent session modified in a different tab.
 void mutateChatHistory(data=>{
  const stored=data.threads.find(t=>t.id===id)
  if(stored?.updatedAt!==previous)throw Error('Session changed in another tab')
  return saveChatThread(data,id,turns,secret)
 })
}
async function toggleChatHistory(value:boolean){
 if(historyActionsLocked.value)return
 const id=chatThreadId.value||crypto.randomUUID(),turns=displayHistory.value.map(t=>({...t})),secret=key.value.trim()
 await mutateChatHistory(data=>{
  const next={...data,enabled:value,...(value&&!turns.length?{activeId:''}:{})}
  return value&&turns.length?saveChatThread(next,id,turns,secret):next
 },data=>{chatThreadId.value=data.activeId;chatHistoryMessage.value=value?'已开启本机历史保存。':'已暂停自动保存，之前的记录仍可查看或删除。'})
}
async function openThread(id:string){
 if(historyActionsLocked.value)return
 await mutateChatHistory(data=>{if(!data.threads.some(t=>t.id===id))throw Error('Missing thread');return {...data,activeId:id}},data=>{
  const thread=data.threads.find(t=>t.id===id)
  if(!thread)return
  restoreThreadTurns(thread.turns);chatThreadId.value=id;chatHistoryOpen.value=false;message.value='已恢复历史会话。'
 })
}
async function renameThread(id:string){
 if(historyActionsLocked.value||renamingThread.value!==id)return
 const title=threadTitle.value.trim()
 if(!title||title.includes(key.value.trim())){chatHistoryMessage.value='请输入有效的会话名称。';return}
 await mutateChatHistory(data=>({...data,threads:data.threads.map(t=>t.id===id?{...t,title}:t)}),()=>{renamingThread.value='';threadTitle.value=''})
}
async function deleteThread(id:string){
 if(historyActionsLocked.value||deletingThread.value!==id)return
 await mutateChatHistory(data=>({...data,activeId:data.activeId===id?'':data.activeId,threads:data.threads.filter(t=>t.id!==id)}),()=>{
  if(chatThreadId.value===id){clearCurrentChat();chatThreadId.value=''}
  deletingThread.value='';chatHistoryMessage.value='已删除本机记录。'
 })
}
const chatAtBottom=ref(true),chatFailure=shallowRef<{prompt:string;message:string}|null>(null),elapsedSeconds=ref(0)
let thinkTimer:ReturnType<typeof setInterval>|undefined
const streamedAnswer=ref('')
let previewBuffer='',previewTimer:ReturnType<typeof setTimeout>|undefined
function clearStreamPreview(){
 if(previewTimer!==undefined)clearTimeout(previewTimer)
 previewTimer=undefined;previewBuffer='';streamedAnswer.value=''
}
function appendStreamPreview(delta:string){
 if(!streamedAnswer.value){streamedAnswer.value=delta;return}
 previewBuffer+=delta
 if(previewTimer===undefined)previewTimer=setTimeout(()=>{streamedAnswer.value+=previewBuffer;previewBuffer='';previewTimer=undefined},35)
}
const activeChatPrompt=ref(''),chatViewport=ref<HTMLElement|null>(null),promptSelection=shallowRef<PaperAISourceRange|null>(null),dismissedPrompt=ref('')
const chatHistory=computed(()=>suggestion.value&&latestTurn.value&&displayHistory.value.at(-1)===latestTurn.value?displayHistory.value.slice(0,-1):displayHistory.value)
const idleCandidate=computed(()=>{
 if(instruction.value.length||advanced.value||!capability.value?.enabled||busy.value||contextBusy.value||pendingEdit.value||props.disabled||repairActive.value||preparedChat.value)return null
 const range=polishRange.value||promptSelection.value
 return paperIdlePrompt(instruction.value,{path:props.file.path,source:props.source,files:props.files,selection:range?.baseline===props.source?range:null,diagnostics:props.promptDiagnostics,hasHistory:displayHistory.value.length>0})
})
const idlePrompt=computed(()=>idleCandidate.value&&idleCandidate.value.id!==dismissedPrompt.value?idleCandidate.value:null)
function refreshPromptSelection(){const selected=props.captureSelection();promptSelection.value=selected&&selected.baseline===props.source&&validAIRange(selected)?selected:null}
watch([()=>props.source,()=>props.file.id,()=>props.promptDiagnostics],()=>{dismissedPrompt.value='';refreshPromptSelection()})
function acceptIdlePrompt(){
 const choice=idlePrompt.value
 if(!choice||instruction.value.length)return
 const text=choice.id==='compile'&&props.promptDiagnostics?choice.text+'\n'+props.promptDiagnostics.slice(0,900):choice.text
 dismissedPrompt.value=choice.id
 preset(text,choice.task)
 void nextTick(()=>{const input=taskPanel.value?.querySelector('textarea');input?.focus();input?.setSelectionRange(input.value.length,input.value.length)})
}
function onChatScroll(){const view=chatViewport.value;if(view)chatAtBottom.value=view.scrollHeight-view.scrollTop-view.clientHeight<64}
function scrollChat(force=false){if(advanced.value||(!force&&!chatAtBottom.value))return;void nextTick(()=>{const view=chatViewport.value;if(view){view.scrollTop=view.scrollHeight;chatAtBottom.value=true}})}
watch([displayHistory,activeChatPrompt,streamedAnswer,suggestion,advanced,chatFailure],()=>scrollChat(),{flush:'post'})
watch(busy,value=>{
 if(thinkTimer!==undefined){clearInterval(thinkTimer);thinkTimer=undefined}
 elapsedSeconds.value=0
 if(value&&!advanced.value){const start=Date.now();thinkTimer=setInterval(()=>{elapsedSeconds.value=Math.floor((Date.now()-start)/1000)},1000)}
})
function growComposer(){void nextTick(()=>{if(advanced.value)return;const input=taskPanel.value?.querySelector('textarea');if(input){input.style.height='auto';input.style.height=Math.max(44,Math.min(144,input.scrollHeight))+'px'}})}
watch([instruction,advanced],growComposer,{flush:'post'})
async function copyReply(text:string){try{await navigator.clipboard.writeText(text);message.value='已复制回复。'}catch{message.value='无法访问剪贴板，请手动复制。'}}
function reusePrompt(text:string){if(busy.value||pendingEdit.value)return;instruction.value=text;chatFailure.value=null;void nextTick(()=>taskPanel.value?.querySelector('textarea')?.focus())}
function retryChat(){const failure=chatFailure.value;if(!failure||busy.value||!connectionReady.value)return;instruction.value=failure.prompt;chatFailure.value=null;void sendChat()}
function chatReply(turn:PaperAIHistoryTurn){
 if(turn.task==='project'){
  try{const parsed=JSON.parse(turn.reply);return typeof parsed.summary==='string'?parsed.summary:'跨文件修改建议'}catch{return '跨文件修改建议'}
 }
 return turn.reply
}
type PreparedChat={scope:string;revision:number|undefined;task:PaperAITask;target:Captured;context:PaperFile[];instruction:string;model:string;endpoint:string;history:PaperAIHistoryTurn[]}
const preparedChat=shallowRef<PreparedChat|null>(null)
function clearPreparedChat(){preparedChat.value=null;clearConsent()}
function cancelPreparedChat(){clearPreparedChat();if(repairActive.value&&repair.value?.phase==='review')endRepair('已取消发送范围，编译修复已停止，源码未修改。')}
const canSendChat=computed(()=>!!capability.value?.enabled&&connectionReady.value&&!busy.value&&!contextBusy.value&&!chatHistoryWriting.value&&!modelsLoading.value&&!testingConnection.value&&!props.disabled&&!pendingEdit.value&&(!repairActive.value||repair.value?.phase==='review')&&!!instruction.value.trim()&&paperAIBytes(instruction.value)<=4000)
function preparedStillCurrent(){
 const p=preparedChat.value
 return !!p&&p.scope===scope()&&p.revision===props.projectRevision&&p.target===target.value&&p.context===extras.value&&p.instruction===instruction.value&&p.task===task.value&&p.model===model.value&&p.endpoint===baseURL.value&&p.history===history.value&&!stale.value&&!extraStale.value
}
const canConfirmChat=computed(()=>preparedStillCurrent()&&canSendChat.value)
watch([baseURL,key,model,reasoningEffort,instruction,task,target,extras,history,includeHistory,()=>props.projectRevision,()=>props.source,()=>props.file.revision,extraStale,()=>props.disabled,advanced],()=>{if(preparedChat.value)clearPreparedChat()},{flush:'sync'})
async function finishManualConnection(){
 if(!connectionReady.value||busy.value||modelsLoading.value||testingConnection.value||profileSaving.value)return
 connectionVerified.value=true;rememberConnection()
 const initial=scope()
 if(rememberOnDevice.value&&deviceAvailable()){const saved=await persistDeviceProfile();if(!saved)return}
 else if(rememberOnDevice.value&&!deviceAvailable())profileMessage.value='此浏览器无法安全保存，当前配置仅临时使用。'
 if(!disposed&&initial===scope())void advanceToTask(initial)
}
async function sendChat(){
 if(advanced.value||!canSendChat.value||disposed)return
 clearPreparedChat();chatFailure.value=null;scrollChat(true)
 const typed=instruction.value.trim()
 const latest=props.compileJob
 if(!repairActive.value&&/^(?:(?:请|帮我|请帮我)\s*)?(?:修复(?:当前|本次)?(?:LaTeX\s*)?编译(?:错误|失败)|fix (?:the )?(?:LaTeX )?compil(?:e|ation) errors?)[。！!.]?$/i.test(typed)){
  if(!canStartRepair.value||!props.projectRevision||!props.compiler){
   message.value=capability.value&&paperAIBytes(props.source)>paperAIInputLimits(capability.value,'project').source?'当前文件超过编译修复发送容量，请打开出错的章节或缩小文件。':'编译修复需要已保存的普通编辑版本和可用的编译环境。请先保存源码、检查编译设置，或退出实时协作后重试。';return
  }
  const expected={projectId:props.projectId,revision:props.projectRevision,compiler:props.compiler}
  if(latest&&matchesRepairJob(latest,expected)){
   const outcome=repairOutcome(latest,expected,0)
   if(outcome.kind!=='review'){message.value=outcome.message;return}
  }
  startRepair()
  if(repair.value?.phase!=='review'){message.value=repair.value?.message||'请等待当前源码的编译结果，再确认修复范围。';return}
 }
 const query=instruction.value.trim()
 const intent=paperAIChatIntent(query)
 const repairReview=repairActive.value&&repair.value?.phase==='review'
 const mode=repairReview?'project':intent.task
 if(mode==='project'&&(!projectModeAvailable.value||!cleanSource.value)){
  message.value=capability.value&&paperAIBytes(props.source)>paperAIInputLimits(capability.value,'project').source?'当前文件超过跨文件修改容量，请打开需要处理的较小章节。':'跨文件修改需要已保存的普通编辑版本。请保存源码，或退出实时协作后重试。';return
 }
 const pinned=polishRange.value
 if(pinned&&staleTarget(pinned)){message.value='润色选区已变化，请重新选择。';return}
 const range=pinned||props.captureSelection()
 if(mode!=='project'&&range&&(range.baseline!==props.source||!validAIRange(range))){message.value='选区已变化，请重新选择。';return}
 const selectionOnly=mode!=='project'&&!!range
 // Capture at the click, not at panel opening. Never reuse a stale selection.
 target.value=null;extras.value=[];recommended.value=[];recommendMessage.value=''
 task.value=mode
 capture(selectionOnly,range||undefined)
 if(!target.value||stale.value){if(repairActive.value)endRepair('源码超过可确认的发送范围或已变化，已停止修复。');return}
 includeHistory.value=true
 if((intent.related&&!pinned)||mode==='project'){
  const initial=scope(),captured=target.value,revision=props.projectRevision,endpoint=baseURL.value,chosen=model.value,secret=key.value
  const ok=await recommendContext()
  if(disposed||initial!==scope()||endpoint!==baseURL.value||chosen!==model.value||secret!==key.value||query!==instruction.value.trim()||task.value!==mode||advanced.value)return
  if(captured!==target.value||stale.value||revision!==props.projectRevision||props.disabled){message.value='准备发送期间源码或编译状态发生变化，尚未调用模型。请等待保存完成后重新发送。';return}
  if(!ok){
   message.value=recommendMessage.value||'无法确认相关文件范围，请保存后重试，或使用高级工具仅发送当前文件。';if(repairActive.value)endRepair('未能确认完整修复范围，已停止本轮修复。');return
  }
  preparedChat.value={scope:initial,revision,task:mode,target:captured,context:extras.value,instruction:instruction.value,model:chosen,endpoint,history:history.value}
  return
 }
 if(sourceBytes.value>48*1024){
  preparedChat.value={scope:scope(),revision:props.projectRevision,task:mode,target:target.value,context:extras.value,instruction:instruction.value,model:model.value,endpoint:baseURL.value,history:history.value}
  return
 }
 await submitChat()
}
async function confirmChat(){
 if(!canConfirmChat.value||advanced.value||disposed)return
 clearPreparedChat()
 await submitChat()
}
async function submitChat(){
 // Clicking Send authorizes the described current-file request. Additional
 // project text requires the explicit file-list confirmation above.
 if(advanced.value||!canSendChat.value||!target.value||stale.value||extraStale.value)return
 consent.value=true
 if(!canGenerate.value){message.value=generationBlocker.value;clearConsent();return}
 const sent=instruction.value,initial=scope()
 const operation=generate()
 if(activeChatPrompt.value===sent&&!repairActive.value){instruction.value='';polishRange.value=null}
 await operation
 if(!disposed&&scope()===initial&&suggestion.value&&instruction.value===sent&&!repairActive.value){instruction.value='';polishRange.value=null}
}
function chatKeydown(event:KeyboardEvent){
 if(advanced.value||event.isComposing||event.keyCode===229||event.shiftKey||event.altKey||event.ctrlKey||event.metaKey)return
 if(event.key==='Tab'&&idlePrompt.value&&!instruction.value.length){event.preventDefault();acceptIdlePrompt();return}
 if(event.key==='Escape'&&idlePrompt.value&&!instruction.value.length){event.preventDefault();dismissedPrompt.value=idlePrompt.value.id;return}
 if(event.key!=='Enter')return
 event.preventDefault()
 if(preparedChat.value)void confirmChat()
 else void sendChat()
}

const taskSteps=['准备模型','确认范围','生成建议','审阅审批']
const taskStep=computed(()=>{
 if(commitBusy.value||suggestion.value)return 3
 if(busy.value||repairActive.value)return 2
 if(!connectionReady.value)return 0
 return 1
})
const taskStatus=computed(()=>{
 if(loading.value)return '读取服务能力'
 if(!capability.value?.enabled)return '模型服务未开放'
 if(commitBusy.value)return '等待拥有者确认或服务器提交结果'
 if(suggestion.value)return resultStale.value?'旧建议已失效':suggestion.value.task==='explain'?'分析已返回':suggestion.value.task==='project'?'等待审批 · '+approved.value.length+' / '+(suggestion.value.changes?.length||0)+' 个文件已勾选':'等待审批 · 单文件建议'
 if(busy.value)return '等待模型返回'
 if(repairActive.value)return repair.value?.message||'编译修复进行中'
 return canGenerate.value?'已确认发送范围，可以生成':generationBlocker.value
})
function alive(n:number,initial:string){return !disposed&&n===serial&&initial===scope()}
function clearConsent(){consent.value=false}
watch([baseURL,model,key,reasoningEffort,instruction,task,target,extras,()=>props.source,()=>props.file.revision,()=>props.disabled,()=>props.projectRevision,extraStale,includeHistory,history],clearConsent,{flush:'sync'})
function stop(){serial++;controller?.abort();controller=null;busy.value=false;loading.value=false;activeChatPrompt.value='';clearStreamPreview();clearConsent()}
function reset(){
 resetChatHistoryManager();clearPreparedChat();advanced.value=false;instruction.value='';polishRange.value=null
 resettingConfig=true
 deviceProfiles.value=emptyDeviceProfiles();selectedProfileId.value='';profileName.value='';profileMessage.value='';profileSaving.value=false;deleteConfirm.value=false;rememberOnDevice.value=true;reasoningEffort.value='';chatFailure.value=null;chatAtBottom.value=true
 try{recommended.value=[];recommendMessage.value='';resetModels();repairSerial++;repair.value=null;commitBusy.value=false;stop();contextSerial++;contextBusy.value=false;capability.value=null;key.value='';connectionVerified.value=false;chatTested.value=false;testMessage.value='';manualModel.value=false;modelFilter.value='';target.value=null;extras.value=[];suggestion.value=null;history.value=[];displayHistory.value=[];latestTurn.value=null;promptSelection.value=null;dismissedPrompt.value='';approved.value=[];task.value='revise';includeHistory.value=true;message.value=''}finally{resettingConfig=false}
}
watch([baseURL,key],()=>{history.value=[];displayHistory.value=[];latestTurn.value=null;suggestion.value=null;approved.value=[];chatFailure.value=null;if(!disposed&&!resettingConfig&&!restoringConnection)emit('conversation',null)},{flush:'sync'})
watch([history,displayHistory,model],([turns,visible])=>{
 if(disposed||resettingConfig||restoringConnection||!connectionReady.value)return
 emit('conversation',{accountId:props.accountId,projectId:props.projectId,epoch:props.collaborationEpoch||'ordinary',endpoint:paperAIRequestBase(baseURL.value),model:model.value,history:[...turns],displayHistory:[...visible]})
},{flush:'sync'})
function restoreProfile(profile:AIProfile){
 if(busy.value||commitBusy.value||repairActive.value||props.disabled||!capability.value)return
 if(!validPaperAIBase(profile.baseURL,capability.value.custom_base_urls===true,capability.value.base_urls)||!paperAIModelPattern.test(profile.model)||!validPaperAIKey(profile.key)){message.value='保存的配置不符合当前服务限制。';return}
 resetModels();selectedProfileId.value='';profileName.value=profile.name;reasoningEffort.value='';restoringConnection=true
 try{baseURL.value=paperAIRequestBase(profile.baseURL);model.value=profile.model;key.value=profile.key;manualModel.value=true;connectionVerified.value=true;chatTested.value=false}
 finally{restoringConnection=false}
 emit('conversation',null);rememberConnection();clearConsent();message.value='已载入加密配置；尚未向模型服务发送请求。'
}
function restoreCheckpoint(session:AISessionCheckpoint,profile:AIProfile|undefined){
 if(busy.value||commitBusy.value||repairActive.value||props.disabled||!capability.value||session.projectId!==props.projectId)return
 if(!validPaperAIBase(session.baseURL,capability.value.custom_base_urls===true,capability.value.base_urls)||!paperAIModelPattern.test(session.model)){message.value='会话对应的服务已不可用。';return}
 if(profile)restoreProfile(profile)
 else{baseURL.value=paperAIRequestBase(session.baseURL);model.value=session.model;key.value='';manualModel.value=true;selectedProfileId.value='';profileName.value=''}
 instruction.value=session.instruction;task.value=session.task==='project'&&!projectModeAvailable.value?'revise':session.task
 const restored:PaperAIHistoryTurn[]=[]
 if(historyAvailable.value)for(const turn of session.history)restored.push(turn)
 history.value=restored.reduce((all,turn)=>appendAgentHistory(all,turn,Math.min(capability.value!.max_history_turns||0,6),Math.min(capability.value!.max_history_bytes||0,16384)),[] as PaperAIHistoryTurn[])
 displayHistory.value=[...history.value];target.value=null;extras.value=[];suggestion.value=null;approved.value=[];includeHistory.value=false;clearConsent()
 message.value='已恢复会话和任务指令。原文件 '+session.fileId.slice(0,8)+' · v'+session.revision+'；请重新选择当前源码和确认发送范围。'
}
function lockVault(){
 if(busy.value||commitBusy.value||repairActive.value)return
 forgetConnection();key.value='';history.value=[];displayHistory.value=[];latestTurn.value=null;suggestion.value=null;approved.value=[];clearConsent()
}
function resetModels(){modelsSerial++;modelsController?.abort();modelsController=null;modelList.value=[];modelsLoading.value=false;testingConnection.value=false;modelsMessage.value='';testMessage.value=''}
watch(baseURL,(value,previous)=>{
 if(value===previous||applyingResolvedBase||restoringConnection)return
 forgetConnection();resetModels();modelFilter.value=''
 // Path or formatting edits on the same host keep the key and model; a key is
 // only discarded when it would be sent to a different provider host.
 const host=paperAIBaseHost(value)
 if(host&&host===paperAIBaseHost(previous)){if(model.value)manualModel.value=true;return}
 key.value='';model.value=value==='https://api.openai.com/v1'&&!capability.value?.model_discovery?'gpt-4.1-mini':'';manualModel.value=false
},{flush:'sync'})
watch(key,()=>{if(!restoringConnection){forgetConnection();resetModels();modelFilter.value='';if(!resettingConfig&&model.value)manualModel.value=true}},{flush:'sync'})
async function discoverModels(){
 if(!canDiscoverModels.value||disposed)return
 forgetConnection();resetModels();modelFilter.value=''
 let entered=baseURL.value
 const n=++modelsSerial,initial=scope(),endpoint=normalizePaperAIBase(entered),secret=key.value.trim(),abort=new AbortController()
 modelsController=abort;modelsLoading.value=true;modelsMessage.value='正在验证 API 地址并获取模型列表…';clearConsent()
 const alive=()=>!disposed&&n===modelsSerial&&initial===scope()&&entered===baseURL.value&&secret===key.value.trim()
 try{
  const result=await discoverPaperAIModels(props.projectId,{base_url:endpoint,api_key:secret,consent:true},abort.signal)
  if(!alive())return
  if(!Array.isArray(result.models)||result.models.length>512||result.models.some(id=>typeof id!=='string'||!paperAIModelPattern.test(id)||id.includes(secret)))throw Error('Invalid model list')
  const resolved=result.resolved_base_url??endpoint
  if(typeof resolved!=='string'||resolved.includes(secret)||!capability.value||!paperAIModelBaseCandidates(entered,capability.value.custom_base_urls===true,capability.value.base_urls).includes(resolved))throw Error('Invalid resolved API address')
  const resolvedEndpoint=resolved
  const corrected=resolvedEndpoint!==entered
  if(corrected){
   // A validated same-origin correction is not a user-initiated provider
   // change. Retain the key and keep this discovery request alive.
   applyingResolvedBase=true
   try{entered=resolvedEndpoint;baseURL.value=resolvedEndpoint}finally{applyingResolvedBase=false}
  }
  modelList.value=[...new Set(result.models)].sort()
  model.value=recommendedPaperAIModel(modelList.value,model.value)
  manualModel.value=!modelList.value.length
  connectionVerified.value=true;rememberConnection()
  const summary=modelList.value.length?'已获取 '+modelList.value.length+' 个模型'+(result.truncated?'（列表已截断）':'')+'，请选择或手动输入。':'服务未返回可用模型，请手动输入模型 ID。'
  modelsMessage.value=(corrected?'已自动修正 API 地址：'+resolved+'。':'')+summary+(model.value?' 已选择推荐模型，可以更换；网站自动适配模型接口，聊天可用性以实际调用为准。':'')
  // The new connection flow advances automatically when a model is selected.
  // Keep the form open if a model still needs to be chosen.
  if(!props.externalSettings&&model.value&&(!advanced.value||capability.value?.connection_test))void advanceToTask(initial)
 }catch(cause){
  if(!alive())return
  manualModel.value=true
  modelsMessage.value=paperAIErrorDiagnostic(cause,'models')
 }finally{if(alive()){modelsLoading.value=false;modelsController=null}}
}
async function advanceToTask(initial:string){
 settingsOpen.value=false
 if(props.externalSettings&&(!advanced.value||props.modelSettingsHost))emit('configured')
 await nextTick()
 if(!disposed&&scope()===initial&&!settingsOpen.value)jumpAISection('task')
}
async function testConnection(){
 if(!canTestConnection.value||disposed)return
 const n=++modelsSerial,initial=scope(),entered=baseURL.value,endpoint=paperAIRequestBase(entered),secret=key.value.trim(),chosen=model.value,abort=new AbortController()
 modelsController=abort;testingConnection.value=true;chatTested.value=false;rememberConnection();testMessage.value='正在自动检测模型兼容性…'
 const alive=()=>!disposed&&n===modelsSerial&&scope()===initial&&baseURL.value===entered&&key.value.trim()===secret&&model.value===chosen
 try{
  const result=await testPaperAIConnection(props.projectId,{base_url:endpoint,model:chosen,api_key:secret,consent:true},abort.signal)
  if(!alive())return
  if(result?.connected!==true)throw Error('Invalid connection result')
  connectionVerified.value=true;chatTested.value=true;rememberConnection()
  testMessage.value='聊天连接测试成功，可以开始任务。';ensureUsedProfileSaved()
  if(!props.externalSettings)void advanceToTask(initial)
 }catch(cause){
  if(!alive())return
  testMessage.value=paperAIErrorDiagnostic(cause,'chat')
 }finally{if(alive()){testingConnection.value=false;modelsController=null}}
}
watch(projectModeAvailable,available=>{if(!available&&task.value==='project')task.value='revise'})
watch([()=>props.compileJob,()=>props.projectRevision,()=>props.compiler,()=>props.source,()=>props.file.revision,()=>props.disabled,repairAvailable],settleRepair,{flush:'post'})
function clearCurrentChat(){if(!busy.value&&!contextBusy.value&&!repairActive.value){dismissedPrompt.value='';polishRange.value=null;clearPreparedChat();history.value=[];displayHistory.value=[];latestTurn.value=null;suggestion.value=null;approved.value=[];if(!advanced.value)instruction.value='';chatFailure.value=null;chatAtBottom.value=true;message.value='已开始新对话。'}}
function clearHistory(){
 if(busy.value||contextBusy.value||repairActive.value||pendingEdit.value||chatHistoryWriting.value)return
 if(chatHistoryData.value.enabled&&historyRecord.value){
  void mutateChatHistory(data=>({...data,activeId:''}),()=>{clearCurrentChat();chatThreadId.value='';chatHistoryOpen.value=false})
 }else{clearCurrentChat();chatThreadId.value=''}
}
function approve(id:string,checked:boolean){
 if(busy.value||props.disabled||resultStale.value||!suggestion.value?.changes?.some(change=>change.file_id===id))return
 approved.value=checked?[...new Set([...approved.value,id])]:approved.value.filter(value=>value!==id)
}
watch(scope,()=>{reset();void loadCapability()})
watch([connectionReady,()=>props.accountId,()=>props.projectId,()=>props.collaborationEpoch,baseURL,key,capability],()=>void refreshChatHistory(),{flush:'post'})
onBeforeUnmount(()=>{if(thinkTimer!==undefined)clearInterval(thinkTimer);emit('preview-edit',null);disposed=true;reset()})
onMounted(()=>void loadCapability())
async function loadCapability(){
 if(disposed||busy.value||loading.value)return
 const n=++serial,initial=scope(),abort=new AbortController()
 controller=abort;loading.value=true;message.value=''
 try{
  const value=await getPaperAICapability(props.projectId,abort.signal)
  if(!alive(n,initial))return
  if(!Array.isArray(value.base_urls)||!value.base_urls.length||value.max_source_bytes<=0||value.max_context_bytes<=0||value.max_extra_files<0)throw new Error('invalid capability')
  capability.value=value
  if(value.enabled&&deviceAvailable()){
   try{const saved=await loadDeviceProfiles(props.accountId);if(!alive(n,initial))return;deviceProfiles.value=saved}
   catch{if(!alive(n,initial))return;profileMessage.value='无法读取本机保存的配置，可临时连接。'}
  }
  const savedProfile=deviceProfiles.value.profiles.find(p=>p.id===deviceProfiles.value.activeId)
  if(value.enabled&&(restoreConnection(props.savedConnection,value)||!!savedProfile&&activateDeviceProfile(savedProfile,value))){
   settingsOpen.value=!model.value
   const saved=props.savedConversation
   if(saved&&saved.accountId===props.accountId&&saved.projectId===props.projectId&&saved.epoch===(props.collaborationEpoch||'ordinary')&&saved.endpoint===paperAIRequestBase(baseURL.value)&&saved.model===model.value){
    history.value=historyAvailable.value?saved.history.reduce((all,turn)=>appendAgentHistory(all,turn,Math.min(value.max_history_turns||0,6),Math.min(value.max_history_bytes||0,16384)),[] as PaperAIHistoryTurn[]):[]
    displayHistory.value=(saved.displayHistory||saved.history).reduce((all,turn)=>appendAgentHistory(all,turn,40,512*1024),[] as PaperAIHistoryTurn[])
   }
  }else{
   settingsOpen.value=true
   restoringConnection=true
   try{baseURL.value=value.base_urls[0]||'';model.value=value.model_discovery?'':'gpt-4.1-mini';key.value='';manualModel.value=!value.model_discovery}finally{restoringConnection=false}
  }
  if(value.enabled){refreshPromptSelection();capture(!!props.captureSelection(),undefined,advanced.value?task.value:'explain')}
 }catch{if(alive(n,initial)){capability.value=null;message.value='暂时无法获取 AI 服务能力，请稍后重试。'}}
 finally{if(alive(n,initial)){loading.value=false;controller=null}}
}
function capture(selectionOnly:boolean,explicit?:PaperAISourceRange,mode:PaperAITask=task.value){
 if(busy.value||props.disabled)return
 const range=selectionOnly?(explicit||props.captureSelection()):{from:0,to:props.source.length,baseline:props.source}
 if(!range||range.baseline!==props.source||!validAIRange(range)){target.value=null;clearConsent();message.value=selectionOnly?'请先在源码编辑器中选中需要处理的文字。':'当前文件没有可处理的源码。';return}
 if(capability.value&&paperAIBytes(range.baseline.slice(range.from,range.to))>paperAIInputLimits(capability.value,mode).source){target.value=null;clearConsent();message.value=mode==='revise'?'整段改写超出模型输出预算，请缩小选区，或使用跨文件修改。':'源码范围超过本次分析容量，请缩小选区。';return}
 target.value={...range,fileId:props.file.id,revision:props.file.revision,...(props.collaborationEpoch?{collaborationEpoch:props.collaborationEpoch}:{})}
 suggestion.value=null;message.value='';clearConsent()
}
async function recommendContext(){
 if(disposed||busy.value||contextBusy.value||props.disabled||!target.value||stale.value||!instruction.value.trim()||!capability.value||!props.projectRevision)return
 const n=++contextSerial,initial=scope(),base=props.projectRevision,manifest=projectFileFence(props.files),query=instruction.value,captured=target.value,diagnosticText=props.diagnostics||'',limits=capability.value
 const valid=()=>!disposed&&n===contextSerial&&initial===scope()&&props.projectRevision===base&&projectFileFence(props.files)===manifest&&instruction.value===query&&target.value===captured&&!stale.value&&(props.diagnostics||'')===diagnosticText
 contextBusy.value=true;clearConsent();recommended.value=[];recommendMessage.value='正在检索项目的已保存文本…'
 try{
  const rows=await readProjectTextSnapshot([...props.files],base,()=>listPaperFilesWithContent(props.projectId),valid)
  if(!valid())return
  const current={...props.file,content:captured.baseline}
  const ranked=rankProjectContext(rows,current,query,diagnosticText)
  const budget=paperAIInputLimits(limits,task.value)
  const selected=chooseProjectContext(ranked,limits.max_extra_files,Math.max(0,budget.context-sourceBytes.value),budget.extra)
  // Never claim complete repair context if a known diagnostic file was
  // omitted by the capacity or attachment limit.
  if(repairActive.value&&repair.value?.phase==='review'){
   const paths=new Set(repair.value.files.map(path=>path.replace(/^\.\//,'')))
   const missing=rows.filter(f=>paths.has(f.path)&&f.id!==current.id&&!selected.some(c=>c.file.id===f.id))
   if(missing.length){
    recommendMessage.value='部分编译诊断文件超过本次发送容量，请先打开出错文件，或缩小修复范围。'
    return false
   }
  }
  if(!valid())return
  extras.value=selected.map(c=>c.file);recommended.value=selected
  recommendMessage.value='已检索 '+rows.length+' 个文本文件；'+ranked.length+' 个相关候选，已选择 '+selected.length+' 个符合发送容量的文件。请预览并确认。'
  return true
 }catch(cause){if(n===contextSerial&&initial===scope()&&!disposed){
  recommendMessage.value=cause instanceof ProjectSnapshotError
   ?cause.reason==='changed'?'项目源码或文件列表已更新，本次未发送给模型。请保存并刷新项目后重试。':cause.reason==='limit'?'项目文本超过本地检索容量，请选中需要处理的源码，或在高级工具中选择少量相关文件。':'无法确认项目文件的完整版本，请刷新项目后重试。'
   :'暂时无法读取项目文件，本次未调用模型。请重试；若仍失败，请检查网络和项目权限。'
 }}
 finally{if(n===contextSerial)contextBusy.value=false}
}
watch([instruction,()=>props.projectRevision,()=>props.file.revision,()=>props.source],()=>{recommended.value=[];recommendMessage.value=''})
async function toggleContext(file:PaperFile,checked:boolean){
 if(busy.value||contextBusy.value||disposed||!capability.value)return
 if(!checked){extras.value=extras.value.filter(item=>item.id!==file.id);recommended.value=recommended.value.filter(item=>item.file.id!==file.id);return}
 if(extras.value.length>=capability.value.max_extra_files)return
 const n=++contextSerial,initial=scope();contextBusy.value=true;message.value=''
 try{
  const loaded=await getPaperFile(props.projectId,file.id)
  if(disposed||n!==contextSerial||initial!==scope())return
  if(loaded.id!==file.id||loaded.kind!=='text'||loaded.path!==file.path||loaded.revision!==file.revision||(file.sha256&&loaded.sha256!==file.sha256)||contextIsStale([loaded]))throw new Error('changed')
  const budget=paperAIInputLimits(capability.value,task.value)
  if(paperAIBytes(loaded.content)>budget.extra||contextBytes.value+paperAIBytes(loaded.content)>budget.context){message.value='附加文件过大，未加入发送范围。';return}
  extras.value=[...extras.value,loaded]
 }catch{if(!disposed&&initial===scope()&&n===contextSerial)message.value='无法读取选定文件，请刷新项目后重试。'}
 finally{if(n===contextSerial)contextBusy.value=false}
}
function preset(value:string,mode:PaperAITask){if(busy.value)return;instruction.value=value;task.value=mode}
function diagnosticPreset(){preset('分析以下编译错误，注意行号可能对应之前的编译版本。不要编造内容：\\n'+(props.diagnostics||'').slice(0,1800),'explain')}
function cancel(){if(commitBusy.value)return;const prompt=activeChatPrompt.value;stop();activityRefresh.value++;message.value='已取消等待；如果模型服务已收到请求，仍可能产生费用。';if(prompt&&!advanced.value)chatFailure.value={prompt,message:message.value}}
function discard(){suggestion.value=null;approved.value=[];message.value='已丢弃建议，原稿未修改。'}
async function generate(){
 if(!canGenerate.value||!target.value||disposed)return
 const captured={...target.value},mode=task.value,initial=scope(),n=++serial,abort=new AbortController()
 controller=abort;busy.value=true;message.value='';suggestion.value=null;approved.value=[];clearStreamPreview();if(!advanced.value)activeChatPrompt.value=instruction.value
 const context=extras.value.map(item=>({...item})),base=props.projectRevision,repairJobId=repairActive.value?repair.value?.jobId:undefined
 const currentFile={...props.file,content:captured.baseline}
 const request={base_url:paperAIRequestBase(baseURL.value),model:model.value,api_key:key.value.trim(),file_id:captured.fileId,base_revision:captured.revision,source:selectedSource.value,task:mode,instruction:instruction.value,context:context.map(item=>({file_id:item.id,revision:item.revision})),consent:true as const,...(capability.value?.reasoning_effort&&supportsEffort.value&&reasoningEffort.value?{reasoning_effort:reasoningEffort.value}:{}),...(historyAvailable.value&&includeHistory.value&&history.value.length?{history:[...history.value]}:{}),...(mode==='project'?{project_revision:base}:{})}
 clearConsent()
 try{
  const stream=capability.value?.streaming_chat&&mode==='explain'&&!advanced.value
  const response=stream?await requestPaperAIStream(props.projectId,request,delta=>{
   if(alive(n,initial)&&!staleTarget(captured)&&!contextIsStale(context))appendStreamPreview(delta)
  },abort.signal):await requestPaperAISuggestion(props.projectId,request,abort.signal)
  if(!alive(n,initial))return
  if(staleTarget(captured)||contextIsStale(context)||(mode==='project'&&base!==props.projectRevision)||request.base_url!==paperAIRequestBase(baseURL.value)||request.model!==model.value||request.api_key!==key.value.trim()||(request.reasoning_effort||'')!==(capability.value?.reasoning_effort&&supportsEffort.value?reasoningEffort.value:'')){message.value='源码、附加文件或模型配置已变化，已丢弃旧响应；请重新确认。';if(!advanced.value)chatFailure.value={prompt:request.instruction,message:message.value};return}
  if(typeof response.text!=='string'||!response.text.trim()||paperAIBytes(response.text)>48*1024||response.text.includes(request.api_key))throw new Error('invalid result')
  let changes:ReviewedPaperAIChange[]|undefined
  if(mode==='project'){
   if(response.project_revision!==base)throw new Error('Invalid plan revision')
   if(capability.value?.activity&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(response.proposal_id||''))throw new Error('Missing server proposal identifier')
   if(response.edits?.some(edit=>[edit.path,edit.before,edit.after].some(text=>typeof text!=='string'||text.includes(request.api_key))))throw Error('Credential in proposal')
   changes=reviewProjectEdits([currentFile,...context],response.edits??[])
   if(!changes)throw new Error('Invalid project plan')
  }
  if(repairJobId&&(!repair.value||repair.value.phase!=='review'||repair.value.jobId!==repairJobId||!repairJobCurrent(repair.value)))return
  if(!advanced.value||capability.value?.model_discovery){connectionVerified.value=true;chatTested.value=true;rememberConnection();ensureUsedProfileSaved();if(!advanced.value)settingsOpen.value=false}
  suggestion.value={target:captured,task:mode,response,changes,context,repairJobId}
  const reply=mode==='project'?JSON.stringify({summary:response.text,edits:response.edits||[]}):response.text
  latestTurn.value={task:mode,instruction:request.instruction,reply}
  activeChatPrompt.value='';displayHistory.value=appendAgentHistory(displayHistory.value,latestTurn.value,40,512*1024)
  if(historyAvailable.value&&capability.value){
   history.value=appendAgentHistory(history.value,{task:mode,instruction:request.instruction,reply},Math.min(capability.value.max_history_turns||0,6),Math.min(capability.value.max_history_bytes||0,16384))
  }
  chatFailure.value=null;saveCurrentThread()
  message.value=mode==='project'?'Agent 计划已生成，尚未修改任何文件。':mode==='revise'?'修改建议已生成，尚未修改源码。':'分析已完成。'
 }catch(cause){
  if(!alive(n,initial))return
  const code=cause instanceof ApiErrorResponseError?cause.code:''
  message.value=code==='papers.ai_context_changed'?'服务器文件版本已变化，请刷新项目并重新确认上下文。':code==='papers.ai_provider_auth'?'模型服务拒绝了 API Key，请核对密钥及权限。':code==='papers.ai_provider_rate'?'模型服务限流或额度不足。':code==='papers.ai_endpoint_denied'?'该 API 地址不符合公开 HTTPS 安全限制。':code==='papers.ai_busy'?'AI 请求容量已满，请稍后重试。':code==='papers.ai_invalid_project_response'?'模型给出的文件或片段无法安全匹配，请缩小任务或重新生成。':code==='papers.ai_incomplete_response'?'模型输出不完整，请缩小源码范围或任务。':paperAIErrorDiagnostic(cause,'chat')
  if(!advanced.value)chatFailure.value={prompt:request.instruction,message:message.value}
 }finally{if(alive(n,initial)){activeChatPrompt.value='';clearStreamPreview();busy.value=false;controller=null;activityRefresh.value++}}
}
async function acceptProject(){
 const item=suggestion.value
 if(!item||item.task!=='project'||!item.changes||resultStale.value||props.disabled||busy.value||!props.applyProject||!item.response.project_revision)return
 const chosen=item.changes.filter(change=>approved.value.includes(change.file_id))
 if(!chosen.length)return
 const n=++serial,initial=scope(),repairBefore=item.repairJobId?repair.value:null
 if(repairBefore)repair.value={...repairBefore,phase:'applying',message:'正在提交已审阅的修复…'}
 commitBusy.value=true;busy.value=true;message.value=''
 try{
  const replacements=chosen.map(({file_id,base_revision,content})=>({file_id,base_revision,content}))
  const fence=repairBefore?{jobId:repairBefore.jobId,compiler:repairBefore.compiler}:undefined
  const proposalId=capability.value?.activity?item.response.proposal_id:undefined
  if(capability.value?.activity&&!proposalId)throw Error('Missing server proposal identifier')
  const saved=proposalId?await props.applyProject(item.response.project_revision,replacements,fence,proposalId):fence?await props.applyProject(item.response.project_revision,replacements,fence):await props.applyProject(item.response.project_revision,replacements)
  activityRefresh.value++
  if(!alive(n,initial))return
  if(!saved){message.value='未确认提交成功。若项目版本变化或网络中断，请刷新服务器版本后再重新生成，避免重复提交。';if(repairBefore){commitBusy.value=false;busy.value=false;endRepair('修复未确认提交成功，已停止自动编译。')}return}
  suggestion.value=null;approved.value=[];target.value=null;extras.value=[]
  message.value='已原子提交所选文件修改，原版本保留在文件历史中。'
  if(repairBefore){
   await nextTick()
   if(!alive(n,initial))return
   commitBusy.value=false;busy.value=false
   await runRepairCompile(repairBefore.revision+1,repairBefore.rounds+1,repairBefore.compiler)
  }
 }catch{if(alive(n,initial)){message.value='提交未确认，请核对服务器版本后重试。';if(repairBefore){commitBusy.value=false;busy.value=false;endRepair('修复提交未确认，已停止。')}}}
 finally{if(alive(n,initial)){commitBusy.value=false;busy.value=false}}
}
function accept(){
 const item=suggestion.value
 if(!item||item.task!=='revise'||resultStale.value||props.disabled||busy.value)return
 if(!props.applyEdit({...item.target,replacement:item.response.text})){message.value='当前源码或权限已变化，未应用建议。';return}
 suggestion.value=null;approved.value=[];target.value=null;message.value=props.collaborationEpoch?'已接受修改，正在通过实时协作通道同步；请留意服务器确认状态。':'已接受修改，可使用编辑器撤销；保存沿用现有版本校验。'
}
function reviewCurrentEdit(){
 const item=suggestion.value
 if(!item||item.task!=='revise'||resultStale.value||busy.value)return
 emit('preview-edit',{path:props.file.path,fileId:item.target.fileId,revision:item.target.revision,before:item.target.baseline.slice(item.target.from,item.target.to),after:item.response.text,edit:{...item.target,replacement:item.response.text}})
}
function reviewProjectEdit(index:number){
 if(advanced.value||resultStale.value||busy.value)return
 const item=suggestion.value,change=item?.changes?.[index]
 if(!change)return
 emit('preview-edit',{path:change.path,fileId:change.file_id,revision:change.base_revision,before:change.before,after:change.after})
}
function preparePolish(range:PaperAISourceRange){
 if(disposed||busy.value||contextBusy.value||repairActive.value||pendingEdit.value||!validAIRange(range)||range.baseline!==props.source)return
 advanced.value=false;clearPreparedChat();dismissedPrompt.value=''
 polishRange.value={...range,fileId:props.file.id,revision:props.file.revision,...(props.collaborationEpoch?{collaborationEpoch:props.collaborationEpoch}:{})}
 instruction.value='润色选中的论文文本，保持研究事实、数值、引用和 LaTeX 结构。'
 task.value='revise';capture(true,range)
 if(!connectionReady.value)jumpAISection('settings')
 else jumpAISection('task')
}
defineExpose({preparePolish,openModelSettings:()=>jumpAISection('settings')})
</script>


<style scoped>
.paper-ai{--a-control-height-sm:28px;display:grid;gap:6px;min-width:0;font-size:12px;line-height:1.5;container-type:inline-size}
.paper-ai__workbench,.paper-ai__settings,.paper-ai__composer,.paper-ai__scope,.paper-ai__submit,.paper-ai__result,.paper-ai__notice{border:1px solid var(--a-color-border-soft,#ddd);border-radius:6px;background:var(--a-color-bg,#fff);padding:8px;min-width:0;display:grid;gap:6px}
.paper-ai__workbench{gap:3px;padding:6px 8px}
.paper-ai__identity{display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0}
.paper-ai__identity strong{font-size:12px;font-weight:650}
.paper-ai__task-summary{font-size:11px}
.paper-ai__task-status{font-weight:600;color:var(--a-color-text,#20242c)!important}
.paper-ai__workflow{font-size:11px;color:var(--a-color-text-secondary,#64748b)}
.paper-ai__workflow[open]>.paper-ai__steps{margin:4px 0}
.paper-ai__steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.paper-ai__steps span{padding:5px 4px;border-bottom:2px solid var(--a-color-border-soft,#ddd);color:var(--a-color-text-secondary,#64748b);font-size:11px;white-space:normal}
.paper-ai__steps .current{border-color:var(--a-color-primary,#26784b);color:var(--a-color-primary,#26784b);font-weight:650}
.paper-ai__steps .done{color:inherit}
.paper-ai p{margin:0;color:var(--a-color-text-secondary,#64748b);overflow-wrap:anywhere}
.paper-ai__workbench>small{font-size:11px}
.paper-ai__section-title{font-size:13px;font-weight:650}
.paper-ai label,.paper-ai__settings-body,.paper-ai__context{display:grid;gap:5px;min-width:0}
.paper-ai__settings>summary{display:flex;justify-content:space-between;align-items:center;gap:8px}
.paper-ai__settings>summary small{font-weight:400;max-width:62%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.paper-ai__connect-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.paper-ai__connect-actions>button:first-child{flex:1}
.paper-ai__connection-message,.paper-ai__generation-blocker{font-size:11px;line-height:1.5}
.paper-ai__connection-hint{font-size:11px}
.paper-ai__settings-body>.paper-ai-vault{padding:5px 6px}
.paper-ai__context{border:1px solid var(--a-color-border-soft,#ddd);border-radius:5px;padding:6px;background:var(--a-color-bg,#fff)}
.paper-ai__context>summary{margin-bottom:3px}
.paper-ai summary{cursor:pointer;font-weight:600;overflow-wrap:anywhere}
.paper-ai__row{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
.paper-ai__row>button{font-size:11px;padding-inline:6px}
.paper-ai label.paper-ai__check{display:flex;align-items:flex-start;gap:6px;overflow-wrap:anywhere}
.paper-ai__check input{flex-shrink:0;margin-top:3px}
.paper-ai__submit{border-color:var(--a-color-border-soft,#ddd)}
.paper-ai__submit .paper-ai__row>button:first-child{flex:1}
.paper-ai__consent{padding:6px;background:var(--a-color-bg-soft,#f1f3f5);border-radius:5px}
.paper-ai pre{font:12px/1.6 monospace;margin:4px 0 0;max-height:180px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:6px;background:var(--a-color-bg-soft,#f1f3f5);border:1px solid var(--a-color-border-soft,#ddd);border-radius:5px}
.paper-ai__result{border-top:3px solid var(--a-color-primary,#26784b)}
.paper-ai__result>strong{font-size:15px}
.paper-ai__turn{display:grid;gap:4px;padding-block:7px;border-top:1px solid var(--a-color-border-soft,#ddd)}
.paper-ai small{color:var(--a-color-text-secondary,#64748b)}
.paper-ai :deep(.paper-ai-activity){background:var(--a-color-bg,#fff)}
.paper-ai :deep(.p-input),.paper-ai :deep(.p-textarea){font-size:12px}
@media(pointer:fine) and (min-width:768px){.paper-ai :deep(.p-input){min-height:32px;padding:4px 7px}.paper-ai :deep(.p-field){gap:4px}.paper-ai :deep(.p-textarea){padding:6px 7px}}
@media(pointer:coarse){.paper-ai{--a-control-height-sm:32px}}
@container(max-width:350px){.paper-ai__steps{grid-template-columns:repeat(2,minmax(0,1fr))}.paper-ai__workbench,.paper-ai__settings,.paper-ai__composer,.paper-ai__scope,.paper-ai__submit,.paper-ai__result{padding:7px}}
@container(min-width:680px){.paper-ai__settings-body{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}.paper-ai__settings-body>p,.paper-ai__settings-body>small,.paper-ai__settings-body>.paper-ai-vault{grid-column:1/-1}.paper-ai__composer{grid-template-columns:repeat(2,minmax(0,1fr))}.paper-ai__composer>.paper-ai__section-title,.paper-ai__composer>.p-field:last-child,.paper-ai__composer>p,.paper-ai__composer>.paper-ai__row{grid-column:1/-1}.paper-ai__steps span{font-size:12px}}

.paper-ai__navigation{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:3px;flex-wrap:wrap;background:var(--a-color-bg,#fff);padding:2px;border:1px solid var(--a-color-border-soft,#ddd);border-radius:7px}
.paper-ai__navigation button{display:flex;align-items:center;gap:3px;flex:1;min-width:0;font-size:11px;padding-inline:4px;white-space:nowrap}
.paper-ai__settings,.paper-ai__composer,.paper-ai__result,.paper-ai__activity-anchor{scroll-margin-top:38px}
.paper-ai__review-nav,.paper-ai__review-file-heading{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.paper-ai__review-nav strong{flex:1;font-size:12px}
.paper-ai__review-nav button{font-size:11px}
.paper-ai__review-file{display:grid;gap:8px;min-width:0;border:1px solid var(--a-color-border-soft,#ddd);border-radius:6px;padding:9px}
.paper-ai__review-file.current{border-color:var(--a-color-primary,#26784b)}
.paper-ai__review-file-heading label{flex:1;min-width:100px;overflow-wrap:anywhere}
.paper-ai__review-file-heading button{font-size:11px}
.paper-ai__review-actions{display:grid;gap:6px;position:sticky;bottom:0;z-index:2;background:var(--a-color-bg,#fff);border-top:1px solid var(--a-color-border-soft,#ddd);padding-block:8px}
@container(max-width:350px){.paper-ai__navigation button{font-size:11px;padding-inline:4px}.paper-ai__navigation button svg{display:none}}
.paper-ai__chat-toolbar{display:flex;align-items:center;gap:5px;min-width:0}
.paper-ai__chat-file{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:var(--a-color-text-secondary,#64748b)}
.paper-ai__chat-log{display:grid;gap:9px;padding:5px 3px;min-width:0}
.paper-ai__welcome{font-size:12px;line-height:1.6}
.paper-ai__chat-turn{display:grid;gap:6px;min-width:0}
.paper-ai__chat-user{justify-self:end;max-width:92%;background:var(--a-color-bg-soft,#f1f3f5);border-radius:9px 9px 2px 9px;padding:7px 10px;white-space:pre-wrap;overflow-wrap:anywhere}
.paper-ai__chat-reply{display:grid;gap:3px;white-space:pre-wrap;overflow-wrap:anywhere;padding:2px 4px}
.paper-ai__chat-reply>small{font-weight:600}
.paper-ai__chat-send{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.paper-ai__chat-send>small{flex:1;min-width:100px;font-size:10px;overflow-wrap:anywhere}
.paper-ai__chat-send button{flex-shrink:0}
.paper-ai__send-preview{display:grid;gap:5px;min-width:0;border:1px solid var(--a-color-border-soft,#ddd);border-radius:6px;padding:7px;overflow-wrap:anywhere}
.paper-ai__advanced-task{display:grid;gap:6px;min-width:0}
.paper-ai__composer{grid-template-columns:minmax(0,1fr)!important}
.paper-ai__composer>.p-field{min-width:0}
.paper-ai__result{border-top-width:1px}
.paper-ai__model-status{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0}
.paper-ai__model-status small{flex:1;min-width:80px;overflow-wrap:anywhere}

.paper-ai--chat{height:100%;min-height:0;display:flex;flex-direction:column;gap:8px;overflow:hidden;font-size:13px}
.paper-ai--chat>.paper-ai__chat-toolbar,.paper-ai--chat>.paper-ai__model-status,.paper-ai--chat>.paper-ai__composer,.paper-ai--chat>.paper-ai__repair{flex-shrink:0}
.paper-ai__chat-viewport--advanced{display:contents}
.paper-ai--chat>.paper-ai__chat-viewport:not(.paper-ai__chat-viewport--advanced){flex:1 1 0;min-height:0;min-width:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-gutter:stable;display:flex;flex-direction:column;gap:8px;padding:2px 4px 10px}
.paper-ai--chat .paper-ai__chat-log{padding:4px 0;gap:16px;align-content:start}
.paper-ai--chat .paper-ai__welcome{display:grid;justify-items:start;gap:8px;padding:20px 6px;font-size:13px}
.paper-ai__welcome>strong{font-size:15px;color:var(--a-color-text,#20242c)}
.paper-ai__chat-user{max-width:92%;padding:9px 11px;font-size:13px;background:var(--a-color-bg-soft,#f1f3f5);border:1px solid var(--a-color-border-soft,#ddd)}
.paper-ai__chat-reply{gap:7px;padding:4px 2px;font-size:13px;white-space:normal}
.paper-ai__chat-reply>small{display:flex;align-items:center;gap:5px;font-size:11px}
.paper-ai__chat-source{white-space:pre-wrap;overflow-wrap:anywhere}
.paper-ai__thinking{color:var(--a-color-text-secondary,#64748b);font-size:12px}
.paper-ai--chat .paper-ai__composer{padding:8px;gap:7px;border-radius:10px;background:var(--a-color-bg,#fff);margin-top:auto}
.paper-ai--chat .paper-ai__composer :deep(.p-textarea){border:0;box-shadow:none;resize:vertical;max-height:132px;min-height:60px;font-size:13px;line-height:1.5}
.paper-ai__chat-send{gap:6px;align-items:center}
.paper-ai__chat-send>small{font-size:10px;min-width:0;line-height:1.4}
.paper-ai__accept-prompt{font-size:10px!important;gap:5px;padding-inline:4px!important;min-width:0;color:var(--a-color-text-secondary,#64748b)}
.paper-ai__accept-prompt kbd{font:inherit;font-size:10px;border:1px solid var(--a-color-border-soft,#ddd);border-radius:4px;padding:1px 4px;background:var(--a-color-bg-soft,#f1f3f5)}
.paper-ai__send-button{width:30px;min-width:30px;height:30px;padding:0!important;border-radius:50%!important;display:inline-flex;align-items:center;justify-content:center;margin-left:auto}
.paper-ai__sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.paper-ai--chat .paper-ai__composer :deep(.p-textarea::placeholder){color:var(--a-color-text-secondary,#64748b);opacity:.72}
.paper-ai--chat .paper-ai__result{flex-shrink:0;border-radius:8px}
@media(max-height:580px){.paper-ai--chat{min-height:210px}.paper-ai--chat .paper-ai__welcome{padding:8px 4px}}

.paper-ai__provider-manager{display:grid;gap:8px;grid-column:1/-1;padding:0 0 10px;border-bottom:1px solid var(--a-color-border-soft,#ddd);min-width:0}
.paper-ai__provider-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
.paper-ai__provider-heading strong{font-size:13px}
.paper-ai__composer-controls{display:flex;align-items:center;gap:5px;flex:1 0 100%;min-width:0}
.paper-ai__composer-controls :deep(.p-select-trigger){height:28px;min-height:28px;border:0;border-radius:5px;padding:3px 5px;color:var(--a-color-text,#222);background:var(--a-color-bg-soft,#f1f3f5);font:inherit;font-size:11px;max-width:100%;min-width:0}
.paper-ai__composer-controls :deep(.p-select-trigger>span:first-child){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.paper-ai__composer-controls :deep(.p-select-panel){top:auto;bottom:calc(100% + 4px);max-height: min(240px, 33vh);overflow-y:auto;min-width:100px;z-index:60}
.paper-ai__composer-controls :deep(.p-select-option){font-size:12px;padding-block:6px}
.paper-ai__composer-controls .p-field{min-width:0;margin:0}
.paper-ai__composer-controls .paper-ai__effort-select{min-width:72px}
.paper-ai--chat .paper-ai__composer{position:relative;z-index:5}
.paper-ai__model-select{flex:1 1 100px;max-width:70%!important;text-overflow:ellipsis}
.paper-ai__effort-select{flex:0 1 auto}
.paper-ai__message-actions{display:flex;align-items:center;gap:4px;opacity:.55;min-height:24px}
.paper-ai__chat-turn:hover .paper-ai__message-actions,.paper-ai__message-actions:focus-within{opacity:1}
.paper-ai__message-actions button{min-height:24px;padding:2px 5px}
.paper-ai__chat-error{padding:8px;border:1px solid var(--a-color-border-soft,#ddd);border-radius:7px}
.paper-ai__chat-error p{margin:0;color:var(--a-color-text-secondary,#64748b);overflow-wrap:anywhere}
.paper-ai__latest-button{align-self:center;flex-shrink:0}
.paper-ai--chat .paper-ai__composer{padding:8px 9px;gap:5px;border-radius:14px}
.paper-ai--chat .paper-ai__composer :deep(.p-textarea){min-height:44px;max-height:144px;resize:none;padding:5px 3px}
.paper-ai--chat .paper-ai__chat-log{gap:18px}
.paper-ai--chat .paper-ai__chat-send>small{flex:1 1 70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.paper-ai__chat-reply>small{overflow-wrap:anywhere}
@container(max-width:350px){.paper-ai__composer-controls{gap:3px}.paper-ai__model-select{max-width:60%!important}}
.paper-ai__stream-status{font-size:11px;color:var(--a-color-text-secondary,#64748b)}
.paper-ai__stream-cursor{animation:paper-ai-cursor 1s steps(2,start) infinite}
@keyframes paper-ai-cursor{to{visibility:hidden}}
@media(prefers-reduced-motion:reduce){.paper-ai__stream-cursor{animation:none}}

.paper-ai__history-panel{flex-shrink:0;min-width:0;max-height:40%;overflow:auto;border:1px solid var(--a-color-border-soft,#ddd);border-radius:8px;padding:8px;display:grid;gap:6px;background:var(--a-color-bg,#fff)}
.paper-ai__history-panel>small,.paper-ai__history-panel>p{font-size:11px;line-height:1.5;margin:0;color:var(--a-color-text-secondary,#64748b)}
.paper-ai__history-item{display:flex;align-items:center;gap:3px;flex-wrap:wrap;min-width:0;border-radius:6px;padding:2px}
.paper-ai__history-item--active{background:var(--a-color-bg-soft,#f1f3f5)}
.paper-ai__history-title{flex:1 1 80px;min-width:0;justify-content:flex-start;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.paper-ai__history-title :deep(span){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.paper-ai__history-confirm{flex:1 0 100%;min-width:0}
.paper-ai__history-empty{font-size:12px;color:var(--a-color-text-secondary,#64748b);padding:4px}
.paper-ai__history-meta{font-size:10px;color:var(--a-color-text-secondary,#64748b);white-space:nowrap}
</style>
