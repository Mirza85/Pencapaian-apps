const {test} = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('../frontend/vendor/xlsx.full.min.js');
global.window = { XLSX };
require('../frontend/xlsx-parsers.js');
const {parseTinjauanProdukUploadFile: parse, mergeTinjauanRecords: merge} = window.ZymunoParsers;
const shop = {id:'a', name:'A', kanal:'shopee'};
const columns = ['Pengunjung Produk (Kunjungan)', 'Halaman Produk Dilihat', 'Klik Pencarian', 'Pengunjung Produk (Menambahkan Produk ke Keranjang)', 'Tingkat Konversi Produk Dimasukkan ke Keranjang'];
function file(rows, name='productoverview20261222-20261222.xlsx') {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'overview');
  const buffer = XLSX.write(wb, {type:'buffer', bookType:'xlsx'});
  return {name, buffer, arrayBuffer:async()=>buffer};
}
const hours = [['Jam', ...columns], ['00:00 - 01:00', 10, 30, 5, 4], ['01:00 - 02:00', 20, 40, 6, 2]];
test('daily total wins over hourly details', async()=>{
  const r = await parse(file([...hours,['Total',25,70,11,6,'24%']]),shop);
  assert.equal(r.records.length,1);
  assert.equal(r.records[0].pengunjungProduk,25);
  assert.equal(r.records[0].tingkatKeranjang,0.24);
  assert.equal(r.records[0].id,'a|2026-12-22');
});
test('hourly export rolls up once and recalculates ratios', async()=>{
  const {records:[r],hourly} = await parse(file(hours),shop);
  assert.ok(hourly);
  assert.deepEqual([r.pengunjungProduk,r.halamanDilihat,r.klikPencarian,r.tingkatKeranjang],[30,70,11,0.2]);
});
test('custom upload plus daily correction preserves other dates and stores', async()=>{
  const old = await parse(file([['Tanggal',...columns],['21-12-2026',3,5],['22-12-2026',4,6],['Total',7,11]], 'productoverview20261221-20261222.xlsx'),shop);
  const daily = file([columns,[20,32]],'tinjauan.xlsx');
  await assert.rejects(parse(daily,shop),/Pilih tanggal/);
  const update = await parse(daily,shop,'2026-12-22');
  const other = await parse(daily,{...shop,id:'b',name:'B'},'2026-12-22');
  const all = merge([...old.records,...other.records],update.records);
  assert.deepEqual(all.map(x=>[x.id,x.pengunjungProduk]),[['a|2026-12-21',3],['a|2026-12-22',20],['b|2026-12-22',20]]);
});
test('reject conflicting dates and ambiguous hours', async()=>{
  await assert.rejects(parse(file(hours),shop,'2026-12-21'));
  await assert.rejects(parse(file(hours,'productoverview20261201-20261222.xlsx'),shop));
  await assert.rejects(parse(file([...hours,hours[1]]),shop));
});

test('CSV preserves Indonesian dates, including ambiguous day and month',async()=>{
  const buffer = Buffer.from('Tanggal,Pengunjung Produk,Halaman Dilihat\n02/03/2026,15,46');
  const {records} = await parse({name:'export.csv',arrayBuffer:async()=>buffer},shop);
  assert.equal(records[0].date,'2026-03-02');
});
test('ADV uploads from Kontribusi into the shared Tinjauan data', async()=>{
  const fs = require('node:fs');
  const browser = await require('playwright-core').chromium.launch({channel:'chrome',headless:true});
  try {
    const p = await browser.newPage({serviceWorkers:'block'});
    p.setDefaultTimeout(4000);
    const user = {role:'member',username:'adv',displayName:'ADV'};
    const saves = [];
    p.on('pageerror',e=>console.error(e.message));
    await p.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.host!=='test.local'){
        if(route.request().method()!=='POST') return route.abort();
        const body=route.request().postDataJSON();
        if(body.action==='saveTinjauanProduk') saves.push(body.payload.records);
        return route.fulfill({json:{ok:true,errors:{}}});
      }
      if(url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,user,onlineCount:1}});
      const path='frontend'+(url.pathname==='/'?'/index.html':url.pathname);
      if(path==='frontend/app-hybrid.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path,'utf8').replace('getAllData: safeGetAllData','getAllData: async () => buildReviewerDemoData()')});
      return fs.existsSync(path)?route.fulfill({path}):route.abort();
    });
    await p.addInitScript(u=>localStorage.setItem('zymuno_auth_session_v1',JSON.stringify({token:'demo',user:u})),user);
    await p.goto('https://test.local/#kontribusi');
    const page=p.locator('[data-page="kontribusi"]');
    await page.getByText('Upload tinjauan',{exact:true}).click();
    await page.locator('select[aria-label="Toko data tinjauan produk"]').selectOption({index:1});
    const {name,buffer}=file(hours);
    await page.locator('input[type=file]').setInputFiles({name,buffer:Buffer.from(buffer),mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    await page.locator('.tp-status').filter({hasText:'Tanggal data 2026-12-22'}).waitFor();
    assert.equal(saves.length,1);
    assert.equal(saves[0].length,1);
    assert.equal(saves[0][0].pengunjungProduk,30);
    assert.ok(await p.evaluate(()=>window.ZymunoApp.DATA.tinjauanProduk.length > 1));
  } finally { await browser.close(); }
});
