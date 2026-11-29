import {describe,it,expect} from 'vitest'
import {paperIdlePrompt} from '@/components/papers/aiPromptSuggestions'
const base={path:'main.tex',source:'A scientific argument.',files:[],hasHistory:false}
describe('idle-only context-aware paper prompt suggestions',()=>{
 it('never makes suggestions inside a typed draft, including whitespace',()=>{
  for(const draft of ['帮我润','公式',' ','\n','已有完整问题'])expect(paperIdlePrompt(draft,{...base,diagnostics:'Error'})).toBeNull()
 })
 it('prioritizes current compiler diagnostics and concrete source problems',()=>{
  expect(paperIdlePrompt('',{...base,diagnostics:'第 3 行：Undefined control sequence.'})).toMatchObject({id:'compile',detected:true})
  const bad=String.raw`\begin{figure}
\end{table}`
  expect(paperIdlePrompt('',{...base,source:bad})).toMatchObject({id:'lint:mismatched-environment:2',detected:true})
  expect(paperIdlePrompt('',{...base,source:'Introduction\nTODO: add evidence'})).toMatchObject({id:'placeholder:2',detected:true})
  expect(paperIdlePrompt('',{...base,source:String.raw`\input{sections/missing}`,files:[{id:'main',path:'main.tex',kind:'text',revision:1,sha256:''}]})).toMatchObject({id:'lint:missing-project-file:1',detected:true})
 })
 it('does not mislabel comments or verbatim content as findings',()=>{
  const clean=String.raw`% TODO example only
\begin{verbatim}
TODO { unmatched example
\end{verbatim}
Real text.`
  expect(paperIdlePrompt('',{...base,source:clean})).toMatchObject({id:'review',detected:false})
 })
 it('falls back to a relevant review without claiming an issue',()=>{
  expect(paperIdlePrompt('',{...base,path:'sections/abstract.tex'})).toMatchObject({id:'abstract',detected:false})
  expect(paperIdlePrompt('',{...base,path:'refs.bib'})).toMatchObject({id:'bibliography',detected:false})
  expect(paperIdlePrompt('',{...base,selection:{from:0,to:4}})).toMatchObject({id:'selection',detected:false})
  expect(paperIdlePrompt('',{...base,hasHistory:true})).toMatchObject({id:'followup',detected:false})
  expect(paperIdlePrompt('',{...base,source:''})).toBeNull()
 })
 it('does not suggest fixing an issue outside the current selected range',()=>{
  expect(paperIdlePrompt('',{...base,source:'Ordinary prose.\nTODO',selection:{from:0,to:14},diagnostics:'compile error'})).toMatchObject({id:'selection',detected:false})
 })
})
