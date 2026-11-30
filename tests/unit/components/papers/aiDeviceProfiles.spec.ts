import {describe,it,expect} from 'vitest'
import {cleanDeviceProfiles,supportsPaperAIReasoning,validPaperAIReasoning} from '@/components/papers/aiDeviceProfiles'
const profile={id:'test-id',name:'Provider A',baseURL:'https://provider.example.net/v1/responses',key:'synthetic-device-key',model:'gpt-6.1-sol',models:['gpt-6.1-sol','gpt-6.1-sol'],effort:'high'}
describe('device profile validation',()=>{
 it('normalizes endpoints and limits saved metadata',()=>{
  expect(cleanDeviceProfiles({profiles:[profile],activeId:profile.id})).toEqual({profiles:[{...profile,baseURL:'https://provider.example.net/v1',models:['gpt-6.1-sol']}],activeId:profile.id})
 })
 it('rejects invalid addresses, credential echoes and invalid selections',()=>{
  for(const p of [{...profile,baseURL:'https://127.0.0.1/v1'},{...profile,name:profile.key},{...profile,models:[profile.key]},{...profile,effort:'bad'}])expect(()=>cleanDeviceProfiles({profiles:[p],activeId:p.id})).toThrow()
  expect(()=>cleanDeviceProfiles({profiles:[profile],activeId:'other'})).toThrow()
 })
 it('only enables known reasoning models',()=>{
  expect(supportsPaperAIReasoning('gpt-6.1-sol')).toBe(true)
  expect(supportsPaperAIReasoning('gpt-4o')).toBe(false)
  expect(validPaperAIReasoning('xhigh')).toBe(true)
  expect(cleanDeviceProfiles({profiles:[{...profile,model:'gpt-4o'}],activeId:profile.id}).profiles[0]?.effort).toBe('')
 })
})
