import {searchProject,planProjectReplacement} from './projectTools'
import type {ProjectSearchRequest} from './projectSearchWorker'
const worker=self as unknown as {onmessage:((event:MessageEvent<ProjectSearchRequest>)=>void)|null;postMessage:(value:unknown)=>void}
worker.onmessage=({data})=>{
 try{
  const result=data.kind==='search'?searchProject(data.files,data.query,data.options):planProjectReplacement(data.files,data.query,data.replacement,data.options,data.scope)
  worker.postMessage({ok:true,result})
 }catch(e){worker.postMessage({ok:false,error:e instanceof Error?e.message:'搜索失败。'})}
}
