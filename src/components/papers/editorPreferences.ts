export type PaperEditorPreferences={fontSize:number;wrap:boolean;lineNumbers:boolean;autoCompletion:boolean}
export const defaultEditorPreferences:Readonly<PaperEditorPreferences>={fontSize:14,wrap:true,lineNumbers:true,autoCompletion:true}
export function normalizeEditorPreferences(value:unknown):PaperEditorPreferences{
 const v=value&&typeof value==='object'?value as Partial<PaperEditorPreferences>:{}
 return {fontSize:typeof v.fontSize==='number'&&Number.isInteger(v.fontSize)&&v.fontSize>=12&&v.fontSize<=22?v.fontSize:14,wrap:typeof v.wrap==='boolean'?v.wrap:true,lineNumbers:typeof v.lineNumbers==='boolean'?v.lineNumbers:true,autoCompletion:typeof v.autoCompletion==='boolean'?v.autoCompletion:true}
}
const key=(account:string)=>'atoman.papers.editor-preferences.v1:'+encodeURIComponent(account)
export function loadEditorPreferences(storage:Pick<Storage,'getItem'>,account:string){
 if(!account)return {...defaultEditorPreferences}
 try{return normalizeEditorPreferences(JSON.parse(storage.getItem(key(account))||'null'))}catch{return {...defaultEditorPreferences}}
}
export function saveEditorPreferences(storage:Pick<Storage,'setItem'>,account:string,value:PaperEditorPreferences){
 if(account)try{storage.setItem(key(account),JSON.stringify(normalizeEditorPreferences(value)))}catch{/* Optional browser preference. */}
}
