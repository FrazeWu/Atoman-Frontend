import {afterEach,describe,expect,it,vi} from 'vitest'
import {getPaperFile,listPaperFilesWithContent,type PaperFile} from '@/api/papers'

const original:PaperFile={id:'chapter',kind:'text',path:'sections/intro.tex',content:'Unchanged source',sha256:'a'.repeat(64),revision:1,project_head_revision:1,created_at:'2026-11-30T00:00:00Z',updated_at:'2026-11-30T00:00:00Z'}
const envelope=(data:unknown)=>new Response(JSON.stringify({data}),{headers:{'Content-Type':'application/json'}})
describe('fresh private paper file envelopes',()=>{
 afterEach(()=>vi.unstubAllGlobals())
 it('does not reuse old head, path, or revision for unchanged source bytes',async()=>{
  const updated={...original,project_head_revision:2,path:'sections/renamed.tex'}
  const fetcher=vi.fn(async (_input:RequestInfo|URL,_init?:RequestInit)=>envelope(original))
  fetcher.mockResolvedValueOnce(envelope([original])).mockResolvedValueOnce(envelope(original)).mockResolvedValueOnce(envelope(updated))
  vi.stubGlobal('fetch',fetcher)
  await listPaperFilesWithContent('project')
  expect(await getPaperFile('project','chapter')).toEqual(original)
  expect(await getPaperFile('project','chapter')).toEqual(updated)
  expect(fetcher).toHaveBeenCalledTimes(3)
  for(const [,init] of fetcher.mock.calls){
   expect(new Headers(init?.headers).has('If-None-Match')).toBe(false)
   expect(init?.cache).toBe('no-store')
   expect(init?.credentials).toBe('include')
  }
 })
 it('reports a failed read without duplicating GET or exposing a cached source',async()=>{
  const fetcher=vi.fn(async()=>new Response(JSON.stringify({error:{code:'papers.file_not_found',message:'File not found'}}),{status:404,headers:{'Content-Type':'application/json'}}))
  vi.stubGlobal('fetch',fetcher)
  await expect(getPaperFile('project','chapter')).rejects.toMatchObject({status:404})
  expect(fetcher).toHaveBeenCalledTimes(1)
 })
})
