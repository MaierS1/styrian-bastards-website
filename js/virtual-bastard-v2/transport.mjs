import { createPublicReader, previewEnabled } from './publicAdapter.mjs'

const BACKEND = 'https://asrkcguvzscgtysnivsq.supabase.co'
const PREVIEW_HOST = 'virtual-bastard-v2-preview.styrian-bastards-website.pages.dev'
export function isWebsitePreview(location) {
  return location?.protocol === 'https:' && location.hostname === PREVIEW_HOST &&
    location.port === '' && new URLSearchParams(location.search).get('vbpreview') === '1'
}
export function createWebsiteReader(location, key, fetcher=fetch) {
  if (!isWebsitePreview(location) || !previewEnabled('true',BACKEND) ||
      typeof key !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('Staging preview disabled')
  return createPublicReader(async (name,args) => {
    // All names and args are selected exclusively by createPublicReader.
    // No browser cookies/auth token/user text/IDs in the request.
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
