// Extract only opt-in visible static question/answer elements. This is a
// deliberately restricted HTML grammar, not a general website scraper.
const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',auml:'ä',ouml:'ö',uuml:'ü',Auml:'Ä',Ouml:'Ö',Uuml:'Ü',szlig:'ß',euro:'€',ndash:'–',mdash:'—',hellip:'…'}
function plain(s){
 return s.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|[a-z][a-z0-9]+);/gi,(raw,k)=>{
  if(Object.hasOwn(named,k))return named[k]
  if(k.startsWith('#')){try{return String.fromCodePoint(k[1]?.toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10))}catch{return '\u0000'}}
  return '\u0000'
 }).replace(/\s+/g,' ').trim()
}
const forbidden=/[<>\u0000-\u001f\u007f]|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:sb_secret_|sk_live_|eyJ[a-z0-9_-]{20,}|[A-Z]{2}\d{2}[A-Z0-9]{10,})|(?:\+43|\b0\d{2,4}[- /])\s*\d{3,}/i
export function safePublicFact(question,answer){
 return typeof question==='string'&&question.length>=5&&question.length<=180&&question.endsWith('?')&&typeof answer==='string'&&answer.length>=2&&answer.length<=1200&&!forbidden.test(question+' '+answer)
}
const voidTags=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'])
const outsideBlocked=new Set(['script','style','template','noscript','iframe','object','svg','math','form','dialog','nav','footer','header','aside','details'])
const hidden=/\b(?:hidden|inert|style|aria-hidden|data-private|data-internal)\s*(?:=|\s|$)|(?:class|id)\s*=\s*["'][^"']*(?:\b(?:hidden|invisible|private|internal|intern|privat|sr-only|visually-hidden|d-none)\b)[^"']*["']/i
const tokens=/<\/?[a-z][\w:-]*(?:"[^"]*"|'[^']*'|[^'"<>])*?>/gi
// Exact inner grammar: one heading followed by paragraph/list content.
// No nested containers, hidden attributes, scripts, external URLs or forms.
function parseBlock(body){
 const tags=body.match(tokens)??[]
 const allowed=new Set(['h2','p','ul','ol','li','strong','em','b','i','a','br'])
 const stack=[];let question='',parts=[],buffer='',seenHeading=false,root=null,cursor=0
 function flush(){const s=plain(buffer);if(s)parts.push(s);buffer=''}
 for(const m of body.matchAll(tokens)){
  const content=body.slice(cursor,m.index);cursor=m.index+m[0].length
  if(/[<>]/.test(content))return null
  if(stack.length){if(root==='h2')question+=content;else buffer+=content}else if(content.trim())return null
  const tag=m[0],close=tag.startsWith('</'),name=/^<\/?([a-z][\w:-]*)/i.exec(tag)[1].toLowerCase()
  if(!allowed.has(name))return null
  if(close){
   if(tag.toLowerCase()!=='</'+name+'>'||stack.pop()!==name)return null
   if(name==='li'||name==='p')flush()
   if(!stack.length){root=null;flush()}
   continue
  }
  if(name==='a'){
   if(!/^<a href=(?:"\/[a-z0-9-]+\.html"|'\/[a-z0-9-]+\.html')>$/i.test(tag)||!stack.length||root==='h2')return null
  }else if(!new RegExp('^<'+name+'\\s*/?>$','i').test(tag))return null
  if(!stack.length){
   if(!seenHeading){if(name!=='h2')return null;seenHeading=true}
   else if(!['p','ul','ol'].includes(name))return null
   root=name
  }else if((name==='li'&&!['ul','ol'].includes(stack.at(-1)))||(['ul','ol','p','h2'].includes(name))||(['ul','ol'].includes(stack.at(-1))&&name!=='li'))return null
  if(name==='br'){buffer+=' ';continue}
  stack.push(name)
 }
 if(stack.length||body.slice(cursor).trim()||!tags.length)return null
 question=plain(question);const answer=parts.join(' · ')
 return safePublicFact(question,answer)?{question,answer}:null
}
export function collectVisibleFaq(html,path){
 if(typeof html!=='string'||html.length>500000)return []
 // Replace non-rendered/raw blocks instead of scanning their contents. An inner
 // blocked element makes its containing fact ineligible rather than invisible.
 const safe=html.replace(/<!--[\s\S]*?-->/g,'<vb-blocked></vb-blocked>').replace(/<(script|style|template|noscript|iframe|object|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'<vb-blocked></vb-blocked>')
 const stack=[];const accepted=[];let active=null
 for(const m of safe.matchAll(tokens)){
  const tag=m[0],closing=tag.startsWith('</'),name=/^<\/?([a-z][\w:-]*)/i.exec(tag)[1].toLowerCase()
  if(closing){
   if(stack.at(-1)?.name!==name){
    // Optional closing tags are not interpreted. Fail closed for a fact
    // whose ancestry or body is not structurally unambiguous.
    if(active)active.invalid=true
    const ix=stack.findLastIndex(x=>x.name===name)
    if(ix>=0)stack.splice(ix)
    continue
   }
   const node=stack.pop()
   if(active&&node===active.node){
    if(!active.invalid){const fact=parseBlock(safe.slice(active.start,m.index));if(fact)accepted.push(fact)}
    active=null
   }
   continue
  }
  const attrs=tag.slice(name.length+1,-1)
  const blocked=outsideBlocked.has(name)||hidden.test(attrs)||name==='vb-blocked'
  const inMain=stack.some(x=>x.name==='main')
  const allow=(path==='/faq.html'&&/^<section class=(?:"faq-item"|'faq-item')>$/i.test(tag))||/^<section data-vb-public-knowledge=(?:"faq"|'faq')>$/i.test(tag)
  const node={name,blocked}
  if(name==='section'&&allow&&inMain&&!active&&!blocked&&!stack.some(x=>x.blocked))active={node,start:m.index+tag.length,invalid:false}
  if(active&&blocked)active.invalid=true
  if(!voidTags.has(name)&&!tag.endsWith('/>'))stack.push(node)
 }
 // Duplicate questions can be intentionally conflicting; never choose one
 // silently. The consumer presents exact matches as separately attributed text.
 return accepted.slice(0,20)
}
