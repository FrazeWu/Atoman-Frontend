import type { PaperFile, PaperTextReplacement } from '@/api/papers'

export interface ProjectMatch { fileId: string; path: string; revision: number; line: number; column: number; preview: string; length:number; offset:number; before:string; matched:string; after:string }
export interface ProjectSearch { total: number; matches: ProjectMatch[] }
export interface ProjectSearchOptions {caseSensitive?:boolean;wholeWord?:boolean;regex?:boolean;include?:string;exclude?:string}
export type ProjectReplaceScope={fileId:string;offset?:number;length?:number;revision?:number}
const encoder=new TextEncoder()
function pathAllowed(path:string,options:ProjectSearchOptions){
 const parts=(value:string|undefined)=>(value||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean)
 const name=path.toLowerCase(),include=parts(options.include),exclude=parts(options.exclude)
 return (!include.length||include.some(p=>name.includes(p)))&&!exclude.some(p=>name.includes(p))
}
function searchPattern(query:string,options:ProjectSearchOptions){
 if(!query||query.includes('\n'))return null
 if(query.length>250)throw Error('查找内容最多 250 个字符。')
 const escaped=options.regex?query:query.replace(/[.*+?^$()[\]{}|\\]/g,'\\$&')
 const source=options.wholeWord?'(?<![\\p{L}\\p{N}\\p{M}_])(?:'+escaped+')(?![\\p{L}\\p{N}\\p{M}_])':escaped
 try{return new RegExp(source,options.caseSensitive===false?'giu':'gu')}
 catch{throw Error('正则表达式无效，请检查语法。')}
}
// Regex mode is called only in a disposable worker by the workspace.
// A zero-width result is deliberately refused: it has ambiguous edit ranges.
function scanMatches(file:PaperFile,pattern:RegExp,visit:(line:string,row:number,at:number,matched:string,offset:number)=>void){
 let offset=0,row=1
 for(const line of file.content.split('\n')){
  pattern.lastIndex=0
  let match:RegExpExecArray|null
  while((match=pattern.exec(line))!==null){
   if(!match[0].length)throw Error('不支持零长度匹配，请使用能匹配实际文本的表达式。')
   visit(line,row,match.index,match[0],offset+match.index)
  }
  offset+=line.length+1;row++
 }
}
export function searchProject(files: readonly PaperFile[], query: string, options:ProjectSearchOptions={}): ProjectSearch {
 const result: ProjectSearch = { total: 0, matches: [] }
 const pattern=searchPattern(query,options)
 if(!pattern)return result
 for(const file of files){
  if(file.kind!=='text'||!pathAllowed(file.path,options))continue
  scanMatches(file,pattern,(line,row,at,matched,offset)=>{
   result.total++
   if(result.matches.length<200){
    const before=line.slice(Math.max(0,at-50),at),after=line.slice(at+matched.length,at+matched.length+80)
    result.matches.push({fileId:file.id,path:file.path,revision:file.revision,line:row,column:at+1,length:matched.length,offset,preview:before+matched+after,before,matched,after})
   }
  })
 }
 return result
}
// Replacement is literal even for regex searches. Preflight byte sizes
// before allocating output; never interpret TeX dollars as capture expansion.
export function planProjectReplacement(files: readonly PaperFile[], query: string, replacement: string,options:ProjectSearchOptions={},scope?:ProjectReplaceScope): PaperTextReplacement[] {
 const pattern=searchPattern(query,options)
 if(!pattern)return []
 const result:PaperTextReplacement[]=[]
 let bytes=0
 const replacementBytes=encoder.encode(replacement).byteLength
 for(const file of files){
  if(file.kind!=='text'||!pathAllowed(file.path,options)||(scope&&file.id!==scope.fileId))continue
  if(scope?.revision!==undefined&&scope.revision!==file.revision)throw Error('搜索结果已过期。')
  let nextBytes=encoder.encode(file.content).byteLength,count=0
  const selected=(offset:number,matched:string)=>scope?.offset===undefined||(scope.offset===offset&&scope.length===matched.length)
  scanMatches(file,pattern,(_line,_row,_at,matched,offset)=>{
   if(!selected(offset,matched)||matched===replacement)return
   count++;nextBytes+=replacementBytes-encoder.encode(matched).byteLength
  })
  if(!count)continue
  if(nextBytes>1024*1024||nextBytes<0||bytes+nextBytes>4*1024*1024)throw Error('替换后的源码超过项目容量限制。')
  let content='',last=0
  scanMatches(file,pattern,(_line,_row,_at,matched,offset)=>{
   if(!selected(offset,matched)||matched===replacement)return
   content+=file.content.slice(last,offset)+replacement
   last=offset+matched.length
  })
  content+=file.content.slice(last)
  bytes+=nextBytes
  result.push({file_id:file.id,base_revision:file.revision,content})
 }
 return result
}

export interface PaperReference { key: string; title: string; fileId: string; path: string; line: number }

export function bibtexReferences(files: readonly PaperFile[]): PaperReference[] {
  const results: PaperReference[] = []
  for (const file of files) {
    if (file.kind !== 'text' || !/\.bib$/i.test(file.path)) continue
    const text = file.content
    const start = /^[ \t]*@([A-Za-z]+)\s*([{(])/gm
    let m: RegExpExecArray | null
    let line=1, lineOffset=0
    while ((m = start.exec(text)) && results.length < 2000) {
      const opener = m[2]!, closer = opener === '{' ? '}' : ')'
      const bodyStart = start.lastIndex
      let depth = 1, braces = 0, quote = false, j = bodyStart
      for (; j < text.length; j++) {
        const c = text[j]!
        if (c === '\\') { j++; continue }
        if (c === '"' && (opener === '{' ? depth === 1 : braces === 0)) { quote = !quote; continue }
        if (opener === '(') {
          if (c === '{') braces++
          if (c === '}' && braces > 0) braces--
          if (braces || quote) continue
        } else if (quote) continue
        if (c === opener) depth++
        if (c === closer && --depth === 0) break
      }
      // Incomplete entries are not safe citation suggestions.
      if (depth !== 0) break
      start.lastIndex = j + 1
      if (/^(comment|string|preamble)$/i.test(m[1]!)) continue
      const body = text.slice(bodyStart, j)
      const keyMatch = /^\s*([^\s,{}()%]+)\s*,/.exec(body)
      if (!keyMatch || /[\\%]/.test(keyMatch[1]!)) continue
      const title = /(?:^|,)\s*title\s*=\s*(?:\{([^\n]{0,400})|"([^"\n]{0,400})")/i.exec(body)
      const caption = (title?.[1] || title?.[2] || '').split(/\},\s*\w+\s*=/)[0]!.replace(/[{}]+$/g,'').trim().slice(0, 200)
      // Count each prefix segment once instead of splitting the entire
      // prefix for every reference in a large bibliography.
      for(;lineOffset<m.index;lineOffset++)if(text.charCodeAt(lineOffset)===10)line++
      results.push({ key: keyMatch[1]!, title: caption, fileId: file.id, path: file.path, line })
    }
  }
  return results
}

export function changedLineRange(oldText: string, newText: string): { from: number; oldTo: number; newTo: number } | null {
  if (oldText === newText) return null
  const a = oldText.split('\n'), b = newText.split('\n')
  let first = 0, end = 0
  while (first < Math.min(a.length, b.length) && a[first] === b[first]) first++
  while (end < Math.min(a.length, b.length) - first && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  return { from: first + 1, oldTo: a.length - end, newTo: b.length - end }
}
