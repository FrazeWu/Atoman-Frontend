<template>
 <div v-if="safeHtml!==null" class="paper-chat-markdown" v-html="safeHtml" />
 <div v-else class="paper-chat-plain">{{text}}</div>
</template>
<script setup lang="ts">
import {computed} from 'vue'
import {Marked} from 'marked'
import DOMPurify from 'dompurify'
const props=defineProps<{text:string}>()
// Model responses are untrusted. Keep only inert formatting, without links,
// images, embedded content, styles, IDs, or any externally loaded resources.
const parser=new Marked({gfm:true,breaks:true})
const escapeHtml=(text:string)=>text.replace(/[&<>"']/g,value=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[value]||value))
// Avoid producing resource-loading markup even during sanitization.
parser.use({renderer:{html(token){return escapeHtml(token.text)},image(token){return escapeHtml(token.text||'')},link(token){return this.parser.parseInline(token.tokens)}}})
const safeHtml=computed(()=>{
 if(!DOMPurify.isSupported)return null
 try{return DOMPurify.sanitize(parser.parse(props.text,{async:false}),{
  ALLOWED_TAGS:['p','br','strong','em','del','s','ul','ol','li','blockquote','pre','code','h1','h2','h3','h4','h5','h6','table','thead','tbody','tr','th','td','hr','span'],
  ALLOWED_ATTR:[],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false,FORBID_TAGS:['img','iframe','script','style','svg','math','form','input','button'],
 })}catch{return null}
})
</script>
<style scoped>
.paper-chat-markdown,.paper-chat-plain{min-width:0;overflow-wrap:anywhere;line-height:1.65;white-space:normal}
.paper-chat-plain{white-space:pre-wrap}
.paper-chat-markdown :deep(p){margin:0 0 .6em;color:inherit}
.paper-chat-markdown :deep(p:last-child){margin-bottom:0}
.paper-chat-markdown :deep(ul),.paper-chat-markdown :deep(ol){padding-left:1.4em;margin:.35em 0 .6em;list-style:revert}
.paper-chat-markdown :deep(li){margin:.25em 0}
.paper-chat-markdown :deep(h1),.paper-chat-markdown :deep(h2),.paper-chat-markdown :deep(h3),.paper-chat-markdown :deep(h4),.paper-chat-markdown :deep(h5),.paper-chat-markdown :deep(h6){font-size:1em;font-weight:650;margin:.7em 0 .3em}
.paper-chat-markdown :deep(pre){overflow:auto;white-space:pre-wrap;margin:.5em 0;background:var(--a-color-bg-soft,#f1f3f5);padding:8px;border-radius:6px;max-height:none}
.paper-chat-markdown :deep(code){font-size:.92em;font-family:monospace}
.paper-chat-markdown :deep(blockquote){margin:.5em 0;border-left:2px solid var(--a-color-border-soft,#ddd);padding-left:9px}
.paper-chat-markdown :deep(table){display:block;overflow:auto;max-width:100%;border-collapse:collapse}
.paper-chat-markdown :deep(td),.paper-chat-markdown :deep(th){border:1px solid var(--a-color-border-soft,#ddd);padding:4px}
</style>
