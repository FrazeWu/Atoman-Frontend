import {afterEach,describe,it,expect,vi} from 'vitest'
import {requestPaperAIStream,type PaperAIRequest} from '@/api/papersAI'
import {setCSRFToken} from '@/api/transport'
const body:PaperAIRequest={base_url:'https://provider.example.net/v1',model:'test-model',api_key:'synthetic-stream-key',file_id:'main',base_revision:1,source:'Original',task:'explain',instruction:'Explain',context:[],consent:true}
const frame=(v:unknown)=>'data: '+JSON.stringify(v)+'\n\n'
const bytes=(text:string)=>new TextEncoder().encode(text)
describe('streaming AI transport',()=>{
 afterEach(()=>{vi.unstubAllGlobals();setCSRFToken('')})
 it('emits actual deltas before completion and retains cookie/CSRF auth',async()=>{
  let control!:ReadableStreamDefaultController<Uint8Array>
  const stream=new ReadableStream<Uint8Array>({start(c){control=c}})
  const fetcher=vi.fn(async (_input:RequestInfo|URL,_init?:RequestInit)=>new Response(stream,{headers:{'Content-Type':'text/event-stream'}}))
  vi.stubGlobal('fetch',fetcher);setCSRFToken('csrf-test')
  const seen:string[]=[]
  const promise=requestPaperAIStream('project',body,delta=>seen.push(delta))
  const first=bytes(frame({type:'delta',text:'论文'}))
  control.enqueue(first.slice(0,23));control.enqueue(first.slice(23))
  await vi.waitFor(()=>expect(seen).toEqual(['论文']))
  expect(fetcher).toHaveBeenCalledTimes(1)
  const init=fetcher.mock.calls[0]![1]!
  expect(init.credentials).toBe('include')
  expect(new Headers(init.headers).get('Accept')).toBe('text/event-stream')
  expect(new Headers(init.headers).get('X-CSRF-Token')).toBe('csrf-test')
  control.enqueue(bytes(frame({type:'delta',text:'分析'})+frame({type:'completed',result:{text:'论文分析',model:'test-model'}})))
  await expect(promise).resolves.toEqual({text:'论文分析',model:'test-model'})
  expect(seen).toEqual(['论文','分析'])
 })
 it('rejects incomplete or failed streams without repeating the POST',async()=>{
  for(const text of [frame({type:'delta',text:'partial'}),frame({type:'delta',text:'partial'})+frame({type:'error',status:424,code:'papers.ai_incomplete_response',details:{}})]){
   const fetcher=vi.fn(async()=>new Response(text,{headers:{'Content-Type':'text/event-stream'}}));vi.stubGlobal('fetch',fetcher)
   await expect(requestPaperAIStream('project',body,vi.fn())).rejects.toMatchObject({code:'papers.ai_incomplete_response'})
   expect(fetcher).toHaveBeenCalledTimes(1)
  }
 })
 it('accepts a nonstreaming provider response without issuing another request',async()=>{
  const fetcher=vi.fn(async()=>new Response(JSON.stringify({data:{text:'Complete',model:'test-model'}}),{headers:{'Content-Type':'application/json'}}))
  vi.stubGlobal('fetch',fetcher);const delta=vi.fn()
  await expect(requestPaperAIStream('project',body,delta)).resolves.toEqual({text:'Complete',model:'test-model'})
  expect(delta).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(1)
 })
})
