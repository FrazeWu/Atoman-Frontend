import type {PaperCompiler,PaperCompileJob,PaperCompileMode} from '@/api/papers'

export const AUTO_COMPILE_IDLE_MS=15000
export const AUTO_COMPILE_MIN_INTERVAL_MS=60000

export function compileInputIdentity(revision:number|undefined,compiler:PaperCompiler,mode:PaperCompileMode='full'):string{
 return revision&&Number.isSafeInteger(revision)&&revision>0?revision+':'+compiler+(mode==='fast'?':fast':''):''
}
export function matchesCompileInput(job:PaperCompileJob|null|undefined,projectId:string,revision:number|undefined,compiler:PaperCompiler,mode:PaperCompileMode='full'):boolean{
 return !!job&&job.project_id===projectId&&!!revision&&job.source_revision===revision&&(job.compiler||'pdflatex')===compiler&&(job.compile_mode||'full')===mode
}
// An accepted failure/cancellation is also an attempt at these exact inputs.
// Automatic compilation must never endlessly retry unchanged broken source.
export function needsAutomaticCompile(input:{dirty:boolean;projectId:string;revision:number|undefined;compiler:PaperCompiler;mode?:PaperCompileMode;current:PaperCompileJob|null;preview:PaperCompileJob|null;attempted:string}):boolean{
 const key=compileInputIdentity(input.revision,input.compiler,input.mode)
 if(!key||!input.projectId)return false
 if(input.dirty)return true
 if(input.attempted===key)return false
 // A complete result is sufficient for preview, but a fast result can
 // never stand in for a requested full compile.
 if(input.mode==='fast'&&(matchesCompileInput(input.current,input.projectId,input.revision,input.compiler,'full')||
  (input.preview?.status==='succeeded'&&input.preview.pdf_available&&matchesCompileInput(input.preview,input.projectId,input.revision,input.compiler,'full'))))return false
 return !matchesCompileInput(input.current,input.projectId,input.revision,input.compiler,input.mode)&&
  !(input.preview?.status==='succeeded'&&input.preview.pdf_available&&matchesCompileInput(input.preview,input.projectId,input.revision,input.compiler,input.mode))
}
export function automaticCompileDelay(now:number,lastChange:number,lastAttempt:number|null):number{
 return Math.max(0,AUTO_COMPILE_IDLE_MS-(now-lastChange),lastAttempt===null?0:AUTO_COMPILE_MIN_INTERVAL_MS-(now-lastAttempt))
}
