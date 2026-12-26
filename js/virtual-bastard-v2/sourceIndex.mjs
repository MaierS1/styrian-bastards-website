// Shared by the website and V2. The index contains only intentionally indexed,
// public website metadata and explicitly public FAQ text. It is source evidence, not editorial truth.
const PUBLIC_ORIGINS=new Set(['https://styrian-bastards.at','https://www.styrian-bastards.at'])
const STAGING_ORIGIN='https://virtual-bastard-21-22-previe.styrian-bastards-website.pages.dev'
const OLD_STAGING_ORIGIN='https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev'
export const WEBSITE_INDEX_PATH='/vb-knowledge-sources.json'
export function isPublicSourcePath(path){
 return typeof path==='string'&&(path==='/'||(/^\/[a-z0-9][a-z0-9-]{0,62}\.html$/.test(path)&&!/(?:admin|intern|private|privat|login|auth|passwort|kennwort|mitgliederbereich|mitgliedsbereich|member|profil|anmeldung|account|konto|token|backup|recovery|staging|preview|test|entwurf|checkout|bestell|formular|404)/i.test(path)))
}
export function websiteSourceOrigin(origin,staging){
 if(staging===true)return origin===STAGING_ORIGIN||origin===OLD_STAGING_ORIGIN?origin:null
 if(staging===false)return PUBLIC_ORIGINS.has(origin)?origin:null
 return null
}
const textSafe=(value,limit)=>typeof value==='string'&&value.length<=limit&&!/[<>\u0000-\u001f\u007f]/.test(value)&&!/[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:sb_secret_|sk_live_|eyJ[a-z0-9_-]{20,}|[A-Z]{2}\d{2}[A-Z0-9]{10,})/i.test(value)
export function sanitizeSourceIndex(payload){
 if(!payload||payload.schema!==1||!Array.isArray(payload.sources)||payload.sources.length>100)throw Error('Ungültiger öffentlicher Quellenindex')
 const seen=new Set(), sources=[]
 for(const row of payload.sources){
  if(!row||!isPublicSourcePath(row.path)||seen.has(row.path)||typeof row.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(row.fingerprint)||!textSafe(row.title,160)||!row.title.trim()||!textSafe(row.description,350))continue
  if(row.lastmod!==null&&(typeof row.lastmod!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.lastmod)||!Number.isFinite(Date.parse(row.lastmod))))continue
  const facts=Array.isArray(row.facts)&&row.facts.length<=20&&/^[a-f0-9]{64}$/.test(row.factsRevision??'')
   ?row.facts.filter(f=>f&&textSafe(f.question,180)&&f.question.length>=5&&f.question.endsWith('?')&&textSafe(f.answer,1200)&&f.answer.trim().length>=2&&!/(?:\+43|\b0\d{2,4}[- /])\s*\d{3,}/.test(f.question+' '+f.answer)).map(f=>({question:f.question,answer:f.answer}))
   :[]
  seen.add(row.path);sources.push({path:row.path,title:row.title,description:row.description,fingerprint:row.fingerprint,lastmod:row.lastmod,...(facts.length?{facts,factsRevision:row.factsRevision}:{})})
 }
 return sources
}
export function sourceLink(origin,staging,path){
 const safe=websiteSourceOrigin(origin,staging)
 if(!safe||!isPublicSourcePath(path))return null
 return safe+path+(staging?'?vbpreview=1':'')
}
export function safeSourceLink(href,origin,staging){
 try{
  const u=new URL(href)
  return sourceLink(origin,staging,u.pathname)===u.href?u.href:null
 }catch{return null}
}
// Never send a user's question, a credential, or an arbitrary URL. No persistent
// cache or tracking. A failed refresh never falls back to an old source index.
export function createWebsiteSourceReader(origin,staging,fetcher=fetch){
 const safe=websiteSourceOrigin(origin,staging)
 if(!safe)throw Error('Öffentliche Quellen deaktiviert')
 return async()=>{
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000)
  try{
   const response=await fetcher(safe+WEBSITE_INDEX_PATH,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal})
   if(!response.ok||!String(response.headers.get('content-type')??'').includes('application/json'))throw Error('Öffentlicher Quellenindex nicht erreichbar')
   if(Number(response.headers.get('content-length'))>200000)throw Error('Quellenindex zu groß')
   const text=await response.text()
   if(text.length>200000)throw Error('Quellenindex zu groß')
   return sanitizeSourceIndex(JSON.parse(text))
  }finally{clearTimeout(timeout)}
 }
}
const normalize=v=>String(v??'').toLocaleLowerCase('de-AT').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim()
const stop=new Set(['der','die','das','den','dem','des','ein','eine','und','auf','bei','mit','von','fur','zum','zur','uber','was','wie','wo','ist','sind','gibt','finde','ich','mir','bitte','seite','homepage','website','verein','styrian','bastards','neue','neues','aktuelle'])
const words=q=>normalize(q).split(' ').filter(x=>x.length>2&&!stop.has(x))
export function websiteSourceQuestion(input){
 if(typeof input!=='string'||input.length>400)return null
 const stripped=input.trim()
 const exact=/^(?:homepagewissen|webseitenwissen|homepage|website|suche homepage)\s*:\s*(.*)$/i.exec(stripped)
 if(exact)return exact[1].trim()
 const n=normalize(stripped)
 if(/^(?:was gibt es neues auf der homepage|was gibt es neues auf der website|welche seiten gibt es auf der homepage|aktuelle homepage seiten|homepagewissen|webseitenwissen)$/.test(n))return ''
 return null
}
const allFacts=rows=>(Array.isArray(rows)?rows:[]).flatMap(row=>(row.facts??[]).map(f=>({...f,row})))
function currentFactReply(matches,origin,staging){
 const shown=matches.slice(0,3)
 if(!shown.length)return null
 const links=[...new Map(shown.map(f=>[f.row.path,{href:sourceLink(origin,staging,f.row.path),label:f.row.title}])).values()].filter(l=>l.href)
 return {intent:'WEBSITE_SOURCES',source:'website-faq',message:(matches.length>1?'Passende veröffentlichte Antworten (Auswahl):':'Aktuell veröffentlichte Homepage-Antwort:')+'\n'+shown.map(f=>f.question+'\n'+f.answer).join('\n\n')+'\n\nQuelle: öffentliche Homepage. Diese Texte werden beim Homepage-Build automatisch aktualisiert. Sie sind von redaktionell geprüftem Vereinswissen getrennt.',links,suggestions:[]}
}
// Explicit source search may match topic words; normal chat only uses exact
// published questions and never supersedes live, central, private or action replies.
export function answerExactWebsiteFact(query,rows,origin,staging){
 if(typeof query!=='string'||query.length>400||!websiteSourceOrigin(origin,staging))return null
 const q=normalize(query)
 if(!q||!q.includes(' '))return null
 return currentFactReply(allFacts(rows).filter(f=>normalize(f.question)===q),origin,staging)
}
export async function preferCurrentWebsiteAnswer(query,previous,readSources,origin,staging){
 if(!previous||!['legacy-public-faq','rule-template','navigation'].includes(previous.source)||typeof query!=='string'||query.length>400||!query.includes('?'))return previous
 try{return answerExactWebsiteFact(query,await readSources(),origin,staging)??previous}catch{return previous}
}
export function answerWebsiteSources(query,rows,origin,staging){
 const exact=answerExactWebsiteFact(query,rows,origin,staging)
 if(exact)return exact
 const factTerms=words(query)
 if(factTerms.length&&websiteSourceOrigin(origin,staging)){
  const matches=allFacts(rows).map(f=>({f,score:factTerms.reduce((score,t)=>score+(words(f.question).includes(t)?3:words(f.answer).includes(t)?1:0),0),matched:factTerms.every(t=>words(f.question+' '+f.answer).includes(t))})).filter(x=>x.matched&&x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.f)
  const result=currentFactReply(matches,origin,staging)
  if(result)return result
 }

 const terms=words(query)
 const all=Array.isArray(rows)?rows:[], ranked=all.map(row=>{
  const label=words(row.title+' '+row.path), desc=words(row.description)
  return {row,score:terms.reduce((s,t)=>s+(label.includes(t)?3:desc.includes(t)?1:0),0),matches:terms.filter(t=>label.includes(t)||desc.includes(t)).length}
 }).filter(r=>!terms.length||r.matches===terms.length&&r.score>0).sort((a,b)=>b.score-a.score||a.row.path.localeCompare(b.row.path))
 const matches=ranked.slice(0,5).map(x=>x.row)
 const answer={intent:'WEBSITE_SOURCES',source:'website-source',message:'',links:[],suggestions:[]}
 if(!matches.length)return {...answer,message:'Im aktuellen öffentlichen Homepage-Quellenindex wurde keine passende Seite gefunden. Ich leite daraus keine unbestätigten Vereinsangaben ab.'}
 return {...answer,message:(terms.length?'Passende aktuell veröffentlichte Homepage-Quellen:':'Aktuell im öffentlichen Homepage-Index geführte Seiten (Auswahl; ohne Änderungsdatum kann ich nicht sagen, wann sie neu hinzugekommen sind):')+'\n'+matches.map(x=>'- '+x.title+(x.description?' – '+x.description:'')+(x.lastmod?' · Sitemap-Stand '+x.lastmod:'')).join('\n')+'\n\nDas sind die veröffentlichten Seitenbeschreibungen, keine automatisch freigegebenen Wissensantworten.',links:matches.map(x=>({href:sourceLink(origin,staging,x.path),label:x.title})).filter(x=>x.href)}
}
export function missingTrackedSources(rows,knowledgeRows){
 const keys=new Set((Array.isArray(rows)?rows:[]).map(row=>'website-'+(row.path==='/'?'startseite':row.path.slice(1,-5))))
 const seen=new Set()
 return (Array.isArray(knowledgeRows)?knowledgeRows:[]).filter(row=>{
  if(!row||row.audience!=='public'||!['draft','published'].includes(row.state)||typeof row.entry_key!=='string'||!/^website-[a-z0-9-]{1,63}$/.test(row.entry_key)||typeof row.source!=='string'||!/sha256:[a-f0-9]{64}$/.test(row.source)||keys.has(row.entry_key)||seen.has(row.entry_key))return false
  seen.add(row.entry_key);return true
 }).map(row=>({key:row.entry_key,title:String(row.title??'').slice(0,160)}))
}
export function sourceReviewCandidates(rows,knowledgeRows){
 return (Array.isArray(rows)?rows:[]).map(row=>{
  const slug=row.path==='/'?'startseite':row.path.slice(1,-5)
  const key='website-'+slug
  const tracked=(Array.isArray(knowledgeRows)?knowledgeRows:[]).filter(k=>k.entry_key===key&&k.audience==='public'&&(k.state==='draft'||k.state==='published'))
  const status=tracked.some(k=>typeof k.source==='string'&&k.source.endsWith('sha256:'+row.fingerprint))?'reviewed':tracked.length?'changed':'new'
  return {...row,key,status,existing:tracked.some(k=>k.state==='draft')}
 })
}
