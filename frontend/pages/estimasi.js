/* Pencapaian Zymuno — Halaman Estimasi */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, f0 = Z.f0, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, state = Z.state, ui = Z.ui, SRC_NAME = Z.SRC_NAME, SRC_COLOR = Z.SRC_COLOR, VAR_NAME = Z.VAR_NAME, VAR_COLOR = Z.VAR_COLOR, MP_CH = Z.MP_CH, srcData = Z.srcData, monthsOf = Z.monthsOf, monthByKey = Z.monthByKey, midx = Z.midx, prevOf = Z.prevOf, monthName = Z.monthName, varsIn = Z.varsIn, rowsOf = Z.rowsOf, sumRows = Z.sumRows, summary = Z.summary, growthOf = Z.growthOf, pageShell = Z.pageShell, setStatus = Z.setStatus, setNotices = Z.setNotices, guard = Z.guard, th = Z.th, money = Z.money, tileEl = Z.tileEl, setTile = Z.setTile, stackBlock = Z.stackBlock, growthLine = Z.growthLine, CH_IDS = Z.CH_IDS, chAvailable = Z.chAvailable, pages = Z.pages, pickStores = Z.pickStores, validStoreKey = Z.validStoreKey, fillStoreSelect = Z.fillStoreSelect, fillChip = Z.fillChip, storeSummary = Z.storeSummary, storeLabelTd = Z.storeLabelTd, adSum = Z.adSum, AD_HINT = Z.AD_HINT, adStyle = Z.adStyle, vrSum = Z.vrSum, swatch = Z.swatch;

  const F=window.Forecast, hy=window.ZymunoHybrid;
  const pg={id:'est',nav:'estimasi',r:{},redraws:[],draw(){}}, r=pg.r, u=ui('est');
  const tabs=['Ringkasan','Per kanal','Simulasi','Akurasi','Detail Marketplace'];
  const note=text=>h('p',{class:'p-sub',text});
  const button=(text,onclick)=>h('button',{type:'button',class:'btn',text,onclick});
  const panel=(title,...kids)=>h('section',{class:'panel fc-panel'},h('h2',{text:title}),...kids);
  const fold=(text,...kids)=>h('details',{class:'panel fc-panel'},h('summary',{text}),...kids);
  const grid=(...kids)=>h('div',{class:'fc-grid'},...kids);
  const card=(label,value,desc)=>h('div',{class:'fc-card'},h('span',{text:label}),h('strong',{text:value}),note(desc));
  const table=(labels,rows)=>h('div',{class:'tscroll'},h('table',{class:'fc-table'},
    h('thead',null,h('tr',null,labels.map(x=>th(x)))),
    h('tbody',null,rows.map(row=>h('tr',null,row.map(text=>h('td',{text})))))));
  const ratio=(a,b)=>b>0?pct(a/b):'—';
  const cash=n=>Number.isFinite(n)?rpShort(n):'—';
  const full=n=>Number.isFinite(n)?rpFull(n):'—';
  const dateKey=(m,d)=>m+'-'+String(d).padStart(2,'0');
  const num=(name,value,max=1e14,step=1)=>h('input',{type:'number',class:'sel',min:0,max,step,value,required:true,'aria-label':name});
  const field=(label,input)=>h('label',{class:'fc-field'},label,input);
  const opts=Object.entries(F.methods).map(([value,text])=>h('option',{value,text}));
  u.tab=0; u.method='weighted';
  pg.el=h('section',{class:'page','data-page':'estimasi',hidden:true});
  pageShell(pg,'Estimasi',{month:true,segLabel:'Kanal',
    segs:[{key:'total',label:'Semua'},...CH_IDS.map(key=>({key,label:SRC_NAME[key]}))],
    extra(bar){
      r.method=h('select',{class:'sel','aria-label':'Metode estimasi',onchange:e=>{u.method=e.target.value;pg.render();}},opts);
      bar.appendChild(r.method);
    }});
  r.nav=h('div',{class:'fc-nav'});
  r.dyn=h('div',{class:'stack fc-body'});
  r.content.append(r.nav,r.dyn);
    r.mpSel = h('select', { class: 'sel', 'aria-label': 'Toko untuk estimasi Marketplace' });
    r.mpSel.addEventListener('change', function (e) { ui('est').store = e.target.value; estMarketplace(pg); });
    r.mpChip = h('span', { class: 'chip' });
    r.mpBody = h('div', { class: 'stack' });
    r.mpx = h('section', { class: 'mpx', 'aria-label': 'Estimasi khusus Marketplace', hidden: true },
      h('div', { class: 'mpx-head' },
        h('div', null, h('h2', { text: 'Estimasi khusus Marketplace' }),
          h('p', { text: 'Iklan dan varian per toko. Bagian ini memakai filter toko sendiri dan rata-rata bulanan.' })),
        h('div', { class: 'mpx-ctl' }, r.mpSel, r.mpChip)),
      r.mpBody);
    pg.el.appendChild(r.mpx);


  const cache=new Map();
  let lastData;
  function shared(month,basis){
    const key=month+basis;
    if(hy.isReviewerRole()) return {targets:{},history:{},msg:'Demo · target bersama tidak tersedia.'};
    if(!cache.has(key)){
      const item={targets:{},history:{},msg:'Memuat target dan riwayat…'};
      cache.set(key,item);
      const events=Array.isArray(Z.DATA.aktivitas)?null:hy.getMarketingActivities().catch(()=>null);
      Promise.all([hy.forecast(month,basis),events]).then(([data])=>Object.assign(item,{targets:data.targets||{},history:data.history||{},ready:true,msg:''}))
        .catch(()=>{item.msg='Target dan riwayat gagal dimuat.';item.failed=true;})
        .finally(()=>{if(u.month===month&&state.basis===basis)pg.render();});
    }
    return cache.get(key);
  }

  function settings(c){
    const {shared:db,month,basis}=c;
    if(db.msg) return h('div',{class:'fc-controls'},note(db.msg),db.failed&&button('Coba lagi',()=>{cache.delete(month+basis);pg.render();}));
    const inputs=CH_IDS.map(id=>num(SRC_NAME[id],db.targets[id]??''));
    const admin=hy.isAdminRole();
    inputs.forEach(el=>el.disabled=!admin);
    const status=note('');
    const save=button('Simpan target',async()=>{
      if(!inputs.every(el=>el.reportValidity())) return;
      save.disabled=true;
      try{
        const targets=Object.fromEntries(CH_IDS.map((id,i)=>[id,+inputs[i].value]));
        const res=await hy.forecast(month,basis,targets);
        db.targets=res.targets;db.saved=true;pg.render();
      }catch(e){status.textContent=e.message;}finally{save.disabled=false;}
    });
    const el=fold('Target manajemen · '+month+' · '+basis+(db.saved?' · Tersimpan':''),
      note(admin?'Isi target omzet dalam rupiah per kanal. Total dihitung otomatis.':'Admin dapat mengatur target bersama per bulan dan basis omzet.'),
      h('div',{class:'fc-controls'},inputs.map((el,i)=>field(SRC_NAME[CH_IDS[i]],el)),admin&&save),status);
    if(admin&&!Object.keys(db.targets).length)el.open=true;
    return el;
  }

  function chart(c){
    const {rows,dim,goal,prev,est,month,L}=c;
    const cumulative=arr=>{let v=0;return [[0,0],...arr.map(x=>[x.d,v+=x.omz])];};
    const actual=cumulative(rows), old=cumulative(prev.filter(x=>x.d<=dim));
    const projected=[[L,est.actual.omz]];
    if(rows.length<L)projected.push([L,est.actual.omz+(L-rows.length)*est.pace.omz]);
    projected.push([dim,est.end.omz]);
    const lines=[['Bulan lalu',old,'var(--ink-3)','3 6'],['Target',[[0,0],[dim,goal]],'var(--good)','7 5'],
      ['Aktual',actual,'var(--z-highlight)',''],['Prediksi',projected,'var(--z-highlight)','7 5']]
      .filter((v,i)=>i===0?old.length>1:i===1?goal>0:i!==3||rows.length<dim);
    const values=lines.flatMap(a=>a[1].map(p=>p[1])), max=Math.max(1,...values), min=Math.min(0,...values);
    const x=d=>90+775*d/dim,y=v=>219-198*(v-min)/(max-min);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 900 258');svg.setAttribute('role','img');svg.setAttribute('aria-label','Omzet kumulatif '+month);
    function draw(tag,attrs,text){
      const el=document.createElementNS(svg.namespaceURI,tag);
      Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));
      if(text!=null) el.textContent=text;
      svg.appendChild(el);return el;
    }
    for(let i=0;i<=4;i++){
      const v=min+(max-min)*i/4;
      draw('line',{x1:90,x2:865,y1:y(v),y2:y(v),stroke:'var(--line)'});
      draw('text',{x:79,y:y(v)+4,'text-anchor':'end'},cash(v));
    }
    for(const d of [1,7,14,21,dim]) draw('text',{x:x(d),y:244,'text-anchor':'middle'},d);
    draw('line',{x1:x(L),x2:x(L),y1:16,y2:219,stroke:'var(--line-2)','stroke-dasharray':'4 4'});
    for(const [,points,color,dash] of lines)draw('polyline',{points:points.map(([d,v])=>x(d)+','+y(v)).join(' '),stroke:color,fill:'none','stroke-width':dash?2:3,'stroke-dasharray':dash});
    const acts=(Array.isArray(Z.DATA.aktivitas)?Z.DATA.aktivitas:[]).filter(a=>a.startDate?.slice(0,7)===month);
    for(const [d,v] of actual.slice(1)){
      const el=draw('circle',{cx:x(d),cy:y(v),r:d===L?5:3,fill:'var(--z-highlight)'});
      const tip=document.createElementNS(svg.namespaceURI,'title');tip.textContent='Tgl '+d+' · '+full(v);el.append(tip);
    }
    const events=acts.map(a=>{
      const d=+a.startDate.slice(-2);
      draw('circle',{cx:x(d),cy:10,r:4,fill:'var(--c-mp)'});
      return h('span',{class:'chip',text:d+' · '+a.activityType});
    });
    return panel('Omzet kumulatif',h('div',{class:'fc-controls'},lines.map(([name,,color,dash])=>
      h('span',{class:'fc-key'},h('i',{style:'border-color:'+color+';border-top-style:'+(dash?'dashed':'solid')}),name))),
      h('div',{class:'tscroll'},svg),events.length?h('div',{class:'fc-controls'},events):null);
  }

  function summaryView(c){
    const {est,dim,L,rows,goal,remaining,limit,month,prev,ids,method,basis}=c;
    const {actual:a,end:e,pace:p}=est;
    const gap=goal==null?null:goal-e.omz;
    const days=dim-rows.length, missing=limit-rows.length;
    const need=goal==null?null:Math.max(0,goal-a.omz-p.omz*missing);
    const daily=need==null||!remaining?null:need/remaining;
    const periods=[['Aktual · '+rows.length+' hari',a,rows.length]];
    if(missing) periods.push(['Belum lengkap · '+missing+' hari',F.scale(p,missing),missing]);
    if(remaining)periods.push(['Sisa '+(limit+1)+'–'+dim,F.scale(p,remaining),remaining]);
    periods.push(['Sebulan · '+dim+' hari',e,dim]);
    const metrics=[['Omzet',v=>full(v.omz)],['Biaya',v=>full(v.biaya)],['Rasio biaya',v=>ratio(v.biaya,v.omz)],
      ['Closing',v=>f0(Math.round(v.clo))],['Omzet per closing',v=>v.clo>0?full(v.omz/v.clo):'—'],['Omzet per hari',(v,n)=>full(v.omz/n)]];
    const progress=(label,v,color)=>h('div',{class:'fc-progress'},h('div',null,label,h('b',{text:pct(v)})),
      h('div',null,h('i',{style:'background:'+color+';width:'+Math.min(100,Math.max(0,v*100))+'%'})));
    const comparable=prev.filter(t=>rows.some(r=>r.d===t.d));
    const prevTotal=F.sum(comparable).omz;
    const current=F.sum(rows.filter(t=>comparable.some(r=>r.d===t.d))).omz;
    const perKanal=Object.fromEntries(ids.map(id=>{
      const v=perChannel(c,id);
      return [id,{target:c.shared.targets[id]??null,aktual:v.actual.omz,proyeksi:v.end.omz,perHari:v.pace.omz}];
    }));
    const ai=button('Analisis di AI Center ↗',()=>Z.openAI('chat','all',month,[month+'-01',dateKey(month,L)],'entry',30,
      {month,basis,kanal:ids,perKanal,metode:F.methods[method],rentang:c.range,hariAktual:rows.map(r=>r.d),target:goal,aktual:a,
        proyeksiSebulan:e,sisaHari:remaining,estimasiSisa:F.scale(p,remaining),kebutuhanHarian:daily,selisihTarget:gap}));
    r.dyn.append(grid(card('Omzet aktual',cash(a.omz),rows.length+' hari · '+ratio(a.omz,goal)+' target'),
      card('Sisa '+remaining+' hari',cash(p.omz*remaining),remaining?'Tanggal '+(limit+1)+'–'+dim:'Periode selesai'),
      card(days?'Prediksi akhir bulan':'Realisasi akhir bulan',cash(e.omz),ratio(e.omz,goal)+' target'),
      card(gap==null?'Target bulan ini':gap>0?'Kurang dari target':gap===0?'Target tercapai':'Di atas target',gap==null?'Belum diatur':cash(Math.abs(gap)),goal==null?'Atur per kanal':'Target '+cash(goal))),
      settings(c));
    if(missing)r.dyn.append(note('Proyeksi sebulan sudah mencakup '+full(missing*p.omz)+' untuk '+missing+' hari yang belum lengkap.'));
    if(goal>0)r.dyn.append(panel('Pencapaian target',progress('Aktual',a.omz/goal,'var(--c-mp)'),progress('Waktu berlalu',limit/dim,'var(--ink-3)'),progress('Akhir bulan',e.omz/goal,'var(--z-highlight)')));
    r.dyn.append(chart(c),panel('Aktual dan proyeksi',
      table(['Indikator',...periods.map(a=>a[0])],metrics.map(([name,fn])=>[name,...periods.map(([,v,n])=>fn(v,n))])),
      note(comparable.length?'Bulan lalu pada '+comparable.length+' tanggal yang sama · '+full(prevTotal)+' · perubahan '+ratio(current-prevTotal,prevTotal):'Belum ada periode pembanding yang setara.')));
    if(remaining)r.dyn.append(panel('Kebutuhan untuk mencapai target',grid(
      card('Sisa target',cash(need),missing?'Sesudah estimasi hari yang belum lengkap':'Setelah omzet aktual'),
      card('Dibutuhkan per hari',cash(daily),remaining+' hari tersisa'),
      card('Prediksi per hari',cash(p.omz),F.methods[method]),
      card('Tambahan per hari',daily==null?'—':cash(Math.max(0,daily-p.omz)),daily==null?'Target belum tersedia':ratio(Math.max(0,daily-p.omz),p.omz)+' dari prediksi')),
      channelTable(c)));
    r.dyn.append(h('div',{class:'fc-controls'},!hy.isReviewerRole()&&ai,h('a',{class:'btn',href:'#intelligence',text:'Marketing Intelligence ↗'})));
  }
  function perChannel(c,id,part='total'){
    const a=F.series(Z.DATA,id,c.month,c.basis==='bersih',part);
    const rows=a.filter(x=>c.rows.some(t=>t.d===x.d));
    if(rows.length!==c.rows.length) return null;
    return F.predict(rows,c.dim,c.method,c.range);
  }
  function channelTable(c){
    return table(['Kanal','Target','Aktual','Proyeksi','Prediksi/hari','Perlu/hari','Tambahan/hari'],
      c.ids.map(id=>{
        const v=perChannel(c,id),target=c.shared.targets[id];
        const need=c.remaining&&target!=null?Math.max(0,(target-v.actual.omz-v.pace.omz*(c.limit-c.rows.length))/c.remaining):null;
        return [SRC_NAME[id],cash(target),cash(v.actual.omz),cash(v.end.omz),cash(v.pace.omz),cash(need),need==null?'—':cash(Math.max(0,need-v.pace.omz))];
      }));
  }
  function channelView(c){
    r.dyn.append(panel('Pencapaian per kanal',channelTable(c)),settings(c));
    const costs=[];
    for(const id of c.ids){
      const m=monthByKey(id,c.month),v=perChannel(c,id);
      const parts=id==='mp'?Z.DATA.marketplace.channels.filter(k=>k!=='total'):varsIn(m);
      const lines=parts.map(k=>{
        const p=perChannel(c,id,k);
        const name=(id==='mp'?MP_CH[k]:VAR_NAME[k])||k;
        return p?[name,cash(p.actual.omz),cash(p.pace.omz*c.remaining),cash(p.end.omz),ratio(p.end.omz,v.end.omz),cash(p.end.biaya),ratio(p.end.biaya,p.end.omz)]:[name,'Data kurang','—','—','—','—','—'];
      });
      r.dyn.append(fold(SRC_NAME[id]+' · '+cash(v.end.omz)+' · '+ratio(v.end.omz,c.est.end.omz)+' omzet terpilih',
        table(['Segmen','Aktual','Sisa hari','Sebulan','Porsi','Biaya','Rasio biaya'],lines)));
      const split=id==='ak'||(id==='mp'&&m.breakdown);
      costs.push([SRC_NAME[id],split?cash(v.end.iklan):'—',id==='mp'&&split?cash(v.end.platform):'—',split?cash(v.end.nonIklan):'—',cash(v.end.biaya)]);
    }
    r.dyn.append(fold('Rincian proyeksi biaya',table(['Kanal','Iklan','Platform','Noniklan','Total'],costs),note('Total Akuisisi mengikuti kolom biaya Data Entry. Biaya noniklan ditampilkan terpisah.')));
  }

  function simulator(c){
    const {est,remaining:n,goal,rows,limit}=c;
    if(!n){r.dyn.append(panel('Periode selesai',note('Pilih bulan berjalan untuk menyimulasikan sisa hari.')));return;}
    const base=est.actual.omz+(limit-rows.length)*est.pace.omz;
    const cases=F.scenarios(rows,est.pace.omz);
    const line=(name,pace)=>[name,full(pace),full(base+n*pace),ratio(base+n*pace,goal)];
    const lines=cases.map((v,i)=>line(['Pesimistis','Moderat','Optimistis'][i],v));
    if(goal>0)lines.push(line('Mencapai target',Math.max(0,(goal-base)/n)));
    r.dyn.append(panel('Skenario '+n+' hari tersisa',table(['Skenario','Omzet per hari','Akhir bulan','Pencapaian'],lines),
      note('Moderat mengikuti metode terpilih. Batas bawah dan atas memakai persentil 25 dan 75 omzet harian bulan ini, dibatasi agar mengapit proyeksi moderat. Ini bukan interval kepercayaan.')));
    const p=est.pace;
    const budget=num('Budget iklan per hari',Math.max(0,Math.round(p.iklan)));
    const rate=num('Rasio biaya',p.omz>0?+(100*p.biaya/p.omz).toFixed(2):0,1000,.01);
    const aov=num('AOV',p.clo>0?Math.max(0,Math.round(p.omz/p.clo)):0);
    const traffic=num('Pengunjung per hari',''),cr=num('Konversi','',100,.01),crm=num('Closing CRM',0);
    const others=num('Closing lain',0);
    if(!c.ids.includes('mp')){traffic.value=cr.value=0;traffic.disabled=cr.disabled=true;}
    crm.disabled=!c.ids.includes('crm');
    others.disabled=!c.ids.includes('ak');
    const out=h('div'),out2=h('div');
    function update(){
      const cost=+budget.value+Math.max(0,p.biaya-p.iklan);
      const amount=rate.value>0&&budget.checkValidity()&&rate.checkValidity()?cost*100/rate.value:null;
      clear(out).append(grid(card('Biaya per hari',cash(cost),'Termasuk biaya lain tetap'),
        card('Omzet yang dibutuhkan',cash(amount),'Per hari sesuai rasio'),card('Akhir bulan',amount==null?'—':cash(base+amount*n),n+' hari simulasi')));
      const valid=[traffic,cr,crm,aov,others].every(x=>x.checkValidity());
      const closing=traffic.value*cr.value/100+(+crm.value)+(+others.value);
      clear(out2).append(grid(card('Closing per hari',valid?f0(closing):'—','Semua kanal simulasi'),
        card('Omzet per hari',valid?cash(closing*aov.value):'—','Closing × AOV'),
        card('Akhir bulan',valid?cash(base+closing*aov.value*n):'—','Dengan asumsi input tetap')));
    }
    for(const input of [budget,rate,traffic,cr,crm,aov,others])input.addEventListener('input',update);
    update();
    r.dyn.append(panel('Simulasi anggaran',note('Perubahan hanya untuk simulasi. Rasio biaya menentukan kebutuhan omzet, bukan jaminan hasil iklan.'),
      h('div',{class:'fc-controls'},field('Budget iklan/hari (Rp)',budget),field('Rasio biaya (%)',rate)),out),
      panel('Simulasi trafik dan closing',note('Model terpisah dari anggaran. Isi nol untuk kanal di luar pilihan. Gunakan trafik dan konversi dengan cakupan toko yang sama.'),
      h('div',{class:'fc-controls'},field('Pengunjung MP/hari',traffic),field('Konversi MP (%)',cr),field('Closing CRM/hari',crm),field('Closing Akuisisi/hari',others),field('AOV (Rp)',aov)),out2),
      button('Atur ulang simulasi',()=>pg.render()));
  }

  function accuracy(c){
    const {shared:db,dim,rows,basis}=c;
    const keys=Object.keys(F.methods).filter(k=>k!=='custom');
    const final=rows.length===dim?c.est.actual.omz:null;
    const records=Object.entries(db.history).map(([day,h])=>[day,h.record[basis+'-'+u.seg]]).filter(([,x])=>x);
    const error=v=>final>0?ratio(Math.abs(v-final),final):'—';
    const heading=['Tanggal','Hari data',...keys.map(k=>F.methods[k])];
    const display=entries=>table(heading,entries.map(([day,x])=>[day,x.count+' · s.d. '+x.through,...keys.map(k=>cash(x.estimates[k])+' · '+error(x.estimates[k]))]));
    r.dyn.append(panel('Riwayat prediksi',note(db.msg||'Dicatat otomatis pukul 16.05 WIB mulai hari kedua jika sumber tersedia. Angka diikuti galat absolut terhadap realisasi bulan penuh.'),
      note(final==null?'Menunggu data lengkap sampai akhir bulan.':'Realisasi '+full(final)),
      records.length?display(records):note('Belum ada prediksi tersimpan untuk pilihan ini.')));
    const tests=[];
    for(const d of [7,14,21,dim-3]){
      const sample=rows.filter(x=>x.d<=d);
      if(sample.length<d || d>=dim)continue;
      const estimates={};
      keys.forEach(k=>estimates[k]=F.predict(sample,dim,k).end.omz);
      tests.push([d,{count:d,through:d,estimates}]);
    }
    const source=records.length?records:tests;
    if(final>0 && source.length){
      const ranking=keys.map(k=>[F.methods[k],source.reduce((s,[,x])=>s+Math.abs(x.estimates[k]-final)/final,0)/source.length]).sort((a,b)=>a[1]-b[1]);
      r.dyn.append(panel('Perbandingan metode',note('Rata-rata galat absolut dari '+source.length+(records.length?' catatan tersimpan':' uji historis')+'. Semakin kecil semakin baik.'),
        table(['Metode','Galat rata-rata'],ranking.map(([k,v])=>[k,pct(v)]))));
    }
    r.dyn.append(panel('Uji historis',note('Dihitung ulang dari data saat ini hingga tanggal uji. Koreksi data setelah tanggal tersebut dapat memengaruhi hasil.'),
      tests.length?display(tests):note('Perlu setidaknya tujuh hari lengkap.')));
  }
  pg.render=function(){
    if(!chAvailable().length){guard(pg,CH_IDS,'Estimasi');return;}
    if(lastData!==Z.DATA){cache.clear();lastData=Z.DATA;}
    const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10), current=today.slice(0,7);
    const months=Array.from(new Map(CH_IDS.flatMap(monthsOf).filter(m=>m.key<=current).map(m=>[m.key,m])).values()).sort((a,b)=>b.key.localeCompare(a.key));
    if(!months.length){r.empty.hidden=false;r.content.hidden=true;r.empty.textContent='Belum ada data sampai bulan ini.';return;}
    const m=months.find(x=>x.key===u.month)||months[0], month=u.month=m.key, dim=m.daysInMonth;
    const limit=month===current?Number(today.slice(-2))-1:dim;
    const basis=state.basis==='bersih'?'bersih':'kotor';
    const ids=u.seg==='total'?CH_IDS:[u.seg];
    Z.fillMonths(r.month,months,month);r.seg.set(u.seg);
    r.error.hidden=r.empty.hidden=r.mpx.hidden=true;r.content.hidden=false;
    clear(r.nav);clear(r.dyn);
    tabs.forEach((text,i)=>{
      const b=button(text,()=>{u.tab=i;pg.render();});
      b.setAttribute('aria-pressed',String(u.tab===i));r.nav.appendChild(b);
    });
    r.method.disabled=u.tab===3||u.tab===4;
    setNotices(pg,[]);
    r.sub.textContent=m.label+' · Data Entry · omzet '+basis;
    if(u.tab===4){
      setStatus(pg,false,'Filter toko sendiri · rata-rata bulanan · omzet iklan dan varian terpisah dari KPI.');
      estMarketplace(pg);
      if(r.mpx.hidden)r.dyn.append(note('Belum ada data iklan atau varian.'));
      return;
    }
    const series=key=>ids.map(id=>F.series(Z.DATA,id,key,basis==='bersih'));
    const lists=series(month),rows=F.align(lists,limit);
    const warnings=[];
    const L=rows.at(-1)?.d||0;
    if(rows.length<limit){
      const absent=Array.from({length:limit},(_,i)=>i+1).filter(d=>!rows.some(x=>x.d===d));
      warnings.push('Belum lengkap pada tanggal '+absent.join(', ')+'. '+ids.map((id,i)=>SRC_NAME[id]+' s.d. '+(lists[i].filter(v=>v.d<=limit).at(-1)?.d||'—')).join(' · ')+'. Hari kosong diproyeksikan terpisah.');
    }
    setNotices(pg,warnings);
    setStatus(pg,!!warnings.length,rows.length+' hari data bersama · '+(dim-limit)+' hari tersisa'+(dim>limit?' ('+(limit+1)+'–'+dim+' '+monthName(m)+')':''));
    const db=shared(month,basis);
    if(!L){
      r.dyn.append(panel('Belum ada hari lengkap',note('Coba pilih satu kanal atau bulan sebelumnya. Hari berjalan belum dihitung sebagai aktual.')),settings({shared:db,month,basis}));
      return;
    }
    if(u.rangeMonth!==month){u.rangeMonth=month;u.from=1;u.to=L;}
    const range=[u.from,u.to];
    if(u.method==='custom'&&u.tab!==3){
      const inputs=range.map((day,i)=>h('input',{type:'date',class:'sel',min:month+'-01',max:dateKey(month,L),value:dateKey(month,day),
        onchange:e=>{if(e.target.value&&e.target.checkValidity()){u[i?'to':'from']=+e.target.value.slice(-2);pg.render();}}}));
      r.dyn.append(h('div',{class:'fc-controls'},field('Rata-rata dari',inputs[0]),field('Sampai',inputs[1])));
    }
    const method=u.tab===3?'month':u.method;
    const est=F.predict(rows,dim,method,range);
    if(!est){r.dyn.append(note('Pilih rentang berurutan yang memuat hari lengkap.'));return;}
    const prevMonth=new Date(Date.UTC(+month.slice(0,4),+month.slice(5)-2,1)).toISOString().slice(0,7);
    const prev=F.align(series(prevMonth),31);
    const goal=ids.every(id=>Number.isFinite(db.targets[id]))?ids.reduce((s,id)=>s+db.targets[id],0):null;
    const c={shared:db,limit,L,rows,prev,dim,month,basis,ids,est,remaining:dim-limit,method,range:method==='custom'?range:null,goal};
    [summaryView,channelView,simulator,accuracy][u.tab](c);
    if(u.tab!==3)r.dyn.append(fold('Cara menghitung',note('Aktual memakai tanggal yang tersedia di seluruh kanal terpilih sampai kemarin WIB. Baris bernilai nol tetap ikut jika tersedia. Tanggal yang hilang diestimasi dengan laju yang sama seperti sisa bulan.'),
      note('Berbobot memakai 50% rata-rata 7 hari terbaru, 30% untuk 7 hari sebelumnya dan 20% untuk hari lebih awal. Bobot kelompok tanpa data dibagi proporsional. Rentang khusus hanya mengubah laju prediksi.'),
      note('Rasio biaya = biaya ÷ omzet. Omzet bersih Marketplace sudah dikurangi retur. CRM memakai omzet yang dilaporkan.')));
  };
  pages.estimasi=pg;

  /* ================= Estimasi khusus Marketplace: iklan dan varian per toko =================
     Cara hitungnya sama dengan bagian atas: total tgl 1 sampai hari data terakhir ÷ jumlah hari data × hari dalam bulan. */

  function estAuxLine(el, label, val) { clear(el).appendChild(h('p', { class: 't-aux' }, label + ' ', h('b', { text: val }))); }
  function estMsg(text, bad) {
    return h('section', { class: 'panel' }, h('p', { class: bad ? 'p-sub' : 'p-sub', text: text }));
  }
  function estCaption(title, text) {
    return h('div', { class: 'blockcap' }, h('h2', { text: title }), h('p', { text: text }));
  }
  /* bulan yang diestimasi dan faktor pengalinya; null kalau belum ada penjualan terisi */
  function estFactor(m) {
    const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
    var L = Math.min(m.lastDay,m.key===today.slice(0,7)?Number(today.slice(-2))-1:m.daysInMonth), dim = m.daysInMonth;
    return L > 0 ? { L: L, dim: dim, k: dim / L, full: L >= dim } : null;
  }
  function estRange(F) { return 'tgl 1–' + F.L; }
  function estPrevFull(id, m) {
    var pm = prevOf(id, m);
    return pm && pm.lastDay >= pm.daysInMonth ? pm : null;
  }

  function estMarketplace(pg) {
    var r = pg.r, ik = Z.DATA.iklan, vr = Z.DATA.varian;
    if (!ik && !vr) { r.mpx.hidden = true; return; }
    r.mpx.hidden = false;
    var u = ui('est'), base = ik || vr;
    u.store = validStoreKey(base, u.store);
    fillStoreSelect(r.mpSel, base, u.store);
    fillChip(r.mpChip, base, u.store);
    var sel = pickStores(base, u.store);
    var body = clear(r.mpBody);
    body.appendChild(estAdBlock(pg, ik, sel, u));
    body.appendChild(estVarBlock(pg, vr, sel, u));
    body.appendChild(h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Cara menghitung estimasi Marketplace' }))),
      h('p', { class: 'p-sub', text: 'Sama seperti bagian atas: total dari tgl 1 sampai hari data terakhir ÷ jumlah hari data × jumlah hari dalam bulan. Hari berjalan yang belum lengkap tidak ikut.' }),
      h('p', { class: 'p-note', text: 'Biaya iklan sudah dikurangi subsidi. Omzet iklan adalah jumlah semua jenis iklan dan bisa beririsan, jadi bisa lebih besar dari omzet toko. Omzet varian adalah omzet kotor. Bagian ini tidak terpengaruh pilihan omzet bersih atau kotor di atas.' })));
  }

  function estAdBlock(pg, src, sel, u) {
    var r = pg.r, wrap = h('div', { class: 'stack' });
    if (!src) { wrap.appendChild(estMsg('Data iklan belum bisa dimuat: ' + (Z.DATA.errors.iklan || 'data kosong') + '. Estimasi iklan belum bisa dihitung.')); return wrap; }
    var m = src.months.find(x=>x.key===u.month);
    if (!m) { wrap.appendChild(estMsg('Belum ada data iklan di spreadsheet, jadi estimasi iklan belum bisa dihitung.')); return wrap; }
    var F = estFactor(m);
    var has = sel.some(function (s) { return (m.stores[s.id] || []).length > 0; });
    if (!F || !has) {
      wrap.appendChild(estMsg(!F ? 'Belum ada data iklan yang terisi untuk ' + m.label + ', jadi belum bisa diestimasi.'
        : 'Belum ada data iklan untuk ' + storeSummary(src, u.store) + ' di ' + m.label + '.'));
      return wrap;
    }
    var st = adStyle(src), T = src.types.length;
    var S = adSum(src, m, sel, -1, F.L), k = F.k;
    var est = { biaya: S.biaya * k, omz: S.omz * k };
    est.cac = est.omz > 0 ? est.biaya / est.omz : null;
    var pm = estPrevFull('ik', m), prv = null;
    if (pm && adSum(src, pm, sel, -1, pm.daysInMonth).days) {
      var P = adSum(src, pm, sel, -1, pm.daysInMonth);
      prv = { biaya: P.biaya, omz: P.omz, cac: P.cac };
    }
    var cmp = prv ? {
      prv: prv, label: monthName(pm) + ' penuh',
      biaya: growthOf(est.biaya, prv.biaya), omz: growthOf(est.omz, prv.omz),
      cac: (est.cac != null && prv.cac != null) ? (est.cac - prv.cac) * 100 : null
    } : null;

    wrap.appendChild(estCaption('Estimasi iklan ' + monthName(m), F.full ? 'Bulan sudah terisi penuh, jadi estimasi sama dengan angka sebenarnya' : 'Total ' + estRange(F) + ' ÷ ' + F.L + ' hari × ' + F.dim + ' hari'));
    wrap.appendChild(h('section', { class: 'eq', 'aria-label': 'Estimasi iklan: biaya, omzet, dan Rasio biaya' },
      tileEl(pg, 'MBiaya', null, true), tileEl(pg, 'MOmzet', '÷', true), tileEl(pg, 'MCac', '=', true)));
    setTile(pg, 'MBiaya', 'Estimasi biaya iklan', rpShort(est.biaya), rpFull(est.biaya));
    setTile(pg, 'MOmzet', 'Estimasi omzet iklan', rpShort(est.omz), rpFull(est.omz));
    setTile(pg, 'MCac', 'Estimasi Rasio biaya iklan', pct(est.cac), 'Estimasi biaya ÷ estimasi omzet');
    estAuxLine(r.dMBiaya, 'Aktual ' + estRange(F) + ':', rpShort(S.biaya));
    estAuxLine(r.dMOmzet, 'Aktual ' + estRange(F) + ':', rpShort(S.omz));
    estAuxLine(r.dMCac, 'Aktual ' + estRange(F) + ':', pct(S.cac));
    growthLine(r.gMBiaya, cmp, 'biaya');
    growthLine(r.gMOmzet, cmp, 'omz');
    growthLine(r.gMCac, cmp, 'cac');

    /* per jenis iklan */
    var idx = [];
    for (var i = 0; i < T; i++) if (S.b[i] !== 0 || S.o[i] !== 0) idx.push(i);
    idx.sort(function (a, b) { return S.b[b] - S.b[a] || a - b; });
    var heads = ['Jenis iklan', 'Biaya aktual', 'Biaya estimasi', 'Omzet estimasi', 'Rasio biaya estimasi', 'Porsi biaya'];
    var dash = function () { return h('td', { text: '–', class: 'muted' }); };
    var rowsT = idx.map(function (i) {
      var cac = S.o[i] > 0 && S.b[i] !== 0 ? S.b[i] / S.o[i] : null;
      return h('tr', null,
        h('td', null, swatch(st.color[i]), src.types[i].label, AD_HINT[src.types[i].key] ? h('small', { text: AD_HINT[src.types[i].key] }) : null),
        h('td', { text: money(S.b[i]) }), h('td', { text: money(S.b[i] * k) }), h('td', { text: money(S.o[i] * k) }),
        h('td', { text: pct(cac) }), h('td', { text: S.gross > 0 ? pct(S.b[i] / S.gross) : '–' }));
    });
    if (S.sub !== 0) rowsT.push(h('tr', null, h('td', null, swatch(null, true), 'Subsidi', h('small', { text: 'Potongan biaya iklan' })),
      h('td', { text: money(S.sub) }), h('td', { text: money(S.sub * k) }), dash(), dash(), dash()));
    var footT = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }), h('td', { text: money(S.biaya) }), h('td', { text: money(est.biaya) }), h('td', { text: money(est.omz) }), h('td', { text: pct(est.cac) }), h('td', { text: '' })));
    wrap.appendChild(h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi per jenis iklan' }),
        h('p', { class: 'p-sub', text: monthName(m) + ', ' + storeSummary(src, u.store) + '. Biaya aktual adalah total ' + estRange(F) + '. Porsi dihitung dari biaya sebelum subsidi.' }))),
      h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), h('tbody', null, rowsT), footT))));

    /* per toko */
    if (sel.length > 1) {
      var list = sel.map(function (s) {
        var X = adSum(src, m, [s], -1, F.L);
        return { s: s, X: X, eb: X.biaya * k, eo: X.omz * k };
      }).sort(function (a, b) { return b.eb - a.eb; });
      var headsS = ['Toko', 'Biaya estimasi', 'Porsi biaya', 'Omzet estimasi', 'Porsi omzet', 'Rasio biaya estimasi'];
      var bodyS = h('tbody', null, list.map(function (x) {
        return h('tr', null, storeLabelTd(x.s), h('td', { text: money(x.eb) }), h('td', { text: est.biaya > 0 ? pct(x.eb / est.biaya) : '–' }),
          h('td', { text: money(x.eo) }), h('td', { text: est.omz > 0 ? pct(x.eo / est.omz) : '–' }), h('td', { text: pct(x.eo > 0 ? x.eb / x.eo : null) }));
      }));
      var footS = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }), h('td', { text: money(est.biaya) }), h('td', { text: '' }), h('td', { text: money(est.omz) }), h('td', { text: '' }), h('td', { text: pct(est.cac) })));
      wrap.appendChild(h('section', { class: 'panel' },
        h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi iklan per toko' }),
          h('p', { class: 'p-sub', text: monthName(m) + ', semua jenis iklan.' }))),
        h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, headsS.map(function (t) { return th(t); }))), bodyS, footS))));
    }
    return wrap;
  }

  function estVarBlock(pg, src, sel, u) {
    var wrap = h('div', { class: 'stack' });
    if (!src) { wrap.appendChild(estMsg('Data varian belum bisa dimuat: ' + (Z.DATA.errors.varian || 'data kosong') + '. Estimasi varian belum bisa dihitung.')); return wrap; }
    var m = src.months.find(x=>x.key===u.month);
    if (!m) { wrap.appendChild(estMsg('Belum ada data varian di spreadsheet, jadi estimasi varian belum bisa dihitung.')); return wrap; }
    var F = estFactor(m), V = src.variants;
    var has = sel.some(function (s) { return (m.stores[s.id] || []).length > 0; });
    if (!F || !has) {
      wrap.appendChild(estMsg(!F ? 'Belum ada data varian yang terisi untuk ' + m.label + ', jadi belum bisa diestimasi.'
        : 'Belum ada data varian untuk ' + storeSummary(src, u.store) + ' di ' + m.label + '.'));
      return wrap;
    }
    var k = F.k, S = vrSum(src, m, sel, 'all', F.L);
    var pm = estPrevFull('vr', m);
    var P = pm ? vrSum(src, pm, sel, 'all', pm.daysInMonth) : null;
    if (P && !P.days) P = null;
    var keys = V.filter(function (x) { return S.by[x].biaya !== 0 || S.by[x].omz !== 0 || S.by[x].pes !== 0; });

    wrap.appendChild(estCaption('Estimasi omzet varian ' + monthName(m), F.full ? 'Bulan sudah terisi penuh, jadi estimasi sama dengan angka sebenarnya' : 'Omzet kotor ' + estRange(F) + ' ÷ ' + F.L + ' hari × ' + F.dim + ' hari'));
    var growthEl = function (cur, prv, label) {
      var g = h('p', { class: 't-grow', hidden: true });
      growthLine(g, { omz: growthOf(cur, prv), prv: { omz: prv }, label: label }, 'omz');
      return g;
    };
    var card = function (title, color, tag, X, prvOmz) {
      var estO = X.omz * k, estB = X.biaya * k;
      return h('article', { class: 'card' },
        h('div', { class: 'card-h' }, color ? swatch(color) : null, h('span', { class: 'nm', text: title }), tag ? h('span', { class: 'card-tag', text: tag }) : null),
        h('div', { class: 'card-v', text: rpShort(estO) }),
        h('div', { class: 'card-s', text: 'Estimasi omzet kotor · aktual ' + estRange(F) + ' ' + rpShort(X.omz) }),
        growthEl(estO, prvOmz, monthName(pm || m) + ' penuh'),
        h('div', { class: 'card-foot' },
          h('span', null, 'Biaya ', h('b', { text: rpShort(estB) })),
          h('span', null, 'Rasio biaya ', h('b', { text: pct(estO > 0 ? estB / estO : null) })),
          h('span', null, 'Pesanan ', h('b', { text: f0(Math.round(X.pes * k)) }))));
    };
    var estTotal = S.omz * k;
    var cards = h('div', { class: 'cards' });
    cards.appendChild(card('Semua varian', null, null, S, P ? P.omz : null));
    keys.forEach(function (x) {
      cards.appendChild(card('Zymuno ' + VAR_NAME[x], VAR_COLOR[x], estTotal > 0 ? pct(S.by[x].omz * k / estTotal) : null, S.by[x], P ? P.by[x].omz : null));
    });
    wrap.appendChild(h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi omzet per varian' }),
        h('p', { class: 'p-sub', text: monthName(m) + ', ' + storeSummary(src, u.store) + '. Porsi di kanan atas adalah kontribusi varian pada estimasi total.' + (P ? ' Growth dibanding ' + monthName(pm) + ' penuh.' : '') }))),
      cards));

    if (sel.length > 1) {
      var list = sel.map(function (s) { return { s: s, X: vrSum(src, m, [s], 'all', F.L) }; }).sort(function (a, b) { return b.X.omz - a.X.omz; });
      var heads = ['Toko'].concat(keys.map(function (x) { return 'Omzet ' + VAR_NAME[x]; }), ['Omzet total', 'Porsi total', 'Biaya estimasi', 'Rasio biaya estimasi']);
      var vcell = function (X, x) { return h('td', null, money(X.by[x].omz * k), h('small', { text: X.omz > 0 ? pct(X.by[x].omz / X.omz) : '–' })); };
      var body = h('tbody', null, list.map(function (y) {
        return h('tr', null, storeLabelTd(y.s), keys.map(function (x) { return vcell(y.X, x); }),
          h('td', { text: money(y.X.omz * k) }), h('td', { text: S.omz > 0 ? pct(y.X.omz / S.omz) : '–' }),
          h('td', { text: money(y.X.biaya * k) }), h('td', { text: pct(y.X.cac) }));
      }));
      var foot = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }), keys.map(function (x) { return vcell(S, x); }),
        h('td', { text: money(S.omz * k) }), h('td', { text: '' }), h('td', { text: money(S.biaya * k) }), h('td', { text: pct(S.cac) })));
      wrap.appendChild(h('section', { class: 'panel' },
        h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi omzet varian per toko' }),
          h('p', { class: 'p-sub', text: monthName(m) + '. Angka kecil di bawah omzet adalah porsi varian di toko itu.' }))),
        h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body, foot))));
    }
    return wrap;
  }
})(window.ZymunoApp);
