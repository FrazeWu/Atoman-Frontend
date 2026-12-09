import {describe,it,expect} from 'vitest'
import {emptyProfile,parseProfile,mergeProfile,nextReview} from '@/views/oracle/profileData'
import {buildAppRoutes} from '@/router/buildAppRoutes'
import {createRouter,createMemoryHistory} from 'vue-router'
import {moduleNavOrder,topbarNavOrder} from '@/config/moduleRooms'
const id='o:p6uj3n0aze',question={id,reference:'人',options:['人','日','月','山'],origin:'obimd'}
describe('native OracleGraph migration',()=>{
 it('resolves all native routes and places Oracle last',()=>{
  const r=createRouter({history:createMemoryHistory(),routes:buildAppRoutes()})
  for(const p of ['/oracle','/oracle/catalog','/oracle/entry','/oracle/practice','/oracle/research','/oracle/profile'])expect(r.resolve(p).matched.at(-1)?.path).not.toBe('/:pathMatch(.*)*')
  expect(moduleNavOrder.at(-1)).toBe('oracle');expect(topbarNavOrder.at(-1)).toBe('oracle')
 })
 it('imports v1 progress and safely handles v2 review images',()=>{
  const p=parseProfile({format:'oraclegraph-study-v1',learned:[id],favorites:[],notes:{[id]:'观察'}});expect(p.format).toBe('oraclegraph-study-v2');expect(p.learned).toEqual([id])
  const now=Date.now();const r=nextReview(question,undefined,false,now);p.reviews[id]={...r,question:{...question,image:'https://untrusted.example/image'}};expect(parseProfile(p).reviews[id].question.image).toBeUndefined()
 })
 it('restores the original 13-character atlas slug records without duplicating IDs',()=>{
  const p=parseProfile({...emptyProfile(),learned:['o:p6uj3n0aze'],legacy:JSON.stringify({learned:['ren','ri','constructor'],favorites:['yue']})})
  expect(p.learned).toEqual(['o:p6uj3n0aze','o:p8w7ujqanz']);expect(p.favorites).toEqual(['o:0wfbo7ml5k'])
 })
 it('does not double count on duplicate import and keeps local conflict records',()=>{
  const a=emptyProfile(),b=emptyProfile();a.notes[id]='local';b.notes[id]='import';a.reviews[id]=nextReview(question,undefined,false);b.reviews[id]=a.reviews[id];b.favorites=[id]
  const merged=mergeProfile(a,b);expect(merged.notes[id]).toBe('local');expect(merged.reviews[id].attempts).toBe(1);expect(mergeProfile(merged,b)).toEqual(merged)
 })
 it('rejects invalid IDs and malformed evidence',()=>{
  expect(()=>parseProfile({...emptyProfile(),learned:['../../bad']})).toThrow()
  expect(()=>parseProfile({...emptyProfile(),dossiers:{[id]:{state:'pending',claim:'test',evidence:[{id,n:-1,source:'s',note:'n',kind:'counter'}]}}})).toThrow()
 })
 it('advances review intervals and resets streak after wrong answer',()=>{
  const now=Date.now(),a=nextReview(question,undefined,true,now),b=nextReview(question,a,true,now);expect(a.due-now).toBe(86400000);expect(b.due-now).toBe(3*86400000);const wrong=nextReview(question,b,false,now);expect(wrong.streak).toBe(0);expect(wrong.due-now).toBe(600000)
 })
})
