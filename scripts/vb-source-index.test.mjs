import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {collectPublicSourceIndex} from './build-vb-source-index.mjs'
import {createWebsiteSourceReader,answerWebsiteSources,websiteSourceQuestion,sourceReviewCandidates,safeSourceLink,sanitizeSourceIndex,missingTrackedSources} from '../js/virtual-bastard-v2/sourceIndex.mjs'
const stage='https://virtual-bastard-21-22-previe.styrian-bastards-website.pages.dev'
const prod='https://www.styrian-bastards.at'
const hash='a'.repeat(64)
const row=(path='/fanreise.html',title='Fanreise',description='Neue öffentliche Fanreise')=>({path,title,description,fingerprint:hash,lastmod:null})
test('new sitemap source is included without code changes; body, script and private/unindexed sources excluded; changed file changes fingerprint',()=>{
 const root=mkdtempSync(join(tmpdir(),'vb-index-'))
 try{
  const html=(title,body='SECRET BODY',robots='index,follow')=>'<html><head><title>'+title+'</title><meta name="description" content="Öffentliche Seitenbeschreibung"><meta name="robots" content="'+robots+'"><script>const secret="SECRET"</script></head><body>'+body+'</body></html>'
  const sitemap=(paths)=>'<urlset>'+paths.map(p=>'<url><loc>'+p+'</loc></url>').join('')+'</urlset>'
  const file=join(root,'sitemap.xml')
  writeFileSync(file,sitemap([prod+'/faq.html',prod+'/galerie-admin.html',prod+'/mitgliederbereich.html',prod+'/hidden.html','https://foreign.invalid/fanreise.html',prod+'/faq.html?token=bad']))
  for(const name of ['faq','galerie-admin','mitgliederbereich'])writeFileSync(join(root,name+'.html'),html(name))
  writeFileSync(join(root,'hidden.html'),html('hidden','body','noindex'))
  const first=collectPublicSourceIndex(root);assert.deepEqual(first.sources.map(x=>x.path),['/faq.html']);assert.doesNotMatch(JSON.stringify(first),/SECRET/)
  writeFileSync(join(root,'fanreise.html'),html('Fanreise'));writeFileSync(file,sitemap([prod+'/faq.html',prod+'/fanreise.html']))
  writeFileSync(join(root,'faq.html'),html('FAQ','neuer Inhalt'))
  const next=collectPublicSourceIndex(root);assert.equal(next.sources.length,2);assert.notEqual(next.sources.find(x=>x.path==='/faq.html').fingerprint,first.sources[0].fingerprint)
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('clean canonical URLs map to stable HTML source identities, including FAQ, with private paths excluded',()=>{
 const root=mkdtempSync(join(tmpdir(),'vb-clean-'))
 try{
  const html='<html><head><title>FAQ</title><meta name="robots" content="index,follow"><meta name="description" content="Öffentliche FAQ"></head><body><main><section class="faq-item"><h2>Wer sind wir?</h2><p>Ein Fanclub.</p></section></main></body></html>'
  for(const name of ['faq','mitgliederbereich','galerie-admin'])writeFileSync(join(root,name+'.html'),html)
  writeFileSync(join(root,'sitemap.xml'),'<urlset>'+['/faq','/faq.html','/mitgliederbereich','/galerie-admin'].map(p=>'<url><loc>'+prod+p+'</loc></url>').join('')+'</urlset>')
  const rows=collectPublicSourceIndex(root).sources
  assert.deepEqual(rows.map(x=>x.path),['/faq.html'])
  assert.match(rows[0].facts[0].answer,/Fanclub/)
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('only explicit indexed metadata with safe path, bounded fields and fingerprint',()=>{
 const sources=sanitizeSourceIndex({schema:1,sources:[row(),row('/admin.html'),row('/mitgliedsbereich.html','Konto','x@example.org'),row('/x.html','<script>'),row('/fanreise.html'),row('/private.html'),row('/abc.html','Test','sb_secret_hidden'),row('/abc.html','Version','Beschreibung')]})
 assert.deepEqual(sources.map(x=>x.path),['/fanreise.html','/abc.html'])
 assert.throws(()=>sanitizeSourceIndex({schema:2,sources:[]}))
})
test('fresh fixed origin request no query, authentication, cookies, fallback or wrong environment',async()=>{
 const calls=[];const fetcher=async(url,options)=>{calls.push({url,options});return{ok:true,headers:new Map([['content-type','application/json']]),text:async()=>JSON.stringify({schema:1,sources:[row()]})}}
 const read=createWebsiteSourceReader(stage,true,fetcher);assert.equal((await read()).length,1);await read()
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.url===stage+'/vb-knowledge-sources.json'&&c.options.credentials==='omit'&&c.options.cache==='no-store'&&c.options.redirect==='error'&&!c.options.headers))
 assert.throws(()=>createWebsiteSourceReader(prod,true,fetcher));assert.throws(()=>createWebsiteSourceReader(stage,false,fetcher));assert.throws(()=>createWebsiteSourceReader(stage+'.evil.invalid',true,fetcher))
 await assert.rejects(createWebsiteSourceReader(stage,true,async()=>({ok:false,headers:new Map()}))())
})
test('public navigation only: exact source links, no private/person query, no claim of unverified new date',()=>{
 assert.equal(websiteSourceQuestion('Homepagewissen: Fanreise'),'Fanreise');assert.equal(websiteSourceQuestion('Was gibt es Neues auf der Homepage?'),'');assert.equal(websiteSourceQuestion('Meine Beiträge'),null)
 const reply=answerWebsiteSources('Fanreise',[row()],stage,true);assert.equal(reply.source,'website-source');assert.equal(reply.links[0].href,stage+'/fanreise.html?vbpreview=1');assert.match(reply.message,/keine automatisch freigegebenen Wissensantworten/)
 assert.equal(safeSourceLink(reply.links[0].href,stage,true),reply.links[0].href)
 for(const link of [prod+'/fanreise.html',stage+'/admin.html?vbpreview=1',stage+'/fanreise.html?token=1',stage+'.evil.invalid/fanreise.html?vbpreview=1'])assert.equal(safeSourceLink(link,stage,true),null)
 assert.match(answerWebsiteSources('',[row()],stage,true).message,/ohne Änderungsdatum/)
 assert.match(answerWebsiteSources('Unbekannt',[row()],stage,true).message,/keine passende Seite/)
})
test('review candidates recognize exact fingerprint; new/changed/draft tracked; not published or written',()=>{
 const rs=[row()]
 assert.equal(sourceReviewCandidates(rs,[])[0].status,'new')
 assert.deepEqual(missingTrackedSources([], [{entry_key:'website-fanreise',title:'Fanreise',audience:'public',state:'published',source:'sha256:'+hash}]),[{key:'website-fanreise',title:'Fanreise'}])
 assert.equal(sourceReviewCandidates(rs,[{entry_key:'website-fanreise',audience:'public',state:'published',source:'old'}])[0].status,'changed')
 assert.equal(sourceReviewCandidates(rs,[{entry_key:'website-fanreise',audience:'public',state:'draft',source:'url sha256:'+hash}])[0].status,'reviewed')
 assert.equal(sourceReviewCandidates(rs,[{entry_key:'website-fanreise',audience:'internal',state:'draft',source:'sha256:'+hash}])[0].status,'new')
})
test('existing build calls generator; only public feed CORS',()=>{
 const root=new URL('../',import.meta.url)
 assert.match(readFileSync(new URL('scripts/build.js',root),'utf8'),/build-vb-source-index\.mjs/)
 const headers=readFileSync(new URL('_headers',root),'utf8')
 assert.match(headers,/\/vb-knowledge-sources\.json\s+! Cache-Control\s+Cache-Control: no-store\s+Access-Control-Allow-Origin: \*/)
})
test('public source refresh workflow is exact-branch restricted; only generated file pushed',()=>{
 const y=readFileSync(new URL('../.github/workflows/vb-source-index-preview.yml',import.meta.url),'utf8')
 assert.match(y,/github\.ref == 'refs\/heads\/virtual-bastard-21-22-preview'/)
 assert.match(y,/git add -- vb-knowledge-sources\.json/)
 assert.match(y,/github\.ref == 'refs\/heads\/main'/)
 assert.match(y,/case "\$GITHUB_REF_NAME" in main\|virtual-bastard-21-22-preview\) ;; \*\) exit 1 ;; esac/)
 assert.match(y,/git push origin "HEAD:refs\/heads\/\$GITHUB_REF_NAME"/)
 assert.doesNotMatch(y,/pull_request_target|secrets\.|git push.*main|--force/)
})

test('actual FAQ: visible published blocks, list answers, contact details excluded; no script or JSON-LD reproduction',async()=>{
 const {collectVisibleFaq}=await import('./vb-public-faq.mjs')
 const html=readFileSync(new URL('../faq.html',import.meta.url),'utf8')
 const facts=collectVisibleFaq(html,'/faq.html')
 assert.equal(facts.length,9)
 assert.match(facts.find(f=>f.question==='Was kostet die Mitgliedschaft?').answer,/Probejahr: 40 € im ersten Jahr · Fördermitglied: 40 € pro Jahr · Vollmitglied: 70 € pro Jahr/)
 assert.doesNotMatch(JSON.stringify(facts),/@|<script|FAQPage|mail@/)
 assert.equal(collectVisibleFaq(html,'/private.html').length,0)
})
test('new public opt-in question appears; layout-only edit preserves content digest; edit/removal updates or removes answer',()=>{
 const root=mkdtempSync(join(tmpdir(),'vb-facts-'))
 try{
  const path=join(root,'faq.html')
  writeFileSync(join(root,'sitemap.xml'),'<urlset><url><loc>'+prod+'/faq.html</loc></url><url><loc>'+prod+'/fanreise.html</loc></url></urlset>')
  const head='<html><head><title>Öffentliche FAQ</title><meta name="robots" content="index,follow"></head><body><main>'
  const block=(answer)=>'<section class="faq-item"><h2>Wann ist das Fanclubtreffen?</h2><p>'+answer+'</p></section>'
  writeFileSync(path,head+block('Am Sonntag.')+'</main></body></html>')
  writeFileSync(join(root,'fanreise.html'),head+'<section data-vb-public-knowledge="faq"><h2>Welche Fanreise gibt es?</h2><p>Eine neue öffentliche Fanreise.</p></section></main></body></html>')
  const first=collectPublicSourceIndex(root).sources
  assert.equal(first.find(x=>x.path==='/fanreise.html').facts.length,1)
  const before=first.find(x=>x.path==='/faq.html')
  writeFileSync(path,head+'<div class="layout">'+block('Am Sonntag.')+'</div></main></body></html>')
  const layout=collectPublicSourceIndex(root).sources.find(x=>x.path==='/faq.html')
  assert.notEqual(layout.fingerprint,before.fingerprint);assert.equal(layout.factsRevision,before.factsRevision)
  writeFileSync(path,head+block('Am Montag.')+'</main></body></html>')
  const changed=collectPublicSourceIndex(root).sources.find(x=>x.path==='/faq.html')
  assert.notEqual(changed.factsRevision,before.factsRevision)
  assert.equal(changed.facts[0].answer,'Am Montag.')
  writeFileSync(path,head+'</main></body></html>')
  assert.equal(collectPublicSourceIndex(root).sources.find(x=>x.path==='/faq.html').facts,undefined)
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('strict extraction: hidden ancestors, templates, scripts, hidden attrs, private contact, other content and malformed markup excluded',async()=>{
 const {collectVisibleFaq}=await import('./vb-public-faq.mjs')
 const block=(body='<p>Nur veröffentlichte Antwort.</p>')=>'<section data-vb-public-knowledge="faq"><h2>Wie funktioniert das?</h2>'+body+'</section>'
 const hidden=[
  '<div hidden>'+block()+'</div>',
  '<div aria-hidden="true">'+block()+'</div>',
  '<div class="visually-hidden">'+block()+'</div>',
  '<form>'+block()+'</form>',
  '<template>'+block()+'</template>',
  '<script>const text='+JSON.stringify(block())+'</script>',
  '<!--'+block()+'-->',
  block('<p style="display:none">Geheim</p>'),
  block('<p>Privat: a@example.org</p>'),
  block('<p>+43 664 1234567</p>'),
  block('<p>sb_secret_private</p>'),
  block('<p>Unvollständig'),
  block('<p><a href="https://evil.invalid">Unbekannt</a></p>'),
  '<section><h2>Andere Frage?</h2><p>Nicht markiert</p></section>'
 ]
 for(const html of hidden)assert.deepEqual(collectVisibleFaq('<main>'+html+'</main>','/fanreise.html'),[],html.slice(0,70))
 assert.deepEqual(collectVisibleFaq(block(),'/fanreise.html'),[])
 assert.equal(collectVisibleFaq('<main>'+block()+'</main>','/fanreise.html').length,1)
})
test('public-content search: exact current answer and topical search, no stale or forged content, no change to authoritative live/central/private replies',async()=>{
 const {answerExactWebsiteFact,preferCurrentWebsiteAnswer}=await import('../js/virtual-bastard-v2/sourceIndex.mjs')
 const faq={...row('/faq.html','FAQ','Fragen zur Mitgliedschaft'),factsRevision:hash,facts:[{question:'Was kostet die Mitgliedschaft?',answer:'Probejahr: 40 €.'},{question:'Kontakt privat?',answer:'a@example.org'}]}
 const rows=sanitizeSourceIndex({schema:1,sources:[faq]})
 assert.equal(rows[0].facts.length,1)
 const answer=answerWebsiteSources('Mitgliedschaft',rows,stage,true)
 assert.equal(answer.source,'website-faq');assert.match(answer.message,/Probejahr: 40 €/)
 assert.equal(safeSourceLink(answer.links[0].href,stage,true),answer.links[0].href)
 assert.equal(answerExactWebsiteFact('Was kostet die Mitgliedschaft?',rows,stage,true).source,'website-faq')
 assert.equal(answerExactWebsiteFact('Was kostet meine Mitgliedschaft?',rows,stage,true),null)
 const old={source:'legacy-public-faq',message:'Bisheriger Text'}
 const result=await preferCurrentWebsiteAnswer('Was kostet die Mitgliedschaft?',old,async()=>rows,stage,true)
 assert.equal(result.source,'website-faq')
 for(const source of ['v2-public','privacy-boundary','read-only-boundary','central-knowledge','role-guidance','own-read','unavailable']){
  let calls=0;const r={source,message:'Existing'}
  assert.equal(await preferCurrentWebsiteAnswer('Was kostet die Mitgliedschaft?',r,async()=>{calls++;return rows},stage,true),r);assert.equal(calls,0)
 }
 assert.equal(await preferCurrentWebsiteAnswer('Was kostet die Mitgliedschaft?',old,async()=>{throw Error()},stage,true),old)
 assert.equal(await preferCurrentWebsiteAnswer('Was kostet die Mitgliedschaft?',old,async()=>[],stage,true),old)
})
