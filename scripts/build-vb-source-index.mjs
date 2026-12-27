import {readFileSync,writeFileSync,realpathSync,statSync} from 'node:fs'
import {resolve,dirname,join,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {collectVisibleFaq} from './vb-public-faq.mjs'
import {isPublicSourcePath,sanitizeSourceIndex} from '../js/virtual-bastard-v2/sourceIndex.mjs'
const origins=new Set(['https://styrian-bastards.at','https://www.styrian-bastards.at'])
const decode=s=>s.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39|#\d+|#x[0-9a-f]+);/gi,x=>{
 const known={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' ','&#39;':"'"}
 if(Object.hasOwn(known,x.toLowerCase()))return known[x.toLowerCase()]
 try{return String.fromCodePoint(x[2].toLowerCase()==='x'?parseInt(x.slice(3,-1),16):parseInt(x.slice(2,-1),10))}catch{return ''}
}).replace(/\s+/g,' ').trim()
function attributes(tag){
 const out=Object.create(null)
 for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))out[m[1].toLowerCase()]=decode(m[2]??m[3])
 return out
}
export function collectPublicSourceIndex(root){
 const sitemap=readFileSync(join(root,'sitemap.xml'),'utf8')
 if(sitemap.length>200000||/<!DOCTYPE|<!ENTITY/i.test(sitemap))throw Error('Invalid sitemap')
 const base=realpathSync(root),sources=[],seen=new Set()
 const entries=[...sitemap.matchAll(/<url\s*>[\s\S]*?<\/url>/gi)]
 if(entries.length>100)throw Error('Too many sitemap entries')
 for(const match of entries){
  const block=match[0], location=/<loc\s*>([^<]+)<\/loc>/i.exec(block)?.[1]?.trim()
  if(!location)continue
  let url
  try{url=new URL(decode(location))}catch{continue}
  // Cloudflare serves flat HTML files at extensionless canonical URLs. Retain the
  // established .html source IDs internally so reviewed FAQ knowledge is not lost.
  const sourcePath=url.pathname==='/'?'/':/^\/[a-z0-9-]+$/.test(url.pathname)?url.pathname+'.html':url.pathname
  if(!origins.has(url.origin)||url.username||url.password||url.search||url.hash||!isPublicSourcePath(sourcePath)||seen.has(sourcePath))continue
  let file
  try{
   file=realpathSync(join(base,sourcePath==='/'?'index.html':sourcePath.slice(1)))
   if(!file.startsWith(base+sep)||!statSync(file).isFile()||statSync(file).size>500000)continue
  }catch{continue}
  const html=readFileSync(file,'utf8')
  // Only metadata in the literal head, not body, scripts, private form data or comments.
  const head=/<head(?:\s[^>]*)?>([\s\S]*?)<\/head>/i.exec(html)?.[1]?.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>/gi,'')??''
  const metas=[...head.matchAll(/<meta\b[^>]*>/gi)].map(x=>attributes(x[0]))
  const robots=metas.filter(x=>['robots','googlebot'].includes(x.name?.toLowerCase())).map(x=>x.content?.toLowerCase()??'')
  if(!robots.some(x=>/\bindex\b/.test(x))||robots.some(x=>/\bnoindex\b|\bnone\b/.test(x)))continue
  const title=decode(/<title\s*>([^<]*)<\/title>/i.exec(head)?.[1]??'').slice(0,160)
  const description=(metas.find(x=>x.name?.toLowerCase()==='description')?.content??'').slice(0,350)
  const lastmod=/<lastmod\s*>(\d{4}-\d{2}-\d{2})(?:T[^<]+)?<\/lastmod>/i.exec(block)?.[1]??null
  const fingerprint=createHash('sha256').update(html).digest('hex')
  const facts=collectVisibleFaq(html,sourcePath)
  const factsRevision=facts.length?createHash('sha256').update(JSON.stringify(facts)).digest('hex'):null
  sources.push({path:sourcePath,title,description,fingerprint,lastmod,...(facts.length?{facts,factsRevision}:{})});seen.add(sourcePath)
 }
 const safe=sanitizeSourceIndex({schema:1,sources})
 return {schema:1,sources:safe.sort((a,b)=>a.path.localeCompare(b.path))}
}
export function writePublicSourceIndex(root,output){
 const data=collectPublicSourceIndex(root)
 if(!data.sources.length)throw Error('No publishable source index entries')
 writeFileSync(output,JSON.stringify(data,null,2)+'\n')
 console.log('Virtual Bastard public website source index: '+data.sources.length+' public sources')
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const root=resolve(process.argv[2]??join(dirname(fileURLToPath(import.meta.url)),'..'))
 writePublicSourceIndex(root,resolve(process.argv[3]??join(root,'dist','vb-knowledge-sources.json')))
}
