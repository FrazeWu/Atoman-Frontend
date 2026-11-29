import type {PaperFile,PaperTextReplacement} from '@/api/papers'
import type {ProjectSearch,ProjectSearchOptions,ProjectReplaceScope} from './projectTools'
type Common={files:readonly PaperFile[];query:string;options:ProjectSearchOptions}
export type ProjectSearchRequest=Common&({kind:'search'}|{kind:'replace';replacement:string;scope?:ProjectReplaceScope})
export function runProjectSearch(request:Common&{kind:'search'},signal:AbortSignal):Promise<ProjectSearch>
export function runProjectSearch(request:Common&{kind:'replace';replacement:string;scope?:ProjectReplaceScope},signal:AbortSignal):Promise<PaperTextReplacement[]>
export function runProjectSearch(request:ProjectSearchRequest,signal:AbortSignal):Promise<ProjectSearch|PaperTextReplacement[]>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(new DOMException('Aborted','AbortError'));return}
  if(typeof Worker==='undefined'){reject(Error('当前浏览器不支持安全的正则搜索。'));return}
  let worker:Worker
  try{worker=new Worker(new URL('./projectSearch.worker.ts',import.meta.url),{type:'module'})}catch{reject(Error('无法启动正则搜索，请重新加载页面。'));return}
  let done=false
  const finish=(fn:()=>void)=>{if(done)return;done=true;clearTimeout(timeout);signal.removeEventListener('abort',abort);worker.terminate();fn()}
  const abort=()=>finish(()=>reject(new DOMException('Aborted','AbortError')))
  const timeout=setTimeout(()=>finish(()=>reject(Error('正则匹配超过时间限制，请缩小范围或简化表达式。'))),2500)
  signal.addEventListener('abort',abort,{once:true})
  worker.onerror=()=>finish(()=>reject(Error('正则搜索失败，请检查表达式。')))
  worker.onmessage=({data})=>finish(()=>data?.ok===true?resolve(data.result):reject(Error(typeof data?.error==='string'?data.error:'搜索失败。')))
  try{worker.postMessage(request)}catch{finish(()=>reject(Error('无法读取搜索范围。')))}
 })
}
