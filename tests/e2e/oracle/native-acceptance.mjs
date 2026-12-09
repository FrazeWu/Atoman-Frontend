import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'
if(!process.env.ORACLE_TEST_API) throw Error('Run with the isolated Go corpus integration test')
process.env.VITE_DEV_PROXY_TARGET=process.env.ORACLE_TEST_API
process.env.VITE_API_URL='/api/v1'
const server=await createServer({server:{host:'127.0.0.1',port:5189,strictPort:true}})
let browser
try{
 await server.listen()
 const base='http://127.0.0.1:5189'
 assert.equal((await fetch(base+'/')).status,200)
 browser=await chromium.launch({headless:true,args:['--no-sandbox']})
 async function context(width=1280){
   const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true})
   // All Oracle API calls use the real Go server and isolated PostgreSQL corpus.
   // Unrelated authentication, portal and user settings are intentionally stubbed.
   await ctx.route('**/api/v1/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path.startsWith('/api/v1/oracle/'))return route.continue()
    if(path==='/api/v1/site/access')return route.fulfill({json:{data:{version:1,modules:{},settings:{}}}})
    return route.fulfill({status:401,json:{error:{code:'auth.unauthorized',message:'Not signed in'}}})
   })
   return ctx
 }
 const ctx=await context()
 const page=await ctx.newPage(),pageErrors=[]
 page.on('pageerror',err=>pageErrors.push(err.message))
 await page.goto(base+'/oracle',{waitUntil:'domcontentloaded'})
 await expect(page.getByRole('heading',{name:'甲骨文学习'})).toBeVisible({timeout:45000})
 await expect(page.locator('.oracle-glyph')).toHaveCount(13,{timeout:30000})
 await expect.poll(()=>page.locator('.oracle-glyph img').first().evaluate(i=>i.naturalWidth),{timeout:30000}).toBeGreaterThan(0)
 const nav=page.locator('nav[aria-label="主导航"] .nav-link')
 await expect(nav.last()).toHaveText('甲骨文')
 console.log('PASS native desktop shell, curriculum and real corpus thumbnails')
 await page.goto(base+'/oracle/catalog',{waitUntil:'domcontentloaded'})
 await page.getByPlaceholder('现代汉字、字形编号或拓片编号（如 H2）').fill('日')
 await page.getByPlaceholder('现代汉字、字形编号或拓片编号（如 H2）').press('Enter')
 await expect(page.locator('.oracle-glyph')).toHaveCount(3,{timeout:30000})
 await page.locator('.oracle-glyph').first().click()
 await expect(page.getByRole('heading',{name:'字形档案'})).toBeVisible()
 await expect(page.getByRole('button',{name:'收藏',exact:true})).toBeEnabled({timeout:15000})
 await page.getByRole('button',{name:'收藏',exact:true}).click()
 await page.getByRole('button',{name:'标为已学',exact:true}).click()
 await page.getByLabel('观察笔记').fill('真实字例验收笔记')
 await page.getByRole('button',{name:'保存笔记'}).click()
 await expect.poll(()=>page.locator('.oracle-detail-image').evaluate(i=>i.naturalWidth),{timeout:20000}).toBeGreaterThan(0)
 console.log('PASS native character lookup, image, favorite, learned and note')
 await page.goto(base+'/oracle/practice',{waitUntil:'domcontentloaded'})
 await page.getByRole('button',{name:'开始练习',exact:true}).click()
 await expect(page.locator('.oracle-options button')).toHaveCount(4,{timeout:20000})
 await page.locator('.oracle-options button').first().click()
 await expect(page.getByRole('button',{name:'下一题'})).toBeVisible()
 console.log('PASS real Go quiz and local review logging')
 await page.goto(base+'/oracle/research',{waitUntil:'domcontentloaded'})
 await expect(page.locator('.oracle-research-grid > article')).toHaveCount(12,{timeout:30000})
 const candidate=page.locator('.oracle-research-grid > article').filter({has:page.locator('summary')}).first()
 await candidate.locator('summary').click()
 await candidate.locator('details a').first().click()
 await expect(page.getByLabel('候选假设 / 待验证问题')).toBeVisible({timeout:25000})
 await page.getByLabel('候选假设 / 待验证问题').fill('验收假设：待核对异体')
 await page.getByLabel('当前字例的观察或反证理由').fill('此为原始字例观察，不是确释')
 await page.getByRole('button',{name:'保存当前字例证据'}).click()
 await expect(page.getByText('此为原始字例观察，不是确释',{exact:true})).toBeVisible()
 console.log('PASS real research pairs, precise evidence and local dossier')
 await page.goto(base+'/oracle/profile',{waitUntil:'domcontentloaded'})
 await expect(page.getByText('累计答题 1',{exact:false})).toBeVisible({timeout:15000})
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'导出备份'}).click()
 const data=JSON.parse(await readFile(await (await dl).path(),'utf8'))
 assert.equal(data.format,'oraclegraph-study-v2');assert.equal(data.learned.length,1);assert.equal(data.favorites.length,1)
 assert.equal(Object.keys(data.notes).length,1);assert.equal(Object.keys(data.reviews).length,1);assert.equal(Object.keys(data.dossiers).length,1)
 const mobile=await context(390),p=await mobile.newPage()
 await p.goto(base+'/oracle/profile',{waitUntil:'domcontentloaded'})
 await expect(p.getByRole('button',{name:'导入备份'})).toBeEnabled({timeout:25000})
 await p.locator('input[type=file]').setInputFiles({name:'old-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await expect(p.getByText('已合并备份，保留已有冲突记录')).toBeVisible()
 await expect(p.getByText('累计答题 1',{exact:false})).toBeVisible()
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 console.log('PASS guest backup restores in new mobile-width browser')
 assert.deepEqual(pageErrors,[])
 console.log('PASS no uncaught page errors')
 await mobile.close();await ctx.close()
}finally{await browser?.close();await server.close()}
