import {normalizePaperAIBase,paperAIModelPattern,validPaperAIBase,validPaperAIKey} from './aiProvider'
export type PaperAIReasoningEffort=''|'low'|'medium'|'high'|'xhigh'
export interface PaperAIServiceProfile {id:string;name:string;baseURL:string;key:string;model:string;models:string[];effort:PaperAIReasoningEffort}
export interface PaperAIServiceProfiles {profiles:PaperAIServiceProfile[];activeId:string}
const DB='atoman-papers-ai-profiles-v1', STORE='accounts', MAX=20, MAX_BYTES=2*1024*1024
const idPattern=/^[a-zA-Z0-9_-]{1,128}$/
export const emptyDeviceProfiles=():PaperAIServiceProfiles=>({profiles:[],activeId:''})
export const supportsPaperAIReasoning=(model:string)=>/(?:^|\/)(?:gpt-(?:5|6)(?:[.-]|$)|o[1-9](?:[.-]|$))|codex/i.test(model)
export const validPaperAIReasoning=(value:unknown):value is PaperAIReasoningEffort=>typeof value==='string'&&['','low','medium','high','xhigh'].includes(value)
export function cleanDeviceProfiles(value:unknown):PaperAIServiceProfiles{
 if(!value||typeof value!=='object')throw Error('Invalid configuration')
 const data=value as PaperAIServiceProfiles
 if(!Array.isArray(data.profiles)||data.profiles.length>MAX||typeof data.activeId!=='string')throw Error('Invalid configuration')
 // Drop only the unusable entries. One stale profile (for example after a
 // validation rule tightened) must not make every saved profile unreadable.
 const profiles:PaperAIServiceProfile[]=[]
 for(const p of data.profiles){
  if(!p||typeof p.id!=='string'||!idPattern.test(p.id)||profiles.some(x=>x.id===p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>80||typeof p.baseURL!=='string'||!validPaperAIBase(p.baseURL,true,[])||typeof p.key!=='string'||!validPaperAIKey(p.key)||typeof p.model!=='string'||!paperAIModelPattern.test(p.model)||!Array.isArray(p.models)||[p.name,p.baseURL,p.model].some(x=>x.includes(p.key)))continue
  const models=[...new Set(p.models.filter(m=>typeof m==='string'&&paperAIModelPattern.test(m)&&!m.includes(p.key)))].slice(0,512)
  const effort=validPaperAIReasoning(p.effort)&&supportsPaperAIReasoning(p.model)?p.effort:'' as const
  profiles.push({id:p.id,name:p.name.trim(),baseURL:normalizePaperAIBase(p.baseURL),key:p.key,model:p.model,models,effort})
 }
 return {profiles,activeId:profiles.some(p=>p.id===data.activeId)?data.activeId:''}
}
type Stored={owner:string;version:number;key:CryptoKey;iv:Uint8Array<ArrayBuffer>;cipher:ArrayBuffer}
const aad=(owner:string)=>new TextEncoder().encode(DB+':'+owner)
function checkOwner(owner:string){if(!idPattern.test(owner)||!globalThis.crypto?.subtle||!globalThis.indexedDB)throw Error('Secure device storage unavailable')}
function openDB():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1)
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'owner'})
  req.onerror=()=>reject(Error('Device storage unavailable'))
  req.onblocked=()=>reject(Error('Device storage blocked'))
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db)}
 })
}
async function readStored(owner:string):Promise<Stored|undefined>{
 const db=await openDB()
 try{return await new Promise<Stored|undefined>((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(owner)
  req.onsuccess=()=>resolve(req.result as Stored|undefined)
  req.onerror=()=>reject(Error('Device storage read failed'))
  tx.onabort=()=>reject(Error('Device storage interrupted'))
 })}finally{db.close()}
}
async function decrypt(owner:string,row:Stored|undefined):Promise<PaperAIServiceProfiles>{
 if(!row)return emptyDeviceProfiles()
 if(row.owner!==owner||!Number.isSafeInteger(row.version)||row.version<1||row.key?.extractable!==false||row.key.algorithm.name!=='AES-GCM'||row.iv?.length!==12||!row.cipher||row.cipher.byteLength>MAX_BYTES)throw Error('Invalid device vault')
 const bytes=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:aad(owner)},row.key,row.cipher))
 try{return cleanDeviceProfiles(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)))}finally{bytes.fill(0)}
}
export async function loadDeviceProfiles(owner:string){checkOwner(owner);return decrypt(owner,await readStored(owner))}
async function compareWrite(row:Stored,expected:number,valid:()=>boolean){
 const db=await openDB()
 try{return await new Promise<boolean>((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.get(row.owner)
  let written=false
  req.onsuccess=()=>{
   if(!valid()||(req.result?.version||0)!==expected)return
   store.put(row);written=true
  }
  tx.oncomplete=()=>resolve(written)
  tx.onerror=()=>reject(Error('Device storage write failed'))
  tx.onabort=()=>reject(Error('Device storage interrupted'))
 })}finally{db.close()}
}
// Explicit opt-in via Save and use. The nonextractable device key avoids
// repeated passphrase prompts. This protects against plaintext storage, NOT
// malicious same-origin scripts or someone with control of the browser.
// Data stays in this browser and is not synced to the server.
export async function updateDeviceProfiles(owner:string,change:(current:PaperAIServiceProfiles)=>PaperAIServiceProfiles,valid:()=>boolean=()=>true){
 checkOwner(owner)
 for(let attempt=0;attempt<2;attempt++){
  if(!valid())throw Error('Account changed')
  const prior=await readStored(owner),next=change(await decrypt(owner,prior)),data=cleanDeviceProfiles(next)
  // Reading tolerates stale entries; a write must never silently drop one.
  if(data.profiles.length!==next.profiles.length||data.activeId!==next.activeId)throw Error('Invalid service profile')
  const key=prior?.key||await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const iv=crypto.getRandomValues(new Uint8Array(12)),plain=new TextEncoder().encode(JSON.stringify(data))
  try{
   if(plain.length>MAX_BYTES-16)throw Error('Device profile limit')
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(owner)},key,plain)
   if(await compareWrite({owner,version:(prior?.version||0)+1,key,iv,cipher},prior?.version||0,valid))return data
  }finally{plain.fill(0)}
 }
 throw Error('Configuration changed in another tab')
}
