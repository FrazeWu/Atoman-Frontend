import type {PaperAIHistoryTurn} from '@/api/papersAI'
import {paperAIBytes} from './aiSuggestion'
import {normalizePaperAIBase,validPaperAIKey} from './aiProvider'
export interface PaperChatThread {id:string;title:string;updatedAt:number;turns:PaperAIHistoryTurn[]}
export interface PaperChatHistory {enabled:boolean;activeId:string;threads:PaperChatThread[]}
const DB='atoman-papers-ai-chat-history-v1',STORE='threads'
export const MAX_CHAT_THREADS=12
const MAX_BYTES=4*1024*1024
const idPattern=/^[a-zA-Z0-9_-]{1,128}$/
const recordPattern=/^[0-9a-f]{64}$/
const modes=new Set(['explain','revise','project'])
const bounded=(v:unknown,n:number):v is string=>typeof v==='string'&&!v.includes('\u0000')&&paperAIBytes(v)<=n
export const emptyChatHistory=():PaperChatHistory=>({enabled:false,activeId:'',threads:[]})
export function cleanChatHistory(raw:unknown):PaperChatHistory{
 if(!raw||typeof raw!=='object')throw Error('Invalid history')
 const d=raw as PaperChatHistory
 if(typeof d.enabled!=='boolean'||typeof d.activeId!=='string'||!Array.isArray(d.threads)||d.threads.length>MAX_CHAT_THREADS)throw Error('Invalid history')
 const threads=d.threads.map(thread=>{
  if(!thread||typeof thread.id!=='string'||!idPattern.test(thread.id)||!bounded(thread.title,320)||!thread.title.trim()||!Number.isSafeInteger(thread.updatedAt)||thread.updatedAt<=0||!Array.isArray(thread.turns)||!thread.turns.length||thread.turns.length>40||!thread.turns.every(t=>t&&modes.has(t.task)&&bounded(t.instruction,4000)&&bounded(t.reply,512*1024)))throw Error('Invalid thread')
  const turns=thread.turns.map(({task,instruction,reply})=>({task,instruction,reply}))
  if(turns.reduce((n,t)=>n+paperAIBytes(t.instruction)+paperAIBytes(t.reply),0)>512*1024)throw Error('Thread too large')
  return {id:thread.id,title:thread.title.trim(),updatedAt:thread.updatedAt,turns}
 })
 if(new Set(threads.map(t=>t.id)).size!==threads.length||d.activeId&&!threads.some(t=>t.id===d.activeId))throw Error('Invalid active thread')
 return {enabled:d.enabled,activeId:d.activeId,threads}
}
// A separate scope for each account, project, collaboration epoch and actual
// credential. Model switching does not change the scope. Do not store the
// plaintext credential or endpoint as part of the storage key.
export async function chatHistoryRecordId(owner:string,project:string,epoch:string,base:string,key:string){
 if(![owner,project,epoch].every(id=>idPattern.test(id))||!validPaperAIKey(key)||!globalThis.crypto?.subtle)throw Error('Invalid history scope')
 const input=new TextEncoder().encode(JSON.stringify([DB,owner,project,epoch,normalizePaperAIBase(base),key]))
 try{return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',input)),b=>b.toString(16).padStart(2,'0')).join('')}finally{input.fill(0)}
}
type Row={id:string;version:number;key:CryptoKey;iv:Uint8Array<ArrayBuffer>;cipher:ArrayBuffer}
const aad=(id:string)=>new TextEncoder().encode(DB+':'+id)
function check(id:string){if(!recordPattern.test(id)||!globalThis.indexedDB||!globalThis.crypto?.subtle)throw Error('Device history unavailable')}
function openDB():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1)
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'id'})
  req.onerror=()=>reject(Error('History storage unavailable'))
  req.onblocked=()=>reject(Error('History storage blocked'))
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db)}
 })
}
async function read(id:string){
 const db=await openDB()
 try{return await new Promise<Row|undefined>((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(id)
  req.onsuccess=()=>resolve(req.result as Row|undefined);req.onerror=()=>reject(Error('History read failed'));tx.onabort=()=>reject(Error('History read interrupted'))
 })}finally{db.close()}
}
async function decrypt(id:string,row:Row|undefined){
 if(!row)return emptyChatHistory()
 if(row.id!==id||!Number.isSafeInteger(row.version)||row.version<1||row.key?.extractable!==false||row.key.algorithm.name!=='AES-GCM'||row.iv?.length!==12||!row.cipher||row.cipher.byteLength>MAX_BYTES)throw Error('Invalid history vault')
 const bytes=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:aad(id)},row.key,row.cipher))
 try{return cleanChatHistory(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)))}finally{bytes.fill(0)}
}
export async function loadChatHistory(id:string){check(id);return decrypt(id,await read(id))}
async function compareWrite(row:Row,expected:number){
 const db=await openDB()
 try{return await new Promise<boolean>((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.get(row.id)
  let wrote=false
  req.onsuccess=()=>{if((req.result?.version||0)!==expected)return;store.put(row);wrote=true}
  tx.oncomplete=()=>resolve(wrote);tx.onerror=()=>reject(Error('History write failed'));tx.onabort=()=>reject(Error('History write interrupted'))
 })}finally{db.close()}
}
export async function updateChatHistory(id:string,change:(data:PaperChatHistory)=>PaperChatHistory){
 check(id)
 for(let attempt=0;attempt<3;attempt++){
  const row=await read(id),data=cleanChatHistory(change(await decrypt(id,row)))
  const key=row?.key||await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']),iv=crypto.getRandomValues(new Uint8Array(12)),plain=new TextEncoder().encode(JSON.stringify(data))
  try{
   if(plain.length>MAX_BYTES-16)throw Error('History storage limit')
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(id)},key,plain)
   if(await compareWrite({id,version:(row?.version||0)+1,key,iv,cipher},row?.version||0))return data
  }finally{plain.fill(0)}
 }
 throw Error('History changed in another tab')
}
export function saveChatThread(data:PaperChatHistory,id:string,turns:PaperAIHistoryTurn[],secret:string):PaperChatHistory{
 if(!data.enabled||!turns.length)return data
 if(!validPaperAIKey(secret)||turns.some(t=>t.instruction.includes(secret)||t.reply.includes(secret)))throw Error('Credential in transcript')
 const prior=data.threads.find(t=>t.id===id)
 if(!prior&&data.threads.length>=MAX_CHAT_THREADS)throw Error('History storage limit')
 const title=prior?.title||Array.from(turns[0]!.instruction.trim().replace(/\s+/g,' ')).slice(0,60).join('')||'新对话'
 return cleanChatHistory({enabled:true,activeId:id,threads:[{id,title,updatedAt:Date.now(),turns},...data.threads.filter(t=>t.id!==id)]})
}
