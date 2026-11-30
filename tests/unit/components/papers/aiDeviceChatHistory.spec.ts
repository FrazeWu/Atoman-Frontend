import {describe,it,expect} from 'vitest'
import {cleanChatHistory,emptyChatHistory,saveChatThread,MAX_CHAT_THREADS} from '@/components/papers/aiDeviceChatHistory'
const secret='synthetic-history-key',turns=[{task:'explain' as const,instruction:'Analyze the paper',reply:'A complete answer'}]
describe('local encrypted conversation history data',()=>{
 it('keeps history disabled by default',()=>expect(saveChatThread(emptyChatHistory(),'id1',turns,secret)).toEqual(emptyChatHistory()))
 it('preserves multiple named conversations and the original title',()=>{
  let data=saveChatThread({...emptyChatHistory(),enabled:true},'id1',turns,secret)
  data=saveChatThread(data,'id2',[{...turns[0]!,instruction:'Second question'}],secret)
  expect(data.activeId).toBe('id2');expect(data.threads.map(t=>t.title)).toEqual(['Second question','Analyze the paper'])
  data=saveChatThread(data,'id1',[...turns,{...turns[0]!,instruction:'Follow up'}],secret)
  expect(data.threads[0]?.title).toBe('Analyze the paper');expect(data.threads[0]?.turns).toHaveLength(2)
 })
 it('rejects invalid history, credential echoes, and overflow without deleting older conversations',()=>{
  expect(()=>saveChatThread({...emptyChatHistory(),enabled:true},'id1',[{...turns[0]!,reply:secret}],secret)).toThrow()
  expect(()=>cleanChatHistory({enabled:true,activeId:'missing',threads:[]})).toThrow()
  let data={...emptyChatHistory(),enabled:true}
  for(let i=0;i<MAX_CHAT_THREADS;i++)data=saveChatThread(data,'id'+i,turns,secret)
  expect(()=>saveChatThread(data,'extra',turns,secret)).toThrow()
  expect(data.threads).toHaveLength(MAX_CHAT_THREADS)
 })
})
