const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
function fixture(){
  const window={ZymunoHybrid:{getTinjauanLocal:()=>[]}};
  for(const f of ['app-core','pages/ai-funnel'])vm.runInNewContext(fs.readFileSync('frontend/'+f+'.js','utf8'),{window});
  const Z=window.ZymunoApp;
  const days=Array.from({length:31},(_,i)=>i+1);
  const date=d=>'2026-12-'+String(d).padStart(2,'0');
  const month={key:'2026-12',lastDay:30};
  Z.DATA={
    akuisisi:{fields:['iklan','biaya','gOmzet','nOmzet','closing','lead'],months:[{...month,variants:{
      essential:days.map(d=>[d,d*d,d*d+1,500,400,1,4]),men:[[1,5,6,30,20,1,2]]}}]},
    marketplace:{channels:['total'],fields:['gOmzet','nOmzet','biaya','rValue'],months:[{...month,days:[[1,[1000,800,80,300]]]}]},
    crm:{fields:['omzet','biaya','closing'],months:[{...month,variants:{essential:[[1,500,50,1]]}}]},
    tinjauanProduk:days.filter(d=>d!==5).map(d=>({date:date(d),storeName:'Z',kanal:'shopee',pengunjungProduk:d*d,
      halamanDilihat:d*d*2,pengunjungKeranjang:1,order_sn:'PRIVATE'}))
  };
  return {Z,brief:opts=>Z.funnelBrief({start:date(1),end:date(31),today:date(31),mode:'full',...opts}).report};
}
test('management basis, variant scope, missing sales, no traffic or API in entry mode',()=>{
  const {Z,brief}=fixture();
  const x=brief({mode:'entry',variant:'essential'});
  assert.equal(x.dataEntry.Akuisisi.omzet,30*400);
  assert.equal(x.dataEntry.Akuisisi.baris.at(-1)[3],4);
  assert.equal(x.dataEntry.Akuisisi.baris.at(-1)[4],null);
  assert.equal(x.dataEntry.Marketplace.omzetDibayar,1000);
  assert.equal(x.dataEntry.Marketplace.returRefund,300);
  assert.equal(x.dataEntry.Marketplace.omzetBersih,700);
  assert.equal(x.dataEntry.Marketplace.cacInternalPersen,+(80/700*100).toFixed(2));
  assert.equal(x.dataEntry.Marketplace.baris[0].at(-1),700);
  assert.equal(x.dataEntry.CRM.omzet,500);
  assert(!x.trafik);
  Z.state.basis='kotor';
  assert.equal(brief({mode:'entry'}).dataEntry.Akuisisi.omzet,30*500+30);
});
test('duplicate traffic keys, missing uploads and today do not inflate sample size',()=>{
  const {Z,brief}=fixture();
  Z.DATA.tinjauanProduk.push(Z.DATA.tinjauanProduk[0]);
  const x=brief();
  assert.equal(x.trafik.baris.length,30);
  assert.equal(x.trafik.halamanPerPengunjung,2);
  assert.equal(x.trafik.produkMasukKeranjang,null);
  assert(!JSON.stringify(x).includes('PRIVATE'));
  const stats=x.korelasiBiayaIklanAkuisisiDanPengunjung;
  assert.equal(stats[0].pasangan,29);
  assert.equal(stats[1].pasangan,28);
  assert.equal(stats[2].r,null);
  assert.ok(stats[0].r>0.99);
  Z.DATA.tinjauanProduk.push({date:'2026-12-01',storeName:'Y',kanal:'lazada',pengunjungProduk:1});
  assert.equal(brief().korelasiBiayaIklanAkuisisiDanPengunjung[0].pasangan,1);
  assert.equal(brief({mode:'traffic',shop:'lazada/Y'}).trafik.pengunjung,1);
  assert.throws(()=>brief({mode:'traffic',shop:'unknown'}));
});
test('constant visitors and short ranges do not report a correlation',()=>{
  const {Z,brief}=fixture();
  for(const row of Z.DATA.tinjauanProduk)row.pengunjungProduk=0;
  assert.equal(brief().korelasiBiayaIklanAkuisisiDanPengunjung[0].r,null);
  assert.equal(brief().trafik.rasioKeranjang,null);
  assert.throws(()=>brief({start:'2026-01-01'}));
});
test('marketing activities overlapping window [start-7d, end] are included in brief',()=>{
  const {Z}=fixture();
  Z.DATA.aktivitas=[
    {id:'ACT-1',startDate:'2026-12-10',endDate:'2026-12-12',division:'Marketplace',marketplace:'Shopee',store:'Zymuno.id',variant:'Semua Varian',activityType:'Nonaktifkan Promo XTRA',beforeState:'Aktif',afterState:'Nonaktif',goal:'Margin',notes:'Catatan'},
    {id:'ACT-2',startDate:'2026-11-01',endDate:'2026-11-02',division:'Akuisisi',marketplace:'Meta Ads',store:'Semua Toko',variant:'Semua Varian',activityType:'Scale down budget Meta',beforeState:'80jt',afterState:'60jt',goal:'Efisiensi',notes:''}
  ];
  const r=Z.funnelBrief({mode:'entry',start:'2026-12-14',end:'2026-12-20',today:'2026-12-21'}).report;
  assert.equal(r.aktivitasMarketing.jumlah,1);
  assert.equal(r.aktivitasMarketing.baris[0][0],'ACT-1');
});
