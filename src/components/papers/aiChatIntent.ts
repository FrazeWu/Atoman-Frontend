import type {PaperAITask} from '@/api/papersAI'

// Conservative routing: questions and ambiguous requests are read-only.
// Explicit editing verbs produce a reviewable proposal, never a direct write.
export function paperAIChatIntent(instruction:string):{task:PaperAITask;related:boolean}{
 const text=instruction.trim()
 const question=/^(?:请|帮我|请帮我)?\s*(?:解释|分析|检查|评价|审阅|总结|概括|为什么|如何|怎样|是否|能否|什么|哪里)|^(?:please\s+)?(?:explain|analy[sz]e|review|summari[sz]e|check|why|how|what|is|can|does)\b/i.test(text)
 const edit=/(?:润色|改写|重写|翻译|修改|替换|添加|插入|删除|补充|修复|调整|完善|生成|写一|写成|改成|改为|优化|改一下|帮我改)|\b(?:rewrite|revise|polish|translate|replace|insert|add|remove|delete|fix|edit|refactor|draft|improve)\b/i.test(text)
 const project=/(?:整个项目|全项目|跨文件|多文件|所有文件|整篇|全文|全篇|整个论文|整份论文|论文整体|whole (?:paper|project|manuscript)|entire (?:paper|project|manuscript)|across (?:files|sections)|all (?:files|sections)|multiple files|both files)/i.test(text)
 const related=project||/(?:参考文献|引用|编译错误|其他章节|其他文件|bibtex|bibliography|citations?|compile errors?|other (?:files|sections))/i.test(text)
 return {task:edit&&!question?(project?'project':'revise'):'explain',related}
}
