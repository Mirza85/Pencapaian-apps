const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const list=require('../frontend/changelog.json');
test('release feed is newest first and links to real menus',()=>{
  const nav=fs.readFileSync('frontend/app-shell.js','utf8');
  let last=Infinity;
  for(const [i,r] of list.entries()){
    assert.ok(!i||r.date<=list[i-1].date);
    assert.ok(r.items.length);
    if(r.notify)assert.ok(r.version);
    if(r.version){
      assert.match(r.version,/^\d{1,5}\.\d{1,5}\.\d{1,5}$/);
      const rank=r.version.split('.').reduce((a,v)=>100000*a+Number(v),0);
      assert.ok(rank<last);last=rank;
    }
    for(const [kind,title,body,page] of r.items){
      assert.ok(['Fitur baru','Peningkatan','Perbaikan','AI','Penting','Sistem'].includes(kind));
      assert.ok(title&&body);
      if(page) assert.ok(nav.includes("id: '"+page+"'"));
    }
  }
});
test('the authenticated account owns its read marker, older tabs cannot reset it',async()=>{
  const src=fs.readFileSync('backend/worker.js','utf8').replace(/^export \{ (?:GeminiDesk|ShopeeClock) .*$/gm,'').replace('export default {','const worker = {');
  const ctx={URL,Request,Response,console};
  vm.runInNewContext(src+'\nrequireSession=async()=>session;',ctx);
  const map=new Map(),env={ZYMUNO_KV:{async get(k){return map.get(k)},async put(k,v){map.set(k,v)}}};
  const call=(uid,version)=>{
    ctx.session=uid?{uid,role:'member'}:null;
    const url=new URL('https://test.local/api/changelog');
    return ctx.handleApi(new Request(url,version?{method:'POST',body:JSON.stringify({version,uid:'other'})}:{}),url,env);
  };
  assert.equal((await call(null)).status,401);
  assert.equal((await call('me','bad')).status,400);
  assert.equal((await call('me','3.10.0')).status,200);
  await call('me','3.9.1');
  assert.equal((await (await call('me')).json()).read,'3.10.0');
  assert.equal((await (await call('other')).json()).read,null);
});
test('What’s new opens once, dismiss, browse, navigate and sync acknowledgement',async()=>{
  const browser=await require('playwright-core').chromium.launch({channel:'chrome',headless:true});
  try {
    const p = await browser.newPage({serviceWorkers:'block'});
    p.setDefaultTimeout(4000);
    const user = {role:'admin',username:'adv',displayName:'ADV'};
    const errors=[]; let read=null, newer=false;
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.host!=='test.local'){
        if(route.request().method()!=='POST') return route.abort();
        const body=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,errors:{}}});
      }
      if(url.pathname==='/changelog.json' && newer){
        const first=list.find(r=>r.notify);
        return route.fulfill({json:[{...first,version:'99999.1.0'},{...first,version:'99999.0.0'},...list]});
      }
      if(url.pathname==='/api/changelog'){
        if(route.request().method()==='POST')read=route.request().postDataJSON().version;
        return route.fulfill({json:{ok:true,read}});
      }
      if(url.pathname==='/api/shopee/gemini')return route.fulfill({json:{ok:true,shops:[],updated:{},knowledge:'https://docs.google.com/spreadsheets/d/test'}});
      if(url.pathname==='/api/marketing/activities')return route.fulfill({json:{ok:true,items:[{startDate:'2026-12-12',activityType:'Promo uji'}]}});
      if(url.pathname==='/api/forecast')return route.fulfill({json:{ok:true,history:{},targets:route.request().method()==='POST'?route.request().postDataJSON():{mp:100000,ak:100000,crm:100000}}});
      if(url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,user,onlineCount:1}});
      const path='frontend'+(url.pathname==='/'?'/index.html':url.pathname);
      if(path==='frontend/app-hybrid.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path,'utf8').replace('getAllData: safeGetAllData','getAllData: async () => ({...buildReviewerDemoData(),sourceMode:"apps-script"})')});
      return fs.existsSync(path)?route.fulfill({path}):route.abort();
    });
    await p.addInitScript(u=>localStorage.setItem('zymuno_auth_session_v1',JSON.stringify({token:'demo',user:u})),user);
    await p.clock.setFixedTime(new Date('2026-12-23T03:00:00Z'));
    await p.goto('https://test.local/#estimasi');
    const dialog=p.locator('#release-dialog'),badge=p.locator('#release-badge'),open=p.locator('#release-open');
    await dialog.waitFor();
    assert.equal(await badge.innerText(),'1');
    await dialog.getByLabel('Tutup sementara').click();
    assert.ok(await badge.isVisible());
    assert.equal(read,null);
    await open.click();
    assert.equal(await dialog.locator('details').count(),list.length);
    const firstLink=list[0].items.find(item=>item[3]);
    const destination=firstLink[3];
    await dialog.locator('details').first().locator('article button').first().click();
    assert.ok(p.url().endsWith('#'+destination));
    await open.click();
    await dialog.getByText('← Terbaru').click();
    await p.setViewportSize({width:375,height:720});
    assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth));
    await dialog.getByText('Mengerti',{exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    assert.equal(read,list.find(x=>x.notify).version);
    assert.equal(await badge.isVisible(),false);
    await p.evaluate(()=>localStorage.clear());
    await p.reload();
    await open.waitFor({state:'attached'});
    await p.waitForFunction(()=>!document.querySelector('#release-open').hidden);
    assert.ok(!await dialog.isVisible());
    assert.ok(!await badge.isVisible());
    newer=true;
    await p.reload();
    await dialog.waitFor();
    assert.equal(await badge.innerText(),'2');
    await p.keyboard.press('Escape');
    assert.equal(await badge.innerText(),'2');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
