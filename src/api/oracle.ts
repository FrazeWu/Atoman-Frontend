import { apiRequestEnvelope } from '@/api/client'
import { useApiUrl } from '@/composables/useApiUrl'
export interface OracleEntryGloss {char:string;gloss:string;full_text?:string;pinyin?:string;fanqie?:string;radical?:string;volume?:string;middle_chinese?:string;phonology_pos?:string;old_chinese?:string;variant_of?:string;source:'shuowen'|'kangxi'|'unihan'|string;license:string}
export interface OracleEntry {id:string;origin:string;partition:string;status:string;label:string;display:string;references:string[];image_count:number;occurrence_count:number;document_count:number;note:string;course_order:number;gloss?:OracleEntryGloss;glosses?:OracleEntryGloss[]}
export function oracleGlossSourceLabel(source:string):string{if(source==='shuowen')return'说文';if(source==='kangxi')return'康熙';if(source==='unihan')return'Unihan';return source}
export interface OracleSample {entry_id:string;ordinal:number;member:string;token_id:string;document_id:string;bbox:string;rubbing_name:string;sentence_id:string;source_prefix:string}
export interface OraclePage<T> {items:T[];total:number;page:number;limit:number}
export interface OracleStats {entries:number;samples:number;categories:Record<string,number>;verified_novel_decipherments:number}
export interface OracleQuestion {id:string;reference:string;options:string[];origin:string;image?:string}
export interface OracleReview {question:OracleQuestion;attempts:number;errors:number;streak:number;last:number;due:number}
export interface OracleEvidence {id:string;n:number;source:string;kind:'neutral'|'support'|'counter';note:string}
export interface OracleDossier {state:'pending'|'investigating'|'rejected';claim:string;evidence:OracleEvidence[]}
export interface OracleFavoritePlate {document_id:string;rubbing_name:string;entry_id?:string;sample_ordinal?:number;preview_gloss?:string;favorited_at:number}
export interface OracleProfile {format:'oraclegraph-study-v2';learned:string[];favorites:string[];favorite_plates?:OracleFavoritePlate[];favorited_at?:Record<string,number>;notes:Record<string,string>;reviews:Record<string,OracleReview>;dossiers:Record<string,OracleDossier>;meta:Record<string,{display:string}>}
export interface OracleProfileVersion {revision:number;payload:OracleProfile}
export interface OracleParallel {comparison_id:string;references:string[];patterns:number;target_token:string;target_ordinal:number;comparison_token:string;comparison_ordinal:number}
export interface OracleCandidate {id:string;label:string;rank:number;occurrences:number;documents:number;sentences:number;comparison_count:number;sampled:number;in_bounds:number;pairs:OracleParallel[];identity_verified:boolean;decipherment_verified:boolean;snapshot_date:string}
export interface OracleToken {token_id:string;label:string;sublabel?:string;bbox?:string;order_number?:number;reference_candidates:string[];selected:boolean;entry_id?:string;sample_ordinal?:number}
export interface OracleInscription {sentence_id:string;document_id:string;document_width?:number;document_height?:number;group_category?:string;token_count:number;tokens:OracleToken[];status?:string}
export const oracleLabels:Record<string,string>={editorial_reference:'OBIMD 参考释文',dataset_reference:'HUST 参考释文',no_reference:'缺少参考释文',dataset_undeciphered:'HUST 未释分区',dataset_other:'HUST 其他分类',unlabeled:'无主标签字例'}
function url(path:string,params:Record<string,string|number>={}) {const q=new URLSearchParams(Object.entries(params).map(([k,v])=>[k,String(v)]));return useApiUrl()+'/oracle'+path+(q.size?'?'+q:'')}
export async function oracleGet<T>(path:string,params:Record<string,string|number>={},signal?:AbortSignal){return (await apiRequestEnvelope<T>(url(path,params),{signal,cache:'no-store'})).data}
export async function oraclePutProfile(revision:number,payload:OracleProfile){return (await apiRequestEnvelope<OracleProfileVersion>(url('/profile'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,payload})})).data}
export function oracleImage(id:string,n=0,kind='preview',size='thumb',whole=false){return url(whole?'/context':'/image',{id,n,kind,size})}
export function oracleEntryLink(id:string,n=0){return {path:'/oracle/entry',query:{id,n:String(n)}}}
