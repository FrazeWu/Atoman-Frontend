import {apiRequestEnvelope,apiRequest,ApiErrorResponseError} from '@/api/client'
import {useApiUrl} from '@/composables/useApiUrl'

export interface PaperAIContributor {id:string;display_name:string;kind:'ai';permission:'propose_only'}
export interface PaperAICapability {
 agent?:PaperAIContributor
 historical_changes?:boolean
 enabled:boolean
 base_urls:string[]
 custom_base_urls?:boolean
 model_discovery?:boolean
 connection_test?:boolean
 responses_api?:boolean
 automatic_protocol?:boolean
 reasoning_effort?:boolean
 streaming_chat?:boolean
 max_source_bytes:number
 max_context_bytes:number
 max_analysis_source_bytes?:number
 max_analysis_context_bytes?:number
 max_analysis_extra_file_bytes?:number
 max_extra_files:number
 max_history_turns?:number
 max_history_bytes?:number
 project_edits?:boolean
 activity?:boolean
}
export type PaperAITask='revise'|'explain'|'project'
export interface PaperAIHistoryTurn {task:PaperAITask;instruction:string;reply:string}
export interface PaperAIProjectEdit {file_id:string;path:string;base_revision:number;before:string;after:string}
export interface PaperAIRequest {
 base_url:string
 model:string
 api_key:string
 reasoning_effort?:'low'|'medium'|'high'|'xhigh'
 file_id:string
 base_revision:number
 source:string
 task:PaperAITask
 instruction:string
 context:{file_id:string;revision:number}[]
 consent:true
 history?:PaperAIHistoryTurn[]
 project_revision?:number
}
export interface PaperAISuggestion {text:string;model:string;input_tokens?:number;output_tokens?:number;project_revision?:number;edits?:PaperAIProjectEdit[];proposal_id?:string}
export type PaperAIEventAction='papers.ai.started'|'papers.ai.proposed'|'papers.ai.failed'|'papers.ai.applied'|'papers.ai.rolled_back'
export interface PaperAIActivityFile {file_id:string;before_revision:number;after_revision:number}
export interface PaperAIActivity {contributor?:PaperAIContributor;decision?:string;id:string;action:PaperAIEventAction;created_at:string;attempt_id:string;related_id:string;task:PaperAITask;project_revision:number;files:PaperAIActivityFile[];input_tokens?:number;output_tokens?:number}
export interface PaperAIHistoricalChange {event_id:string;file_id:string;action:PaperAIEventAction;contributor:PaperAIContributor;decision:string;path:string;before_revision:number;after_revision:number;before:string;after:string}
export async function getPaperAIHistoricalChange(pid:string,eventId:string,fileId:string,signal?:AbortSignal){
 return (await apiRequestEnvelope<PaperAIHistoricalChange>(endpoint(pid,'activity/'+encodeURIComponent(eventId)+'/changes/'+encodeURIComponent(fileId)),{cache:'no-store',signal})).data
}
export async function listPaperAIActivity(pid:string,signal?:AbortSignal){
 return (await apiRequestEnvelope<PaperAIActivity[]>(endpoint(pid,'activity'),{cache:'no-store',signal})).data
}
function endpoint(pid:string,resource:string){return useApiUrl()+'/papers/projects/'+encodeURIComponent(pid)+'/ai/'+resource}
export async function getPaperAICapability(pid:string,signal?:AbortSignal){
 return (await apiRequestEnvelope<PaperAICapability>(endpoint(pid,'capability'),{cache:'no-store',signal})).data
}
export interface PaperAIModelList {models:string[];truncated:boolean;resolved_base_url?:string}
export async function discoverPaperAIModels(pid:string,body:{base_url:string;api_key:string;consent:true},signal?:AbortSignal){
 return (await apiRequestEnvelope<PaperAIModelList>(endpoint(pid,'models'),{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body),signal})).data
}
export async function testPaperAIConnection(pid:string,body:{base_url:string;model:string;api_key:string;consent:true},signal?:AbortSignal){
 return (await apiRequestEnvelope<{connected:boolean}>(endpoint(pid,'connection-test'),{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body),signal})).data
}
export async function requestPaperAISuggestion(pid:string,body:PaperAIRequest,signal?:AbortSignal){
 return (await apiRequestEnvelope<PaperAISuggestion>(endpoint(pid,'suggestions'),{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body),signal})).data
}


// Streaming shares the existing authenticated suggestion endpoint. There is
// no client retry if a request is interrupted after it could be billable.
export async function requestPaperAIStream(pid:string,body:PaperAIRequest,onDelta:(text:string)=>void,signal?:AbortSignal){
 const response=await apiRequest(endpoint(pid,'suggestions'),{method:'POST',headers:{'Content-Type':'application/json',Accept:'text/event-stream'},cache:'no-store',body:JSON.stringify(body),signal})
 if(!response.ok||!response.headers.get('Content-Type')?.toLowerCase().startsWith('text/event-stream')){
  const payload=await response.json().catch(()=>null)
  if(!response.ok)throw new ApiErrorResponseError(response.status,typeof payload?.error?.code==='string'?payload.error.code:'system.invalid_response','AI request failed',payload?.error?.details||{})
  if(!payload?.data)throw new ApiErrorResponseError(502,'papers.ai_invalid_response','Invalid model response')
  return payload.data as PaperAISuggestion
 }
 if(!response.body)throw new ApiErrorResponseError(502,'papers.ai_incomplete_response','No response stream')
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
 let buffer='',bytes=0,preview='',data=''
 const incomplete=()=>new ApiErrorResponseError(502,'papers.ai_incomplete_response','Incomplete model response')
 const invalid=()=>new ApiErrorResponseError(502,'papers.ai_invalid_response','Invalid model response')
 try{
  while(true){
   const chunk=await reader.read()
   if(chunk.done)break
   bytes+=chunk.value.byteLength
   if(bytes>2*1024*1024)throw invalid()
   buffer+=decoder.decode(chunk.value,{stream:true})
   let i:number
   while((i=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,i).replace(/\r$/,'');buffer=buffer.slice(i+1)
    if(line.startsWith('data:')){data+=(data?'\n':'')+line.slice(5).replace(/^ /,'');continue}
    if(line||!data)continue
    let event:any
    try{event=JSON.parse(data)}catch{throw invalid()}
    data=''
    if(event?.type==='delta'){
     if(typeof event.text!=='string')throw invalid()
     preview+=event.text
     if(new TextEncoder().encode(preview).length>48*1024||preview.includes(body.api_key))throw invalid()
     onDelta(event.text)
    }else if(event?.type==='completed'){
     if(typeof event.result?.text!=='string'||event.result.text.includes(body.api_key)||event.result.model!==body.model)throw invalid()
     return event.result as PaperAISuggestion
    }else if(event?.type==='error'){
     throw new ApiErrorResponseError(typeof event.status==='number'?event.status:424,typeof event.code==='string'?event.code:'papers.ai_incomplete_response','AI request failed',event.details&&typeof event.details==='object'?event.details:{})
    }else throw invalid()
   }
  }
  throw incomplete()
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
