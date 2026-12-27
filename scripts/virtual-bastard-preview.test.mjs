import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createWebsiteReader, isWebsitePreview, isWebsiteProduction } from '../js/virtual-bastard-v2/transport.mjs'
import { safePublicLink } from '../js/virtual-bastard-v2/widget.mjs'
import { answerVirtualBastard } from '../js/virtual-bastard-v2/core.mjs'
const read = path => readFileSync(new URL("../"+path, import.meta.url), "utf8")
const stage=new URL('https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev/preview/virtual-bastard.html?vbpreview=1')
const key='sb_publishable_fake_test_key'
const knowledge=JSON.parse(readFileSync(new URL('../js/virtual-bastard-v2/knowledge/public-legacy.json',import.meta.url)))
test('preview allowed only on exact staging host with opt-in',()=>{
  assert.equal(isWebsitePreview(stage),true)
  for(const u of ['https://styrian-bastards.at/?vbpreview=1','https://www.styrian-bastards.at/?vbpreview=1','https://other.pages.dev/?vbpreview=1','https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev.evil.invalid/?vbpreview=1','https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev/','http://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev/?vbpreview=1','https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev:1234/?vbpreview=1']){
    assert.equal(isWebsitePreview(new URL(u)),false,u);assert.throws(()=>createWebsiteReader(new URL(u),key),/disabled/)
  }
  for(const k of ['sb_secret_fake','eyJfake',''])assert.throws(()=>createWebsiteReader(stage,k),/disabled/)
})
test('anonymous transport sends only fixed public RPC body, no session/cookies or query',async()=>{
  const calls=[]
  const team='11111111-1111-1111-1111-111111111111'
  const reader=createWebsiteReader(stage,key,async(url,params)=>{calls.push({url,params});return{ok:true,json:async()=>url.endsWith('public_list_game_center_teams')?[{team_id:team,slug:'atse-graz',is_tracked:true}]:[{game_id:'22222222-2222-2222-2222-222222222222',home_team_id:team,home_team_name:'Testteam',away_team_name:'Other',scheduled_start_at:'2030-01-01T10:00:00Z',private_note:'SECRET'}]}})
  const r=await answerVirtualBastard('Spielplan, bitte',reader,knowledge)
  assert.match(r.message,/Testteam/);assert.doesNotMatch(JSON.stringify(r),/SECRET/)
  assert.equal(calls.length,2);assert.equal(calls[0].url,'https://asrkcguvzscgtysnivsq.supabase.co/rest/v1/rpc/public_list_game_center_teams');assert.deepEqual(JSON.parse(calls[0].params.body),{p_tracked_only:true});const {url,params}=calls[1]
  assert.equal(url,'https://asrkcguvzscgtysnivsq.supabase.co/rest/v1/rpc/public_list_upcoming_games')
  assert.deepEqual(JSON.parse(params.body),{p_team_id:team,p_from:null,p_until:null,p_limit:5})
  assert.equal(params.credentials,'omit');assert.equal(params.redirect,'error');assert.equal(params.referrerPolicy,'no-referrer')
  assert.equal(params.headers.Authorization,undefined);assert.equal(params.headers.apikey,key)
  for(const intent of ['get_my_member_area_summary','register_public_for_event','create_order','PROFILE','__proto__'])await assert.rejects(reader(intent),/Unsupported/)
  assert.equal(calls.length,2)
})
test('public search links, private/mutation denial, no V1 fallback',async()=>{
  let sends=0;const reader=createWebsiteReader(stage,key,async()=>{sends++;return{ok:false}})
  for(const q of ['Mein Profil','Bestelle Fanartikel','Passwort ändern','Meine Rechnungen'])assert.match((await answerVirtualBastard(q,reader,knowledge)).source,/privacy-boundary|read-only-boundary/)
  const search=await answerVirtualBastard('Suche Spielplan',reader,knowledge);assert.equal(search.links[0].href,'https://styrian-bastards.at/atse-kalender.html');assert.equal(sends,0)
  assert.equal((await answerVirtualBastard('Abo-Karten',reader,knowledge)).links[0].href,'https://styrian-bastards.at/abo.html')
  assert.equal((await answerVirtualBastard('Events',reader,knowledge)).source,'unavailable');assert.equal(sends,1)
})
test('unverified legacy brand and press claims stay under review; event queries remain live only',async()=>{
 const never=async()=>{throw Error('Unexpected public read')}
 for(const q of ['Vereinsfarben','Radio Helsinki']){
  const result=await answerVirtualBastard(q,never,knowledge)
  assert.equal(result.source,'knowledge-review',q)
  assert.doesNotMatch(result.message,/Schwarz und Weiss|oeffentlicher Medienbezug/)
 }
 assert.equal((await answerVirtualBastard('Cornhole Turnier',async()=>[],knowledge)).source,'v2-public')
})
test('preview-only cache override and versioned entry graph invalidate the previously immutable module cache',()=>{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
 const header=read('_headers')
 const marker='https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev/js/virtual-bastard-v2/*'
 assert.ok(header.indexOf(marker)>header.indexOf('/js/*'))
 assert.ok(header.includes(marker+'\n  ! Cache-Control\n  Cache-Control: no-store'))
 assert.ok(header.includes('https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev/js/virtual-bastard.js\n  ! Cache-Control\n  Cache-Control: no-store'))
 assert.match(read('preview/virtual-bastard.html'),/start\.mjs\?v=vb3-20261226-r2/)
 assert.match(read('index.html'),/virtual-bastard\.js\?v=vb3-release-20261226-r2/)
 assert.match(read('js/virtual-bastard.js'),/import\('\/js\/virtual-bastard-v2\/start\.mjs\?v=vb3-20261226-r2'\)/)
 assert.match(read('js/virtual-bastard-v2/start.mjs'),/widget\.mjs\?v=vb3-20261226-r2/)
 const widget=read('js/virtual-bastard-v2/widget.mjs')
 assert.match(widget,/publicQuestions\.mjs\?v=vb3-20261226-r2/)
 assert.match(widget,/public-legacy\.json\?v=vb2-20261225-r3[^\n]*cache:'no-store'/)
})
test('safe links and DOM rendering, no credential/session storage',()=>{
  for(const h of ['javascript:alert(1)','https://evil.invalid/faq.html','https://styrian-bastards.at.evil.invalid/faq.html','https://styrian-bastards.at/faq.html?x=1','https://styrian-bastards.at/admin','https://user@styrian-bastards.at/faq.html'])assert.equal(safePublicLink(h),null)
  assert.equal(safePublicLink('https://styrian-bastards.at/index.html#events'),'https://styrian-bastards.at/index.html#events')
  const src=readFileSync(new URL('../js/virtual-bastard-v2/widget.mjs',import.meta.url),'utf8')
  assert.doesNotMatch(src,/innerHTML|localStorage|sessionStorage|document\.cookie|ai-chat/);assert.match(src,/textContent/);assert.match(src,/generation\+\+/);assert.match(src,/#sb-consent-banner/);assert.match(src,/root.hidden=visible/)
})

test('website member area uses the central protected V2 handoff; old archive is production-only',()=>{
  const previewProfile='https://virtual-bastard-v2-preview.styrian-bastards-website.pages.dev/mitgliederbereich.html?vbpreview=1'
  assert.equal(safePublicLink(previewProfile),previewProfile)
  assert.equal(safePublicLink(previewProfile+'&token=x'),null)
  const portal=read('mitgliederbereich.html'), central=read('js/central-member-profile.js')
  assert.match(portal,/central-member-profile\.js/)
  assert.doesNotMatch(portal,/<form\b|type="password"|src="\/mitgliederbereich\.js/)
  assert.match(central,/central-profile-v2\.styrian-bastards-website\.pages\.dev/)
  assert.match(central,/member-portal-refresh\.styrian-bastards-website\.pages\.dev/)
  assert.match(central,/if \(!isProduction && !isStaging\)/)
  assert.match(central,/https:\/\/v2\.app\.styrian-bastards\.at\/mein-profil/)
  assert.doesNotMatch(central,/supabase\.createClient|access_token|localStorage|sessionStorage|innerHTML/)
  const archive=read('mitgliederbereich.js')
  const guard=archive.slice(0,archive.indexOf('const SUPABASE_URL'))
  assert.match(guard,/mitgliederbereich-archiv/)
  assert.match(guard,/return;/)
  assert.doesNotMatch(guard,/supabase\.createClient|access_token|localStorage|sessionStorage|innerHTML/)
})

test('central website knowledge uses only one published public RPC, never personal/internal content or query text',async()=>{
  const {createWebsiteKnowledgeReader}=await import('../js/virtual-bastard-v2/transport.mjs')
  const {answerPublishedKnowledge}=await import('../js/virtual-bastard-v2/knowledgeRead.mjs')
  const calls=[]
  const publicRow={entry_key:'verein',title:'Vereinswissen',answer:'Öffentliche Information',keywords:['verein'],source:'Testquelle',published_at:'2026-12-25T00:00:00Z'}
  const reader=createWebsiteKnowledgeReader(stage,key,async(url,params)=>{calls.push({url,params});return{ok:true,json:async()=>[
    publicRow,{...publicRow,entry_key:'internal',audience:'internal',answer:'INTERNAL'},
    {...publicRow,entry_key:'draft',state:'draft',answer:'DRAFT'},{...publicRow,entry_key:'no-date',published_at:null}
  ]}})
  const rows=await reader()
  assert.equal(rows.length,1)
  assert.match(answerPublishedKnowledge('Vereinswissen: verein',rows,false).message,/Öffentliche Information/)
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'https://asrkcguvzscgtysnivsq.supabase.co/rest/v1/rpc/vb_public_knowledge')
  assert.equal(calls[0].params.body,'{}')
  assert.equal(calls[0].params.credentials,'omit')
  assert.equal(calls[0].params.headers.Authorization,undefined)
  assert.throws(()=>createWebsiteKnowledgeReader(new URL('https://styrian-bastards.at/?vbpreview=1'),key),/disabled/)
  const bad=createWebsiteKnowledgeReader(stage,key,async()=>({ok:false}))
  await assert.rejects(bad(),/unavailable/)
})

test('production public transport uses exact public hosts, separate backend and no preview parameters',async()=>{
 for(const host of ['styrian-bastards.at','www.styrian-bastards.at']){
  const loc=new URL('https://'+host+'/')
  assert.equal(isWebsiteProduction(loc),true)
  const calls=[]
  const reader=createWebsiteReader(loc,key,async(url,params)=>{calls.push({url,params});return{ok:true,json:async()=>[]}})
  await reader('EVENTS')
  assert.equal(calls[0].url,'https://yktioliukcrrccrfwxad.supabase.co/rest/v1/rpc/get_public_events')
  assert.equal(calls[0].params.credentials,'omit')
  assert.equal(calls[0].params.headers.Authorization,undefined)
  await assert.rejects(reader('PROFILE'),/Unsupported/)
 }
 for(const url of ['https://styrian-bastards.at/?vbpreview=1','https://styrian-bastards.at.evil.invalid/','http://styrian-bastards.at/','https://styrian-bastards.at:1234/','https://other.pages.dev/'])assert.equal(isWebsiteProduction(new URL(url)),false)
 assert.equal(safePublicLink('https://v2.app.styrian-bastards.at/mein-profil'),'https://v2.app.styrian-bastards.at/mein-profil')
 assert.equal(safePublicLink('https://v2.app.styrian-bastards.at/mein-profil?token=bad'),null)
 const production=read('js/central-member-profile.js')
 assert.match(production,/v2\.app\.styrian-bastards\.at\/mein-profil/)
 assert.match(production,/archive.hidden = !isProduction/)
 assert.doesNotMatch(production,/grid\.remove|replaceChildren|access_token|localStorage|sessionStorage/)
})

test('expanded public questions: exact aliases, clarification, private route only, unchanged unknown questions',async()=>{
 const {answerExpandedPublicQuestion}=await import('../js/virtual-bastard-v2/publicQuestions.mjs')
 let reads=[],knowledgeReads=0
 const reader=async(intent,team,side)=>{reads.push([intent,team,side]);return []}
 const readKnowledge=async()=>{knowledgeReads++;return []}
 const ask=q=>answerExpandedPublicQuestion(q,reader,readKnowledge,knowledge)
 assert.equal((await ask('Wann spielt der ATSE wieder?')).source,'v2-public');assert.deepEqual(reads,[['GAMES','atse-graz','any']])
 assert.equal((await ask('Wann spielen die 99ers?')).source,'v2-public');assert.equal(reads[1][1],'graz99ers')
 for(const q of ['Was habe ich bestellt?','Ist mein Beitrag bezahlt?','Was muss ich heute erledigen?','Meine Aufgaben','Welche Dokumente sind für mich freigegeben?'])assert.equal((await ask(q)).source,'privacy-boundary')
 assert.equal(reads.length,2);assert.equal(knowledgeReads,0)
 assert.equal((await ask('Beiträge?')).intent,'CLARIFY');assert.equal(reads.length,2)
 assert.equal((await ask('Wann wurde der Verein gegründet?')).source,'central-knowledge');assert.equal(knowledgeReads,1)
 assert.equal((await ask('Storniere meine Bestellung')).source,'privacy-boundary');assert.equal(reads.length,2)
})
test('additional exact preview host connects exclusively to Staging, no lookalike or unapproved opt-in',async()=>{
 const host='virtual-bastard-21-22-previe.styrian-bastards-website.pages.dev'
 const next=new URL('https://'+host+'/preview/virtual-bastard.html?vbpreview=1')
 assert.equal(isWebsitePreview(next),true)
 assert.equal(isWebsiteProduction(next),false)
 for(const h of ['https://'+host+'/', 'https://'+host+'.evil.invalid/?vbpreview=1','https://'+host+':1234/?vbpreview=1'])assert.equal(isWebsitePreview(new URL(h)),false)
 for(const h of ['https://virtual-bastard-21-22-preview.styrian-bastards-website.pages.dev/?vbpreview=1','https://d30fa2bc.styrian-bastards-website.pages.dev/?vbpreview=1'])assert.equal(isWebsitePreview(new URL(h)),false)
 const loader=readFileSync(new URL('../js/virtual-bastard.js',import.meta.url),'utf8')
 assert.match(loader,/\(vbPreviewHost \|\| vbPagesDeployment\) && !vbStaging\) return/)
 const calls=[];await createWebsiteReader(next,key,async(url,params)=>{calls.push(url);return{ok:true,json:async()=>[]}})('EVENTS')
 assert.deepEqual(calls,['https://asrkcguvzscgtysnivsq.supabase.co/rest/v1/rpc/get_public_events'])
})

test('V3 public visitor guides: exact topics, safe exact preview and production links, no internal access',async()=>{
 const {publicGuideQuestion,answerPublicGuide}=await import('../js/virtual-bastard-v2/publicGuides.mjs')
 const origin='https://virtual-bastard-21-22-previe.styrian-bastards-website.pages.dev'
 assert.equal(publicGuideQuestion('Vereinswegweiser'),'')
 assert.equal(publicGuideQuestion('Vereinswegweiser: Mitglied werden'),'Mitglied werden')
 for(const q of ['Meine Mitgliedschaft','V3 Systemcheck','V3 Ablauf: Jahresabschluss vorbereiten','Bestelle Fanartikel','Lösche Sicherungen'])assert.equal(publicGuideQuestion(q),null)
 const menu=answerPublicGuide('',origin,true)
 assert.equal(menu.suggestions.length,5)
 for(const question of menu.suggestions){
  const reply=answerPublicGuide(publicGuideQuestion(question),origin,true)
  assert.equal(reply.source,'v3-public-guide');assert.match(reply.message,/sendet keine Anfrage, Anmeldung oder Bestellung ab/)
  for(const link of reply.links){assert.ok(link.href.startsWith(origin+'/'));assert.ok(link.href.endsWith('?vbpreview=1'));assert.doesNotMatch(link.href,/\/mitgliederbereich|\/admin|\/system|\/backups|\/virtual-bastard\/wissen/)}
 }
 for(const publicOrigin of ['https://styrian-bastards.at','https://www.styrian-bastards.at']){
  const productionMenu=answerPublicGuide('',publicOrigin,false)
  assert.equal(productionMenu.suggestions.length,5)
  for(const question of productionMenu.suggestions){
   const reply=answerPublicGuide(publicGuideQuestion(question),publicOrigin,false)
   assert.ok(reply.links.length>0)
   for(const link of reply.links){assert.ok(link.href.startsWith(publicOrigin+'/'));assert.doesNotMatch(link.href,/\?|\/mitgliederbereich|\/admin|\/system|\/backups/)}
  }
 }
 assert.equal(answerPublicGuide('Mitglied werden','https://styrian-bastards.at.evil.invalid',false).links.length,0)
 assert.equal(answerPublicGuide('Mitglied werden','https://styrian-bastards.at',true).links.length,0)
 assert.equal(answerPublicGuide('Mitglied werden',origin,false).links.length,0)
 assert.equal(answerPublicGuide('Mitglied werden',origin+'.evil.invalid',true).links.length,0)
 assert.equal(answerPublicGuide('https://evil.invalid',origin,true).links.length,0)
 const widget=readFileSync(new URL('../js/virtual-bastard-v2/widget.mjs',import.meta.url),'utf8')
 assert.match(widget,/guideQuery=publicGuideQuestion\(q\)/)
 assert.match(widget,/node\('strong','sb-vb-title','Virtual Bastard 3.0'\)/)
})
