import { createPublicReader, previewEnabled, productionEnabled } from './publicAdapter.mjs?v=vb2-20261225-r3'

const STAGING_BACKEND = 'https://asrkcguvzscgtysnivsq.supabase.co'
const PRODUCTION_BACKEND = 'https://yktioliukcrrccrfwxad.supabase.co'
const PREVIEW_HOSTS = ['virtual-bastard-v2-preview.styrian-bastards-website.pages.dev','virtual-bastard-21-22-preview.styrian-bastards-website.pages.dev']
export function isWebsitePreview(location) {
  return location?.protocol === 'https:' && PREVIEW_HOSTS.includes(location.hostname) &&
    location.port === '' && new URLSearchParams(location.search).get('vbpreview') === '1'
}
export function isWebsiteProduction(location) {
  return location?.protocol === 'https:' && ['styrian-bastards.at','www.styrian-bastards.at'].includes(location.hostname) &&
    location.port === '' && !new URLSearchParams(location.search).has('vbpreview')
}
function backendFor(location) {
  if(isWebsitePreview(location)&&previewEnabled('true',STAGING_BACKEND)) return STAGING_BACKEND
  if(isWebsiteProduction(location)&&productionEnabled('true',PRODUCTION_BACKEND)) return PRODUCTION_BACKEND
  return null
}
export function createWebsiteReader(location, key, fetcher=fetch) {
  const BACKEND=backendFor(location)
  if (!BACKEND ||
      typeof key !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('Virtual Bastard disabled')
  return createPublicReader(async (name,args) => {
    // All names and args are selected exclusively by createPublicReader.
    // No browser cookies/auth token/user text/personal IDs in the request; game filters use only public team IDs resolved from fixed slugs.
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),8000)
    try {
      const response=await fetcher(BACKEND+'/rest/v1/rpc/'+name,{
        method:'POST', headers:{apikey:key,'Content-Type':'application/json',Accept:'application/json'},
        body:JSON.stringify(args), credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer', signal:controller.signal,
      })
      if(!response.ok) return {data:null,error:true}
      return {data:await response.json(),error:null}
    } catch { return {data:null,error:true} }
    finally { clearTimeout(timer) }
  })
}

// Separate fixed public knowledge endpoint. Never fetch the revisions table or
// internal feed, and never pass search text, identifiers or authentication.
export function createWebsiteKnowledgeReader(location,key,fetcher=fetch){
  const BACKEND=backendFor(location)
  if(!BACKEND||typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw new Error('Virtual Bastard disabled')
  return async()=>{
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),8000)
    try{
      const response=await fetcher(BACKEND+'/rest/v1/rpc/vb_public_knowledge',{
        method:'POST',headers:{apikey:key,'Content-Type':'application/json',Accept:'application/json'},body:'{}',
        credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,
      })
      if(!response.ok)throw new Error('Public knowledge unavailable')
      const data=await response.json()
      if(!Array.isArray(data)||data.length>200)throw new Error('Invalid public knowledge result')
      return data.filter(row=>row&&typeof row.entry_key==='string'&&typeof row.title==='string'&&typeof row.answer==='string'&&typeof row.source==='string'&&typeof row.published_at==='string'&&Number.isFinite(Date.parse(row.published_at))&&
        (row.audience===undefined||row.audience==='public')&&(row.state===undefined||row.state==='published'))
        .map(row=>({entry_key:row.entry_key.slice(0,80),title:row.title.slice(0,160),answer:row.answer.slice(0,1600),source:row.source.slice(0,250),
          keywords:Array.isArray(row.keywords)?row.keywords.filter(k=>typeof k==='string').slice(0,20).map(k=>k.slice(0,80)):[],audience:'public',state:'published'}))
    }finally{clearTimeout(timer)}
  }
}
