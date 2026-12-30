import {describe,it,expect} from 'vitest'
import {cleanDeviceProfiles,supportsPaperAIReasoning,validPaperAIReasoning} from '@/components/papers/aiDeviceProfiles'
const profile={id:'test-id',name:'Provider A',baseURL:'https://provider.example.net/v1/responses',key:'synthetic-device-key',model:'gpt-6.1-sol',models:['gpt-6.1-sol','gpt-6.1-sol'],effort:'high'}
describe('device profile validation',()=>{
 it('normalizes endpoints and limits saved metadata',()=>{
  expect(cleanDeviceProfiles({profiles:[profile],activeId:profile.id})).toEqual({profiles:[{...profile,baseURL:'https://provider.example.net/v1',models:['gpt-6.1-sol']}],activeId:profile.id})
 })
 it('drops unusable profiles without losing the valid ones',()=>{
  const good={...profile,id:'good'}
  for(const p of [{...profile,baseURL:'https://127.0.0.1/v1'},{...profile,name:profile.key},{...profile,key:'short'}]){
   const cleaned=cleanDeviceProfiles({profiles:[p,good],activeId:p.id})
   expect(cleaned.profiles.map(x=>x.id)).toEqual(['good'])
   expect(cleaned.activeId).toBe('')
  }
  expect(cleanDeviceProfiles({profiles:[{...profile,models:[profile.key,'gpt-6.1-sol','bad model']}],activeId:profile.id}).profiles[0]?.models).toEqual(['gpt-6.1-sol'])
  expect(cleanDeviceProfiles({profiles:[{...profile,effort:'bad'}],activeId:profile.id}).profiles[0]?.effort).toBe('')
  expect(cleanDeviceProfiles({profiles:[profile],activeId:'other'}).activeId).toBe('')
  expect(()=>cleanDeviceProfiles(null)).toThrow()
 })
 it('only enables known reasoning models',()=>{
  expect(supportsPaperAIReasoning('gpt-6.1-sol')).toBe(true)
  expect(supportsPaperAIReasoning('gpt-4o')).toBe(false)
  expect(validPaperAIReasoning('xhigh')).toBe(true)
  expect(cleanDeviceProfiles({profiles:[{...profile,model:'gpt-4o'}],activeId:profile.id}).profiles[0]?.effort).toBe('')
 })
})
