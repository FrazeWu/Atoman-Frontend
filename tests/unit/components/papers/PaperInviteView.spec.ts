import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import PaperInviteView from '@/views/papers/PaperInviteView.vue'
import { acceptPaperInvitation } from '@/api/papers'

vi.mock('@/stores/auth',()=>({useAuthStore:()=>({isAuthenticated:true,user:{uuid:'recipient',username:'recipient'}})}))
vi.mock('@/api/papers',()=>({acceptPaperInvitation:vi.fn()}))

describe('Paper invitation recovery',()=>{
 it('retains a navigation link after successful single-use redemption if the route is interrupted',async()=>{
  const pid='550e8400-e29b-41d4-a716-446655440002',token='A'.repeat(43)
  vi.mocked(acceptPaperInvitation).mockResolvedValue({project_id:pid,role:'viewer'})
  const router=createRouter({history:createMemoryHistory(),routes:[
   {path:'/papers/invite',component:PaperInviteView},
   {path:'/papers/:projectId',component:{template:'<div>Project</div>'}},
   {path:'/papers',component:{template:'<div>List</div>'}},
  ]})
  let block=true
  router.beforeEach(to=>block&&to.path==='/papers/'+pid?false:true)
  await router.push('/papers/invite#'+token)
  await router.isReady()
  const wrapper=mount(PaperInviteView,{global:{plugins:[router],stubs:{RouterLink:false}}})
  try{
   await flushPromises()
   expect(router.currentRoute.value.hash).toBe('')
   expect(acceptPaperInvitation).not.toHaveBeenCalled()
   await wrapper.findAll('button').find(b=>b.text()==='接受邀请')!.trigger('click')
   await flushPromises()
   expect(acceptPaperInvitation).toHaveBeenCalledExactlyOnceWith(token)
   expect(wrapper.text()).toContain('邀请已接受')
   expect(wrapper.text()).not.toContain('邀请链接缺失或无效')
   expect(wrapper.findAll('button').some(b=>b.text()==='接受邀请')).toBe(false)
   const link=wrapper.findAll('a').find(a=>a.text()==='打开共享论文')!
   expect(link.attributes('href')).toBe('/papers/'+pid)
   block=false
   await link.trigger('click')
   await flushPromises()
   expect(router.currentRoute.value.path).toBe('/papers/'+pid)
   expect(acceptPaperInvitation).toHaveBeenCalledTimes(1)
  }finally{wrapper.unmount()}
 })
})
