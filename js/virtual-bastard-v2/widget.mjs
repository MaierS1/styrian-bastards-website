import { publicGuideQuestion, answerPublicGuide } from './publicGuides.mjs?v=vb3-20261226-r1'
import { createWebsiteSourceReader, websiteSourceQuestion, answerWebsiteSources, preferCurrentWebsiteAnswer, safeSourceLink } from './sourceIndex.mjs?v=vb3-20261226-r1'
import { answerExpandedPublicQuestion } from './publicQuestions.mjs?v=vb3-20261226-r1'
import { createWebsiteReader, createWebsiteKnowledgeReader, isWebsitePreview, isWebsiteProduction } from './transport.mjs?v=vb3-20261226-r1'
import { STAGING_PUBLISHABLE_KEY } from './staging-config.mjs?v=vb2-20261225-r3'

import { PRODUCTION_PUBLISHABLE_KEY } from './production-config.mjs?v=vb2-20261225-r3'

const TOPICS = ['Spielplan','Events','Shop','Sponsoren','News','Abo-Karten','Mitglied werden','Suche','Mein Profil','Homepagewissen']
const PROFILE_PREVIEW='https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev/mitgliederbereich.html?vbpreview=1'
const PROFILE_PRODUCTION='https://v2.app.styrian-bastards.at/mein-profil'
const assets='/assets/virtual-bastard/'
const labels={'v2-public':'Öffentliche V2-Daten','legacy-public-faq':'Bisherige öffentliche FAQ','knowledge-review':'Wissensprüfung ausstehend','read-only-boundary':'Nur Weiterleitung','privacy-boundary':'Datenschutz',navigation:'Navigation',unavailable:'Daten nicht verfügbar','rule-template':'Regelbasierte Antwort',input:'Eingabe','central-knowledge':'Geprüftes öffentliches Vereinswissen','website-source':'Aktuelle Homepage-Quellen','website-faq':'Veröffentlichte Homepage-Antwort','v3-public-guide':'Öffentlicher Vereinswegweiser'}
export function safePublicLink(href) {
  try {
    const url=new URL(href)
    if(url.href===PROFILE_PREVIEW||url.href===PROFILE_PRODUCTION)return url.href
    return url.origin==='https://styrian-bastards.at' && !url.username && !url.password && !url.search && [
      '/index.html#events','/atse-kalender.html','/merch.html','/sponsoren.html','/presse.html','/mitglied-werden.html',
      '/faq.html','/mitgliederbereich.html','/kontakt.html','/abo.html','/datenschutz.html','/impressum.html'
    ].includes(url.pathname+url.hash) ? url.href : null
  } catch { return null }
}
function node(tag,cls,text) {
  const element=document.createElement(tag)
  if(cls) element.className=cls
  if(text!==undefined) element.textContent=text
  return element
}
function button(cls,text) { const el=node('button',cls,text);el.type='button';return el }
export function mountPreview() {
  const staging=isWebsitePreview(window.location), production=isWebsiteProduction(window.location)
  if((!staging&&!production)||document.getElementById('sb-vb-assistant'))return false
  const key=staging?STAGING_PUBLISHABLE_KEY:PRODUCTION_PUBLISHABLE_KEY
  const profileLink=staging?PROFILE_PREVIEW:PROFILE_PRODUCTION
  let reader,readKnowledge,readSources
  try {reader=createWebsiteReader(window.location,key);readKnowledge=createWebsiteKnowledgeReader(window.location,key);readSources=createWebsiteSourceReader(window.location.origin,staging)}catch{return false}
  const root=node('div','sb-vb-widget')
  root.id='sb-vb-assistant'
  const toggle=button('sb-vb-toggle')
  toggle.setAttribute('aria-label','Virtual Bastard öffnen');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','sb-vb-panel')
  const mascot=node('div','sb-vb-mascot sb-vb-state-idle');mascot.setAttribute('aria-hidden','true')
  for(const [cls,file] of [['sb-vb-head','vb-head.png'],['sb-vb-head-speak','vb-head-speak.png'],['sb-vb-smoke','vb-smoke-large.png'],['sb-vb-glow','vb-glow.png'],['sb-vb-hand','vb-hand-wave.png'],['sb-vb-thumb','vb-thumb.png'],['sb-vb-bubble','vb-bubble-speak.png']]){
    const img=node('img',cls);img.src=assets+file;img.alt='';mascot.append(img)
  }
  toggle.append(mascot)
  const panel=node('section','sb-vb-panel');panel.id='sb-vb-panel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby','sb-vb-title')
  const header=node('div','sb-vb-panel-header')
  const title=node('strong','sb-vb-title',staging?'Virtual Bastard 3.0':'Virtual Bastard 2.1');title.id='sb-vb-title';title.tabIndex=-1
  const close=button('sb-vb-close','×');close.setAttribute('aria-label','Virtual Bastard schließen')
  header.append(title,close)
  const welcome=node('p','sb-vb-message','Servus! Frag mich nach öffentlich verfügbaren Vereinsinfos. '+(staging?'Staging-Test – ':'')+'Bitte keine persönlichen Daten eingeben. Mit „Vereinswissen: Stichwort“ suchst du ausschließlich in geprüften öffentlichen Einträgen. Mit „Homepagewissen: Stichwort“ suchst du in aktuellen öffentlichen Antworten und Seitenbeschreibungen. Ich löse keine Anmeldungen, Bestellungen oder Änderungen aus.'+(staging?' Der Vereinswegweiser führt dich Schritt für Schritt zu den öffentlichen Vereinsinformationen.':''))
  const log=node('div','sb-vb-chat-log');log.setAttribute('role','log');log.setAttribute('aria-live','polite');log.setAttribute('aria-label','Virtual Bastard Chatverlauf')
  const form=node('form','sb-vb-chat-form')
  const input=node('input','sb-vb-chat-input');input.id='sb-vb-chat-input';input.type='text';input.autocomplete='off';input.maxLength=400;input.placeholder='Was möchtest du wissen?'
  const label=node('label','sb-vb-chat-label-hidden','Deine Frage');label.htmlFor=input.id
  const send=button('sb-vb-chat-submit','Senden');send.type='submit';form.append(label,input,send)
  const topics=node('div','sb-vb-quick-replies');topics.setAttribute('aria-label','Themen')
  const reset=button('sb-vb-quick-reply','Neuer Chat')
  const controls=node('div','sb-vb-quick-replies');controls.append(reset)
  panel.append(header,welcome,topics,log,form,controls);root.append(toggle,panel);document.body.append(root)
  let generation=0,busy=false
  // Only public static knowledge; never V1 or uncensored fallback. Load once
  // per mounted widget, and send no request text to any remote service.
  const knowledge=fetch(new URL('./knowledge/public-legacy.json?v=vb2-20261225-r3',import.meta.url),{credentials:'omit',redirect:'error',cache:'no-store'}).then(r=>r.ok?r.json():[]).then(v=>Array.isArray(v)?v:[]).catch(()=>[])
  function open(){panel.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','Virtual Bastard schließen');mascot.className='sb-vb-mascot sb-vb-state-speak';title.focus()}
  function clear(){generation++;busy=false;send.disabled=false;input.value='';log.replaceChildren();mascot.className='sb-vb-mascot sb-vb-state-'+(panel.hidden?'idle':'speak')}
  function hide(){panel.hidden=true;clear();toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Virtual Bastard öffnen');toggle.focus()}
  function append(role,message,reply){
    const row=node('article','sb-vb-chat-message sb-vb-chat-message-'+role);row.append(node('span','sb-vb-chat-label',role==='user'?'Du':'Virtual Bastard · '+(labels[reply?.source]??'Antwort')))
    const bubble=node('div','sb-vb-chat-bubble')
    for(const line of String(message).split('\n'))bubble.append(node('p','',line))
    if(reply?.links?.length){
      const links=node('div','sb-vb-chat-links')
      for(const link of reply.links){const href=['website-source','website-faq','v3-public-guide'].includes(reply.source)?safeSourceLink(link.href,window.location.origin,staging):safePublicLink(link.href);if(!href)continue;const a=node('a','sb-vb-chat-link',link.label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';links.append(a)}
      bubble.append(links)
    }
    if(reply?.suggestions?.length){const list=node('div','sb-vb-quick-replies');for(const suggestion of reply.suggestions){const b=button('sb-vb-quick-reply',suggestion);b.addEventListener('click',()=>void ask(suggestion));list.append(b)}bubble.append(list)}
    row.append(bubble);log.append(row)
    while(log.children.length>24)log.firstElementChild.remove()
    log.scrollTop=log.scrollHeight
  }
  async function ask(raw){
    const q=String(raw).trim();if(busy||!q||q.length>400||panel.hidden)return
    busy=true;send.disabled=true;const id=++generation;input.value='';append('user',q);mascot.className='sb-vb-mascot sb-vb-state-think'
    try{const guideQuery=staging?publicGuideQuestion(q):null,sourceQuery=websiteSourceQuestion(q);const reply=guideQuery!==null?answerPublicGuide(guideQuery,window.location.origin,staging):sourceQuery!==null?answerWebsiteSources(sourceQuery,await readSources(),window.location.origin,staging):await preferCurrentWebsiteAnswer(q,await answerExpandedPublicQuestion(q,reader,readKnowledge,await knowledge),readSources,window.location.origin,staging); if(id===generation&&reply){
        const safeReply=reply.source==='privacy-boundary'?{...reply,links:[{href:profileLink,label:'Geschütztes V2-Profil'}]}:reply
        append('bot',safeReply.message,safeReply)
      }}
    catch{if(id===generation)append('bot','Die öffentlichen Vereinsdaten sind derzeit nicht verfügbar.',{source:'unavailable'})}
    finally{if(id===generation){busy=false;send.disabled=false;mascot.className='sb-vb-mascot sb-vb-state-speak';input.focus()}}
  }
  for(const t of [...TOPICS,...(staging?['Vereinswegweiser']:[])]){const b=button('sb-vb-quick-reply',t);b.addEventListener('click',()=>void ask(t));topics.append(b)}
  toggle.addEventListener('click',()=>panel.hidden?open():hide());close.addEventListener('click',hide);reset.addEventListener('click',()=>{clear();input.focus()})
  form.addEventListener('submit',e=>{e.preventDefault();void ask(input.value)})
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)hide()})
  // Existing homepage cookie-banner layout behaviour retained without
  // reading cookies or adding a tracking mechanism.
  function offset(){
    const visible=[...document.querySelectorAll('#sb-consent-banner,#cookie-banner,.cookie-banner,.cookie-consent,[data-cookie-banner]')].some(el=>{const style=getComputedStyle(el);const rect=el.getBoundingClientRect();return style.display!=='none'&&style.visibility!=='hidden'&&rect.width>100&&rect.height>20&&rect.bottom>innerHeight-160})
    // The site's real cookie choice can cover most of a mobile viewport.
    // Wait for the visitor's choice, never choose consent for them.
    if(visible && !panel.hidden){panel.hidden=true;clear();toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Virtual Bastard öffnen')}
    if(root.hidden!==visible)root.hidden=visible
  }
  function updateMemberLinks(){
    if(!staging)return // Preserve the established production member area and its existing functions.
    for(const a of document.querySelectorAll('a[href]')){
      if(root.contains(a))continue
      try{const u=new URL(a.href);if(u.origin===location.origin&&['/mitgliederbereich','/mitgliederbereich.html'].includes(u.pathname)&&!u.search&&!u.hash)a.href=PROFILE_PREVIEW}catch{}
    }
  }
  updateMemberLinks()
  offset();window.addEventListener('resize',offset,{passive:true});new MutationObserver(records=>{if(records.some(r=>!root.contains(r.target))){offset();updateMemberLinks()}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden']})
  return true
}
