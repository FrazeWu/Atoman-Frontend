import {describe,it,expect,vi} from 'vitest'
import type {PaperFile} from '@/api/papers'
import {readProjectText,readProjectTextSnapshot,projectFileFence} from '@/components/papers/projectRead'
import {rankProjectContext,chooseProjectContext,literalTexReferences} from '@/components/papers/aiProjectContext'
const file=(id:string,path:string,content:string,revision=1):PaperFile=>({id,path,content,revision,kind:'text',sha256:'',created_at:'',updated_at:''})
describe('project-scoped context retrieval',()=>{
 it('ranks direct dependencies and relevant diagnostic files',()=>{
  const main=file('main','main.tex','\\input{sections/results}\n\\bibliography{refs}')
  const result=file('results','sections/results.tex','The accuracy result.')
  const refs=file('refs','refs.bib','@article{x,title={Test}}')
  const ranked=rankProjectContext([main,result,refs],main,'检查 results 文献与 accuracy','sections/results.tex:3 undefined')
  expect(ranked.map(r=>r.file.id)).toEqual(['results','refs'])
  expect(chooseProjectContext(ranked,1,32768).map(r=>r.file.id)).toEqual(['results'])
  expect(chooseProjectContext(ranked,4,0)).toEqual([])
  expect(literalTexReferences('% \\input{ignored}\n\\input{real}')).toEqual([{name:'real',kind:'tex'}])
 })
 it('rejects stale versions and invalidated scopes',async()=>{
  const a=file('a','main.tex','synthetic'),b={...file('b','plot.pdf',''),kind:'binary' as const}
  const read=vi.fn(async()=>a)
  expect(await readProjectText([a,b],2,read,()=>true)).toEqual([a])
  expect(read).toHaveBeenCalledTimes(1)
  await expect(readProjectText([a],2,async()=>({...a,revision:2}),()=>true)).rejects.toThrow()
  await expect(readProjectText([a],2,async()=>({...a,project_head_revision:3}),()=>true)).rejects.toThrow()
  await expect(readProjectText([a],2,async()=>a,()=>false)).rejects.toThrow()
  expect(projectFileFence([a,b])).toBe(projectFileFence([b,a]))
 })
})

describe('atomic project context snapshot',()=>{
 const a={...file('a','main.tex','saved main',2),project_head_revision:7}
 const b={...file('b','sections/method.tex','unchanged chapter'),project_head_revision:5}
 const asset={...file('c','figure.pdf',''),kind:'binary' as const,project_head_revision:5}
 it('accepts unchanged content with a new project head and never reads cached file envelopes',async()=>{
  const manifest=[a,b,asset].map(f=>({...f,content:''}))
  const read=vi.fn(async()=>[asset,b,a].map(f=>({...f,project_head_revision:7})))
  const result=await readProjectTextSnapshot(manifest,7,read,()=>true)
  expect(result.map(f=>[f.id,f.content,f.project_head_revision])).toEqual([['b','unchanged chapter',7],['a','saved main',7]])
  expect(read).toHaveBeenCalledTimes(1)
 })
 it('rejects genuine concurrent edits, metadata changes, mixed heads and missing files',async()=>{
  const manifest=[a,b,asset]
  const rows=manifest.map(f=>({...f,project_head_revision:7}))
  for(const changed of [[a,b,asset],rows.slice(0,2),[rows[0]!,{...rows[1]!,path:'renamed.tex'},rows[2]!],[rows[0]!,{...rows[1]!,revision:2},rows[2]!],[rows[0]!,rows[0]!,rows[2]!]]){
   await expect(readProjectTextSnapshot(manifest,7,async()=>changed,()=>true)).rejects.toMatchObject({reason:'changed'})
  }
  await expect(readProjectTextSnapshot(manifest,7,async()=>rows,()=>false)).rejects.toMatchObject({reason:'changed'})
  let live=true
  await expect(readProjectTextSnapshot(manifest,7,async()=>{live=false;return rows},()=>live)).rejects.toMatchObject({reason:'changed'})
 })
 it('keeps the scan byte limit and distinguishes real limits from version conflicts',async()=>{
  await expect(readProjectTextSnapshot([a],7,async()=>[{...a,content:'x'.repeat(1024*1024+1)}],()=>true)).rejects.toMatchObject({reason:'limit'})
 })
})
