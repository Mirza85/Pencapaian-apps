/* node --test tests/analyst.cjs (requires jsdom) */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {JSDOM} = require('jsdom');
const {window:w} = new JSDOM('<main></main>',{runScripts:'outside-only',url:'https://example.test/'});
w.matchMedia = () => ({matches:false});
for (const file of ['app-core','app-charts','app-page-helpers','pages/analyst','pages/overview']) {
  w.eval(readFileSync('frontend/'+file+'.js','utf8'));
}
const Z=w.ZymunoApp, {forecast,series,factors}=Z.analyst;
test('regresi, fallback dan histori pendek',()=>{
  const week = [1,2,3,4,5,6,7];
  const xs = Array(4).fill(week).flat();
  assert.equal(forecast(xs,8).extra,29);
  assert.equal(forecast(xs,8).useModel,true);
  assert.equal(forecast(Array(30).fill(5),3).useModel,false);
  assert.equal(forecast(week.slice(1),3),null);
  assert.equal(forecast(week,0),null);
  assert.equal(series(['mp'],{mp:[{d:1,omz:1},{d:3,omz:3}]},3).length,1);
});
test('efek closing dan nilai transaksi menjumlah ke selisih omzet',()=>{
  const {volume,value}=factors({clo:8,omz:120},{clo:10,omz:100});
  assert.equal(volume,-25);
  assert.equal(value,45);
  assert.equal(factors({clo:0},{clo:3}),null);
});
function month(month,n,net,gross) {
  return {year:2026,month,key:'2026-'+month,label:(month===12?'Desember':'November')+' 2026',
    lastDay:n,daysInMonth:month===12?31:30,days:Array.from({length:n},(_,i)=>[i+1,[net,gross,10,12,500000]])};
}
test('Overview membatasi tanggal, mengikuti basis, dan mereset hasil lama',()=>{
  const months=[month(12,16,3000000,3200000),month(11,10,2500000,4000000)];
  Z.DATA={errors:{},marketplace:{fields:['nOmzet','gOmzet','nClosing','gClosing','biaya'],channels:['total'],months}};
  const pg=Z.pages.overview;
  pg.render();
  const panel=pg.r.analyst;
  assert.match(panel.textContent,/bersih naik 20,0%/);
  assert.match(panel.textContent,/1–10/);
  Z.state.basis='kotor';
  pg.render();
  assert.match(panel.textContent,/kotor turun 20,0%/);
  months.pop();
  pg.render();
  assert.equal(panel.querySelector('details'),null);
  assert.match(panel.textContent,/Lengkapi data/);
});
