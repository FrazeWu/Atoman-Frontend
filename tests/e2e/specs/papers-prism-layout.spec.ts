import {test,expect,type Page} from '@playwright/test'
function fixturePDF(): Buffer {
  const stream = (text: string) => {
    const body = `BT /F1 16 Tf 36 200 Td (${text}) Tj ET\n`
    return `<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}endstream`
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Outlines 8 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 600] /Resources << /Font << /F1 7 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 600] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',
    stream('Papers acceptance page one'),
    stream('Papers acceptance page two'),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Outlines /First 9 0 R /Last 9 0 R /Count 1 >>',
    '<< /Title (Results page) /Parent 8 0 R /Dest [4 0 R /Fit] >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf))
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.slice(1).map(value => `${String(value).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf)
}


const pid='layout-fixture',prefix='/papers/projects/'+pid,now='2026-11-26T00:00:00Z'
const project={id:pid,name:'Reliable AI for Scientific Research',main_file_id:'main',head_revision:5,access_role:'owner',created_at:now,updated_at:now}
const make=(id:string,path:string,content:string)=>({id,path,content,kind:'text',revision:1,sha256:'',created_at:now,updated_at:now})
const files=[make('main','main.tex',String.raw`\documentclass{article}
\usepackage{amsmath}
\title{Reliable AI for Scientific Research}
\author{Anonymous Authors}
\begin{document}
\maketitle

\begin{abstract}
We investigate reliable language model evaluation and
compare reproducible methods across benchmark tasks.
\end{abstract}

\section{Introduction}
Scientific workflows require transparent evaluation.

\input{sections/method}
\input{sections/results}
\bibliographystyle{plain}
\bibliography{references}
\end{document}`),make('method','sections/method.tex',String.raw`\section{Method}
A synthetic method description.`),make('results','sections/results.tex',String.raw`\section{Results}
Synthetic results.`),make('references','references.bib','@article{example2026,title={Research fixture}}')]
const job={id:'layout-job',project_id:pid,source_revision:5,status:'succeeded',compiler:'pdflatex',attempts:1,max_attempts:2,cancel_requested:false,pdf_available:true,created_at:now}
async function fixture(page:Page,baseURL:string,activeCompile=false,failedCompile=false,fastMode=false){
 const origin=new URL(baseURL).origin
 expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/)
 let requests=0
 const running={...job,id:"layout-running",status:"running",pdf_available:false}
 let current=running
 await page.routeWebSocket('**/*',socket=>socket.close())
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  const api=url.pathname.startsWith('/api/v1/')&&(url.origin===origin||url.origin==='https://api.atoman.org')
  if(!api)return url.origin===origin&&!url.pathname.startsWith('/api/')?route.continue():route.abort()
  const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, OPTIONS, POST, PUT, DELETE','access-control-allow-headers':'content-type, x-csrf-token, authorization'}
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  const path=url.pathname.slice('/api/v1'.length)
  const ok=(data:unknown)=>route.fulfill({headers,json:{data}})
  if(path==='/auth/session')return route.fulfill({headers,json:{csrf_token:'fixture-csrf',user:{uuid:'layout-owner',username:'owner',email:'fixture@example.test',role:'user',onboarding_completed_at:now}}})
  if(path==='/site/access')return route.fulfill({headers,json:{}})
  if(path==='/papers/access')return ok({allowed:true})
  if(path==='/papers/projects')return ok([project,{...project,id:'fixture-two',name:'Manuscript revision notes',head_revision:2,access_role:'editor'}])
  if(path===prefix)return ok(project)
  if(path===prefix+'/files')return ok(files.map(f=>({...f,project_head_revision:5,content:url.searchParams.get('include')==='content'?f.content:''})))
  const f=files.find(f=>path===prefix+'/files/'+f.id)
  if(f){expect(route.request().method()).toBe('GET');return ok({...f,project_head_revision:5})}
  if(path===prefix+'/ai/suggestions'){const body=route.request().postDataJSON();expect(body).toMatchObject({api_key:'synthetic-prism-model-key',task:'revise',file_id:'main',base_revision:1,consent:true,context:[]});return ok({text:body.source.replace('Scientific workflows','Research workflows'),model:'gpt-4.1-mini',input_tokens:1,output_tokens:1})}
  if(path===prefix+'/ai/models'){expect(route.request().postDataJSON().api_key).toBe('synthetic-prism-model-key');return ok({models:['gpt-4.1-mini','provider/chat'],resolved_base_url:'https://api.openai.com/v1'})}
  if(path===prefix+'/ai/capability')return ok({enabled:true,base_urls:['https://api.openai.com/v1'],custom_base_urls:true,model_discovery:true,max_source_bytes:49152,max_context_bytes:98304,max_extra_files:4,project_edits:true,max_history_turns:6,max_history_bytes:16384})
  if(path===prefix+'/files/main/collaboration')return ok({enabled:false})
  if(path===prefix+'/compile-capability')return ok({enabled:true,pdf_available:true,compilers:['pdflatex','xelatex'],fast_preview:fastMode})
  if(fastMode&&path===prefix+'/compiles'&&route.request().method()==='POST'){
   const body=route.request().postDataJSON()
   const mode=body.compile_mode==='fast'?'fast':'full'
   return ok({...job,id:'layout-'+mode,compile_mode:mode})
  }
  if(fastMode&&/^\/compiles\/(layout-fast|layout-full)\/pdf$/.test(path.slice(prefix.length)))return route.fulfill({headers,contentType:'application/pdf',body:fixturePDF()})
  if(path===prefix+'/compiles')return ok(activeCompile?[current,job]:failedCompile?[{...job,id:'failed-fixture',status:'failed',pdf_available:false,source_revision:5,failure_code:'compile_failed',created_at:'2026-11-27T00:00:00Z',started_at:now,finished_at:'2026-11-26T00:01:12Z',diagnostics:[{tool:'latex',file:'main.tex',line:4,message:'Undefined control sequence.'}]},job,{...job,id:'older-failed',status:'failed',source_revision:4,pdf_available:false,failure_code:'compile_failed',created_at:'2026-11-25T00:00:00Z',diagnostics:[{tool:'bibtex',message:"I couldn't open database file."}]}]:[job])
  if(path===prefix+'/compiles/layout-running'){
   if(route.request().method()==='DELETE')current={...running,status:'cancelled',cancel_requested:true}
   return ok(current)
  }
  if(path===prefix+'/compiles/layout-job/pdf'){requests++;return route.fulfill({headers,contentType:'application/pdf',body:fixturePDF()})}
  return ok({items:[],total:0})
 })
 return ()=>requests
}
async function noPageOverflow(page:Page){
 const dimensions=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}))
 expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width+2)
}

test('four-icon rail and fixed outline share the left dock; AI opens right of the PDF',async({page,baseURL},info)=>{
 test.setTimeout(60000)
 await page.setViewportSize({width:1600,height:960})
 const requests=await fixture(page,baseURL!)
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:25000})
 await expect(page.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true')
 const rail=page.getByRole('navigation',{name:'项目工具'})
 const left=page.getByRole('complementary',{name:'论文文件'})
 const outline=page.getByRole('region',{name:'论文结构大纲'})
 const editor=page.getByLabel('源码编辑',{exact:true})
 const pdf=page.getByRole('complementary',{name:'编译预览'})
 await expect(rail.getByRole('button')).toHaveCount(4)
 await expect(outline).toBeVisible()
 await expect(outline.getByText('Introduction',{exact:true})).toBeVisible()
 await outline.getByRole('button',{name:'读取全项目大纲',exact:true}).click()
 await expect(outline.getByText('Method',{exact:true})).toBeVisible()
 await expect(left.locator('img')).not.toHaveCount(0)
 await rail.getByRole('button',{name:'全项目搜索',exact:true}).click()
 await expect(left.getByPlaceholder('查找文本…')).toBeVisible()
 await left.getByRole('button',{name:'正则表达式',exact:true}).click()
 await left.getByPlaceholder('查找文本…').fill('Scientific\\s+workflows')
 await expect(left.getByText('1 处匹配',{exact:true})).toBeVisible()
 await expect(outline).toBeVisible()
 await expect(pdf).toBeVisible()
 await rail.getByRole('button',{name:'资源管理器'}).click()
 await expect(left.getByText('资源管理器',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 const ai=page.getByRole('complementary',{name:'AI 论文助手'})
 await expect(ai).toBeVisible()
 await expect(ai.getByRole('button',{name:'连接 AI 模型',exact:true})).toBeVisible()
 await expect(ai.getByLabel('AI API Key')).toBeHidden()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 const settings=page.getByRole('dialog',{name:'设置'})
 await expect(settings.getByLabel('AI API Key')).toBeVisible()
 await settings.getByLabel('AI API Key').fill('synthetic-prism-model-key')
 await expect(settings.getByLabel('AI 模型')).toBeVisible()
 await settings.getByRole('button',{name:'获取模型列表',exact:true}).click()
 await expect(settings.getByLabel('可用模型')).toBeVisible()
 await expect(settings).toBeVisible()
 await expect(settings.getByText('长期保存 API 配置')).toBeVisible()
 await settings.getByRole('button',{name:/^(保存并使用|仅本次使用)$/}).click()
 await expect(settings).toBeHidden()
 await expect(ai.getByLabel('AI 修改指令')).toBeVisible()
 await ai.getByRole('button',{name:'模型设置',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue('synthetic-prism-model-key')
 await settings.getByRole('button',{name:'关闭',exact:true}).click()
 await expect(settings).toBeHidden()
 await ai.getByLabel('AI 修改指令').fill('润色当前文件')
 await ai.getByRole('button',{name:'发送',exact:true}).click()
 await expect(ai.getByRole('button',{name:'查看源码差异'})).toBeVisible()
 await ai.getByRole('button',{name:'查看源码差异'}).click()
 await expect(editor.locator('.cm-ai-addition')).toBeVisible()
 await expect(editor.locator('.cm-ai-removal')).toBeVisible()
 await ai.getByRole('button',{name:'丢弃',exact:true}).click()
 await expect(editor.locator('.cm-ai-addition')).toHaveCount(0)
 await expect(editor.locator('.cm-content')).toContainText('Scientific workflows')
 const e=(await editor.boundingBox())!,p=(await pdf.boundingBox())!,a=(await ai.boundingBox())!
 expect(p.x).toBeGreaterThanOrEqual(e.x+e.width-2)
 expect(a.x).toBeGreaterThanOrEqual(p.x+p.width-2)
 expect(Math.abs(e.y-a.y)).toBeLessThanOrEqual(3)
 expect(a.width).toBeGreaterThanOrEqual(260)
 expect(requests()).toBe(1)
 await noPageOverflow(page)
 await page.screenshot({path:info.outputPath('prism-desktop.png')})
 await ai.getByRole('button',{name:'关闭 AI'}).click()
 await expect(ai).toHaveCount(0)
 await expect(pdf).toBeVisible()
 expect(requests()).toBe(1)
 await rail.getByRole('button',{name:'设置',exact:true}).click()
 await expect(page.getByRole('dialog',{name:'设置'})).toBeVisible()
})
test('phone keeps file drawer and editor usable',async({page,baseURL},info)=>{
 test.setTimeout(60000)
 await page.setViewportSize({width:390,height:844})
 await fixture(page,baseURL!)
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:25000})
 const left=page.getByRole('complementary',{name:'论文文件'})
 const editor=page.getByLabel('源码编辑',{exact:true})
 await expect(left).toBeHidden()
 await expect(editor).toBeVisible()
 await page.getByRole('button',{name:'资源管理器',exact:true}).click()
 await expect(left).toBeVisible()
 await expect(page.getByRole('region',{name:'论文结构大纲'})).toBeVisible()
 await noPageOverflow(page)
 await page.screenshot({path:info.outputPath('prism-mobile-files.png')})
 await page.getByRole('button',{name:'关闭文件面板',exact:true}).click()
 await expect(left).toBeHidden()
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await expect(page.getByRole('complementary',{name:'AI 论文助手'})).toBeVisible()
 await noPageOverflow(page)
 await page.screenshot({path:info.outputPath('prism-mobile-ai.png')})
})

test('normal AI settings allow choosing a model and restoring its encrypted profile after reload',async({page,baseURL})=>{
 test.setTimeout(60000)
 const key='synthetic-prism-model-key',passphrase='synthetic-prism-vault-passphrase'
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!)
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:25000})
 const ai=page.getByRole('complementary',{name:'AI 论文助手'})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 const settings=page.getByRole('dialog',{name:'设置'})
 await expect(settings.getByLabel('AI 模型')).toBeVisible()
 await settings.getByLabel('AI API Key').fill(key)
 await settings.getByRole('button',{name:'获取模型列表',exact:true}).click()
 await settings.getByRole('button',{name:'可用模型',exact:true}).click()
 await settings.getByRole('option',{name:'provider/chat',exact:true}).click()
 await expect(settings).toBeVisible()
 const vault=settings.locator('.paper-ai-vault')
 await settings.getByText('使用时保存在此浏览器（无需重复输入密钥）',{exact:true}).click()
 await vault.locator('summary').click()
 await expect(vault.getByLabel('保险库口令')).toBeVisible()
 await vault.getByLabel('保险库口令').fill(passphrase)
 await vault.getByRole('button',{name:'创建并保存当前配置',exact:true}).click()
 await expect(vault).toContainText('API 配置已加密保存')
 expect(await page.evaluate(({key,passphrase})=>{
   const raw=localStorage.getItem('atoman.papers.ai-vault.v1:layout-owner')||''
   return !!raw&&!raw.includes(key)&&!raw.includes(passphrase)&&!raw.includes('provider/chat')
 },{key,passphrase})).toBe(true)
 await settings.getByRole('button',{name:/^(保存并使用|仅本次使用)$/}).click()
 await expect(settings).toBeHidden()
 await page.reload()
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:25000})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue('')
 await vault.locator('summary').click()
 await vault.getByLabel('保险库口令').fill(passphrase)
 await vault.getByRole('button',{name:'解锁保险库',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue(key)
 await expect(settings.getByLabel('AI 模型')).toHaveValue('provider/chat')
 await expect(settings).toBeVisible()
 await settings.getByRole('button',{name:/^(保存并使用|仅本次使用)$/}).click()
 await expect(ai.getByLabel('AI 修改指令')).toBeVisible()
 await expect(ai).toContainText('provider/chat')
})

test('chat composer stays at the bottom and accepts an idle suggestion with Tab without sending',async({page,baseURL})=>{
 test.setTimeout(60000)
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!)
 const requests:Record<string,unknown>[]=[]
 await page.route('**/ai/suggestions',async route=>{
  const body=route.request().postDataJSON();requests.push(body)
  expect(body.task).toBe('explain');expect(body.consent).toBe(true)
  await new Promise(resolve=>setTimeout(resolve,300))
  return route.fulfill({json:{data:{text:requests.length===1?'**Key finding**\n\n- First explanation\n\n![external](https://example.invalid/track.png)<img src="https://example.invalid/track2.png" onerror="alert(1)">':'Follow-up explanation',model:'gpt-4.1-mini'}}})
 })
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:25000})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 const ai=page.getByRole('complementary',{name:'AI 论文助手'})
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 const settings=page.getByRole('dialog',{name:'设置'})
 await settings.getByLabel('AI API Key').fill('synthetic-prism-model-key')
 await settings.getByLabel('AI 模型').fill('gpt-4.1-mini')
 await settings.getByRole('button',{name:/^(保存并使用|仅本次使用)$/}).click()
 const composer=ai.locator('.paper-ai__composer'),log=ai.getByRole('log',{name:'论文对话'}),input=ai.getByLabel('AI 修改指令')
 await expect(log.getByText('和你的论文对话')).toBeVisible()
 const accept=composer.getByRole('button',{name:'接受提示词建议',exact:true})
 await expect(accept).toBeVisible()
 await expect(input).toHaveValue('')
 const idleText=await input.getAttribute('placeholder')
 expect(idleText).toBeTruthy()
 await input.fill('公式')
 await expect(accept).toHaveCount(0)
 await expect(input).toHaveAttribute('placeholder','给 AI 发消息…')
 await input.press('Tab')
 await expect(input).toHaveValue('公式')
 await input.fill('')
 await input.press('Tab')
 await expect(input).toHaveValue(idleText!)
 await expect(accept).toHaveCount(0)
 expect(requests).toHaveLength(0)
 await input.fill('解释当前论文')
 await composer.getByRole('button',{name:'发送',exact:true}).click()
 await expect(log.getByText('解释当前论文',{exact:true})).toBeVisible()
 await expect(log.locator('strong').filter({hasText:'Key finding'})).toBeVisible()
 await expect(log.locator('img,iframe,[onerror],a[href]')).toHaveCount(0)
 await expect(ai.locator('.paper-ai__result')).toHaveCount(0)
 await expect(input).toHaveValue('')
 await expect(accept).toBeVisible()
 await expect(input).toHaveAttribute('placeholder',/结合刚才的回答/)
 await input.focus()
 await input.press('Tab')
 await expect(input).toHaveValue(/结合刚才的回答/)
 expect(requests).toHaveLength(1)
 await composer.getByRole('button',{name:'发送',exact:true}).click()
 await expect(log.getByText('Follow-up explanation',{exact:true})).toBeVisible()
 expect(requests).toHaveLength(2)
 expect(requests[1]?.history).toEqual([expect.objectContaining({task:'explain',instruction:'解释当前论文'})])
 await expect(log.locator('.paper-ai__chat-user')).toHaveCount(2)
 const panel=(await ai.boundingBox())!,box=(await composer.boundingBox())!
 expect(box.y+box.height).toBeLessThanOrEqual(panel.y+panel.height+2)
 expect(panel.y+panel.height-box.y-box.height).toBeLessThan(30)
 await noPageOverflow(page)
})


test('paper workspace excludes the global footer and page scrollbar after idle shell hydration',async({page,baseURL})=>{
 test.setTimeout(40000)
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!)
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:25000})
 // Deferred shell normally mounts its footer at about eight seconds. Wait
 // for the full idle budget so the check cannot pass merely due to laziness.
 await page.waitForTimeout(8500)
 await expect(page.locator('.site-footer')).toHaveCount(0)
 await expect(page.getByTestId('shortcut-hints-trigger')).toHaveCount(0)
 const bounds=await page.evaluate(()=>({height:document.documentElement.clientHeight,scroll:document.documentElement.scrollHeight,bottom:document.querySelector('.papers-workspace')!.getBoundingClientRect().bottom}))
 expect(bounds.scroll).toBeLessThanOrEqual(bounds.height+2)
 expect(Math.abs(bounds.bottom-bounds.height)).toBeLessThanOrEqual(2)
})


test('device API configurations survive reload and support named profiles, model and real effort selection',async({page,baseURL})=>{
 test.setTimeout(150000)
 const key='synthetic-device-api-key'
 const calls:Record<string,unknown>[]=[]
 const origin=new URL(baseURL!).origin
 const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, OPTIONS, POST','access-control-allow-headers':'content-type, x-csrf-token, authorization'}
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!)
 await page.route('**/ai/capability',route=>route.fulfill({headers,json:{data:{enabled:true,base_urls:['https://api.openai.com/v1'],custom_base_urls:true,model_discovery:true,automatic_protocol:true,reasoning_effort:true,max_source_bytes:49152,max_context_bytes:98304,max_extra_files:4,max_history_turns:6,max_history_bytes:16384,project_edits:true}}}))
 await page.route('**/ai/models',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204})
  const body=route.request().postDataJSON()
  return route.fulfill({headers,json:{data:{models:['gpt-6.1-sol','gpt-6.2-sol'],resolved_base_url:body.base_url}}})
 })
 await page.route('**/ai/suggestions',route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204})
  const body=route.request().postDataJSON()
  calls.push(body)
  return route.fulfill({headers,json:{data:{text:'A valid answer.',model:body.model}}})
 })
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:60000})
 const ai=page.getByRole('complementary',{name:'AI 论文助手'}),settings=page.getByRole('dialog',{name:'设置'})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 await settings.getByLabel('API 配置名称').fill('Research models')
 await settings.getByLabel('AI API 地址').fill('https://provider.example.net/v1')
 await settings.getByLabel('AI API Key').fill(key)
 await settings.getByRole('button',{name:'获取模型列表',exact:true}).click()
 await settings.getByRole('button',{name:'可用模型',exact:true}).click()
 await settings.getByRole('option',{name:'gpt-6.1-sol',exact:true}).click()
 await expect(settings.getByLabel('API 接口协议')).toHaveCount(0)
 await settings.getByRole('button',{name:/^(保存并使用|仅本次使用)$/}).click()
 await expect(settings).toBeHidden({timeout:20000})
 await ai.getByRole('button',{name:'对话模型',exact:true}).click()
 await ai.getByRole('option',{name:'gpt-6.2-sol',exact:true}).click()
 await expect(ai.getByLabel('对话模型')).toBeEnabled({timeout:15000})
 await ai.getByRole('button',{name:'推理强度',exact:true}).click()
 await ai.getByRole('option',{name:'高',exact:true}).click()
 await expect(ai.getByLabel('推理强度')).toBeEnabled({timeout:15000})
 expect(calls).toHaveLength(0)
 const encrypted=await page.evaluate(async key=>{
  const row=await new Promise<any>((resolve,reject)=>{
   const request=indexedDB.open('atoman-papers-ai-profiles-v1',1)
   request.onerror=()=>reject(new Error('read failed'))
   request.onsuccess=()=>{
    const db=request.result,r=db.transaction('accounts','readonly').objectStore('accounts').get('layout-owner')
    r.onsuccess=()=>{resolve(r.result);db.close()};r.onerror=()=>reject(new Error('read failed'))
   }
  })
  const stored=JSON.stringify(row)
  return !!row&&!row.key.extractable&&row.cipher instanceof ArrayBuffer&&!stored.includes(key)&&!Object.values(localStorage).some(v=>typeof v==='string'&&v.includes(key))
 },key)
 expect(encrypted).toBe(true)
 await page.reload()
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:60000})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await expect(ai.getByLabel('对话模型')).toContainText('gpt-6.2-sol')
 await expect(ai.getByLabel('推理强度')).toContainText('高')
 await ai.getByLabel('AI 修改指令').fill('解释当前论文')
 await ai.getByRole('button',{name:'发送',exact:true}).click()
 await expect(ai.getByRole('log')).toContainText('A valid answer.',{timeout:20000})
 expect(calls[0]).toMatchObject({api_key:key,base_url:'https://provider.example.net/v1',model:'gpt-6.2-sol',reasoning_effort:'high'})
 await ai.getByRole('button',{name:'对话模型',exact:true}).click()
 await ai.getByRole('option',{name:'gpt-6.1-sol',exact:true}).click()
 await expect(ai.getByLabel('对话模型')).toBeEnabled()
 await expect(ai.getByRole('log')).toContainText('A valid answer.')
 await ai.getByRole('button',{name:'模型设置',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue(key)
 await expect(settings.getByLabel('API 配置名称')).toHaveValue('Research models')
 await settings.getByRole('button',{name:'新增配置',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue('')
 await settings.getByLabel('API 配置名称').fill('Second provider')
 await settings.getByLabel('AI API 地址').fill('https://second.example.net/v1')
 await settings.getByLabel('AI API Key').fill('synthetic-second-key')
 await settings.getByLabel('AI 模型').fill('gpt-4o')
 await settings.getByRole('button',{name:/^(保存并使用|仅本次使用)$/}).click()
 await expect(settings).toBeHidden()
 await ai.getByRole('button',{name:'模型设置',exact:true}).click()
 await settings.getByRole('button',{name:'已保存的服务',exact:true}).click()
 await settings.getByRole('option',{name:'Research models · provider.example.net',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue(key)
 await settings.getByRole('button',{name:'删除此配置',exact:true}).click()
 await settings.getByRole('button',{name:'确认删除',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue('')
 await settings.getByRole('button',{name:'已保存的服务',exact:true}).click()
 await expect(settings.getByRole('option',{name:'Research models · provider.example.net',exact:true})).toHaveCount(0)
 await expect(settings.getByRole('option',{name:'Second provider · second.example.net',exact:true})).toBeVisible()
})

test('streamed chat and encrypted project history survive reload and support multiple conversations',async({page,baseURL})=>{
 test.setTimeout(150000)
 const origin=new URL(baseURL!).origin
 const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, OPTIONS, POST','access-control-allow-headers':'content-type, x-csrf-token, authorization'}
 const requests:Record<string,unknown>[]=[]
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!)
 await page.route('**/ai/capability',route=>route.fulfill({headers,json:{data:{enabled:true,base_urls:['https://api.openai.com/v1'],custom_base_urls:true,model_discovery:true,streaming_chat:true,reasoning_effort:true,max_source_bytes:49152,max_context_bytes:98304,max_extra_files:4,max_history_turns:6,max_history_bytes:16384,project_edits:true}}}))
 await page.route('**/ai/suggestions',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204})
  expect(route.request().headers().accept).toBe('text/event-stream')
  const req=route.request().postDataJSON();requests.push(req)
  const text='Response number '+requests.length
  const frame=(v:unknown)=>'data: '+JSON.stringify(v)+'\n\n'
  return route.fulfill({headers,contentType:'text/event-stream; charset=utf-8',body:frame({type:'delta',text:'Response number '})+frame({type:'delta',text:String(requests.length)})+frame({type:'completed',result:{text,model:req.model}})})
 })
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:60000})
 const ai=page.getByRole('complementary',{name:'AI 论文助手'}),settings=page.getByRole('dialog',{name:'设置'})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 await settings.getByLabel('AI API Key').fill('synthetic-prism-model-key')
 await settings.getByLabel('AI 模型').fill('gpt-4.1-mini')
 await settings.getByRole('button',{name:'保存并使用',exact:true}).click()
 await expect(settings).toBeHidden()
 await ai.getByRole('button',{name:'会话历史',exact:true}).click()
 const panel=ai.getByRole('region',{name:'会话历史管理'})
 await panel.getByText('在本机保存会话',{exact:true}).click()
 await expect(panel).toContainText('已开启本机历史保存。')
 await panel.getByRole('button',{name:'关闭',exact:true}).click()
 const input=ai.getByLabel('AI 修改指令')
 await input.fill('解释当前论文')
 await ai.getByRole('button',{name:'发送',exact:true}).click()
 await expect(ai.getByRole('log')).toContainText('Response number 1')
 await expect(ai.getByRole('button',{name:'新对话',exact:true})).toBeEnabled()
 await ai.getByRole('button',{name:'新对话',exact:true}).click()
 await expect(ai.getByRole('log')).not.toContainText('Response number 1')
 await input.fill('解释实验结果')
 await ai.getByRole('button',{name:'发送',exact:true}).click()
 await expect(ai.getByRole('log')).toContainText('Response number 2')
 await expect(ai.getByRole('button',{name:'新对话',exact:true})).toBeEnabled()
 expect(requests[1]?.history).toBeUndefined()
 // The persisted record must contain ciphertext, not plaintext manuscript
 // dialogue or an extractable browser key.
 const encrypted=await page.evaluate(async()=>{
  const rows=await new Promise<any[]>((resolve,reject)=>{
   const req=indexedDB.open('atoman-papers-ai-chat-history-v1',1)
   req.onerror=()=>reject(Error('History read failed'))
   req.onsuccess=()=>{const db=req.result,r=db.transaction('threads','readonly').objectStore('threads').getAll();r.onsuccess=()=>{resolve(r.result);db.close()};r.onerror=()=>reject(Error('History read failed'))}
  })
  return rows.length===1&&!rows[0].key.extractable&&rows[0].cipher instanceof ArrayBuffer&&!JSON.stringify(rows).includes('Response number')
 })
 expect(encrypted).toBe(true)
 await page.reload()
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:60000})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await expect(ai.getByRole('log')).toContainText('Response number 2')
 await ai.getByRole('button',{name:'会话历史',exact:true}).click()
 await panel.getByRole('button',{name:'解释当前论文',exact:true}).click()
 await expect(ai.getByRole('log')).toContainText('Response number 1')
 await expect(ai.getByRole('log')).not.toContainText('Response number 2')
 await ai.getByRole('button',{name:'会话历史',exact:true}).click()
 const row=panel.locator('.paper-ai__history-item').filter({hasText:'解释当前论文'})
 await row.getByRole('button',{name:'重命名会话',exact:true}).click()
 await panel.getByLabel('会话名称').fill('研究方法分析',{timeout:15000})
 await panel.getByRole('button',{name:'保存名称',exact:true}).click({timeout:15000})
 await expect(panel.getByRole('button',{name:'研究方法分析',exact:true})).toBeVisible()
 const renamed=panel.locator('.paper-ai__history-item').filter({hasText:'研究方法分析'})
 await renamed.getByRole('button',{name:'删除会话',exact:true}).click()
 await renamed.getByRole('button',{name:'确认删除',exact:true}).click()
 await expect(panel.getByRole('button',{name:'研究方法分析',exact:true})).toHaveCount(0)
 await expect(panel.getByRole('button',{name:'解释实验结果',exact:true})).toBeVisible()
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows')
})

test('compile repair uses current project snapshots instead of old content ETags',async({page,baseURL})=>{
 test.setTimeout(90000)
 const origin=new URL(baseURL!).origin
 const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, OPTIONS, POST','access-control-allow-headers':'content-type, x-csrf-token, authorization'}
 let head=5,reads=0,posts=0,opened=false
 const current=()=>files.map(f=>({...f,project_head_revision:head}))
 const failure={...job,id:'failed-context-fixture',status:'failed',source_revision:7,failure_code:'compile_failed',pdf_available:false,created_at:'2026-11-27T00:00:00Z',diagnostics:[{tool:'latex',file:'sections/method.tex',line:2,message:'Undefined control sequence.'}]}
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!)
 await page.route('**/papers/projects/'+pid,route=>route.fulfill({headers,json:{data:{...project,head_revision:head}}}))
 await page.route(url=>url.pathname.endsWith('/papers/projects/'+pid+'/files'),route=>{
  const url=new URL(route.request().url())
  const include=url.searchParams.get('include')==='content'
  if(include)reads++
  return route.fulfill({headers,json:{data:current().map(f=>({...f,content:include?f.content:''}))}})
 })
 await page.route('**/papers/projects/'+pid+'/files/*',route=>{
  const f=files.find(f=>new URL(route.request().url()).pathname.endsWith('/files/'+f.id))
  if(!f)return route.fallback()
  if(route.request().method()!=='GET')return route.fallback()
  if(opened){
   // A prior content-only ETag cache can return an old project head. AI
   // preparation must not consult these individual file envelopes.
   return route.fulfill({headers,json:{data:{...f,project_head_revision:5}}})
  }
  return route.fulfill({headers,json:{data:{...f,project_head_revision:head}}})
 })
 await page.route(url=>url.pathname.endsWith('/papers/projects/'+pid+'/compiles'),route=>route.request().method()==='GET'?route.fulfill({headers,json:{data:[failure,job]}}):route.fallback())
 head=7
 await page.route('**/papers/projects/'+pid+'/ai/suggestions',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204})
  posts++
  const req=route.request().postDataJSON()
  expect(req).toMatchObject({task:'project',project_revision:7,consent:true,file_id:'main'})
  expect(req.instruction).toContain('Undefined control sequence.')
  expect(req.context).toEqual(expect.arrayContaining([{file_id:'method',revision:1}]))
  return route.fulfill({headers,json:{data:{text:'Repair proposal',model:req.model,project_revision:7,edits:[]}}})
 })
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:45000})
 const ai=page.getByRole('complementary',{name:'AI 论文助手'}),settings=page.getByRole('dialog',{name:'设置'})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 await settings.getByLabel('AI API Key').fill('synthetic-context-key')
 await settings.getByLabel('AI 模型').fill('gpt-4.1-mini')
 await settings.getByText('使用时保存在此浏览器（无需重复输入密钥）',{exact:true}).click()
 await settings.getByRole('button',{name:'仅本次使用',exact:true}).click()
 await expect(settings).toBeHidden()
 opened=true
 const before=reads
 await ai.getByLabel('AI 修改指令').fill('修复编译错误')
 await ai.getByRole('button',{name:'发送',exact:true}).click()
 const preview=ai.locator('[aria-label="本次发送范围"]')
 await expect(preview).toContainText('sections/method.tex')
 await expect(preview).toContainText('本轮编译诊断')
 expect(posts).toBe(0)
 expect(reads).toBe(before+1)
 await preview.getByRole('button',{name:'确认发送',exact:true}).click()
 await expect(ai).toContainText('Repair proposal')
 expect(posts).toBe(1)
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows')
})
