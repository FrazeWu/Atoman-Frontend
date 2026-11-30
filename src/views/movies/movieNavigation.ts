const origin='https://atoman.local'
const catalog=/^\/movies(?:\/(?:film|tv|people|rankings|lists|me))?$/
const detail=/^\/movies\/(?:work|person|list)\/[0-9a-f-]{36}$/i
export function safeMovieReturn(value:unknown):string|null {
 if(typeof value!=='string'||!value.startsWith('/movies')||value.length>6000)return null
 try {const u=new URL(value,origin);return u.origin===origin&&!u.hash&&(catalog.test(u.pathname)||detail.test(u.pathname))?u.pathname+u.search:null}catch{return null}
}
export function movieCatalogLocation(value:string):{path:string;query:URLSearchParams;fullPath:string} {
 let full=safeMovieReturn(value)||'/movies'
 for(let i=0;i<10;i++){
  const u=new URL(full,origin)
  if(catalog.test(u.pathname))return {path:u.pathname,query:u.searchParams,fullPath:full}
  full=safeMovieReturn(u.searchParams.get('from'))||'/movies'
 }
 return {path:'/movies',query:new URLSearchParams(),fullPath:'/movies'}
}
