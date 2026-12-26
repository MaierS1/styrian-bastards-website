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
test('preview source refresh workflow is branch-restricted; only generated file pushed',()=>{
 const y=readFileSync(new URL('../.github/workflows/vb-source-index-preview.yml',import.meta.url),'utf8')
 assert.match(y,/github\.ref == 'refs\/heads\/virtual-bastard-21-22-preview'/)
 assert.match(y,/git add -- vb-knowledge-sources\.json/)
 assert.match(y,/git push origin HEAD:refs\/heads\/virtual-bastard-21-22-preview/)
 assert.doesNotMatch(y,/pull_request_target|secrets\.|git push.*main|--force/)
})
