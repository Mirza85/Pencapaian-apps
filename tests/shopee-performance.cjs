// Run with node --test tests/shopee-performance.cjs (playwright-core + Chrome).
const {test} = require('node:test');
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');

function worker(role,store) {
  const ctx={URL,Response,Request,console,session:{role},fetch(){throw Error('Unexpected outbound request');}};
  const code=fs.readFileSync('backend/worker.js','utf8').replace(/^export \{ (?:GeminiDesk|ShopeeClock) .*$/gm,'').replace('export default {','const worker = {');
  vm.runInNewContext(code+'\nrequireSession = async () => session;',ctx);
  return async url => {
    const env={ZYMUNO_KV:{async get(k){return store[k] == null ? null : JSON.stringify(store[k]);}}};
    const res=await ctx.handleApi(new Request(url),new URL(url),env);
    assert.equal(res.status,200);
    return res.json();
  };
}

test('reading empty KV never calls Shopee, monthly campaigns remain separate', async()=>{
  const kv={'shopee:shops':[{shop_id:'1'}]};
  const read=worker('admin',kv);
  for (const fn of ['ads','orders','returns','video','livestream']) {
    for(const route of ['data','archive']) {
      const res=await read('https://test.local/api/shopee/'+route+'?fn='+fn+'&month=all');
      assert.equal(res.items.length,0);
      assert.equal(res.syncedNow,false);
    }
  }
  kv['shopee:archive:index']={monthsByFn:{ads:['2026-12','2026-11']}};
  for(const m of ['2026-12','2026-11']) kv['shopee:archive:campaigns:1:'+m]=[{campaign_id:'2',shop_id:'1',expense:100}];
  const res=await read('https://test.local/api/shopee/archive?fn=ads&month=all');
  assert.equal(res.campaigns.length,2);
});

for (const role of ['reviewer','admin','member']) test('local Shopee dashboard · '+role,async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const p=await browser.newPage({viewport:{width:1366,height:880},serviceWorkers:'block'});
    p.setDefaultTimeout(4000);
    const errors=[],requests=[],sheets=[];
    p.on('pageerror',e=>errors.push(e.message));
    const user={role,username:'demo',displayName:'Tim Zymuno'};
    const kv={'shopee:shops':[{shop_id:'1'}],'shopee:archive:index':{monthsByFn:{orders:['2026-12']}},
      'shopee:archive:orders:1:2026-12':[1,2].map(i=>({date:'2026-12-0'+i,shop_id:'1',shop_name:'Contoh',seller_orders:1,seller_omzet:100000*i}))};
    const read=worker(role,kv);
    await p.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if(url.host!=='test.local'){
        if (r.request().method()!=='POST') return r.abort();
        const body=r.request().postDataJSON();
        if(body.action==='getShopeeArchive'){
          sheets.push(body.payload.fn);
          return r.fulfill({json:{ok:true,items:body.payload.fn==='ads'?[1,2].map(i=>({shop_id:'1',date:'2026-12-0'+i,expense:10000,broad_gmv:50000,orders:1})):[]}});
        }
        return r.fulfill({json:{ok:true,errors:{}}});
      }
      if(url.pathname==='/api/shopee/gemini'){
        const b=r.request().postDataJSON();
        assert(['brief','center'].includes(b.action));
        return r.fulfill({json:{ok:true,knowledge:'https://docs.google.com/spreadsheets/d/test',shops:[{id:'1',name:'Contoh'}],updated:{},report:{omzet:12345}}});
      }
      if(url.pathname==='/api/shopee/coverage'){
        return r.fulfill({json:{ok:true,start:'2026-01-01',end:'2026-12-31',items:[{id:'1',name:'Toko A',count:17,first:'2026-01-01',last:'2026-12-15'}]}});
      }
      if(url.pathname==='/api/shopee/reviews'&&url.searchParams.has('alerts'))return r.fulfill({json:{ok:true,count:2}});
      if(url.pathname==='/api/shopee/reviews'&&role==='admin'){
        const date=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
        return r.fulfill({json:{ok:true,shops:[{shop_id:'1',shop_name:'Contoh',alerts:2,progress:{days:90,total:3,done:2,remaining:1,blocked:0},sheet:false,at:Date.now()/1000,rows:[
          {date,stars:[2,1,0,1,6],issues:{Kemasan:1},unanswered:2,alerts:2,open:2,apiClosing:40,closing:20,rated:8,completed:16,ratedDone:8,bands:[2,1,0,1,4]}
        ]}]}});
      }
      if(url.pathname==='/api/shopee/auto-sync')return r.fulfill({json:{ok:true,enabled:true,live:true,shops:3,sheets:true,heartbeat:Date.now(),intervals:{orders:1,ads:1,returns:3},jobs:[],history:[]}});
      if(url.pathname.startsWith('/api/shopee/')){
        requests.push(url.pathname);
        return r.fulfill({json:await read(url.href)});
      }
      if(url.pathname.startsWith('/api/'))return r.fulfill({json:{ok:true,user,onlineCount:1}});
      const path='frontend'+(url.pathname==='/'?'/index.html':url.pathname);
      return fs.existsSync(path)?r.fulfill({path}):r.abort();
    });
    await p.addInitScript(u=>localStorage.setItem('zymuno_auth_session_v1',JSON.stringify({token:'demo',user:u})),user);
    await p.goto('https://test.local/#shopee-api');
    await p.waitForSelector('.spm-kpi');
    const shot=async name=>{if(process.env.SP_PREVIEW)await p.screenshot({path:process.env.SP_PREVIEW+'/'+name+'.png'});};
    if(role==='reviewer')await shot('shopee');
    assert.equal(requests.length,5);
    assert(requests.every(x=>x==='/api/shopee/archive'));
    assert.equal(sheets.length,role==='admin'?4:0);
    assert(!sheets.includes('orders'));
    if(role==='admin'){
      assert.match(await p.locator('.spm-kpi').nth(5).innerText(),/5,00×/);
      assert.match(await p.locator('.spm-kpi').nth(7).innerText(),/6,7%/);
    }
    await p.selectOption('.spm-controls select:first-of-type >> nth=0','1');
    if(role==='admin')assert.match(await p.locator('.spm-kpi').first().innerText(),/100,0%/);
    await p.selectOption('[aria-label="Toko Shopee"]',{index:1});
    await p.fill('.spm-goal','4');
    for(const name of ['Iklan','Produk','Insight','Ringkasan']){
      await p.locator('.spm-tabs button',{hasText:name}).click();
      if(role==='reviewer')await shot('sp-'+name);
    }
    await p.setViewportSize({width:375,height:812});
    if(role==='reviewer')await shot('sp-mobile');
    assert.equal(await p.evaluate(()=>document.body.scrollWidth),375);
    assert.equal(requests.length,5);
    assert.equal(sheets.length,role==='admin'?4:0);
    if(role==='admin') {
      await p.selectOption('[aria-label="Fungsi API Shopee"]','auto');
      await p.getByText('Sinkronisasi otomatis',{exact:true}).waitFor();
      await p.locator('.sp-coverage progress').nth(5).waitFor();
      assert.equal(await p.locator('.sp-coverage progress').count(),6);
      assert.equal(await p.locator('.sp-coverage').getByText('17/365 hari').count(),6);
      assert.deepEqual(await p.locator('.spm-controls select:visible').evaluateAll(xs=>xs.map(x=>x.value)),['1','1','3','3']);
      await p.selectOption('[aria-label="Fungsi API Shopee"]','performance');
      await p.waitForSelector('.spm-kpi');
    }
    if(role==='reviewer') {
      await p.setViewportSize({width:1280,height:800});
      const fn='[aria-label="Fungsi API Shopee"]';
      await p.selectOption(fn,'ads');
      await p.getByText('Omzet Iklan (Broad GMV)',{exact:true}).waitFor();
      await p.selectOption(fn,'performance');
      await p.waitForSelector('.spm-kpi');
      assert(!requests.includes('/api/shopee/sync'));
    }
    if(role==='reviewer') assert(!(await p.locator('.ai-launch').isVisible()));
    else{
      await p.locator('.ai-launch').click();
      const dialog=p.locator('#ai-desk');
      await dialog.locator('textarea').waitFor();
      await dialog.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      await shot('gemini-'+role);
      assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
      assert.equal(await dialog.locator('[aria-label="Sumber analisis"]').inputValue(),'full');
      await dialog.getByText('60 hari',{exact:true}).click();
      await dialog.getByRole('button',{name:'Gunakan contoh pertanyaan',exact:true}).click();
      assert.match(await dialog.locator('textarea').inputValue(),/H\+14/);
      await dialog.locator('textarea').fill('Evaluasi omzet');
      await dialog.locator('[aria-label="Sumber analisis"]').selectOption('api');
      await dialog.getByText('30 hari',{exact:true}).click();
      await dialog.getByRole('button',{name:'Siapkan pertanyaan',exact:true}).click();
      await dialog.locator('textarea[readonly]').waitFor();
      assert.match(await dialog.locator('textarea[readonly]').inputValue(),/12345/);
      await dialog.getByText('Panduan AI Center').click();
      assert(await dialog.getByText('3. Panggil skill dan kirim pertanyaan').isVisible());
      await dialog.getByText('Bagaimana mencatat dan mengevaluasi promo?').click();
      assert(await dialog.getByText(/Tutup AI Center dan buka Aktivitas/).isVisible());
      assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
      await dialog.getByText('Tutup panduan').click();
      assert.match(await dialog.locator('textarea[readonly]').inputValue(),/12345/);
      await dialog.getByRole('button',{name:'Siapkan Skill',exact:true}).click();
      const [download]=await Promise.all([p.waitForEvent('download'),dialog.getByText('Unduh skill (.zip)',{exact:true}).click()]);
      assert.equal(download.suggestedFilename(),'zymuno-marketing-intelligence.zip');
      const cfb=require('../frontend/vendor/xlsx.full.min.js').CFB;
      const zip=cfb.read(fs.readFileSync(await download.path()),{type:'buffer'});
      const md=Buffer.from(cfb.find(zip,'SKILL.md').content).toString('utf8');
      assert.match(md,/^---\nname: zymuno-marketing-intelligence\ndescription: .+\n---\n/);
      assert(md.includes('https://docs.google.com/spreadsheets/d/test/edit'));
      assert(!md.includes('12345'));
      await dialog.getByText('Pengaturan manual jika impor gagal').click();
      await dialog.getByRole('button',{name:'Salin petunjuk'}).waitFor();
      assert.equal(await dialog.locator('input[type=password]').count(),0);
      await dialog.getByRole('button',{name:'Analisis',exact:true}).click();
      assert.match(await dialog.locator('textarea[readonly]').inputValue(),/Evaluasi omzet[\s\S]*12345/);
      await dialog.getByRole('button',{name:'Tutup',exact:true}).click();
    }
    if(role==='admin'){
      await p.locator('#nav .review-badge').waitFor({state:'attached'});
      await p.locator('#nav .review-badge').evaluate(el=>el.click());
      await p.getByText('Perlu perhatian · 2 ulasan').waitFor();
      await p.getByText('1/90 hari dengan ulasan').waitFor();
    }else await p.selectOption('[aria-label="Fungsi API Shopee"]','reviews');
    if(role==='reviewer'){
      await p.getByText('Distribusi bintang').waitFor();
      await p.selectOption('[aria-label="Dasar tanggal"]','review');
      assert(await p.getByText('Perbandingan toko').isVisible());
    }else if(role==='admin'){
      await p.getByText('Distribusi bintang').waitFor();
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),375);
      assert.equal(await p.locator('.spm-kpi strong').nth(2).innerText(),'40%');
      assert.equal(await p.locator('.spm-kpi strong').nth(3).innerText(),'50%');
      const period=p.getByRole('group',{name:'Periode penilaian'});
      const wib=n=>new Date(Date.now()+25200000-n*86400000).toISOString().slice(0,10);
      for(const [label,start,end] of [['Kemarin',1,1],['7 hari terakhir',6,0],['1 bulan terakhir',29,0],['Real time',0,0]]){
        const button=period.getByRole('button',{name:label,exact:true});
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'),'true');
        assert.equal(await p.getByLabel('Awal penilaian').inputValue(),wib(start));
        assert.equal(await p.getByLabel('Akhir penilaian').inputValue(),wib(end));
      }
      const daily=p.locator('.spm-card').filter({hasText:'Tren harian'});
      assert.deepEqual(await daily.locator('tbody td').allTextContents().then(a=>a.slice(1)),['10','40','25%','1 / 1']);
      await p.getByText('✦ Analisis penilaian',{exact:true}).click();
      assert.equal(await p.locator('[aria-label="Sumber analisis"]').inputValue(),'reviews');
      await p.getByRole('button',{name:'Siapkan pertanyaan',exact:true}).click();
      assert.match(await p.locator('#ai-desk textarea[readonly]').inputValue(),/apiClosing":40/);
    }else{
      await p.getByText(/Belum ada toko live/).waitFor();
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
