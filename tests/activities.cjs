const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const member={uid:'A',role:'member',displayName:'ADV'},peer={...member,uid:'B'},admin={uid:'C',role:'admin'};
const sample={activityType:'Promo',startDate:'2026-12-21',ownerUid:'B',createdBy:'Fake'};
function fixture(){
  const kv=new Map(),db=new Map(),storage={async get(k){return db.get(k)},async put(k,v){db.set(k,v)},async delete(k){db.delete(k)},transaction:fn=>fn(storage)};
  const env={ZYMUNO_KV:storageFor(kv),SHOPEE_SHEET_URL:'https://script.google.com/macros/s/test/exec'};
  function storageFor(m){return {async get(k){return m.get(k)},async put(k,v){m.set(k,v)}}}
  const rows=[["ID aktivitas","Tanggal mulai","Tanggal selesai","Divisi","Marketplace","Toko","Varian","Jenis aktivitas","Kondisi sebelum","Kondisi sesudah","Tujuan","Catatan","Dibuat oleh","Timestamp"]];
  const sheet={getLastRow:()=>rows.length,getRange(r,c,n=1,w=1){
    const read=()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>rows[r-1+i]?.[c-1+j]||''));
    return {getDisplayValues:read,getValues:read,isBlank:()=>read().flat().every(x=>!x),
      getFormulas:()=>[[]],setValue(v){this.setValues([[v]])},setValues(vs){vs.forEach((row,i)=>{rows[r-1+i]??=[];row.forEach((v,j)=>rows[r-1+i][c-1+j]=v)})}};
  }};
  const gas={PropertiesService:{getScriptProperties:()=>({getProperty:()=>db.get('bridge')})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},writeMarketingActivityLogsSheet_:a=>({synced:a.length}),safeArchiveCell_:v=>v};
  const source=fs.readFileSync('backend/Code.gs','utf8');
  vm.runInNewContext(source.slice(source.indexOf('function reconcileActivitiesV2_')),gas);
  const context={crypto,URL,AbortSignal,fetch:async(url,opt)=>Response.json(gas.reconcileActivitiesV2_(JSON.parse(opt.body).payload))};
  vm.runInNewContext(fs.readFileSync('backend/activities.js','utf8').replace('export async','async'),context);
  return {call:(user,body={},method='POST')=>context.handleActivity(storage,env,method,user,body),rows,kv,gas};
}
test('members edit and archive only their own activities, admin can restore, no spoofing',async()=>{
  const {call}=fixture();
  const first=await call(member,sample), {id}=first.items[0];
  assert.ok(first.items[0].editable);
  assert.equal(first.items[0].createdBy,'ADV');
  assert.equal(first.sheetSync.ok,false);
  assert.equal((await call(peer,{...sample,id})).status,403);
  assert.equal((await call(peer,{id},'DELETE')).status,403);
  assert.equal((await call(member,{action:'bridge'})).status,403);
  assert.equal((await call({role:'reviewer'},sample)).status,403);
  assert.equal((await call(member,{...sample,id,revision:'old'})).status,409);
  assert.equal((await call(admin,{...sample,id,notes:'abc'})).items[0].notes,'abc');
  assert.equal((await call(member,{id},'DELETE')).items.length,0);
  assert.equal((await call(member,{id,action:'restore'})).status,403);
  assert.equal((await call(admin,{id,action:'restore'})).items.length,1);
});
test('two-way reconciliation with Apps Script preserves other rows, owner and archives',async()=>{
  const {call,rows,gas}=fixture();
  await call(admin,{action:'bridge'});
  assert.equal(gas.reconcileActivitiesV2_({secret:'wrong'}).ok,false);
  rows.push(['ACT-1','2026-12-20','2026-12-20','Marketplace','','','','From Sheet','','','','','ADV','']);
  const response=await call(member,sample);
  assert.ok(response.sheetSync.ok,response.sheetSync.error);
  assert.equal(response.items.length,2);
  assert.equal(response.items.find(i=>i.id==='ACT-1').editable,false);
  const id=response.items.find(i=>i.id!=='ACT-1').id;
  rows[1][7]='Revised';
  await call({role:'system'},{action:'sync_sheet'});
  assert.ok((await call(member,{},'GET')).items.some(i=>i.activityType==='Revised'));
  assert.equal((await call(member,{...sample,id,notes:'web'})).sheetSync.ok,true);
  assert.equal(rows[2][11],'web');
  await call(member,{id},'DELETE');
  assert.equal(rows[2][14],'ARSIP');
  await call(admin,{action:'restore',id});
  assert.equal(rows[2][14],'');
  rows[2][7]='SPS changed';
  const conflict=await call(member,{...sample,id,notes:'latest'});
  assert.equal(conflict.sheetSync.ok,false);
  assert.equal(rows[2][7],'SPS changed');
  assert.ok(conflict.items.find(x=>x.id===id).conflict);
  assert.equal(rows.length,3);
});
test('member sees other activities, can edit and archive only personal entries',async()=>{
  const browser=await require('playwright-core').chromium.launch({channel:'chrome',headless:true});
  try {
    const p = await browser.newPage({serviceWorkers:'block'});
    p.setDefaultTimeout(4000);
    const user = {role:'member',uid:'A',username:'adv',displayName:'ADV'};
    const errors=[]; const {call}=fixture(); await call(peer,sample);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.host!=='test.local'){
        if(route.request().method()!=='POST') return route.abort();
        const body=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,errors:{}}});
      }
      if(url.pathname==='/api/shopee/gemini')return route.fulfill({json:{ok:true,shops:[],updated:{},knowledge:'https://docs.google.com/spreadsheets/d/test'}});
      if(url.pathname==='/api/marketing/activities'){
        const method=route.request().method();
        return route.fulfill({json:await call(member,method==='POST'?route.request().postDataJSON():Object.fromEntries(url.searchParams),method)});
      }
      if(url.pathname==='/api/forecast')return route.fulfill({json:{ok:true,history:{},targets:route.request().method()==='POST'?route.request().postDataJSON():{mp:100000,ak:100000,crm:100000}}});
      if(url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,user,onlineCount:1}});
      const path='frontend'+(url.pathname==='/'?'/index.html':url.pathname);
      if(path==='frontend/app-hybrid.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path,'utf8').replace('getAllData: safeGetAllData','getAllData: async () => ({...buildReviewerDemoData(),sourceMode:"apps-script"})')});
      return fs.existsSync(path)?route.fulfill({path}):route.abort();
    });
    await p.addInitScript(u=>localStorage.setItem('zymuno_auth_session_v1',JSON.stringify({token:'demo',user:u})),user);
    await p.clock.setFixedTime(new Date('2026-12-23T03:00:00Z'));
    await p.goto('https://test.local/#aktivitas');
    const page=p.locator('[data-page="aktivitas"]');
    const edit=page.getByRole('button',{name:'Edit',exact:true});
    await page.getByText('Catat Aktivitas Marketing Baru').waitFor();
    assert.equal(await edit.count(),0);
    await page.getByText('Simpan Aktivitas',{exact:true}).click();
    await edit.click();
    await page.getByText('Simpan Perubahan',{exact:true}).click();
    await page.getByText('Simpan Aktivitas',{exact:true}).waitFor();
    assert.equal(await edit.count(),1);
    p.on('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Hapus',exact:true}).click();
    await edit.waitFor({state:'detached'});
    assert.equal(await page.getByText('Salin kunci sinkronisasi').count(),0);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
