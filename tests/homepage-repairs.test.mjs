import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
class Node {
 constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.hidden=false;this.attrs={};this.classList={toggle(){},add(){},remove(){}};this.dataset={};}
 appendChild(n){this.children.push(n);return n}
 append(...n){this.children.push(...n)}
 replaceChildren(...n){this.children=n}
 get childElementCount(){return this.children.length}
 set innerHTML(t){this.html=t;this.children=[]}
 get innerHTML(){return this.html||''}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(){}
}
const text=n=>[n.textContent,n.innerHTML,...n.children.map(text)].join(' ');
const links=n=>[...(n.href?[n.href]:[]),...n.children.flatMap(links)];
const settle=async()=>{for(let i=0;i<5;i++)await new Promise(setImmediate)};
async function shop(search=''){
 const detail=new Node(),calls=[];
 const product={product_id:'shop-one',product_number:'ONE',name:'Testartikel',display_price_cents:500,availability:'available'};
 const location=new URL('https://www.styrian-bastards.at/merch'+search);
 const variant={variant_id:'variant-one',variant_name:'Standard',display_price_cents:500,availability:'available'};
 vm.runInNewContext(read('merch-public-20260530.js'),{window:{STB_V2_SHOP_PUBLISHABLE_KEY:'test-public-key',location},document:{getElementById:id=>id==='public-merch-detail'?detail:null,createElement:t=>new Node(t)},URLSearchParams,Intl,console,fetch:async(url,options)=>{calls.push(url);return{ok:true,json:async()=>url.endsWith('get_public_shop_products')?[product]:url.endsWith('get_public_shop_product')?{variants:[variant]}:[]}}});
 await settle();return{detail,calls};
}
test('shop without id renders real catalog links rather than a missing product',async()=>{
 const{detail,calls}=await shop();
 assert.match(text(detail),/Testartikel/);assert.doesNotMatch(text(detail),/konnte nicht gefunden/);
 assert.ok(links(detail).includes('/merch?id=shop-one&source=v2'));
 assert.ok(!calls.some(u=>/create_.*order/.test(u)));
});
test('unknown product keeps a functional catalog back link',async()=>{
 const{detail}=await shop('?source=v2&id=missing');
 assert.match(text(detail),/konnte nicht gefunden/);assert.match(detail.innerHTML,/href="\/merch"/);
});
async function gallery({rows=[],ok=true}={}){
 const list=new Node(),status=new Node(),section={querySelector:s=>s.includes('list')?list:status};const calls=[];
 vm.runInNewContext(read('js/picdrop-galleries-v1.js'),{window:{STB_V2_SHOP_PUBLISHABLE_KEY:'public'},document:{querySelector:()=>section,createElement:t=>new Node(t)},URL,URLSearchParams,Intl,Date,AbortSignal,fetch:async u=>{calls.push(String(u));return{ok,json:async()=>rows}}});
 await settle();return{list,status,calls};
}
test('public gallery renders only safe Picdrop links and fails closed on other hosts',async()=>{
 const{list,calls}=await gallery({rows:[{title:'Public album',url:'https://www.picdrop.com/club/album'},{title:'unsafe',url:'https://picdrop.com.evil.example/a'},{title:'private query',url:'https://www.picdrop.com/club?token=abc'}]});
 assert.equal(list.children.length,1);assert.deepEqual(links(list),['https://www.picdrop.com/club/album']);
 assert.ok(calls[0].includes('published=eq.true'));
});
test('unavailable gallery remains honest and profile link is available',async()=>{
 const{list,status}=await gallery({ok:false});
 assert.equal(list.children.length,0);assert.match(status.textContent,/sobald sie öffentlich freigegeben/);
 assert.match(read('galerie.html'),/https:\/\/www\.picdrop\.com\/annakaetzchen/);
});
test('calendar constructs month end in UTC across winter, leap and summer',()=>{
 assert.match(read('js/atse-calendar.js'),/new Date\(Date\.UTC\(first\.getUTCFullYear\(\),first\.getUTCMonth\(\)\+1,0\)\)\.getUTCDate\(\)/);
 for(const [year,month,days] of [[2026,11,31],[2027,0,31],[2027,1,28],[2028,1,29],[2027,5,30]])assert.equal(new Date(Date.UTC(year,month+1,0)).getUTCDate(),days);
});
test('indexable public pages have clean canonical sitemap and no injected fragment noindex',()=>{
 const sitemap=read('sitemap.xml');assert.doesNotMatch(sitemap,/\.html<\/loc>/);
 for(const path of ['mitglied-werden','atse-kalender','heimspiel-helferplanung']){
  const page=read(path+'.html');assert.match(page,/<h1(?:\s|>)/);assert.ok(page.includes('https://www.styrian-bastards.at/'+path+'"'));
 }
 for(const p of ['navbar.html','footer.html'])assert.doesNotMatch(read(p),/<meta name="robots" content="noindex/);
 assert.match(read('_headers'),/\/navbar\n  X-Robots-Tag: noindex/);
});
