import { test, expect } from '@playwright/test'

const id='01a10b46-acd6-7096-acc3-2918aa322eef'
const fallbackID='01a10b46-acd6-7096-acc3-2918aa322eef'.replace(/eef$/,'eee')
const subject={bangumi_id:123,title:'影视验收样例',match_status:'work_match',source_url:'https://bgm.tv/subject/123',license:'CC BY-SA',episode_count:1,credit_count:1}
const posterUrl='https://assets.atoman.org/movies/posters/fixture.png'
const item={id,poster_url:posterUrl,kind:'movie',title:'Fixture Film',original_title:'Fixture Film',localized_title:{title:'影视验收样例',provider:'zhwiki',source_url:'https://zh.wikipedia.org/?curid=123',license:'CC BY-SA (Wikimedia)'},release_year:2024,genres:['drama'],lifecycle_status:'active'}
test('public movie catalog and shareable drawer with anonymous API fixtures',async({page})=>{
  const externalCalls:string[]=[]
  await page.route(posterUrl,route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')}))
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if(path.includes('/movies/external/'))externalCalls.push(path)
    if(path.endsWith('/site/access'))return route.fulfill({json:{modules:{movies:{enabled:true}}}})
    if(path.endsWith('/auth/session'))return route.fulfill({status:401,json:{error:{message:'Anonymous'}}})
    if(path.endsWith('/movies/works'))return route.fulfill({json:{data:{items:[item,{...item,id:fallbackID,title:'无海报验收作品',localized_title:undefined,poster_url:''}],total:2,limit:24,offset:0}}})
    if(path.endsWith('/movies/works/'+id+'/sources/bangumi/123'))return route.fulfill({json:{data:{...subject,episode_total:1,credit_total:1,limit:24,episodes:[{bangumi_id:300,sort:1,episode_type:0,title:'测试分集'}],credits:[{person_id:200,position:4016,character_id:0,person_kind:1,role:'主演',name:'演员样例',source_url:'https://bgm.tv/person/200'}]}}})
    if(path.endsWith('/movies/works/'+id))return route.fulfill({json:{data:{...item,description:'公开简介',categories:[{category:'movie'}],sources:[{provider:'wikidata',external_id:'Q123',url:'https://www.wikidata.org/wiki/Q123',imported:true},{provider:'tmdb',external_id:'123',url:'https://www.themoviedb.org/movie/123',imported:false},{provider:'zhwiki_plot',external_id:'456',url:'https://zh.wikipedia.org/w/index.php?oldid=456',imported:true}],aliases:[],seasons:[],credits:[],bangumi_subjects:[subject]}}})
    if(path.endsWith('/rating'))return route.fulfill({json:{data:{target_id:id,rating_score:0,rating_count:0,weighted_rating_score:null,rating_active:false,minimum_rating_count:6}}})
    if(path.endsWith('/reviews')||path.endsWith('/long-reviews')||path.endsWith('/revisions'))return route.fulfill({json:{data:[]}})
    return route.fulfill({json:{data:[]}})
  })
  await page.goto('/movies')
  await expect(page.locator('.movies-home h1')).toHaveText('影视',{timeout:15000})
  await expect(page.locator('.movie-grid a').first()).toContainText(item.localized_title.title)
  await expect(page.locator('.movie-grid a').first().locator('img.p-image')).toHaveAttribute('src',posterUrl)
  await expect(page.locator('.movie-grid a').nth(1).locator('.movie-title-cover')).toContainText('暂无海报')
  await expect(page.getByRole('link',{name:'审核',exact:true})).toHaveCount(0)
  await page.locator('.movie-grid a').first().click()
  await expect(page).toHaveURL('/movies/work/'+id+'?from=/movies')
  await expect(page.locator('.movie-detail h1')).toHaveText(item.localized_title.title)
  await expect(page.locator('.movie-detail')).toContainText('暂无正式评分')
  await expect(page.locator('.movie-detail')).toContainText('登录后评分')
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
  await page.setViewportSize({width:390,height:844})
  await page.goto('/movies')
  await expect(page.locator('.movie-grid a').first()).toContainText(item.localized_title.title)
  await expect(page.locator('.movies-tabs')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(externalCalls).toEqual([])
})
