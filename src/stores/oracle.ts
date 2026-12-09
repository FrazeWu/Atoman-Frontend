import { defineStore } from 'pinia'
import { ref } from 'vue'
import { oracleGet, oraclePutProfile, type OracleProfile, type OracleProfileVersion } from '@/api/oracle'
import { emptyProfile, parseProfile, mergeProfile } from '@/views/oracle/profileData'
const guestKey='atoman:oracle:guest:v1'
export const useOracleStore=defineStore('oracle',()=>{
 const profile=ref<OracleProfile>(emptyProfile()), revision=ref(0),scope=ref(''),ready=ref(false),saving=ref(false),dirty=ref(false),error=ref('')
 let generation=0
 function readGuest(){try{return parseProfile(JSON.parse(localStorage.getItem(guestKey)||'null'))}catch{return emptyProfile()}}
 async function load(user:string,force=false){
  const target=user||'guest';if(!force&&scope.value===target&&(ready.value||saving.value))return
  const g=++generation;scope.value=target;ready.value=false;saving.value=false;dirty.value=false;error.value='';revision.value=0;profile.value=emptyProfile()
  try{if(target==='guest')profile.value=readGuest();else{const remote=await oracleGet<OracleProfileVersion>('/profile');if(g!==generation)return;profile.value=parseProfile(remote.payload);revision.value=remote.revision}ready.value=true}catch(e){if(g===generation)error.value=e instanceof Error?e.message:'档案加载失败'}
 }
 async function flush(){
  if(!ready.value||saving.value||!dirty.value)return
  if(scope.value==='guest'){try{localStorage.setItem(guestKey,JSON.stringify(profile.value));dirty.value=false;error.value=''}catch{error.value='浏览器存储不足，请导出备份'}return}
  const g=generation;saving.value=true;error.value=''
  try{while(dirty.value&&g===generation){dirty.value=false;const snapshot=parseProfile(profile.value);const r=await oraclePutProfile(revision.value,snapshot);if(g!==generation)return;revision.value=r.revision}}
  catch(e){if(g===generation){dirty.value=true;error.value=e instanceof Error?e.message:'保存失败，请导出档案后重试'}}
  finally{if(g===generation)saving.value=false}
 }
 function edit(fn:(p:OracleProfile)=>void){if(!ready.value)return;fn(profile.value);dirty.value=true;void flush()}
 function importBackup(raw:unknown){if(!ready.value)throw Error('档案尚未加载');const incoming=parseProfile(raw);edit(p=>Object.assign(p,mergeProfile(p,incoming)))}
 function importGuest(){importBackup(readGuest())}
 function reset(){generation++;scope.value='';ready.value=false;saving.value=false;dirty.value=false;error.value='';profile.value=emptyProfile()}
 return {profile,scope,revision,ready,saving,dirty,error,load,edit,flush,importBackup,importGuest,reset}
})
