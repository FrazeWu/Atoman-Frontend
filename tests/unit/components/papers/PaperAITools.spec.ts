import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import PaperAITools from '@/components/papers/PaperAITools.vue'
import {getPaperAICapability,requestPaperAISuggestion,requestPaperAIStream,discoverPaperAIModels,testPaperAIConnection} from '@/api/papersAI'
import {getPaperFile,listPaperFilesWithContent,type PaperFile,type PaperCompileJob} from '@/api/papers'

vi.mock('@/api/papersAI',()=>({getPaperAICapability:vi.fn(),requestPaperAISuggestion:vi.fn(),requestPaperAIStream:vi.fn(),discoverPaperAIModels:vi.fn(),testPaperAIConnection:vi.fn()}))
vi.mock('@/api/papers',()=>({getPaperFile:vi.fn(),listPaperFilesWithContent:vi.fn()}))
const file:PaperFile={id:'main',path:'main.tex',kind:'text',content:'Before Original After',revision:1,sha256:'',created_at:'',updated_at:''}
const extra:PaperFile={...file,id:'refs',path:'refs.bib',content:'Approved references'}
const cap={enabled:true,base_urls:['https://api.openai.com/v1'],max_source_bytes:48*1024,max_context_bytes:96*1024,max_extra_files:4}
const key='synthetic-test-key'
describe('Papers AI review workflow',()=>{
 beforeEach(()=>{
  vi.resetAllMocks()
  vi.mocked(getPaperAICapability).mockResolvedValue(cap)
  vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Revised',model:'test-model',input_tokens:10,output_tokens:5})
  vi.mocked(getPaperFile).mockResolvedValue(extra)
 })
 afterEach(()=>vi.clearAllMocks())
 const create=()=>mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file,source:file.content,files:[file,extra],disabled:false,captureSelection:()=>({from:7,to:15,baseline:file.content}),applyEdit:vi.fn(()=>true)}})
 const button=(w:ReturnType<typeof create>,name:string)=>w.findAll('button').find(b=>b.text()===name)!
 async function configure(w:ReturnType<typeof create>){
  await flushPromises()
  await button(w,'高级工具').trigger('click')
  await w.get('[aria-label="AI API Key"]').setValue(key)
  await w.get('[aria-label="AI 模型"]').setValue('test-model')
  await button(w,'学术润色').trigger('click')
 }
 it('requires explicit consent, includes only approved context, and accepts only on review',async()=>{
  const w=create()
  try{
   await configure(w)
   expect(w.text()).toContain('Original')
   expect(button(w,'生成建议').attributes('disabled')).toBeDefined()
   await w.get('.paper-ai__context input[type=checkbox]').setValue(true)
   await flushPromises()
   expect(w.text()).toContain('Approved references')
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await flushPromises()
   expect(requestPaperAISuggestion).toHaveBeenCalledTimes(1)
   expect(vi.mocked(requestPaperAISuggestion).mock.calls[0]?.[1]).toMatchObject({file_id:'main',base_revision:1,source:'Original',context:[{file_id:'refs',revision:1}],api_key:key,consent:true})
   expect(w.props('applyEdit')).not.toHaveBeenCalled()
   expect(w.text()).toContain('建议替换为')
   expect(w.text()).toContain('Revised')
   await button(w,'接受修改').trigger('click')
   expect(w.props('applyEdit')).toHaveBeenCalledWith({fileId:'main',revision:1,baseline:file.content,from:7,to:15,replacement:'Revised'})
   expect(w.text()).toContain('已接受修改')
  }finally{w.unmount()}
 })
 it('does not apply a suggestion after the source has changed',async()=>{
  const w=create()
  try{
   await configure(w)
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await flushPromises()
   await w.setProps({source:file.content+' changed'})
   expect(button(w,'接受修改').attributes('disabled')).toBeDefined()
   expect(w.text()).toContain('不能应用旧建议')
   expect(w.props('applyEdit')).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('invalidates an accepted single-file suggestion when an approved context file changes',async()=>{
  const w=create()
  try{
   await configure(w)
   await w.get('.paper-ai__context input[type=checkbox]').setValue(true)
   await flushPromises()
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await flushPromises()
   expect(button(w,'接受修改').attributes('disabled')).toBeUndefined()
   await w.setProps({files:[file,{...extra,revision:2}]})
   expect(button(w,'接受修改').attributes('disabled')).toBeDefined()
   expect(w.props('applyEdit')).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('discards late model results when context changes before the provider replies',async()=>{
  const w=create()
  try{
   await configure(w)
   await w.get('.paper-ai__context input[type=checkbox]').setValue(true)
   await flushPromises()
   let resolve!:(value:{text:string;model:string})=>void
   vi.mocked(requestPaperAISuggestion).mockImplementation(()=>new Promise(r=>{resolve=r}))
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await w.setProps({files:[file,{...extra,revision:2}]})
   resolve({text:'Stale proposed replacement',model:'test-model'})
   await flushPromises()
   expect(w.text()).not.toContain('Stale proposed replacement')
   expect(w.text()).toContain('已丢弃旧响应')
  }finally{w.unmount()}
 })
 it('never displays a credential echoed by the provider',async()=>{
  const w=create()
  try{
   await configure(w)
   vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Echo '+key,model:'test-model'})
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await flushPromises()
   expect(w.text()).not.toContain('Echo '+key)
   expect(button(w,'接受修改')).toBeUndefined()
  }finally{w.unmount()}
 })
 it('invalidates consent when the request instruction changes',async()=>{
  const w=create()
  try{
   await configure(w)
   await w.get('.paper-ai__consent input').setValue(true)
   await w.get('[aria-label="AI 修改指令"]').setValue('Different request')
   expect((w.get('.paper-ai__consent input').element as HTMLInputElement).checked).toBe(false)
   expect(button(w,'生成建议').attributes('disabled')).toBeDefined()
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('does not carry keys or suggestions across file/account scope changes',async()=>{
  const w=create()
  try{
   await configure(w)
   let resolve!:(value:{text:string;model:string})=>void
   vi.mocked(requestPaperAISuggestion).mockImplementation(()=>new Promise(r=>{resolve=r}))
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await w.setProps({accountId:'different-owner',projectId:'different-project'})
   await flushPromises()
   resolve({text:'Old private proposal',model:'test-model'})
   await flushPromises()
   expect(w.text()).not.toContain('Old private proposal')
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe('')
  }finally{w.unmount()}
 })
 it('fails closed when the service is disabled',async()=>{
  vi.mocked(getPaperAICapability).mockResolvedValue({...cap,enabled:false})
  const w=create()
  try{
   await flushPromises()
   expect(w.text()).toContain('AI 助手尚未开放')
   expect(w.find('[aria-label="AI API Key"]').exists()).toBe(false)
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
})

describe('multi-file Agent review and temporary dialogue',()=>{
 const cap2={...cap,project_edits:true,max_history_turns:6,max_history_bytes:16384}
 const file2={...file,content:'Before Original After'}
 const extra2={...extra,content:'Approved references'}
 const projectEdits=[
  {file_id:file2.id,path:file2.path,base_revision:file2.revision,before:'Original',after:'Revised'},
  {file_id:extra2.id,path:extra2.path,base_revision:extra2.revision,before:'references',after:'citations'}
 ]
 beforeEach(()=>{
  vi.resetAllMocks()
  vi.mocked(getPaperAICapability).mockResolvedValue(cap2)
  vi.mocked(getPaperFile).mockResolvedValue(extra2)
  vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Review both files',model:'test-model',project_revision:5,edits:projectEdits})
 })
 const create=()=>mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file:file2,source:file2.content,files:[file2,extra2],projectRevision:5,disabled:false,captureSelection:()=>null,applyEdit:vi.fn(()=>true),applyProject:vi.fn(async()=>true)}})
 const button=(w:ReturnType<typeof create>,name:string)=>w.findAll('button').find(b=>b.text()===name)!
 async function prepare(w:ReturnType<typeof create>){
  await flushPromises()
  await button(w,'高级工具').trigger('click')
  await w.get('[aria-label="AI API Key"]').setValue('synthetic-test-key')
  await w.get('[aria-label="AI 模型"]').setValue('test-model')
  await button(w,'使用整个文件').trigger('click')
  await w.get('[aria-label="AI 任务类型"]').trigger('click')
  await w.findAll('[role="option"]').find(o=>o.text().includes('跨文件修改'))!.trigger('click')
  await w.get('.paper-ai__context input[type=checkbox]').setValue(true)
  await flushPromises()
  await w.get('[aria-label="AI 修改指令"]').setValue('Review files')
  await w.get('.paper-ai__consent input').setValue(true)
  await button(w,'生成建议').trigger('click')
  await flushPromises()
 }
 it('sends saved source and applies only explicitly checked proposals',async()=>{
  const w=create()
  try{
   await prepare(w)
   expect(requestPaperAISuggestion).toHaveBeenCalledTimes(1)
   expect(vi.mocked(requestPaperAISuggestion).mock.calls[0]?.[1]).toMatchObject({task:'project',project_revision:5,source:file2.content,context:[{file_id:extra2.id,revision:extra2.revision}],consent:true})
   expect(w.text()).toContain('Agent 跨文件修改计划')
   expect(button(w,'应用已选修改（0）').attributes('disabled')).toBeDefined()
   expect(w.props('applyProject')).not.toHaveBeenCalled()
   await w.findAll('.paper-ai__result input[type=checkbox]')[1]!.setValue(true)
   await button(w,'应用已选修改（1）').trigger('click')
   await flushPromises()
   expect(w.props('applyProject')).toHaveBeenCalledWith(5,[{file_id:extra2.id,base_revision:extra2.revision,content:'Approved citations'}])
   expect(w.props('applyEdit')).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('refuses a stale project revision and clears review when provider configuration changes',async()=>{
  const w=create()
  try{
   await prepare(w)
   await w.findAll('.paper-ai__result input[type=checkbox]')[0]!.setValue(true)
   await w.setProps({projectRevision:6})
   expect(button(w,'应用已选修改（1）').attributes('disabled')).toBeDefined()
   expect(w.props('applyProject')).not.toHaveBeenCalled()
   await w.get('[aria-label="AI API Key"]').setValue('another-synthetic-key')
   expect(w.find('.paper-ai__result').exists()).toBe(false)
   expect(w.text()).not.toContain('本轮对话（1 轮）')
  }finally{w.unmount()}
 })
 it('includes previewed history on a consented follow-up, and excludes it when unchecked',async()=>{
  const w=create()
  try{
   await prepare(w)
   expect(w.text()).toContain('本轮对话（1 轮）')
   await w.get('[aria-label="AI 修改指令"]').setValue('Follow up')
   expect(button(w,'生成建议').attributes('disabled')).toBeDefined()
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await flushPromises()
   expect(vi.mocked(requestPaperAISuggestion).mock.calls[1]?.[1].history).toEqual([{task:'project',instruction:'Review files',reply:JSON.stringify({summary:'Review both files',edits:projectEdits})}])
   const label=w.findAll('label').find(el=>el.text().includes('继续对话：'))
   await label!.get('input').setValue(false)
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click')
   await flushPromises()
   expect(vi.mocked(requestPaperAISuggestion).mock.calls[2]?.[1].history).toBeUndefined()
  }finally{w.unmount()}
 })
})

describe('custom compatible providers and model discovery',()=>{
 const capability={...cap,custom_base_urls:true,model_discovery:true}
 const create=()=>mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file,source:file.content,files:[file,extra],disabled:false,captureSelection:()=>null,applyEdit:vi.fn(()=>true)}})
 const button=(w:ReturnType<typeof create>,name:string)=>w.findAll('button').find(b=>b.text()===name)!
 const custom='https://provider.example.net/openai/v1'
 beforeEach(()=>{
  vi.resetAllMocks()
  vi.mocked(getPaperAICapability).mockResolvedValue(capability)
  vi.mocked(discoverPaperAIModels).mockResolvedValue({models:['z-chat','provider/chat','z-chat'],truncated:false})
 })
 async function configure(w:ReturnType<typeof create>){
  await flushPromises()
  await button(w,'高级工具').trigger('click')
  await w.get('[aria-label="AI API 地址"]').setValue(custom)
  await w.get('[aria-label="AI API Key"]').setValue(key)
 }
 it('requests only the approved provider URL and key, and supports model selection or manual entry',async()=>{
  const w=create()
  try{
   await configure(w)
   expect(discoverPaperAIModels).not.toHaveBeenCalled()
   expect(button(w,'获取模型列表').attributes('disabled')).toBeUndefined()
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   expect(discoverPaperAIModels).toHaveBeenCalledWith('project',{base_url:custom,api_key:key,consent:true},expect.any(AbortSignal))
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   expect(w.text()).toContain('已获取 2 个模型')
   await w.get('[aria-label="可用模型"]').trigger('click')
   await w.findAll('[role="option"]').find(o=>o.text()==='provider/chat')!.trigger('click')
   expect((w.get('[aria-label="AI 模型"]').element as HTMLInputElement).value).toBe('provider/chat')
   await w.get('[aria-label="AI 模型"]').setValue('manual-model')
   expect((w.get('[aria-label="AI 模型"]').element as HTMLInputElement).value).toBe('manual-model')
  }finally{w.unmount()}
 })
 it('accepts a complete endpoint URL without duplicating the API path',async()=>{
  const w=create()
  try{
   await flushPromises()
   await button(w,'高级工具').trigger('click')
   await w.get('[aria-label="AI API 地址"]').setValue(custom+'/chat/completions')
   await w.get('[aria-label="AI API Key"]').setValue(key)
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   expect(discoverPaperAIModels).toHaveBeenCalledWith('project',{base_url:custom,api_key:key,consent:true},expect.any(AbortSignal))
  }finally{w.unmount()}
 })
 it('fills the successful base without clearing the API key and uses it for chat',async()=>{
  const w=create()
  const entered='provider.example.net/openai'
  vi.mocked(discoverPaperAIModels).mockResolvedValue({models:['model/chat'],truncated:false,resolved_base_url:custom})
  try{
   await flushPromises()
   await button(w,'高级工具').trigger('click')
   await w.get('[aria-label="AI API 地址"]').setValue(entered)
   await w.get('[aria-label="AI API Key"]').setValue(key)
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   expect(discoverPaperAIModels).toHaveBeenCalledWith('project',{base_url:'https://'+entered,api_key:key,consent:true},expect.any(AbortSignal))
   expect((w.get('[aria-label="AI API 地址"]').element as HTMLInputElement).value).toBe(custom)
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe(key)
   expect(w.text()).toContain('已自动修正 API 地址')
   expect(w.text()).toContain('已获取 1 个模型')
   expect(button(w,'获取模型列表').attributes('disabled')).toBeUndefined()
   await w.get('[aria-label="AI 模型"]').setValue('model/chat')
   await button(w,'使用整个文件').trigger('click')
   await w.get('[aria-label="AI 修改指令"]').setValue('Review this fixture')
   await w.get('.paper-ai__consent input').setValue(true)
   vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Suggested source',model:'model/chat'})
   await button(w,'生成建议').trigger('click');await flushPromises()
   expect(requestPaperAISuggestion).toHaveBeenCalledWith('project',expect.objectContaining({base_url:custom,model:'model/chat',api_key:key}),expect.any(AbortSignal))
   await w.get('[aria-label="AI API 地址"]').setValue('https://another.example.net/v1')
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe('')
  }finally{w.unmount()}
 })
 it('rejects unexpected resolved origins or unrelated same-origin paths',async()=>{
  for(const resolved of ['https://other.example.net/v1','https://provider.example.net/unrelated/v1']){
   const w=create()
   vi.mocked(discoverPaperAIModels).mockResolvedValue({models:['forged-model'],truncated:false,resolved_base_url:resolved})
   try{
    await configure(w)
    await button(w,'获取模型列表').trigger('click');await flushPromises()
    expect((w.get('[aria-label="AI API 地址"]').element as HTMLInputElement).value).toBe(custom)
    expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe(key)
    expect(w.find('[aria-label="可用模型"]').exists()).toBe(false)
    expect(w.text()).not.toContain('forged-model')
    expect(w.text()).not.toContain(resolved)
   }finally{w.unmount()}
  }
 })
 it('starts with a visible manual model field, picks a listed chat model and remembers the validated config',async()=>{
  const w=create()
  vi.mocked(discoverPaperAIModels).mockResolvedValue({models:['text-embedding-3-small','gpt-4o-mini'],truncated:false,resolved_base_url:custom})
  try{
   await configure(w)
   expect((w.get('[aria-label="AI 模型"]').element as HTMLInputElement).closest<HTMLElement>('.p-field')?.style.display).not.toBe('none')
   expect(w.find('[aria-label="可用模型"]').exists()).toBe(false)
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   expect((w.get('[aria-label="AI 模型"]').element as HTMLInputElement).value).toBe('gpt-4o-mini')
   expect(w.get('[aria-label="可用模型"]').isVisible()).toBe(true)
   expect((w.get('[aria-label="AI 模型"]').element as HTMLInputElement).closest<HTMLElement>('.p-field')?.style.display).toBe('none')
   expect(w.emitted('connection')?.at(-1)?.[0]).toEqual({accountId:'owner',projectId:'project',baseURL:custom,key,model:'gpt-4o-mini',models:['gpt-4o-mini','text-embedding-3-small']})
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   await button(w,'清除配置').trigger('click')
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe('')
   expect(w.emitted('connection')?.at(-1)?.[0]).toBeNull()
  }finally{w.unmount()}
 })
 it('advances after discovery, explains blockers, and tests chat only on an explicit click',async()=>{
  vi.mocked(getPaperAICapability).mockResolvedValue({...capability,connection_test:true})
  vi.mocked(discoverPaperAIModels).mockResolvedValue({models:['gpt-4o-mini','provider/chat'],truncated:false,resolved_base_url:custom})
  vi.mocked(testPaperAIConnection).mockResolvedValue({connected:true})
  const w=create()
  try{
   await flushPromises()
   expect(w.find('.paper-ai__generation-blocker').text()).toContain('API Key')
   await configure(w)
   expect(w.find('.paper-ai__generation-blocker').text()).toContain('聊天模型')
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   expect(w.get('.paper-ai__settings').attributes('open')).toBeUndefined()
   expect(w.get('.paper-ai__settings > summary').text()).toContain('gpt-4o-mini')
   expect(testPaperAIConnection).not.toHaveBeenCalled()
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   await button(w,'测试聊天（可能计费）').trigger('click');await flushPromises()
   expect(testPaperAIConnection).toHaveBeenCalledTimes(1)
   expect(testPaperAIConnection).toHaveBeenCalledWith('project',{base_url:custom,api_key:key,model:'gpt-4o-mini',consent:true},expect.any(AbortSignal))
   expect(w.get('.paper-ai__settings > summary').text()).toContain('聊天已验证')
   expect(w.emitted('connection')?.at(-1)?.[0]).toMatchObject({chatTested:true,key,model:'gpt-4o-mini'})
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   await button(w,'使用整个文件').trigger('click')
   expect(w.find('.paper-ai__generation-blocker').text()).toContain('任务指令')
   await w.get('[aria-label="AI 修改指令"]').setValue('Review this fixture')
   expect(w.find('.paper-ai__generation-blocker').text()).toContain('发送范围确认')
   expect(button(w,'生成建议').attributes('disabled')).toBeDefined()
   await w.get('.paper-ai__consent input').setValue(true)
   expect(button(w,'生成建议').attributes('disabled')).toBeUndefined()
   await w.get('[aria-label="AI 模型"]').setValue('provider/chat')
   expect(w.get('.paper-ai__settings > summary').text()).not.toContain('聊天已验证')
   expect(w.emitted('connection')?.at(-1)?.[0]).not.toHaveProperty('chatTested')
   expect(button(w,'生成建议').attributes('disabled')).toBeDefined()
  }finally{w.unmount()}
 })
 it('cancels stale chat tests when the endpoint or credential changes',async()=>{
  vi.mocked(getPaperAICapability).mockResolvedValue({...capability,connection_test:true})
  vi.mocked(discoverPaperAIModels).mockResolvedValue({models:['gpt-4o-mini'],truncated:false,resolved_base_url:custom})
  let finish!:(value:{connected:boolean})=>void
  vi.mocked(testPaperAIConnection).mockImplementation(()=>new Promise(resolve=>{finish=resolve}))
  const w=create()
  try{
   await configure(w)
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   await button(w,'测试聊天（可能计费）').trigger('click')
   const signal=vi.mocked(testPaperAIConnection).mock.calls[0]![2]!
   await w.get('[aria-label="AI API Key"]').setValue('replacement-synthetic-key')
   expect(signal.aborted).toBe(true)
   finish({connected:true});await flushPromises()
   expect(w.get('.paper-ai__settings > summary').text()).not.toContain('聊天已验证')
   expect(w.text()).not.toContain('聊天连接测试成功')
   expect(w.emitted('connection')?.at(-1)?.[0]).toBeNull()
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('restores only a matching in-memory project connection, without repeating discovery',async()=>{
  const connection={accountId:'owner',projectId:'project',baseURL:custom,key,model:'provider/chat',models:['provider/chat']}
  const w=create()
  try{
   await w.setProps({savedConnection:connection})
   await flushPromises()
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe(key)
   expect((w.get('[aria-label="AI 模型"]').element as HTMLInputElement).value).toBe('provider/chat')
   expect(discoverPaperAIModels).not.toHaveBeenCalled()
   await w.setProps({accountId:'other-owner'})
   await flushPromises()
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe('')
   expect(w.find('[aria-label="可用模型"]').exists()).toBe(false)
  }finally{w.unmount()}
 })
 it('rejects private/invalid addresses and clears keys and old models on provider change',async()=>{
  const w=create()
  try{
   await configure(w)
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   expect(w.get('[aria-label="可用模型"]').exists()).toBe(true)
   await w.get('[aria-label="AI API 地址"]').setValue('https://127.0.0.1/v1')
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe('')
   expect(w.find('[aria-label="可用模型"]').exists()).toBe(false)
   await w.get('[aria-label="AI API Key"]').setValue(key)
   expect(button(w,'获取模型列表').attributes('disabled')).toBeDefined()
   expect(discoverPaperAIModels).toHaveBeenCalledTimes(1)
  }finally{w.unmount()}
 })
 it('keeps the key when only the path changes on the same provider host',async()=>{
  const w=create()
  try{
   await configure(w)
   await w.get('[aria-label="AI API 地址"]').setValue(new URL(custom).origin+'/other/v1')
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe(key)
   await w.get('[aria-label="AI API 地址"]').setValue('https://another.example.net/v1')
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe('')
  }finally{w.unmount()}
 })
 it('ignores delayed responses after API address or account changes',async()=>{
  const w=create()
  let finish!:(value:{models:string[];truncated:boolean})=>void
  vi.mocked(discoverPaperAIModels).mockImplementation(()=>new Promise(resolve=>{finish=resolve}))
  try{
   await configure(w)
   await button(w,'获取模型列表').trigger('click')
   const signal=vi.mocked(discoverPaperAIModels).mock.calls[0]![2]!
   await w.get('[aria-label="AI API 地址"]').setValue('https://another.example.net/v1')
   expect(signal.aborted).toBe(true)
   finish({models:['old-private-model'],truncated:false})
   await flushPromises()
   expect(w.text()).not.toContain('old-private-model')
   expect(w.find('[aria-label="可用模型"]').exists()).toBe(false)
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe('')
  }finally{w.unmount()}
 })
 it('keeps manual model entry when listing is unsupported or returns no models',async()=>{
  const w=create()
  vi.mocked(discoverPaperAIModels).mockRejectedValue(new Error('synthetic unavailable'))
  try{
   await configure(w)
   await button(w,'获取模型列表').trigger('click');await flushPromises()
   expect(w.text()).toContain('也可手动输入模型 ID')
   await w.get('[aria-label="AI 模型"]').setValue('manual-chat')
   await button(w,'使用整个文件').trigger('click')
   await w.get('[aria-label="AI 修改指令"]').setValue('Review this fixture')
   await w.get('.paper-ai__consent input').setValue(true)
   vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Suggested source',model:'manual-chat'})
   await button(w,'生成建议').trigger('click');await flushPromises()
   expect(requestPaperAISuggestion).toHaveBeenCalledWith('project',expect.objectContaining({base_url:custom,model:'manual-chat',api_key:key}),expect.any(AbortSignal))
  }finally{w.unmount()}
 })
})

describe('chat-first composer and multi-turn context',()=>{
 const connection={accountId:'owner',projectId:'project',baseURL:'https://api.openai.com/v1',key,model:'test-model',models:['test-model']}
 const create=()=>mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file,source:file.content,files:[file,extra],disabled:false,externalSettings:true,savedConnection:connection,captureSelection:()=>null,applyEdit:vi.fn(()=>true)}})
 const send=(w:ReturnType<typeof create>)=>w.findAll('button').find(b=>b.text()==='发送')!
 beforeEach(()=>{vi.resetAllMocks();vi.mocked(getPaperAICapability).mockResolvedValue({...cap,max_history_turns:6,max_history_bytes:16384})})
 it('shows a single idle suggestion, accepts with Tab without sending, and never suggests during typing',async()=>{
  const w=create()
  try{
   await flushPromises()
   const input=w.get('[aria-label="AI 修改指令"]')
   const accept=()=>w.find('[aria-label="接受提示词建议"]')
   expect(accept().exists()).toBe(true)
   const hint=input.attributes('placeholder')
   expect(hint).toContain('检查当前论文内容')
   expect((input.element as HTMLTextAreaElement).value).toBe('')
   await input.setValue('帮我润')
   expect(accept().exists()).toBe(false)
   expect(input.attributes('placeholder')).toBe('给 AI 发消息…')
   await input.trigger('keydown',{key:'Tab'})
   expect((input.element as HTMLTextAreaElement).value).toBe('帮我润')
   await input.setValue('')
   await input.trigger('keydown',{key:'Tab',shiftKey:true})
   expect((input.element as HTMLTextAreaElement).value).toBe('')
   await input.trigger('keydown',{key:'Tab',isComposing:true})
   expect((input.element as HTMLTextAreaElement).value).toBe('')
   await input.trigger('keydown',{key:'Tab'})
   expect((input.element as HTMLTextAreaElement).value).toBe(hint)
   expect(accept().exists()).toBe(false)
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   await input.setValue('')
   expect(accept().exists()).toBe(false)
  }finally{w.unmount()}
 })
 it('prioritizes a current compiler diagnostic and allows dismissing the idle suggestion',async()=>{
  const w=create()
  try{
   await flushPromises()
   await w.setProps({promptDiagnostics:'第 3 行：Undefined control sequence.'})
   const input=w.get('[aria-label="AI 修改指令"]')
   expect(input.attributes('placeholder')).toContain('编译错误')
   expect(w.get('[aria-label="接受提示词建议"]').text()).toContain('可能存在问题')
   await input.trigger('keydown',{key:'Escape'})
   expect(w.find('[aria-label="接受提示词建议"]').exists()).toBe(false)
   await input.trigger('keydown',{key:'Tab'})
   expect((input.element as HTMLTextAreaElement).value).toBe('')
   await w.setProps({promptDiagnostics:'第 4 行：Missing brace.'})
   await w.get('[aria-label="接受提示词建议"]').trigger('click')
   expect((input.element as HTMLTextAreaElement).value).toContain('第 4 行：Missing brace.')
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('preserves the temporary-only choice and supports an explicit retry after a failed message',async()=>{
  const w=mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file,source:file.content,files:[file,extra],disabled:false,externalSettings:true,savedConnection:{...connection,rememberOnDevice:false},captureSelection:()=>null,applyEdit:vi.fn(()=>true)}})
  try{
   await flushPromises()
   expect(w.findAll('button').some(b=>b.text()==='仅本次使用')).toBe(true)
   const input=w.get('[aria-label="AI 修改指令"]')
   vi.mocked(requestPaperAISuggestion).mockRejectedValueOnce({code:'papers.ai_provider_server',status:424,details:{upstream_status:503}})
   await input.setValue('解释当前论文')
   await w.findAll('button').find(b=>b.text()==='发送')!.trigger('click')
   await flushPromises()
   expect((input.element as HTMLTextAreaElement).value).toBe('')
   expect(w.get('[aria-label="发送失败"]').text()).toContain('解释当前论文')
   vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Retry answer',model:'test-model'})
   await w.findAll('button').find(b=>b.text()==='重试')!.trigger('click')
   await flushPromises()
   expect(w.get('[role="log"]').text()).toContain('Retry answer')
   expect(w.find('[aria-label="发送失败"]').exists()).toBe(false)
   expect(w.emitted('connection')?.at(-1)?.[0]).toMatchObject({rememberOnDevice:false})
   expect(requestPaperAISuggestion).toHaveBeenCalledTimes(2)
  }finally{w.unmount()}
 })
 it('shows the submitted message while waiting, renders answers in the transcript, and sends bounded history',async()=>{
  const w=create()
  try{
   await flushPromises()
   let reply!:(value:{text:string;model:string})=>void
   vi.mocked(requestPaperAISuggestion).mockImplementationOnce(()=>new Promise(resolve=>{reply=resolve}))
   const input=w.get('[aria-label="AI 修改指令"]')
   await input.setValue('解释当前论文')
   await send(w).trigger('click')
   expect(w.get('[aria-label="当前对话请求"]').text()).toContain('解释当前论文')
   expect(w.text()).toContain('正在思考')
   reply({text:'**First answer**',model:'test-model'});await flushPromises()
   expect(w.get('[role="log"]').text()).toContain('First answer')
   expect(w.find('.paper-ai__result').exists()).toBe(false)
   expect((input.element as HTMLTextAreaElement).value).toBe('')
   vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Follow-up answer',model:'test-model'})
   for(let i=0;i<7;i++){
    await input.setValue('进一步解释第 '+i+' 个问题')
    await send(w).trigger('click');await flushPromises()
   }
   expect(w.findAll('.paper-ai__chat-user')).toHaveLength(8)
   expect(vi.mocked(requestPaperAISuggestion).mock.calls[1]?.[1].history).toEqual([{task:'explain',instruction:'解释当前论文',reply:'**First answer**'}])
   expect(vi.mocked(requestPaperAISuggestion).mock.calls.at(-1)?.[1].history).toHaveLength(6)
   expect(w.props('applyEdit')).not.toHaveBeenCalled()
   await w.findAll('button').find(b=>b.text()==='新对话')!.trigger('click')
   expect(w.findAll('.paper-ai__chat-user')).toHaveLength(0)
  }finally{w.unmount()}
 })
})

describe('automatic protocol and model settings',()=>{
 const custom='https://provider.example.net/v1'
 const create=()=>mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file,source:file.content,files:[file],disabled:false,captureSelection:()=>null,applyEdit:vi.fn(()=>true)}})
 const btn=(w:ReturnType<typeof create>,name:string)=>w.findAll('button').find(b=>b.text()===name)!
 beforeEach(()=>{vi.resetAllMocks();vi.mocked(getPaperAICapability).mockResolvedValue({...cap,custom_base_urls:true,model_discovery:true,connection_test:true,responses_api:true});vi.mocked(discoverPaperAIModels).mockResolvedValue({models:['gpt-5-mini'],truncated:false,resolved_base_url:custom})})
 it('normalizes old endpoints and retains the key and model without a protocol selector',async()=>{
  const w=create()
  try{
   await flushPromises();await btn(w,'高级工具').trigger('click')
   await w.get('[aria-label="AI API 地址"]').setValue(custom+'/responses')
   await w.get('[aria-label="AI API Key"]').setValue(key)
   await btn(w,'获取模型列表').trigger('click');await flushPromises()
   expect(discoverPaperAIModels).toHaveBeenCalledWith('project',{base_url:custom,api_key:key,consent:true},expect.any(AbortSignal))
   expect((w.get('[aria-label="AI API 地址"]').element as HTMLInputElement).value).toBe(custom)
   expect((w.get('[aria-label="AI API Key"]').element as HTMLInputElement).value).toBe(key)
   vi.mocked(testPaperAIConnection).mockResolvedValue({connected:true})
   await btn(w,'测试聊天（可能计费）').trigger('click');await flushPromises()
   expect(testPaperAIConnection).toHaveBeenCalledWith('project',{base_url:custom,api_key:key,model:'gpt-5-mini',consent:true},expect.any(AbortSignal))
   expect(w.emitted('connection')?.at(-1)?.[0]).toMatchObject({baseURL:custom,key,model:'gpt-5-mini',chatTested:true})
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   expect(w.find('[aria-label="API 接口协议"]').exists()).toBe(false)
   expect(w.text()).not.toContain('Chat Completions')
   expect(w.text()).not.toContain('Responses（')
  }finally{w.unmount()}
 })
})

describe('progressive model answers',()=>{
 it('shows actual deltas before the final reply, never applies or saves an incomplete response',async()=>{
  vi.resetAllMocks()
  vi.mocked(getPaperAICapability).mockResolvedValue({...cap,streaming_chat:true,max_history_turns:6,max_history_bytes:16384})
  let resolve!: (result:{text:string;model:string})=>void
  let reject!: (reason:unknown)=>void
  let onDelta!: (text:string)=>void
  vi.mocked(requestPaperAIStream).mockImplementation((_pid,_req,delta)=>new Promise((r,j)=>{onDelta=delta;resolve=r;reject=j}))
  const apply=vi.fn(()=>true)
  const w=mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file,source:file.content,files:[file],disabled:false,externalSettings:true,savedConnection:{accountId:'owner',projectId:'project',baseURL:'https://api.openai.com/v1',key,model:'test-model',models:['test-model'],rememberOnDevice:false},captureSelection:()=>null,applyEdit:apply}})
  const send=()=>w.findAll('button').find(b=>b.text()==='发送')!
  try{
   await flushPromises()
   const input=w.get('[aria-label="AI 修改指令"]')
   await input.setValue('解释当前论文');await send().trigger('click')
   onDelta('**正在生成的内容**');await flushPromises()
   expect(w.get('[aria-label="当前对话请求"]').text()).toContain('正在生成的内容')
   expect(w.get('[aria-label="当前对话请求"]').text()).toContain('正在生成')
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   resolve({text:'Complete answer',model:'test-model'});await flushPromises()
   expect(w.get('[role="log"]').text()).toContain('Complete answer')
   expect(w.find('[aria-label="当前对话请求"]').exists()).toBe(false)
   await input.setValue('解释另一个问题');await send().trigger('click')
   onDelta('Unfinished answer');await flushPromises()
   reject({code:'papers.ai_incomplete_response',status:424});await flushPromises()
   expect(w.get('[role="log"]').text()).not.toContain('Unfinished answer')
   expect(w.get('[aria-label="发送失败"]').text()).toContain('解释另一个问题')
   expect(apply).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
})

describe('context preparation after project autosaves',()=>{
 const current={...file,content:'\\input{sections/method}',revision:2,project_head_revision:7}
 const unchanged={...extra,id:'method',path:'sections/method.tex',content:'\\BadCommand',project_head_revision:5}
 const connection={accountId:'owner',projectId:'project',baseURL:'https://api.openai.com/v1',key,model:'test-model',models:['test-model'],rememberOnDevice:false as const}
 const failed={id:'failed-7',project_id:'project',source_revision:7,status:'failed',compiler:'pdflatex',failure_code:'compile_failed',cancel_requested:false,pdf_available:false,diagnostics:[{tool:'latex',file:unchanged.path,line:1,message:'Undefined control sequence'}]} as PaperCompileJob
 const rows=[current,{...unchanged,project_head_revision:7}]
 const create=()=>mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file:current,source:current.content,files:[current,unchanged],projectRevision:7,disabled:false,externalSettings:true,savedConnection:connection,captureSelection:()=>null,applyEdit:vi.fn(()=>true),applyProject:vi.fn(async()=>true),compileEnabled:true,compileJob:failed,compiler:'pdflatex',compileRepair:vi.fn(async()=>null),diagnostics:unchanged.path+':1 Undefined control sequence'}})
 const button=(w:ReturnType<typeof create>,name:string)=>w.findAll('button').find(b=>b.text()===name)!
 beforeEach(()=>{vi.resetAllMocks();vi.mocked(getPaperAICapability).mockResolvedValue({...cap,project_edits:true});vi.mocked(getPaperFile).mockResolvedValue(unchanged);vi.mocked(listPaperFilesWithContent).mockResolvedValue(rows);vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Repair plan',model:'test-model',project_revision:7,edits:[]})})
 it('uses one current snapshot for typed compile repair and includes the actual diagnostic after confirmation',async()=>{
  const w=create()
  try{
   await flushPromises()
   await w.get('[aria-label="AI 修改指令"]').setValue('修复编译错误')
   await button(w,'发送').trigger('click');await flushPromises()
   expect(listPaperFilesWithContent).toHaveBeenCalledWith('project')
   expect(getPaperFile).not.toHaveBeenCalled()
   expect(w.get('[aria-label="本次发送范围"]').text()).toContain('sections/method.tex')
   expect(w.get('[aria-label="本次发送范围"]').text()).toContain('本轮编译诊断')
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   expect(w.props('compileRepair')).not.toHaveBeenCalled()
   await button(w,'确认发送').trigger('click');await flushPromises()
   expect(requestPaperAISuggestion).toHaveBeenCalledWith('project',expect.objectContaining({task:'project',project_revision:7,context:[{file_id:'method',revision:1}],instruction:expect.stringContaining('Undefined control sequence')}),expect.any(AbortSignal))
   expect(w.props('applyProject')).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('requires the diagnosed file in advanced repair before any model request',async()=>{
  const w=create()
  try{
   await flushPromises()
   await button(w,'高级工具').trigger('click')
   await button(w,'开始编译修复').trigger('click');await flushPromises()
   expect(w.get('[aria-label="AI 修改指令"]').attributes('readonly')).toBeDefined()
   await w.get('.paper-ai__consent input').setValue(true)
   expect(button(w,'生成建议').attributes('disabled')).toBeDefined()
   expect(w.text()).toContain('请先将本轮诊断涉及的文件加入发送范围：sections/method.tex')
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   await button(w,'全项目检索并选择相关文件').trigger('click');await flushPromises()
   expect(button(w,'生成建议').attributes('disabled')).toBeDefined()
   await w.get('.paper-ai__consent input').setValue(true)
   await button(w,'生成建议').trigger('click');await flushPromises()
   expect(requestPaperAISuggestion).toHaveBeenCalledWith('project',expect.objectContaining({task:'project',context:[{file_id:'method',revision:1}],instruction:expect.stringContaining('Undefined control sequence')}),expect.any(AbortSignal))
  }finally{w.unmount()}
 })
 it('does not send an infrastructure failure to the model as a source error',async()=>{
  const w=create()
  try{
   await w.setProps({compileJob:{...failed,failure_code:'isolation_failed'}})
   await flushPromises()
   await w.get('[aria-label="AI 修改指令"]').setValue('修复编译错误')
   await button(w,'发送').trigger('click');await flushPromises()
   expect(w.text()).toContain('此次失败不是可确认的 LaTeX 源码错误')
   expect(w.props('compileRepair')).not.toHaveBeenCalled()
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('starts a fresh compilation instead of guessing from an obsolete diagnostic',async()=>{
  const w=create()
  try{
   await w.setProps({compileJob:{...failed,source_revision:6}})
   await flushPromises()
   await w.get('[aria-label="AI 修改指令"]').setValue('修复编译错误')
   await button(w,'发送').trigger('click');await flushPromises()
   expect(w.props('compileRepair')).toHaveBeenCalledWith(7,'pdflatex')
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   expect(w.props('applyProject')).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('never sends a stale snapshot and retains an actionable error',async()=>{
  vi.mocked(listPaperFilesWithContent).mockResolvedValueOnce([current,unchanged])
  const w=create()
  try{
   await flushPromises()
   await w.get('[aria-label="AI 修改指令"]').setValue('修复编译错误')
   await button(w,'发送').trigger('click');await flushPromises()
   expect(w.text()).toContain('项目源码或文件列表已更新')
   expect(w.find('[aria-label="本次发送范围"]').exists()).toBe(false)
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
})

describe('large manuscript chat and repair',()=>{
 const big={...file,content:'\\section{Methods}\n'+'x'.repeat(97939),project_head_revision:7}
 const connection={accountId:'owner',projectId:'project',baseURL:'https://api.openai.com/v1',key,model:'test-model',models:['test-model'],rememberOnDevice:false as const}
 const extended={...cap,max_analysis_source_bytes:131072,max_analysis_context_bytes:262144,max_analysis_extra_file_bytes:131072,project_edits:true}
 const create=()=>mount(PaperAITools,{props:{projectId:'project',accountId:'owner',file:big,source:big.content,files:[big],projectRevision:7,disabled:false,externalSettings:true,savedConnection:connection,captureSelection:()=>null,applyEdit:vi.fn(()=>true),applyProject:vi.fn(async()=>true),compileEnabled:true,compiler:'pdflatex',compileRepair:vi.fn(async()=>null)}})
 const button=(w:ReturnType<typeof create>,name:string)=>w.findAll('button').find(b=>b.text()===name)!
 beforeEach(()=>{vi.resetAllMocks();vi.mocked(getPaperAICapability).mockResolvedValue(extended);vi.mocked(listPaperFilesWithContent).mockResolvedValue([big]);vi.mocked(requestPaperAISuggestion).mockResolvedValue({text:'Analysis',model:'test-model'})})
 it('requires confirmation for large analysis and never silently truncates the source',async()=>{
  const w=create()
  try{
   await flushPromises()
   await w.get('[aria-label="AI 修改指令"]').setValue('解释研究方法')
   await button(w,'发送').trigger('click');await flushPromises()
   expect(w.get('[aria-label="本次发送范围"]').text()).toContain('长文分析')
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   await button(w,'确认发送').trigger('click');await flushPromises()
   expect(requestPaperAISuggestion).toHaveBeenCalledWith('project',expect.objectContaining({task:'explain',source:big.content}),expect.any(AbortSignal))
   expect(w.props('applyEdit')).not.toHaveBeenCalled()
  }finally{w.unmount()}
 })
 it('keeps full replacement bounded and does not reuse a previous analysis selection',async()=>{
  const w=create()
  try{
   await flushPromises()
   await w.get('[aria-label="AI 修改指令"]').setValue('润色当前文件')
   await button(w,'发送').trigger('click');await flushPromises()
   expect(w.text()).toContain('整段改写超出模型输出预算')
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   expect(w.find('[aria-label="本次发送范围"]').exists()).toBe(false)
  }finally{w.unmount()}
 })
 it('stops a repair if an identified diagnostic file does not fit and sends nothing',async()=>{
  const oversized={...extra,id:'large',path:'methods.tex',content:'y'.repeat(131073),project_head_revision:7}
  const failed={id:'failed',project_id:'project',source_revision:7,status:'failed',compiler:'pdflatex',failure_code:'compile_failed',cancel_requested:false,diagnostics:[{tool:'latex',file:oversized.path,line:4,message:'Undefined command'}]} as PaperCompileJob
  vi.mocked(listPaperFilesWithContent).mockResolvedValue([big,oversized])
  const w=create()
  try{
   await w.setProps({files:[big,oversized],compileJob:failed,diagnostics:'methods.tex:4 Undefined command'})
   await flushPromises()
   await w.get('[aria-label="AI 修改指令"]').setValue('修复编译错误')
   await button(w,'发送').trigger('click');await flushPromises()
   expect(w.text()).toContain('部分编译诊断文件超过本次发送容量')
   expect(w.find('[aria-label="本次发送范围"]').exists()).toBe(false)
   expect(requestPaperAISuggestion).not.toHaveBeenCalled()
   expect(w.emitted('repair-active')?.at(-1)).toEqual([false])
  }finally{w.unmount()}
 })
})
