import type {PaperAITask} from '@/api/papersAI'
import type {LatexFile} from './latexSymbols'
import {latexCode} from './latexSymbols'
import {lintLatex} from './latexDiagnostics'

export interface PaperPromptSuggestion {id:string;text:string;task:PaperAITask;detected:boolean}
interface PromptContext {path:string;source:string;files:readonly LatexFile[];selection?:{from:number;to:number}|null;diagnostics?:string;hasHistory:boolean}
const MAX_IDLE_SCAN=256*1024
const lineOf=(source:string,offset:number)=>1+(source.slice(0,offset).match(/\n/g)||[]).length
const issueNames:Record<string,string>={
 'extra-brace':'花括号可能不匹配','unclosed-brace':'花括号可能未闭合','mismatched-environment':'LaTeX 环境的开始与结束标记可能不匹配','extra-environment-end':'环境结束标记可能缺少对应开始标记','unclosed-environment':'LaTeX 环境可能未闭合','duplicate-label':'可能存在重复标签','duplicate-bibitem':'可能存在重复文献键','empty-reference':'可能存在空引用键','missing-project-file':'可能存在未找到的引用文件','unknown-label':'可能存在未定义的标签','unknown-citation':'可能存在未定义的文献键',
}

// One idle suggestion, derived locally from the current source. These are
// possible issues, not compiler verdicts. No provider requests or project
// file reads are made by this helper. Never complete a nonempty draft.
export function paperIdlePrompt(input:string,c:PromptContext):PaperPromptSuggestion|null{
 if(input.length)return null
 const selection=c.selection&&c.selection.from>=0&&c.selection.to<=c.source.length&&c.selection.to>c.selection.from?c.selection:null
 const scope=selection?'选中的论文段落':'当前文件'
 const make=(id:string,text:string,detected=false,task:PaperAITask='explain')=>({id,text,detected,task})
 if(!c.source.trim())return null
 // Current failed-build diagnostics are passed only for the matching source
 // revision. A selection may not include those lines, so don't use them there.
 if(c.diagnostics?.trim()&&!selection)return make('compile','分析当前文件的编译错误，说明原因并给出最小修复建议。',true)
 if(c.source.length<=MAX_IDLE_SCAN&&/\.(tex|ltx)$/i.test(c.path)){
  const within=(from:number,to:number)=>!selection||(from>=selection.from&&to<=selection.to)
  const issues=lintLatex(c.source,{path:c.path,files:c.files}).issues.filter(i=>issueNames[i.code]&&within(i.from,i.to))
  const issue=issues.find(i=>i.severity==='error')||issues[0]
  if(issue){const line=lineOf(c.source,issue.from);return make('lint:'+issue.code+':'+line,`检查${scope}第 ${line} 行${issueNames[issue.code]}的问题，说明原因并给出修改建议。`,true)}
  const code=latexCode(c.source)
  for(const m of code.matchAll(/\b(?:TODO|FIXME|TBD|PLACEHOLDER)\b|待补充|待完成|待完善/g)){
   if(!within(m.index,m.index+m[0].length))continue
   const line=lineOf(c.source,m.index)
   return make('placeholder:'+line,`检查${scope}第 ${line} 行的待补充标记，建议需要完善的内容，不编造研究结果。`,true)
  }
 }
 if(selection)return make('selection','润色选中的论文段落，保留研究事实、公式和引用。',false,'revise')
 if(c.hasHistory)return make('followup','结合刚才的回答，进一步说明可操作的改进建议。')
 const path=c.path.toLowerCase()
 if(path.endsWith('.bib'))return make('bibliography','检查当前参考文献的字段完整性、重复条目和格式一致性。')
 if(/abstract|摘要/.test(path))return make('abstract','检查摘要是否清楚说明研究问题、方法、结果与贡献。')
 if(/method|approach|方法/.test(path))return make('method','检查方法描述中的假设、步骤与逻辑衔接。')
 if(/result|experiment|evaluation|实验|结果/.test(path))return make('results','检查实验结论是否得到数据和对比实验的充分支持。')
 if(/intro|related|引言/.test(path))return make('intro','检查引言中的研究动机、局限和创新点是否衔接清楚。')
 return make('review','检查当前论文内容，指出值得改进的地方。')
}
