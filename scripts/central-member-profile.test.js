const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/central-member-profile.js'), 'utf8');
const archiveSource = fs.readFileSync(path.join(root, 'mitgliederbereich.js'), 'utf8');
function run(hostname, extra = {}) {
    const link = { hidden: true }, assistant = { hidden: true }, archive = { hidden: true }, status = {};
    const document = { getElementById: id => ({'central-profile-link':link,'central-assistant-link':assistant,'central-profile-archive':archive,'central-profile-status':status})[id] };
    vm.runInNewContext(source, {document,location:{protocol:'https:',port:'',hostname,...extra}});
    return {link,assistant,archive,status};
}
test('production uses the fixed V2 profile and shows the transitional archive', () => {
    for (const host of ['styrian-bastards.at','www.styrian-bastards.at']) {
        const r = run(host,{search:'?next=https://evil.invalid&token=secret'});
        assert.equal(r.link.href,'https://v2.app.styrian-bastards.at/mein-profil');
        assert.equal(r.link.hidden,false); assert.equal(r.archive.hidden,false);
        assert.equal(r.assistant.href,'https://v2.app.styrian-bastards.at/virtual-bastard');
        assert.equal(r.assistant.hidden,false);
    }
});
test('explicit Cloudflare preview points only to the isolated V2 staging deployment', () => {
    for (const host of ['central-profile-v2.styrian-bastards-website.pages.dev','member-portal-refresh.styrian-bastards-website.pages.dev']) {
    const r=run(host);
    assert.equal(r.link.href,'https://styrian-bastards-manager-v2-mcqv-git-f-c6a6a0-maiers1s-projects.vercel.app/mein-profil');
    assert.equal(r.link.hidden,false); assert.equal(r.archive.hidden,true);
    assert.equal(r.assistant.href,'https://styrian-bastards-manager-v2-mcqv-git-f-c6a6a0-maiers1s-projects.vercel.app/virtual-bastard');
    assert.equal(r.assistant.hidden,false);
    }
});
test('unapproved hosts and insecure origins fail closed', () => {
    for (const r of [run('evil.invalid'),run('styrian-bastards.at.evil.invalid'),run('styrian-bastards.at',{protocol:'http:'}),run('styrian-bastards.at',{port:'8443'})]) {
       assert.equal(r.link.hidden,true); assert.equal(r.link.href,undefined); assert.equal(r.archive.hidden,true);
       assert.equal(r.assistant.href,undefined); assert.equal(r.assistant.hidden,true);
    }
});
test('central member page has no legacy authentication SDK, form or RPC', () => {
    const html=fs.readFileSync(path.join(root,'mitgliederbereich.html'),'utf8');
    assert.doesNotMatch(html,/<form\b|type="password"|supabase-js|src="\/mitgliederbereich\.js|Phase 1|Phase 2/);
    assert.match(html,/id="central-profile-link"[^>]*hidden/);
    assert.match(html,/id="central-assistant-link"[^>]*referrerpolicy="no-referrer"[^>]*hidden/);
    assert.match(html,/referrerpolicy="no-referrer"/);
    assert.match(html,/heimspiel-helferplanung\.html/);
});
test('legacy archive does not initialize auth on unapproved hosts or main entry URL', () => {
    for (const [hostname,pathname] of [['central-profile-v2.styrian-bastards-website.pages.dev','/mitgliederbereich-archiv'],['www.styrian-bastards.at','/mitgliederbereich'],['evil.invalid','/mitgliederbereich-archiv']]) {
        let subscribed=false;
        const document={getElementById:()=>({}),addEventListener:()=>{subscribed=true}};
        vm.runInNewContext(archiveSource,{document,location:{protocol:'https:',port:'',hostname,pathname}});
        assert.equal(subscribed,false);
    }
});

test('only actual navigable shortcuts are links; personal data remains in protected V2', () => {
    const html=fs.readFileSync(path.join(root,'mitgliederbereich.html'),'utf8');
    const features=html.match(/<ul class="member-hub-features">[\s\S]*?<\/ul>/)?.[0];
    assert.ok(features);
    assert.doesNotMatch(features,/<a\b|<form\b|<input\b/);
    assert.match(html,/id="central-profile-link"[^>]*hidden/);
    assert.match(html,/id="central-assistant-link"[^>]*hidden/);
    assert.match(html,/mitgliederbereich-archiv\.html/);
});
