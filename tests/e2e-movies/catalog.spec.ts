import { test, expect, type Page } from '@playwright/test'

const id='01a10b46-acd6-7096-acc3-2918aa322eef'
const fallbackID='01a10b46-acd6-7096-acc3-2918aa322eee'
const subject={bangumi_id:123,title:'影视验收样例',match_status:'work_match',source_url:'https://bgm.tv/subject/123',license:'CC BY-SA',episode_count:1,credit_count:1}
const posterUrl='https://assets.atoman.org/movies/posters/fixture.png'
const item={id,poster_url:posterUrl,kind:'movie',title:'Fixture Film',original_title:'Fixture Film',localized_title:{title:'影视验收样例',provider:'zhwiki',source_url:'https://zh.wikipedia.org/?curid=123',license:'CC BY-SA (Wikimedia)'},release_year:2024,genres:['drama'],lifecycle_status:'active'}
async function anonymousFixtures(page:Page){
  const externalCalls:string[]=[]
  await page.route(posterUrl,route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')}))
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if(path.includes('/movies/external/'))externalCalls.push(path)
    if(path.endsWith('/site/access'))return route.fulfill({json:{modules:{movies:{enabled:true}}}})
    if(path.endsWith('/auth/session'))return route.fulfill({status:401,json:{error:{message:'Anonymous'}}})
    if(path.endsWith('/movies/tags'))return route.fulfill({json:{data:[{name:'drama',count:2},{name:'comedy',count:1}]}})
    if(path.endsWith('/movies/works'))return route.fulfill({json:{data:{items:[item,{...item,id:fallbackID,title:'无海报验收作品',localized_title:undefined,poster_url:''}],total:2,limit:24,offset:0}}})
    if(path.endsWith('/movies/works/'+id+'/sources/bangumi/123'))return route.fulfill({json:{data:{...subject,episode_total:1,credit_total:1,limit:24,episodes:[{bangumi_id:300,sort:1,episode_type:0,title:'测试分集'}],credits:[{person_id:200,position:4016,character_id:0,person_kind:1,role:'主演',name:'演员样例',source_url:'https://bgm.tv/person/200'}]}}})
    if(path.endsWith('/movies/works/'+id))return route.fulfill({json:{data:{...item,description:'公开简介',categories:[{category:'movie'}],sources:[{provider:'wikidata',external_id:'Q123',url:'https://www.wikidata.org/wiki/Q123',imported:true},{provider:'tmdb',external_id:'123',url:'https://www.themoviedb.org/movie/123',imported:false},{provider:'zhwiki_plot',external_id:'456',url:'https://zh.wikipedia.org/w/index.php?oldid=456',imported:true}],aliases:[],seasons:[],credits:[],bangumi_subjects:[subject]}}})
    if(path.endsWith('/rating'))return route.fulfill({json:{data:{target_id:id,rating_score:0,rating_count:0,weighted_rating_score:null,rating_active:false,minimum_rating_count:6}}})
    if(path.endsWith('/reviews')||path.endsWith('/long-reviews')||path.endsWith('/revisions'))return route.fulfill({json:{data:[]}})
    return route.fulfill({json:{data:[]}})
  })
  return externalCalls
}

test('public movie catalog and shareable drawer with anonymous API fixtures',async({page})=>{
  const externalCalls=await anonymousFixtures(page)
  await page.route('https://image.tmdb.org/**',route=>{externalCalls.push(route.request().url());return route.abort()})
  await page.goto('/movies')
  await expect(page.getByRole('checkbox',{name:/个人参考海报预览/})).toHaveCount(0)
  await expect(page.locator('.movies-home h1')).toHaveText('影视',{timeout:15000})
  await expect(page.locator('.movie-card-main').first()).toContainText(item.localized_title.title)
  await page.getByRole('button',{name:'浏览标签',exact:true}).click()
  await page.getByLabel('查找标签').fill('剧情')
  await expect(page.getByRole('button',{name:'剧情 · 2 部',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'喜剧 · 1 部',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'剧情 · 2 部',exact:true}).click()
  await expect(page).toHaveURL('/movies?genre=drama')
  await page.getByRole('button',{name:'清除筛选',exact:true}).click()
  await expect(page).toHaveURL('/movies')
  await expect(page.locator('.movie-card-main').first().locator('img.p-image')).toHaveAttribute('src',posterUrl)
  await expect(page.locator('.movie-card-main').nth(1).locator('.movie-title-cover')).toContainText('暂无海报')
  await expect(page.getByRole('link',{name:'审核',exact:true})).toHaveCount(0)
  await page.locator('.movie-card-main').first().click()
  await expect(page).toHaveURL('/movies/work/'+id+'?from=/movies')
  await expect(page.locator('.movie-detail h1')).toHaveText(item.localized_title.title)
  await expect(page.locator('.movie-detail')).toContainText('暂无评分')
  await expect(page.locator('.movie-detail .rating-control')).toBeVisible()
  await expect(page.locator('.movie-detail')).toContainText('登录后评分')
  await expect(page.locator('.p-sheet-panel.is-book-route-sheet')).toBeVisible()
  await expect(page.getByRole('link',{name:'筛选标签：剧情'}).last()).toBeVisible()
  await expect(page.locator('.movie-detail')).toContainText('公开简介')
  await expect(page.getByRole('link',{name:'CC BY-SA 4.0',exact:true})).toBeVisible()
  await expect(page.locator('.movie-detail')).toContainText(item.title)
  await expect(page.getByRole('link',{name:'中文维基百科',exact:true})).toHaveAttribute('href',item.localized_title.source_url)
  await expect(page.getByRole('link',{name:'Wikidata（资料来源）'})).toHaveAttribute('href','https://www.wikidata.org/wiki/Q123')
  await expect(page.getByRole('link',{name:'TMDB（编号参考）'})).toHaveAttribute('href','https://www.themoviedb.org/movie/123')
  await page.locator('.movie-source-toggle').click()
  await expect(page.getByRole('link',{name:'演员样例'})).toHaveAttribute('href','https://bgm.tv/person/200')
  await expect(page.locator('.movie-source-body')).toContainText('测试分集')
  await page.reload()
  await expect(page.locator('.movie-detail h1')).toHaveText(item.localized_title.title)
  await page.getByRole('link',{name:'筛选标签：剧情'}).last().click()
  await expect(page).toHaveURL('/movies?genre=drama')
  await expect(page.locator('.movie-result-count')).toContainText('剧情')
  await page.locator('.movie-card-main').first().click()
  await expect(page.locator('.movie-detail h1')).toBeVisible()
  await page.locator('.p-sheet-panel.is-book-route-sheet .sheet-close-btn-floating, .p-sheet-panel.is-book-route-sheet .sheet-close-btn-header, .p-sheet-panel.is-book-route-sheet .sheet-close-btn-bookmark').filter({visible:true}).first().click()
  await expect(page).toHaveURL('/movies?genre=drama')
  expect(externalCalls).toEqual([])
})

test('mobile detail has one working back header and keeps the exact filtered list',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  const externalCalls=await anonymousFixtures(page)
  await page.goto('/movies?genre=drama')
  await expect(page).toHaveURL('/movies?genre=drama')
  await expect(page.locator('.movie-result-count')).toContainText('剧情')
  await expect(page.locator('.movie-card-main').first()).toContainText(item.localized_title.title)
  await expect(page.locator('.movie-card-main').first()).toHaveAttribute('href',/from=\/movies\?genre=drama/)
  await expect(page.locator('.movies-tabs')).toBeVisible()
  await expect(page.locator('.mobile-bottom-nav__label')).toHaveText(['发现','电影','剧集','我的'])
  await expect(page.getByRole('button',{name:'切换空间'})).toContainText('影视')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.locator('.movie-card-main').first().click()
  await expect(page.locator('.p-sheet-panel.is-book-route-sheet.is-bottom, .p-sheet-mobile-page.is-book-route-sheet.is-bottom').filter({visible:true}).first()).toBeVisible()
  await expect(page.locator('.movie-detail .rating-control')).toBeVisible()
  await expect(page.locator('.mobile-topbar__back')).toHaveCount(0)
  await page.locator('.p-sheet-panel.is-book-route-sheet.is-bottom .sheet-close-btn-bookmark, .p-sheet-mobile-page.is-book-route-sheet .p-sheet-mobile-page__back').filter({visible:true}).first().click()
  await expect(page).toHaveURL('/movies?genre=drama')
  await page.getByRole('button',{name:'清除筛选',exact:true}).click()
  await expect(page).toHaveURL('/movies')
  await expect(page.locator('.movie-result-count')).not.toContainText('剧情')
  expect(externalCalls).toEqual([])
})

test('administrator can add, rename and remove work tags and use the shared rating control',async({page})=>{
  let tags=['drama']
  let score:number|null=null
  const user={uuid:'01a10b46-acd6-7096-acc3-2918aa322aaa',username:'movie-fixture-admin',email:'fixture@example.invalid',role:'admin',nickname:'影视管理员'}
  const revision='01a10b46-acd6-7096-acc3-2918aa322aab'
  const rating=()=>({target_id:id,rating_score:score||0,rating_count:score===null?0:1,weighted_rating_score:null,rating_active:false,minimum_rating_count:6,viewer_rating:score})
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname, method=route.request().method()
    if(path.endsWith('/site/access'))return route.fulfill({json:{modules:{movies:{enabled:true}}}})
    if(path.endsWith('/auth/session'))return route.fulfill({json:{csrf_token:'fixture-csrf',user}})
    if(path.endsWith('/movies/tags'))return route.fulfill({json:{data:tags.map(name=>({name,count:1}))}})
    if(path.endsWith('/movies/works'))return route.fulfill({json:{data:{items:[{...item,genres:tags,poster_url:''}],total:1,limit:24,offset:0}}})
    if(path.endsWith('/movies/works/'+id+'/metadata')&&method==='PUT'){
      const body=route.request().postDataJSON()
      expect(body.base_revision).toBe(revision)
      expect(body.title).toBe(item.title)
      tags=body.genres
      return route.fulfill({json:{data:{...item,genres:tags}}})
    }
    if(path.endsWith('/movies/works/'+id))return route.fulfill({json:{data:{...item,genres:tags,poster_url:'',categories:[{category:'movie'}],aliases:[],seasons:[],credits:[]}}})
    if(path.endsWith('/rating')){
      if(method==='PUT')score=route.request().postDataJSON().score
      if(method==='DELETE')score=null
      return route.fulfill({json:{data:rating()}})
    }
    if(path.endsWith('/revisions'))return route.fulfill({json:{data:[{id:revision,is_current:true,version_number:1,metadata:{title:item.title,genres:tags}}]}})
    return route.fulfill({json:{data:[]}})
  })
  await page.goto('/movies/work/'+id)
  await expect(page.locator('.movie-detail h1')).toHaveText(item.localized_title.title)
  const shared=page.locator('.movie-detail .rating-control')
  await expect(shared.locator('[data-score="8"]').filter({visible:true}).first()).toBeEnabled()
  await shared.locator('[data-score="8"]').filter({visible:true}).first().click()
  await expect(shared).toContainText('我的评分：8/10')
  await page.getByRole('button',{name:'编辑资料',exact:true}).click()
  await page.getByLabel('片名',{exact:true}).fill('不应被标签保存的草稿')
  await page.getByRole('button',{name:'编辑标签',exact:true}).click()
  const editor=page.locator('.movie-tag-editor')
  await expect(editor).toBeVisible()
  await editor.getByPlaceholder('输入标签名称').fill('原创标签')
  await editor.getByRole('button',{name:'添加「原创标签」'}).click()
  await editor.locator('.movie-line').filter({hasText:'原创标签'}).getByRole('button',{name:'修改',exact:true}).click()
  await editor.getByLabel('修改标签').fill('新标签')
  await editor.getByRole('button',{name:'确定',exact:true}).click()
  await editor.getByRole('button',{name:'移除 剧情'}).click()
  await page.getByRole('button',{name:'保存标签',exact:true}).click()
  await expect(page.locator('.movie-detail').getByRole('link',{name:'筛选标签：新标签'})).toBeVisible()
  expect(tags).toEqual(['新标签'])
  await page.locator('.movie-detail').getByRole('link',{name:'筛选标签：新标签'}).click()
  await expect(page).toHaveURL(/\/movies\?genre=/)
  await expect(page.locator('.movie-result-count')).toContainText('新标签')
})


for (const role of ['anonymous','user','admin']) {
test('reference images display automatically for '+role+', including TV, and preserve local covers',async({page})=>{
 const matched='9f10a66c-926c-57a1-aba4-bdce49eb4b8d'
 const matchedTV='f45efb23-541b-5018-84c3-8ebe04ca70cb'
 const localMatched='9339f375-8e19-56a3-ae53-72a80bce53d2'
 const user={uuid:'01a10b46-acd6-7096-acc3-2918aa322aaa',username:'movie-fixture-admin',email:'fixture@example.invalid',role,nickname:'影视验收用户'}
 const requests:string[]=[]
 await page.route(posterUrl,route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')}))
 await page.route('https://image.tmdb.org/**',async route=>{
   requests.push(route.request().url())
   await route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')})
 })
 await page.route('**/api/v1/**',async route=>{
  const path=new URL(route.request().url()).pathname
  if(path.endsWith('/site/access'))return route.fulfill({json:{modules:{movies:{enabled:true}}}})
  if(path.endsWith('/auth/session'))return role==='anonymous'?route.fulfill({status:401,json:{error:{message:'Anonymous'}}}):route.fulfill({json:{csrf_token:'fixture-csrf',user}})
  if(path.endsWith('/movies/tags'))return route.fulfill({json:{data:[]}})
  if(path.endsWith('/movies/works'))return route.fulfill({json:{data:{items:[{...item,id:matched,poster_url:''},{...item,id:matchedTV,kind:'tv',poster_url:''},{...item,id:localMatched}],total:3,limit:24,offset:0}}})
  return route.fulfill({json:{data:[]}})
 })
 await page.goto('/movies')
 await expect(page.getByRole('checkbox',{name:/个人参考海报预览/})).toHaveCount(0)
 const ref=page.locator('.movie-card-main').first().locator('img.p-image')
 await expect(ref).toHaveAttribute('src',/^https:\/\/image\.tmdb\.org\/t\/p\/w342\//)
 await expect(ref).toHaveAttribute('referrerpolicy','no-referrer')
 await expect(page.locator('.movie-card-main').nth(1).locator('img.p-image')).toHaveAttribute('src',/8yhIaFcLHBPppaeY1iu9GzHtaqf\.jpg$/)
 await expect(page.locator('.movie-reference-credit')).toHaveCount(2)
 await expect(page.locator('.movie-card-main').nth(2).locator('img.p-image')).toHaveAttribute('src',/assets\.atoman\.org/)
 await expect.poll(()=>requests.length).toBeGreaterThan(0)
 await page.reload()
 await expect(page.locator('.movie-card-main').first().locator('img.p-image')).toHaveAttribute('src',/^https:\/\/image\.tmdb\.org/)
 await expect(page.locator('.movie-reference-credit')).toHaveCount(2)
})
}
