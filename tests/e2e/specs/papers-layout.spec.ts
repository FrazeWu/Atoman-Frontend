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
   if(route.request().method()==='DELETE')current={...running,status:'canceled',cancel_requested:true}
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
async function chooseLayout(page:Page,name:string){
 await page.locator('summary[aria-label="布局"]').click()
 await page.getByRole('button',{name,exact:true}).click()
}
async function projectAction(page:Page,name:string){
 await page.locator('summary[aria-label="更多项目操作"]').click()
 await page.getByRole('button',{name,exact:true}).click()
}
test('desktop panels use independent space, preserve the loaded PDF, and remember resized widths',async({page,baseURL},info)=>{
 test.setTimeout(90000)
 await page.setViewportSize({width:1600,height:960})
 const requests=await fixture(page,baseURL!)
 await page.goto('/papers')
 const project=page.getByRole('link',{name:/Reliable AI for Scientific Research/})
 await expect(project).toBeVisible({timeout:45000})
 await expect(page.getByRole('region',{name:'我的论文项目'})).toBeVisible()
 await noPageOverflow(page)
 await project.click()
 const editor=page.getByLabel('源码编辑',{exact:true}),pdf=page.getByRole('complementary',{name:'编译预览'}),files=page.getByRole('complementary',{name:'论文文件'})
 await expect(editor.locator('.cm-content')).toContainText('Scientific workflows',{timeout:45000})
 await expect(pdf.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true',{timeout:30000})
 const old=(await editor.boundingBox())!
 expect(old.height).toBeGreaterThan(450);expect(old.width).toBeGreaterThan(300)
 await files.locator('summary[aria-label="更多文件操作"]').click()
 await files.getByRole('button',{name:'文献导入',exact:true}).click()
 await expect(page.getByRole('region',{name:'参考文献',exact:true})).toBeVisible()
 await expect(editor).toBeVisible()
 await page.getByRole('region',{name:'参考文献',exact:true}).getByRole('button',{name:'关闭',exact:true}).click()
 await expect(pdf).toBeVisible()
 expect(requests()).toBe(1)
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 const ai=page.getByRole('complementary',{name:'AI 论文助手'})
 await expect(ai).toBeVisible()
 const eb=(await editor.boundingBox())!,pb=(await pdf.boundingBox())!,ab=(await ai.boundingBox())!
 expect(pb.x).toBeGreaterThanOrEqual(eb.x+eb.width-2)
 expect(ab.x).toBeGreaterThanOrEqual(pb.x+pb.width-2)
 expect(Math.abs(eb.y-ab.y)).toBeLessThanOrEqual(3)
 expect(requests()).toBe(1)
 if(process.env.PAPERS_LAYOUT_SCREENSHOTS)await page.screenshot({path:info.outputPath('desktop-ai.png')})
 const resize=page.getByRole('separator',{name:'调整 AI 面板宽度'})
 const aiInitial=Number(await resize.getAttribute('aria-valuenow'))
 await resize.focus();await page.keyboard.press('ArrowLeft')
 await expect(resize).toHaveAttribute('aria-valuenow',String(aiInitial+16))
 const handle=(await resize.boundingBox())!
 await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2)
 await page.mouse.down();await page.mouse.move(handle.x+handle.width/2-32,handle.y+handle.height/2,{steps:6});await page.mouse.up()
 await expect(resize).toHaveAttribute('aria-valuenow',String(aiInitial+48))
 await resize.dblclick();await expect(resize).toHaveAttribute('aria-valuenow','340')
 await ai.getByRole('button',{name:'关闭 AI',exact:true}).click()
 const divider=page.getByRole('separator',{name:'调整文件栏宽度'})
 const initial=Number(await divider.getAttribute('aria-valuenow'))
 await divider.focus();await page.keyboard.press('ArrowRight')
 await expect(divider).toHaveAttribute('aria-valuenow',String(initial+16))
 await page.reload()
 await expect(divider).toHaveAttribute('aria-valuenow',String(initial+16),{timeout:45000})
 await divider.dblclick()
 await noPageOverflow(page)
 await page.setViewportSize({width:1024,height:768})
 await expect(editor).toBeVisible()
 await noPageOverflow(page)
})
test('phone displays one work area, a file drawer, and accessible secondary tools',async({page,baseURL},info)=>{
 test.setTimeout(90000)
 await page.setViewportSize({width:390,height:844})
 await fixture(page,baseURL!)
 await page.goto('/papers')
 const project=page.getByRole('link',{name:/Reliable AI for Scientific Research/})
 await expect(project).toBeVisible({timeout:45000})
 await noPageOverflow(page)
 await project.click()
 const editor=page.getByLabel('源码编辑',{exact:true}),pdf=page.getByRole('complementary',{name:'编译预览'}),files=page.getByRole('complementary',{name:'论文文件'})
 await expect(editor.locator('.cm-content')).toContainText('Scientific workflows',{timeout:45000})
 await expect(editor).toBeVisible();await expect(pdf).toBeHidden();await expect(files).toBeHidden()
 expect((await editor.boundingBox())!.width).toBeGreaterThan(340)
 await page.getByRole('button',{name:'资源管理器',exact:true}).click()
 await expect(files).toBeVisible()
 await files.getByRole('button',{name:'关闭文件面板',exact:true}).click()
 await expect(files).toBeHidden()
 await projectAction(page,'投稿检查')
 const tools=page.getByRole('region',{name:'投稿检查',exact:true})
 await expect(tools).toBeVisible()
 await tools.getByRole('button',{name:'检查当前保存版本'}).click()
 await expect(tools).toContainText('项目 v5')
 await tools.getByRole('button',{name:'关闭',exact:true}).click()
 await expect(editor).toBeVisible()
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 const ai=page.getByRole('complementary',{name:'AI 论文助手'})
 await expect(ai).toBeVisible()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 const settings=page.getByRole('dialog',{name:'设置'})
 await settings.getByLabel('AI API Key').fill('synthetic-mobile-layout-key')
 await settings.getByLabel('AI 模型').fill('fixture-model')
 await settings.getByText('使用时保存在此浏览器（无需重复输入密钥）',{exact:true}).click()
 await settings.getByRole('button',{name:'仅本次使用',exact:true}).click()
 await expect(settings).toBeHidden()
 await ai.getByLabel('AI 修改指令').fill('Synthetic mobile draft')
 await noPageOverflow(page)
 if(process.env.PAPERS_LAYOUT_SCREENSHOTS)await page.screenshot({path:info.outputPath('mobile-ai.png')})
 await ai.getByRole('button',{name:'关闭 AI',exact:true}).click()
 await chooseLayout(page,'预览')
 await expect(pdf).toBeVisible()
 await expect(pdf.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true',{timeout:30000})
 await chooseLayout(page,'源码')
 await expect(editor).toBeVisible()
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await expect(ai).toBeVisible()
 await ai.getByRole('button',{name:'模型设置',exact:true}).click()
 await expect(settings.getByLabel('AI API Key')).toHaveValue('synthetic-mobile-layout-key')
 await settings.getByRole('button',{name:'关闭',exact:true}).click()
 await noPageOverflow(page)
})
test('activity rail, quick open, tabs and focus mode retain the editor and independent PDF',async({page,baseURL})=>{
 test.setTimeout(90000)
 await page.setViewportSize({width:1600,height:960})
 const requests=await fixture(page,baseURL!)
 await page.goto('/papers/'+pid)
 const editor=page.getByLabel('源码编辑',{exact:true}),rail=page.getByRole('navigation',{name:'项目工具'}),tabs=page.getByRole('navigation',{name:'已打开文件'}),pdf=page.getByRole('complementary',{name:'编译预览'}),files=page.getByRole('complementary',{name:'论文文件'})
 await expect(editor.locator('.cm-content')).toContainText('Scientific workflows',{timeout:45000})
 await expect(pdf.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true',{timeout:30000})
 expect((await rail.boundingBox())!.width).toBeLessThan(60)
 await expect(tabs.getByRole('button',{name:'切换到 main.tex'})).toHaveAttribute('aria-current','page')
 await page.keyboard.press('Control+p')
 const dialog=page.getByRole('dialog',{name:'快速打开文件'})
 await expect(dialog).toBeVisible()
 const query=dialog.getByRole('textbox',{name:'快速搜索文件'})
 await query.fill('sections method');await query.press('Enter')
 await expect(dialog).toBeHidden()
 await expect(editor.locator('.cm-content')).toContainText('A synthetic method description.')
 await expect(tabs.getByRole('button',{name:'切换到 sections/method.tex'})).toHaveAttribute('aria-current','page')
 await tabs.getByRole('button',{name:'切换到 main.tex'}).click()
 await expect(editor.locator('.cm-content')).toContainText('Scientific workflows')
 await tabs.getByRole('button',{name:'关闭标签 sections/method.tex'}).click()
 await expect(tabs.getByRole('button',{name:'切换到 sections/method.tex'})).toHaveCount(0)
 const oldWidth=(await editor.boundingBox())!.width
 await chooseLayout(page,'专注模式')
 await expect(rail).toBeHidden();await expect(pdf).toBeHidden();await expect(files).toBeHidden()
 expect((await editor.boundingBox())!.width).toBeGreaterThan(oldWidth*1.5)
 await page.keyboard.press('Escape')
 await expect(pdf).toBeVisible();await expect(files).toBeVisible();await expect(rail).toBeVisible()
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 const ai=page.getByRole('complementary',{name:'AI 论文助手'})
 await expect(ai).toBeVisible()
 const resize=page.getByRole('separator',{name:'调整 AI 面板宽度'})
 const initial=Number(await resize.getAttribute('aria-valuenow'))
 await resize.focus();await page.keyboard.press('ArrowLeft')
 await expect(resize).toHaveAttribute('aria-valuenow',String(initial+16))
 await page.reload()
 await expect(editor.locator('.cm-content')).toContainText('Scientific workflows',{timeout:45000})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await expect(resize).toHaveAttribute('aria-valuenow',String(initial+16))
 await resize.dblclick()
 await ai.getByRole('button',{name:'关闭 AI',exact:true}).click()
 await expect(pdf).toBeVisible()
 await noPageOverflow(page)
})

test('compact PDF controls keep the reading area visible while compiling',async({page,baseURL},info)=>{
 test.setTimeout(90000)
 await page.setViewportSize({width:1366,height:900})
 await fixture(page,baseURL!,true)
 await page.goto('/papers/'+pid)
 const pdf=page.getByRole('complementary',{name:'编译预览'})
 const heading=pdf.locator('.papers-workspace__preview-heading')
 const toolbar=pdf.locator('.paper-pdf__toolbar')
 await expect(pdf.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true',{timeout:30000})
 await expect(heading).toContainText('编译中')
 await expect(heading).toContainText('预览为上次成功版本')
 for(const width of [1600,1366,1200,1024,390]){
  await page.setViewportSize({width,height:900})
  if(width===390){
   await expect(page.locator('.papers-workspace')).toHaveClass(/papers-workspace--compact/)
   await chooseLayout(page,'预览')
   await expect.poll(async()=>(await pdf.boundingBox())?.width??0).toBeGreaterThan(350)
  }else{
   await expect(page.locator('.papers-workspace')).not.toHaveClass(/papers-workspace--compact/)
   await expect(pdf).toBeVisible()
  }
  const bounds=await pdf.boundingBox()
  const h=await heading.boundingBox(),t=await toolbar.boundingBox()
  expect(h).not.toBeNull();expect(t).not.toBeNull()
  console.log('compact PDF metrics',JSON.stringify({viewport:width,panel:bounds!.width,heading:h!.height,toolbar:t!.height}))
  // The shared mobile select deliberately retains a 44px tap target.
  expect(h!.height+t!.height).toBeLessThanOrEqual(width===390?130:100)
  if(bounds!.width>=350)expect(t!.height).toBeLessThanOrEqual(width===390?52:40)
  await expect(pdf.getByRole('button',{name:'下载 PDF',exact:true})).toBeVisible()
  await expect(pdf.getByRole('button',{name:'取消任务',exact:true})).toBeVisible()
  for(const el of await toolbar.getByRole('button').all()){
   const r=await el.boundingBox()
   if(r){expect(r.x).toBeGreaterThanOrEqual(bounds!.x-1);expect(r.x+r.width).toBeLessThanOrEqual(bounds!.x+bounds!.width+1)}
  }
  await noPageOverflow(page)
  if(process.env.PAPERS_LAYOUT_SCREENSHOTS)await pdf.screenshot({path:info.outputPath('compact-pdf-'+width+'.png')})
 }
 await pdf.getByRole('button',{name:'取消任务',exact:true}).click()
 await expect(pdf.getByRole('button',{name:'取消任务',exact:true})).toHaveCount(0)
 await expect(pdf.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true')
})


test('the whole workbench uses compact chrome and preserves file, editor and AI actions',async({page,baseURL},info)=>{
 test.setTimeout(90000)
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!)
 await page.goto('/papers/'+pid)
 const root=page.locator('.papers-workspace'),header=root.locator('.papers-workspace__header'),files=root.getByRole('complementary',{name:'论文文件'}),source=root.getByLabel('源码编辑',{exact:true})
 await expect(source.locator('.cm-content')).toContainText('Scientific workflows',{timeout:45000})
 await expect(root.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true',{timeout:30000})
 const fileHeading=files.locator('.papers-workspace__explorer > .papers-workspace__files-heading')
 const tabs=source.locator('.papers-workspace__tabs'),editorHeading=source.locator('.papers-workspace__editor-header'),host=source.locator('.latex-editor-host'),editorTools=source.locator('.latex-editor-tools')
 for(const width of [1600,1440,1024]){
  await page.setViewportSize({width,height:900})
  await expect(root).not.toHaveClass(/papers-workspace--compact/)
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(50)
  expect((await fileHeading.boundingBox())!.height).toBeLessThanOrEqual(70)
  expect((await tabs.boundingBox())!.height+(await editorHeading.boundingBox())!.height).toBeLessThanOrEqual(75)
  expect((await editorTools.boundingBox())!.height).toBeLessThanOrEqual(40)
  expect((await host.boundingBox())!.height).toBeGreaterThan(450)
  const code=(await host.boundingBox())!,tools=(await editorTools.boundingBox())!
  expect(code.y+code.height).toBeLessThanOrEqual(tools.y+1)
  await noPageOverflow(page)
 }
 await page.setViewportSize({width:1440,height:900})
 await fileHeading.getByRole('button',{name:'新建文本文件',exact:true}).click()
 await expect(files.getByRole('textbox',{name:'新建文本文件',exact:true})).toBeVisible()
 await fileHeading.getByRole('button',{name:'新建文本文件',exact:true}).click()
 await expect(files.getByRole('textbox',{name:'新建文本文件',exact:true})).toBeHidden()
 await fileHeading.getByRole('button',{name:'上传文件',exact:true}).click()
 await expect(files.getByText('上传到目录（可选）')).toBeVisible()
 await fileHeading.getByRole('button',{name:'上传文件',exact:true}).click()
 await expect(files.getByText('上传到目录（可选）')).toBeHidden()
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 const ai=root.getByRole('complementary',{name:'AI 论文助手'})
 await expect(ai.getByRole('button',{name:'连接 AI 模型',exact:true})).toBeVisible()
 await ai.getByRole('button',{name:'高级工具',exact:true}).click()
 const status=ai.locator('.paper-ai__workbench')
 await expect(status).toContainText('拥有者审批')
 await ai.getByText(/流程 .*审批说明/).click()
 await expect(ai.locator('.paper-ai__workflow')).toHaveAttribute('open','')
 await ai.getByText(/流程 .*审批说明/).click()
 await ai.getByRole('button',{name:'任务',exact:true}).click()
 await ai.getByLabel('AI 修改指令').fill('Synthetic layout task')
 await ai.getByRole('button',{name:'返回对话',exact:true}).click()
 await expect(ai.getByLabel('AI 修改指令')).toHaveValue('Synthetic layout task')
 if(process.env.PAPERS_LAYOUT_SCREENSHOTS)await page.screenshot({path:info.outputPath('optimized-workbench.png')})
 await ai.getByRole('button',{name:'关闭 AI',exact:true}).click()
 await page.setViewportSize({width:390,height:844})
 await expect(root).toHaveClass(/papers-workspace--compact/)
 await expect(header).toBeVisible()
 await noPageOverflow(page)
 await chooseLayout(page,'预览')
 await expect(root.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true',{timeout:30000})
 await noPageOverflow(page)
})

test('adaptive player keeps the same native audio playing across Papers, focus, modal and browsing layouts',async({page,baseURL})=>{
 test.setTimeout(90000)
 await page.setViewportSize({width:1440,height:900})
 const origin=new URL(baseURL!).origin
 await fixture(page,baseURL!)
 const sampleRate=8000,seconds=90
 const wave=Buffer.alloc(44+sampleRate*seconds*2)
 wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8)
 wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22)
 wave.writeUInt32LE(sampleRate,24);wave.writeUInt32LE(sampleRate*2,28)
 wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(wave.length-44,40)
 await page.route('**/adaptive-player.wav',route=>route.fulfill({contentType:'audio/wav',body:wave}))
 await page.addInitScript(({origin})=>{
  const song={id:'adaptive-player-fixture',title:'Adaptive playback fixture',artist:'Synthetic audio',audio_url:origin+'/adaptive-player.wav',duration:90}
  localStorage.setItem('playbackState',JSON.stringify({song,queue:[song],currentTime:12,volume:.35}))
  const audios:HTMLAudioElement[]=[]
  Object.defineProperty(window,'__adaptiveAudioInstances',{value:audios})
  window.Audio=new Proxy(window.Audio,{construct(target,args){const a=Reflect.construct(target,args) as HTMLAudioElement;audios.push(a);return a}})
 },{origin})
 const html=page.locator('html')
 const mode=async(value:string,offset:string)=>{
  await expect(html).toHaveAttribute('data-player-presentation',value)
  await expect.poll(()=>html.evaluate(el=>getComputedStyle(el).getPropertyValue('--a-player-reserved-height').trim())).toBe(offset)
  await expect(page.locator('[data-player-mode="'+value+'"]')).toBeVisible({timeout:30000})
  if(value==='topbar'||value==='background')await expect(page.locator('.player-shell > .player:visible,.player-shell > .player-mini-window:visible')).toHaveCount(0)
 }
 const audioState=()=>page.evaluate(()=>{
  const audios=(window as any).__adaptiveAudioInstances as HTMLAudioElement[]
  const index=audios.findIndex(a=>a.src.includes('adaptive-player.wav')&&!a.paused)
  return {index,time:index<0?0:audios[index]!.currentTime}
 })
 await page.goto('/papers')
 await mode('full','68px')
 await page.locator('[data-player-mode="full"]').getByRole('button',{name:'播放',exact:true}).click()
 await expect.poll(async()=>(await audioState()).index,{timeout:20000}).toBeGreaterThanOrEqual(0)
 const before=await audioState()
 await page.getByRole('link',{name:/Reliable AI for Scientific Research/}).click()
 await expect(page.locator('.cm-content')).toContainText('Scientific workflows',{timeout:30000})
 await mode('topbar','0px')
 await expect.poll(async()=>(await audioState()).index).toBe(before.index)
 await page.getByRole('button',{name:'音乐播放控制',exact:true}).click()
 const panel=page.getByRole('region',{name:'当前音频播放'})
 await expect(panel).toBeVisible()
 await expect(panel).toContainText('Adaptive playback fixture')
 await expect(panel.getByLabel('音量')).toHaveValue('0.35')
 await panel.getByRole('button',{name:'关闭音乐控制'}).click()
 await projectAction(page,'快速打开文件')
 await expect(page.getByRole('dialog',{name:'快速打开文件'})).toBeVisible()
 await mode('background','0px')
 await expect(page.getByRole('button',{name:'音乐播放控制',exact:true})).toBeDisabled()
 await page.keyboard.press('Escape')
 await mode('topbar','0px')
 await chooseLayout(page,'专注模式')
 await mode('background','0px')
 await chooseLayout(page,'退出专注模式')
 await mode('topbar','0px')
 await page.setViewportSize({width:390,height:844})
 await mode('topbar','0px')
 await noPageOverflow(page)
 await page.getByRole('button',{name:'音乐播放控制',exact:true}).click()
 await expect(panel).toBeVisible()
 const bounds=await panel.boundingBox()
 expect(bounds!.x).toBeGreaterThanOrEqual(0)
 expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(390)
 await panel.getByRole('button',{name:'关闭音乐控制'}).click()
 await page.setViewportSize({width:1440,height:900})
 await page.getByRole('link',{name:'返回我的论文',exact:true}).click()
 await mode('full','68px')
 const after=await audioState()
 expect(after.index).toBe(before.index)
 expect(after.time).toBeGreaterThanOrEqual(before.time)
 await page.locator('[data-player-mode="full"]').getByRole('button',{name:'暂停',exact:true}).click()
 await page.getByRole('button',{name:'收起为仅封面',exact:true}).click()
 await mode('cover','68px')
 await page.getByRole('link',{name:/Reliable AI for Scientific Research/}).click()
 await mode('topbar','0px')
 await page.getByRole('link',{name:'返回我的论文',exact:true}).click()
 await mode('cover','68px')
})


test('compile history reviews failed and successful tasks without switching PDF or modifying source',async({page,baseURL})=>{
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!,false,true)
 await page.goto('/papers/'+pid)
 const editor=page.locator('.cm-content')
 await expect(editor).toContainText('Scientific workflows',{timeout:30000})
 await expect(page.locator('.papers-workspace__diagnostics')).toContainText('优先修复第一条源码错误')
 await expect(page.locator('.papers-workspace__diagnostics')).toContainText('检查命令拼写')
 const original=await editor.textContent()
 await projectAction(page,'编译记录')
 const panel=page.getByRole('region',{name:'编译记录',exact:true})
 await expect(panel.getByRole('button',{name:'全部 (3)',exact:true})).toBeVisible()
 await expect(panel).toContainText('当前任务')
 await expect(panel).toContainText('正在预览')
 await panel.getByRole('button',{name:'失败 (2)',exact:true}).click()
 const older=panel.locator('.compile-history__job').filter({hasText:'v4'})
 await older.click()
 await expect(panel.getByRole('region',{name:'所选编译记录'})).toContainText('历史源码版本')
 await expect(panel.getByRole('region',{name:'所选编译记录'})).toContainText("I couldn't open database file.")
 await panel.getByRole('button',{name:'成功 (1)',exact:true}).click()
 await expect(panel.getByRole('region',{name:'所选编译记录'})).toContainText('已完成')
 await panel.getByRole('button',{name:'关闭',exact:true}).click()
 await expect(page.locator('.papers-workspace__compile-status')).toContainText('编译失败')
 await expect(editor).toHaveText(original!)
 await page.setViewportSize({width:390,height:844})
 await projectAction(page,'编译记录')
 await expect(page.getByRole('region',{name:'编译记录',exact:true})).toBeVisible()
 await noPageOverflow(page)
})


test('fast preview cannot be downloaded as a complete PDF; explicit full compile replaces it',async({page,baseURL})=>{
 await page.setViewportSize({width:1440,height:900})
 await fixture(page,baseURL!,false,false,true)
 await page.goto('/papers/'+pid)
 await expect(page.locator('.paper-pdf__sheet[data-page="1"]')).toHaveAttribute('data-rendered','true',{timeout:30000})
 const preview=page.getByRole('complementary',{name:'编译预览'})
 await preview.getByRole('button',{name:'快速预览',exact:true}).click()
 await expect(preview.locator('.papers-workspace__compile-status')).toContainText('快速预览')
 await expect(preview.getByRole('button',{name:'下载 PDF',exact:true})).toBeDisabled()
 await expect(preview.locator('.paper-pdf__notice').filter({hasText:'仅供校对'})).toBeVisible()
 await expect(preview.locator('.paper-pdf__notice').filter({hasText:'正在更新预览'})).toHaveCount(0)
 await preview.getByRole('button',{name:'完整编译',exact:true}).click()
 await expect(preview.locator('.papers-workspace__compile-status')).toContainText('完整编译')
 await expect(preview.getByRole('button',{name:'下载 PDF',exact:true})).toBeEnabled()
 await expect(preview.locator('.paper-pdf__notice').filter({hasText:'仅供校对'})).toHaveCount(0)
 await noPageOverflow(page)
})
