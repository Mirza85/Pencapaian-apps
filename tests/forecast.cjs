const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
require('../frontend/forecast.js');
const F=global.Forecast;
test('monthly pace, windows, missing periods and custom sample',()=>{
  const a=Array.from({length:22},(_,i)=>({d:i+1,omz:i<8?100:i<15?80:60}));
  const est=F.predict(a,31,'weighted');
  assert.equal(est.pace.omz,74);
  assert.equal(est.rest.omz,9*74);
  assert.equal(est.end.omz,1780+666);
  assert.equal(F.predict(a,31,'week').pace.omz,60);
  assert.equal(F.predict(a,31,'custom',[1,3]).pace.omz,100);
  assert.equal(F.predict(a,31,'recent').pace.omz,60);
  assert.equal(F.predict(a,22,'month').rest.omz,0);
  assert.equal(F.predict([{d:1,omz:0}],28,'weighted').end.omz,0);
  assert.equal(F.align([a,a.slice(1)],21).length,20);
  assert.equal(F.align([a,[]],22).length,0);
});
test('forecast history freezes daily projections excluding current day',()=>{
  const m={key:'2026-12',lastDay:3,days:[[1,[20,15]],[2,[10,5]],[3,[300,300]]]};
  const data={marketplace:{channels:['total'],fields:['gOmzet','nOmzet'],months:[m]}};
  const snap=F.snapshot(data,m.key,3);
  assert.equal(snap['bersih-mp'].estimates.month,310);
  assert.equal(snap['kotor-mp'].estimates.month,465);
  assert.equal(snap['bersih-total'],undefined);
});
test('targets restricted to admins and scoped by month and basis',async()=>{
  const src=fs.readFileSync('backend/worker.js','utf8').replace(/^export \{ (?:GeminiDesk|ShopeeClock) .*$/gm,'').replace('export default {','const worker = {');
  const ctx={URL,Request,Response,session:{role:'member'},console};
  vm.runInNewContext(src+'\nrequireSession=async()=>session;',ctx);
  const map=new Map(),env={ZYMUNO_KV:{async get(k){return map.get(k)},async put(k,v){map.set(k,v)}}};
  const call=(body,basis='bersih')=>{
    const url=new URL('https://test.local/api/forecast?month=2026-12&basis='+basis);
    return ctx.handleApi(new Request(url,body?{method:'POST',body:JSON.stringify(body)}:{}),url,env);
  };
  const targets={mp:100,ak:200,crm:300};
  assert.equal((await call(targets)).status,403);
  ctx.session.role='admin';
  assert.equal((await call({mp:-1})).status,400);
  assert.equal((await call(targets)).status,200);
  assert.deepEqual((await (await call()).json()).targets,targets);
  assert.deepEqual((await (await call(null,'kotor')).json()).targets,{});
});
test('daily capture uses WIB, skips duplicate retry and persists no source rows',async()=>{
  const src=fs.readFileSync('backend/worker.js','utf8').replace(/^export \{ (?:GeminiDesk|ShopeeClock) .*$/gm,'').replace('export default {','const worker = {')
    .replace("await import('../frontend/forecast.js');",'');
  const map=new Map(),env={SHOPEE_SHEET_URL:'https://script.google.com/macros/s/test/exec',ZYMUNO_KV:{async get(k){return map.get(k)},async put(k,v){map.set(k,v)}}};
  let count=0;
  const ctx={Forecast:F,URL,Response,AbortSignal,console,fetch:async(url,opts)=>{
    count++;
    assert.equal(JSON.parse(opts.body).action,'getAllData');
    return Response.json({ok:true,marketplace:{fields:['nOmzet','gOmzet'],channels:['total'],months:[{key:'2026-12',lastDay:2,days:[[1,[10,15]],[2,[20,25]]]}]}});
  }};
  vm.runInNewContext(src,ctx);
  for(const time of ['08:05','09:05','09:35'])await ctx.captureForecast(env,Date.parse('2026-12-02T'+time+':00Z'));
  assert.equal(count,1);
  const history=JSON.parse(map.get('forecast:v1:2026-12'));
  assert.equal(history[2].record['bersih-mp'].estimates.month,310);
  assert.equal(JSON.stringify(history).includes('days'),false);
});
test('forecast tabs, targets, scenarios, historical evaluation, mobile', async()=>{
  const fs = require('node:fs');
  const browser = await require('playwright-core').chromium.launch({channel:'chrome',headless:true});
  try {
    const p = await browser.newPage({serviceWorkers:'block'});
    p.setDefaultTimeout(4000);
    const user = {role:'admin',username:'adv',displayName:'ADV'};
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.host!=='test.local'){
        if(route.request().method()!=='POST') return route.abort();
        const body=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,errors:{}}});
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
    const page=p.locator('[data-page="estimasi"]');
    const tab=text=>page.locator('.fc-nav').getByText(text,{exact:true}).click();
    await page.getByText('Sisa 9 hari',{exact:true}).waitFor();
    await page.getByText('Target manajemen',{exact:false}).click();
    await page.getByText('Simpan target').click();
    await page.getByText(/Tersimpan/).first().waitFor();
    await page.getByLabel('Metode estimasi').selectOption('custom');
    assert.equal(await page.locator('input[type=date]').count(),2);
    await tab('Per kanal');
    await page.getByText('Pencapaian per kanal').waitFor();
    await tab('Simulasi');
    await page.getByLabel('Pengunjung per hari').fill('1000');
    await page.getByLabel('Konversi').fill('5');
    await tab('Detail Marketplace');
    await tab('Akurasi');
    await page.getByLabel('Bulan',{exact:true}).selectOption('2026-11');
    await page.getByText('Perbandingan metode',{exact:true}).waitFor();
    await tab('Ringkasan');
    await p.setViewportSize({width:390,height:844});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByText('Analisis di AI Center ↗').click();
    await p.getByText('Siapkan pertanyaan',{exact:true}).click();
    const prompt=await p.getByLabel('Pratinjau pertanyaan').inputValue();
    assert.match(prompt,/proyeksiSebulan/);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
