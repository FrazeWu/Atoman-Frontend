<template><img class="paper-file-icon" :src="url" width="16" height="16" alt="" aria-hidden="true" draggable="false" /></template>
<script setup lang="ts">
import {computed} from 'vue'
import manifest from '@/assets/papers/material-icons/manifest.json'
const props=withDefaults(defineProps<{path:string;folder?:boolean;expanded?:boolean}>(),{folder:false,expanded:false})
const assets=import.meta.glob('../../assets/papers/material-icons/*.svg',{eager:true,query:'?url',import:'default'}) as Record<string,string>
const lookup=(map:Record<string,string>,key:string)=>Object.hasOwn(map,key)?map[key]:undefined
const url=computed(()=>{
 const name=props.path.split('/').at(-1)?.toLowerCase()||''
 const suffix=name.split('.').slice(1).join('.')
 const icon=props.folder?lookup(props.expanded?manifest.folderNamesExpanded:manifest.folderNames,name)||(props.expanded?'folder-open':'folder'):
  lookup(manifest.fileNames,name)||lookup(manifest.fileExtensions,suffix)||lookup(manifest.fileExtensions,name.split('.').at(-1)||'')||'file'
 return assets['../../assets/papers/material-icons/'+(lookup(manifest.icons,icon)||'file.svg')]
})
</script>
<style scoped>.paper-file-icon{width:16px;height:16px;object-fit:contain;flex:none;vertical-align:middle}</style>
