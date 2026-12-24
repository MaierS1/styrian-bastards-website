import { mountPreview } from './widget.mjs'
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountPreview,{once:true})
else mountPreview()
