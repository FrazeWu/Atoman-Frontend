import {test,expect} from '@playwright/test'

test('opens a long manuscript without hydrating all source, confirms analysis and cancels a repair safely',async({page,baseURL})=>{
 test.setTimeout(90000)
 const origin=new URL(baseURL!).origin
 expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/)
 const pid='large-manuscript-fixture',prefix='/papers/projects/'+pid,now='2026-11-30T00:00:00Z'
 const key='synthetic-long-source-key'
 const make=(id:string,path:string,content:string)=>({id,path,content,kind:'text',revision:1,sha256:'',project_head_revision:7,created_at:now,updated_at:now})
 const main=make('main','main.tex','\\documentclass{article}\n\\begin{document}\n\\input{sections/method}\n'+('% synthetic paper source for regression only\n'.repeat(2200))+'\\end{document}')
 const method=make('method','sections/method.tex','\\section{Method}\n\\InvalidFixtureCommand\n'+('% synthetic method details\n'.repeat(1600)))
 const files=[main,method]
 expect(new TextEncoder().encode(main.content).length).toBeGreaterThan(49152)
 expect(new TextEncoder().encode(method.content).length).toBeGreaterThan(32768)
 const project={id:pid,name:'Long manuscript fixture',head_revision:7,main_file_id:'main',access_role:'owner',created_at:now,updated_at:now}
 const failure={id:'failed-long',project_id:pid,source_revision:7,status:'failed',compiler:'pdflatex',failure_code:'compile_failed',cancel_requested:false,attempts:1,max_attempts:2,pdf_available:false,created_at:now,diagnostics:[{tool:'latex',file:method.path,line:2,message:'Undefined control sequence InvalidFixtureCommand'}]}
 let snapshotReads=0,calls=0,writes=0
 await page.setViewportSize({width:1440,height:900})
 await page.routeWebSocket('**/*',socket=>socket.close())
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  const api=url.pathname.startsWith('/api/v1/')&&(url.origin===origin||url.origin==='https://api.atoman.org')
  if(!api)return url.origin===origin&&!url.pathname.startsWith('/api/')?route.continue():route.abort()
  const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, OPTIONS, POST, PUT, DELETE','access-control-allow-headers':'content-type, x-csrf-token, authorization'}
  if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204})
  const path=url.pathname.slice('/api/v1'.length)
  const ok=(data:unknown)=>route.fulfill({headers,json:{data}})
  if(path==='/auth/session')return route.fulfill({headers,json:{csrf_token:'fixture-csrf',user:{uuid:'long-source-owner',username:'owner',email:'fixture@example.test',role:'user',onboarding_completed_at:now}}})
  if(path==='/site/access')return route.fulfill({headers,json:{}})
  if(path==='/papers/access')return ok({allowed:true})
  if(path===prefix)return ok(project)
  if(path===prefix+'/files'){
   const include=url.searchParams.get('include')==='content'
   if(include)snapshotReads++
   return ok(files.map(f=>({...f,content:include?f.content:''})))
  }
  const f=files.find(f=>path===prefix+'/files/'+f.id)
  if(f){if(route.request().method()!=='GET'){writes++;throw Error('Unexpected write')}return ok(f)}
  if(path===prefix+'/files/manage'){writes++;throw Error('Unexpected write')}
  if(path===prefix+'/compile-capability')return ok({enabled:true,pdf_available:true,compilers:['pdflatex','xelatex']})
  if(path===prefix+'/compiles')return ok([failure])
  if(path===prefix+'/ai/capability')return ok({enabled:true,base_urls:['https://api.openai.com/v1'],custom_base_urls:true,model_discovery:true,project_edits:true,max_source_bytes:49152,max_context_bytes:98304,max_extra_files:4,max_analysis_source_bytes:131072,max_analysis_context_bytes:262144,max_analysis_extra_file_bytes:131072,max_history_turns:6,max_history_bytes:16384})
  if(path===prefix+'/ai/suggestions'){
   calls++
   const body=route.request().postDataJSON()
   expect(body).toMatchObject({api_key:key,task:'explain',source:main.content,file_id:'main',base_revision:1,context:[],consent:true})
   return ok({text:'Long manuscript analysis',model:'fixture-model'})
  }
  if(path.endsWith('/collaboration'))return ok({enabled:false})
  return ok({items:[],total:0})
 })
 await page.goto('/papers/'+pid)
 await expect(page.locator('.cm-content')).toContainText('documentclass',{timeout:45000})
 expect(snapshotReads).toBe(0)
 const ai=page.getByRole('complementary',{name:'AI 论文助手'}),settings=page.getByRole('dialog',{name:'设置'})
 await page.getByRole('button',{name:'AI 助手',exact:true}).click()
 await ai.getByRole('button',{name:'连接 AI 模型',exact:true}).click()
 await settings.getByLabel('AI API Key').fill(key)
 await settings.getByLabel('AI 模型').fill('fixture-model')
 await settings.getByText('使用时保存在此浏览器（无需重复输入密钥）',{exact:true}).click()
 await settings.getByRole('button',{name:'仅本次使用',exact:true}).click()
 await expect(settings).toBeHidden()
 const input=ai.getByLabel('AI 修改指令')
 await input.fill('解释研究方法')
 await ai.getByRole('button',{name:'发送',exact:true}).click()
 const preview=ai.locator('[aria-label="本次发送范围"]')
 await expect(preview).toContainText('长文分析')
 expect(calls).toBe(0);expect(snapshotReads).toBe(0)
 await preview.getByRole('button',{name:'确认发送',exact:true}).click()
 await expect(ai.getByRole('log')).toContainText('Long manuscript analysis')
 expect(calls).toBe(1)
 await input.fill('修复编译错误')
 await ai.getByRole('button',{name:'发送',exact:true}).click()
 await expect(preview).toContainText(method.path)
 await expect(preview).toContainText('本轮编译诊断')
 expect(snapshotReads).toBe(1);expect(calls).toBe(1)
 await preview.getByRole('button',{name:'取消',exact:true}).click()
 await expect(ai.getByRole('region',{name:'Agent 编译修复'})).toContainText('已取消发送范围')
 expect(writes).toBe(0);expect(calls).toBe(1)
 await input.fill('解释另一个问题')
 await expect(ai.getByRole('button',{name:'发送',exact:true})).toBeEnabled()
})
