/* Pencapaian Zymuno — Halaman Evaluasi */
(function (Z) {
  'use strict';
  var $ = Z.$, h = Z.h, s = Z.s, clear = Z.clear, f0 = Z.f0, f2 = Z.f2, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, MP_CH = Z.MP_CH, growthText = Z.growthText, th = Z.th, legend = Z.legend, pages = Z.pages;

  /* ================= Evaluasi ================= */
  function evIso(d) { return d.toISOString().slice(0, 10); }
  function evParse(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error('Isi semua tanggal dengan benar.');
    var d = new Date(s + 'T00:00:00Z');
    if (!isFinite(d.getTime()) || evIso(d) !== s) throw new Error('Tanggal tidak valid.');
    return d;
  }
  function evToday() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date()); }
  function evAddMonths(key, offset) {
    var d = evParse(key), year = d.getUTCFullYear(), mon = d.getUTCMonth() + offset;
    var last = new Date(Date.UTC(year, mon + 1, 0)).getUTCDate();
    return evIso(new Date(Date.UTC(year, mon, Math.min(d.getUTCDate(), last))));
  }
  function evRangeText(text) {
    var raw = String(text).trim(), matches = raw.match(/\d{4}-\d{2}-\d{2}|\d{1,2}[\/.]\d{1,2}[\/.]\d{4}/g);
    if (!matches || matches.length !== 2 || raw.replace(/\d{4}-\d{2}-\d{2}|\d{1,2}[\/.]\d{1,2}[\/.]\d{4}/g, '').replace(/\s|–|—|-|sampai|s\.d\.|hingga|to/gi, ''))
      throw new Error('Tempel dua tanggal: 25/10/2026 - 12/11/2026, atau 2026-10-25 - 2026-11-12.');
    var keys = matches.map(function (v) {
      if (/^\d{4}-/.test(v)) { evParse(v); return v; }
      var p = v.split(/[\/.]/); var key = p[2] + '-' + String(p[1]).padStart(2,'0') + '-' + String(p[0]).padStart(2,'0');
      evParse(key); return key;
    });
    if (keys[0] > keys[1]) throw new Error('Tanggal akhir harus sama atau setelah tanggal awal.');
    return keys;
  }
  function evRangePicker(label, onChange) {
    var first = '', last = '', draftStart = '', draftEnd = '', selecting = false, dragged = false;
    var view = evToday().slice(0,7) + '-01';
    var wrap = h('div', { class: 'ev-picker' }), popup = h('div', { class: 'ev-date-pop', hidden: true,
      role: 'dialog', 'aria-label': 'Pilih rentang ' + label });
    var trigger = h('button', { type: 'button', class: 'btn ev-range-trigger', text: 'Pilih rentang',
      'aria-expanded': 'false', onclick: function () { popup.hidden ? open() : close(); } });
    var input = h('input', { type: 'text', class: 'sel', placeholder: '25/10/2026 - 12/11/2026',
      'aria-label': label + ' · tempel rentang', autocomplete: 'off' });
    var hiddenStart = h('input', { type: 'hidden' }), hiddenEnd = h('input', { type: 'hidden' });
    var note = h('p', { class: 'p-note', role: 'status' });
    var monthsHost = h('div', { class: 'ev-months' }), presets = h('div', { class: 'ev-presets' });
    var announce = h('p', { class: 'p-note', 'aria-live': 'polite' });
    var apply = h('button', { type: 'button', class: 'btn', text: 'Terapkan', onclick: function () {
      if (!draftStart || !draftEnd || selecting) { announce.textContent = 'Pilih tanggal awal dan akhir.'; return; }
      commit(draftStart, draftEnd); close();
    } });
    function fmt(key) { var p = key.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
    function commit(a,b) {
      evParse(a); evParse(b); if (a>b) throw new Error('Tanggal akhir harus setelah tanggal awal.');
      first = a; last = b; hiddenStart.value = a; hiddenEnd.value = b;
      input.value = fmt(a) + ' - ' + fmt(b); trigger.textContent = fmt(a) + ' — ' + fmt(b);
      note.textContent = ''; if (onChange) onChange(a,b);
    }
    function close() { popup.hidden = true; trigger.setAttribute('aria-expanded','false'); }
    function open() {
      draftStart = first; draftEnd = last; selecting = false; dragged = false;
      view = (first || evToday()).slice(0,7) + '-01';
      popup.hidden = false; trigger.setAttribute('aria-expanded','true'); draw();
    }
    function paintRange() {
      monthsHost.querySelectorAll('[data-date]').forEach(function (b) {
        var key = b.getAttribute('data-date'), lo = draftStart, hi = draftEnd || draftStart;
        if (lo > hi) { var t = hi; hi = lo; lo = t; }
        b.classList.toggle('ev-in-range', !!lo && key >= lo && key <= hi);
        b.classList.toggle('ev-edge', key === lo || key === hi);
        b.setAttribute('aria-pressed', String(!!lo && key >= lo && key <= hi));
      });
      apply.disabled = selecting || !draftStart || !draftEnd;
      announce.textContent = draftStart ? fmt(draftStart) + (draftEnd ? ' — ' + fmt(draftEnd) : ' · pilih tanggal akhir') : 'Klik tanggal awal dan akhir, atau tarik melewati beberapa tanggal.';
    }
    function finish() {
      if (!dragged || !draftStart || !draftEnd) return;
      if (draftEnd < draftStart) { var t=draftStart; draftStart=draftEnd; draftEnd=t; }
      selecting = false; paintRange();
    }
    function draw() {
      clear(monthsHost);
      for (var z=0; z<2; z++) {
        var base=evParse(evAddMonths(view,z)), y=base.getUTCFullYear(), m=base.getUTCMonth();
        var title=base.toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'UTC'});
        var month=h('div',{class:'ev-month'}), grid=h('div',{class:'ev-cal-grid'});
        month.appendChild(h('h3',{text:title}));
        ['Sen','Sel','Rab','Kam','Jum','Sab','Min'].forEach(function (t) { grid.appendChild(h('span',{class:'ev-weekday',text:t})); });
        var offset=(base.getUTCDay()+6)%7, dim=new Date(Date.UTC(y,m+1,0)).getUTCDate();
        for(var b=0;b<offset;b++) grid.appendChild(h('span'));
        for(var d=1;d<=dim;d++) (function (day) {
          var key=evIso(new Date(Date.UTC(y,m,day)));
          var btn=h('button',{type:'button',class:'ev-day','data-date':key,text:day,
            'aria-label':key,disabled:key>evToday()});
          btn.addEventListener('pointerdown',function(e) {
            if (e.pointerType !== 'mouse' || e.button !== 0) return;
            dragged=false; btn._down=true;
          });
          btn.addEventListener('pointerenter',function(e) {
            if(e.buttons!==1 || e.pointerType!=='mouse') return;
            var start=monthsHost.querySelector('button[data-down="true"]');
            if(start && start!==btn) {draftStart=start.getAttribute('data-date');draftEnd=key;dragged=true;selecting=true;paintRange();}
          });
          btn.addEventListener('pointerdown',function(e) {
            if(e.pointerType==='mouse' && e.button===0) {
              monthsHost.querySelectorAll('[data-down]').forEach(function(x){x.removeAttribute('data-down');});
              btn.setAttribute('data-down','true');
            }
          });
          btn.addEventListener('pointerup',finish);
          btn.addEventListener('click',function() {
            if(dragged){dragged=false;finish();return;}
            if(!selecting){draftStart=key;draftEnd='';selecting=true;}
            else {draftEnd=key;if(draftEnd<draftStart){var t=draftEnd;draftEnd=draftStart;draftStart=t;}selecting=false;}
            paintRange();
          });
          grid.appendChild(btn);
        })(d);
        month.appendChild(grid); monthsHost.appendChild(month);
      }
      paintRange();
    }
    var nav=h('div',{class:'ev-cal-nav'},
      h('button',{type:'button',class:'btn',text:'‹','aria-label':'Bulan sebelumnya '+label,onclick:function(){view=evAddMonths(view,-1);draw();}}),
      h('span',{text:'Pilih tanggal awal–akhir'}),
      h('button',{type:'button',class:'btn',text:'›','aria-label':'Bulan berikutnya '+label,onclick:function(){view=evAddMonths(view,1);draw();}}));
    var configs=[['Hari ini',0,0],['Kemarin',-1,-1],['7 hari terakhir',-6,0],['30 hari terakhir',-29,0],['90 hari terakhir',-89,0]];
    configs.forEach(function(c){presets.appendChild(h('button',{type:'button',class:'btn',text:c[0],onclick:function(){
      var today=evParse(evToday());commit(evIso(new Date(+today+c[1]*86400000)),evIso(new Date(+today+c[2]*86400000)));close();
    }}));});
    [['Bulan ini',0],['Bulan lalu',-1]].forEach(function(c){presets.appendChild(h('button',{type:'button',class:'btn',text:c[0],onclick:function(){
      var start=evAddMonths(evToday().slice(0,7)+'-01',c[1]);
      var end=c[1]===0?evToday():evIso(new Date(+evParse(evAddMonths(start,1))-86400000));commit(start,end);close();
    }}));});
    var calendars=h('div',{class:'ev-cal-body'},nav,monthsHost,announce,h('div',{class:'filters'},apply,
      h('button',{type:'button',class:'btn',text:'Batal',onclick:close})));
    popup.appendChild(presets);popup.appendChild(calendars);
    wrap.appendChild(h('label',{class:'ev-field'},h('span',{text:label}),input));
    wrap.appendChild(trigger);wrap.appendChild(note);wrap.appendChild(popup);
    wrap.appendChild(hiddenStart);wrap.appendChild(hiddenEnd);
    input.addEventListener('change',function(){try{var keys=evRangeText(input.value);commit(keys[0],keys[1]);}catch(e){note.textContent=e.message;}});
    input.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();input.dispatchEvent(new Event('change'));}});
    wrap.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
    document.addEventListener('pointerdown',function(e){if(!wrap.contains(e.target))close();});
    document.addEventListener('pointerup',finish);
    return {el:wrap,start:hiddenStart,end:hiddenEnd,set:commit,close:close,validate:function(){
      var keys=evRangeText(input.value);commit(keys[0],keys[1]);
    }};
  }

  function evIndex() {
    var index = {};
    (Z.DATA.marketplace.months || []).forEach(function (m) {
      m.days.forEach(function (row) {
        index[m.key + '-' + String(row[0]).padStart(2, '0')] = { row: row, month: m };
      });
    });
    return index;
  }
  function evPeriod(start, end, channel, basis, index) {
    var a = evParse(start), b = evParse(end);
    var count = Math.round((b - a) / 86400000) + 1;
    if (count < 1) throw new Error('Tanggal akhir harus sama atau setelah tanggal awal.');
    if (count > 1096) throw new Error('Satu periode maksimal 3 tahun.');
    var ci = Z.DATA.marketplace.channels.indexOf(channel) + 1, f = Z.DATA.marketplace.fields;
    var totals = { biaya: 0, omzet: 0, retur: 0, paket: 0, botol: 0, gross: 0, iklan: 0, platform: 0, nonIklan: 0 };
    var breakdownDays = 0;
    var present = 0, missing = [], warnings = [], provisional = [];
    for (var i = 0; i < count; i++) {
      var key = evIso(new Date(a.getTime() + i * 86400000)), entry = index[key];
      if (!entry || key > evToday()) { missing.push(key); continue; }
      present++;
      if (key === evToday() || entry.row[0] > entry.month.lastDay) provisional.push(key);
      function val(name) { return Number(entry.row[ci][f.indexOf(name)]) || 0; }
      totals.biaya += val('biaya'); totals.omzet += val(basis === 'bersih' ? 'nOmzet' : 'gOmzet');
      if (entry.month.breakdown) { totals.iklan += val('iklan'); totals.platform += val('platform'); totals.nonIklan += val('nonIklan'); breakdownDays++; }
      totals.retur += val('rValue'); totals.paket += val('rPaket'); totals.botol += val('rBotol'); totals.gross += val('gOmzet');
      (entry.month.warnings || []).forEach(function (w) { if (warnings.indexOf(w) < 0) warnings.push(w); });
    }
    if (breakdownDays !== present || !present) {
      totals.iklan = totals.platform = totals.nonIklan = null;
      if (present) warnings.push('Rincian biaya tidak tersedia lengkap untuk seluruh hari periode ini. Biaya iklan, platform, dan non-iklan ditampilkan tidak tersedia; total biaya tetap mengikuti sumber.');
    }
    totals.cac = totals.omzet > 0 ? totals.biaya / totals.omzet : null;
    totals.returPct = totals.gross > 0 ? totals.retur / totals.gross : null;
    totals.avgOmzet = present ? totals.omzet / present : null;
    totals.avgBiaya = present ? totals.biaya / present : null;
    return { start: start, end: end, days: count, available: present, missing: missing,
      source:'marketplace', complete: present === count && !provisional.length, provisional: provisional, warnings: warnings, metrics: totals };
  }
  var EV_STORES = [
    {id:'zymunoid',name:'zymuno.id',kanal:'shopee'},
    {id:'zymunonusantara',name:'zymuno nusantara',kanal:'shopee'},
    {id:'zymunofit',name:'zymuno fit',kanal:'shopee'},
    {id:'zymunomall',name:'zymuno mall',kanal:'lazada'},
    {id:'distributorresmizymuno',name:'distributor resmi zymuno',kanal:'lazada'}
  ];
  function evNorm(v) { return String(v||'').toLowerCase().replace(/[^a-z0-9]/g,''); }
  function evStoreFull(id) { return !!(Z.DATA.evaluationStores && Z.DATA.evaluationStores.rows && Object.keys(Z.DATA.evaluationStores.rows[id]||{}).length); }
  function evStoreName(id) { var found=EV_STORES.filter(function(x){return x.id===id;})[0];return found?found.name:'Semua toko'; }
  function evStorePeriod(start,end,id,basis) {
    var a=evParse(start),b=evParse(end),count=Math.round((b-a)/86400000)+1;
    if(count<1 || count>1096)throw new Error('Range harus berurutan dan maksimal 3 tahun.');
    var full=evStoreFull(id),index={},warns=[],missing=[],provisional=[],coverage={},present=0;
    if(full) index=Z.DATA.evaluationStores.rows[id];
    else {
      var src=Z.DATA.varian;
      var store=src&&(src.stores||[]).filter(function(x){return evNorm(x.name)===id||evNorm(x.id)===id;})[0];
      if(store)(src.months||[]).forEach(function(m){
        (m.stores[store.id]||[]).forEach(function(row){
          var biaya=0,omzet=0; (src.variants||['essential','men','femme']).forEach(function(v,i){biaya+=Number(row[1+i*3])||0;omzet+=Number(row[2+i*3])||0;});
          index[m.key+'-'+String(row[0]).padStart(2,'0')]={biaya:biaya,gOmzet:omzet,_last:m.lastDay,_day:row[0],_warnings:(src.warnings||[]).concat(m.warnings||[])};
        });
      });
      warns.push('Sumber toko: Data Varian. Biaya mengikuti kolom Biaya varian, bukan total biaya Marketplace. Omzet yang tersedia adalah omzet kotor. Biaya platform, omzet bersih, dan retur per toko belum tersedia dari sumber ini.');
    }
    if(Z.DATA.errors&&Z.DATA.errors.evaluationStores)warns.push(Z.DATA.errors.evaluationStores);
    if(full)(Z.DATA.evaluationStores.warnings||[]).forEach(function(w){warns.push(w);});
    var totals={biaya:0,omzet:0,gross:0,iklan:0,platform:0,nonIklan:0,retur:0,paket:0,botol:0};
    Object.keys(totals).forEach(function(k){coverage[k]=0;});
    for(var i=0;i<count;i++){
      var key=evIso(new Date(+a+i*86400000)),row=index[key];
      if(!row||key>evToday()){missing.push(key);continue;}present++;
      if(key===evToday()||(!full&&row._day>row._last))provisional.push(key);
      var net=row.nOmzet;
      if(net==null&&typeof row.gOmzet==='number'&&typeof row.rValue==='number')net=row.gOmzet-row.rValue;
      var vals={biaya:row.biaya,omzet:basis==='bersih'?net:row.gOmzet,gross:row.gOmzet,iklan:row.iklan,
        platform:row.platform,nonIklan:row.nonIklan,retur:row.rValue,paket:row.rPaket,botol:row.rBotol};
      Object.keys(totals).forEach(function(k){if(typeof vals[k]==='number'&&isFinite(vals[k])){totals[k]+=vals[k];coverage[k]++;}});
      (row._warnings||[]).forEach(function(w){if(warns.indexOf(w)<0)warns.push(w);});
    }
    Object.keys(totals).forEach(function(k){if(!present||coverage[k]!==present)totals[k]=null;});
    totals.cac=totals.omzet>0&&totals.biaya!=null?totals.biaya/totals.omzet:null;
    totals.returPct=totals.gross>0&&totals.retur!=null?totals.retur/totals.gross:null;
    totals.avgOmzet=present&&totals.omzet!=null?totals.omzet/present:null;
    totals.avgBiaya=present&&totals.biaya!=null?totals.biaya/present:null;
    return {start:start,end:end,days:count,available:present,missing:missing,provisional:provisional,coverage:coverage,
      complete:present===count&&!provisional.length&&totals.omzet!=null&&totals.biaya!=null,
      source:full?'store-full':'store-variant',warnings:warns,metrics:totals};
  }
  function evGrowthClass(delta) { return delta>1e-9?'ev-positive':delta < -1e-9?'ev-negative':'ev-neutral'; }
  function evAnalyse(snap) {
    var ps=snap.periods,a=snap.mode==='range'?ps[0]:ps[ps.length-1],b=snap.mode==='range'?ps[1]:ps[ps.length-2];
    var out={version:1,title:'Belum cukup data untuk menyimpulkan',points:[],suggestions:[],comparable:false};
    if(!a||!b||!a.complete||!b.complete||a.metrics.cac==null||b.metrics.cac==null||!(b.metrics.avgOmzet>0)||a.source!==b.source){
      out.points.push('Dua periode perlu data lengkap, sumber biaya yang sebanding, omzet pembanding positif, dan CAC yang dapat dihitung.');
      out.suggestions.push('Lengkapi data dan tunggu hari berjalan selesai, lalu bandingkan ulang.');return out;
    }
    out.comparable=true;
    var A=a.metrics,B=b.metrics,omz=A.avgOmzet/B.avgOmzet-1,cost=B.avgBiaya>0?A.avgBiaya/B.avgBiaya-1:null,dc=A.cac-B.cac;
    var nameA=snap.mode==='range'?'Periode A':a.start,nameB=snap.mode==='range'?'periode B':b.start;
    out.points.push(nameA+' dibanding '+nameB+': omzet per hari '+growthText(omz)+', biaya per hari '+(cost==null?'tidak dapat dihitung':growthText(cost))+', CAC '+(dc>=0?'+':'')+f2(dc*100)+' poin persen.');
    if(omz>0.01&&dc<=0.001){out.title=nameA+' lebih kuat pada omzet dan efisiensi biaya';out.suggestions.push('Pertahankan kombinasi kampanye yang efektif. Uji penambahan anggaran bertahap sambil memantau CAC dan margin.');}
    else if(omz>0.01&&dc>0.001){out.title='Omzet bertumbuh, tetapi biaya terhadap omzet memburuk';out.suggestions.push('Tinjau kampanye atau promo yang menyerap biaya besar. Periksa konversi sebelum menaikkan anggaran secara menyeluruh.');}
    else if(omz < -0.01&&dc>0.001){out.title=nameA+' melemah pada omzet dan efisiensi biaya';out.suggestions.push('Prioritaskan pemeriksaan performa iklan, stok, harga, dan konversi. Uji perbaikan pada sumber yang paling lemah sebelum menambah anggaran.');}
    else if(omz < -0.01&&dc<=0.001){out.title='Efisiensi biaya terjaga, tetapi volume omzet turun';out.suggestions.push('Periksa jangkauan dan traffic. Uji promosi atau tambahan traffic secara terbatas dengan batas CAC yang disepakati.');}
    else {out.title=dc>0.001?'Omzet relatif stabil, efisiensi biaya menurun':'Omzet relatif stabil';out.suggestions.push(dc>0.001?'Audit kenaikan biaya yang tidak diikuti tambahan omzet.':'Pertahankan performa dan uji satu perbaikan kecil agar dampaknya bisa diukur.');}
    if(a.days!==b.days)out.points.push('Durasi berbeda: penilaian omzet/biaya memakai rata-rata per hari, bukan total periode.');
    if(A.returPct!=null&&B.returPct!=null&&A.returPct-B.returPct>0.005){out.points.push('Persentase nilai retur meningkat '+f2((A.returPct-B.returPct)*100)+' poin persen.');out.suggestions.push('Telusuri alasan retur, kualitas packing, dan ketepatan pesanan sebelum memperluas promo.');}
    if(A.platform!=null&&B.platform!=null&&A.gross>0&&B.gross>0&&A.platform/A.gross-B.platform/B.gross>0.005){out.points.push('Porsi biaya platform terhadap omzet kotor meningkat.');out.suggestions.push('Periksa perubahan biaya layanan dan program promo platform; hitung dampaknya pada margin.');}
    if(a.source==='store-variant')out.points.push('Kesimpulan terbatas pada biaya dan omzet kotor varian; biaya platform dan retur toko belum masuk.');
    out.points.push('Ini analisis berbasis aturan, bukan bukti penyebab atau perhitungan laba. Perbedaan event/promosi antarperiode perlu ditinjau.');
    return out;
  }
  function evChartModel(snapshot) {
    return snapshot.periods.map(function(p,i){return {label:snapshot.mode==='range'?(i?'B':'A'):p.start.slice(5),
      biaya:p.available?p.metrics.biaya:null,omzet:p.available?p.metrics.omzet:null};});
  }
  function evChart(snapshot) {
    var model=evChartModel(snapshot),width=Math.max(560,model.length*78),height=285,left=76,right=18,top=22,bottom=58;
    var vals=[0];model.forEach(function(p){['biaya','omzet'].forEach(function(k){if(p[k]!=null)vals.push(p[k]);});});
    var min=Math.min.apply(null,vals),max=Math.max.apply(null,vals);if(max===min)max=min+1;
    var y=function(v){return top+(max-v)/(max-min)*(height-top-bottom);},zero=y(0),step=(width-left-right)/model.length;
    var panel=h('section',{class:'panel'},h('h2',{text:'Grafik biaya dan omzet'}),h('p',{class:'p-sub',text:'Total per periode, sesuai filter. Celah berarti data tidak tersedia; periode parsial adalah subtotal. Periksa rata-rata harian jika durasi berbeda.'}));
    var legend=h('div',{class:'filters'},h('span',{class:'ev-chart-cost',text:snapshot.costLabel||'Biaya'}),h('span',{class:'ev-chart-sales',text:'Omzet'}));panel.appendChild(legend);
    var svg=s('svg',{viewBox:'0 0 '+width+' '+height,width:width,height:height,role:'img','aria-label':'Grafik perbandingan hanya biaya dan omzet'});
    for(var t=0;t<=4;t++){
      var value=min+(max-min)*t/4,yy=y(value);s('line',{x1:left,y1:yy,x2:width-right,y2:yy,stroke:'var(--edge,#ddd)'},svg);
      s('text',{x:left-8,y:yy+4,'text-anchor':'end',fill:'var(--ink-2,#555)','font-size':11},svg).textContent=rpShort(value);
    }
    s('line',{x1:left,y1:zero,x2:width-right,y2:zero,stroke:'var(--ink-3,#888)'},svg);
    model.forEach(function(p,i){
      var x=left+step*i+step/2,w=Math.min(24,step/3);
      ['biaya','omzet'].forEach(function(k,j){
        var val=p[k];if(val==null)return;
        var r=s('rect',{x:x+(j?2:-w-2),y:Math.min(y(val),zero),width:w,height:Math.max(1,Math.abs(y(val)-zero)),rx:3,fill:j?'#347f68':'#7293b0'},svg);
        var title=s('title',{},r);title.textContent=p.label+' · '+k+' '+rpFull(val);
      });
      s('text',{x:x,y:height-30,'text-anchor':'middle',fill:'var(--ink,#333)','font-size':12},svg).textContent=p.label;
      if(p.biaya==null&&p.omzet==null)s('text',{x:x,y:height-12,'text-anchor':'middle',fill:'var(--ink-3,#888)','font-size':10},svg).textContent='Chưa có dữ liệu';
    });
    panel.appendChild(h('div',{class:'tscroll'},svg));return panel;
  }

  var evalPage = (function () {
    var pg = { el: h('section', { class: 'page', hidden: true }), draw: function () {} };
    var snapshot = null, editing = null, historyItems = [], historyLoaded = false;
    var requestId = '', busy = false;
    var filters = {}, fields = {};
    var msg = h('p', { class: 'p-sub', role: 'status', 'aria-live': 'polite' });
    var result = h('div'), historyBox = h('div'), snapLabel = h('p', { class: 'p-sub' });
    function input(label, key, type, parent, opts) {
      var el = h(type === 'textarea' ? 'textarea' : 'input', Object.assign({
        type: type === 'textarea' ? null : type, class: 'sel', 'aria-label': label,
        maxlength: type === 'textarea' ? 8000 : type === 'text' ? 200 : null
      }, opts || {}));
      parent.appendChild(h('label', { class: 'ev-field' }, h('span', { text: label }), el));
      return el;
    }
    function select(label, options, parent) {
      var el = h('select', { class: 'sel', 'aria-label': label }, options.map(function (o) {
        return h('option', { value: o[0], text: o[1] });
      }));
      parent.appendChild(h('label', { class: 'ev-field' }, h('span', { text: label }), el)); return el;
    }
    function say(text) { msg.textContent = text; }
    function rpc(name, args, ok) {
      if (window.ZymunoHybrid) {
        var p = name === 'getEvaluations'
          ? window.ZymunoHybrid.getEvaluations()
          : window.ZymunoHybrid.saveEvaluation(args).then(function (r) { return r.item || r; });
        p.then(ok).catch(function (e) {
          busy = false; saveBtn.disabled = false; newBtn.disabled = false; say(e && e.message ? e.message : String(e));
        });
        return;
      }
      if (!(window.google && google.script && google.script.run)) { busy = false; saveBtn.disabled = false; newBtn.disabled = false; say('Backend API belum tersedia.'); return; }
      var runner = google.script.run.withSuccessHandler(ok).withFailureHandler(function (e) {
        busy = false; saveBtn.disabled = false; newBtn.disabled = false; say(e && e.message ? e.message : String(e));
      });
      if (name === 'getEvaluations') runner.getEvaluations(); else runner.saveEvaluation(args);
    }
    pg.el.appendChild(h('header', { class: 'head' }, h('h1', { text: 'Evaluasi' }),
      h('p', { class: 'sub', text: 'Bandingkan performa, lihat analisis otomatis, dan simpan catatan evaluasi.' })));
    var panel = h('section', { class: 'panel' }), bar = h('div', { class: 'ev-grid' });
    filters.mode = select('Mode perbandingan', [['range','Range bebas'],['double','Tanggal kembar · 12 bulan']], bar);
    filters.channel = select('Kanal', [['total','Semua Marketplace'],['shopee','Shopee'],['lazada','Lazada']], bar);
    filters.basis = select('Jenis omzet', [['bersih','Omzet bersih'],['kotor','Omzet kotor']], bar);
    filters.store = select('Toko', [['all','Semua toko']].concat(EV_STORES.map(function(x){return [x.id,x.name+' · '+(x.kanal==='shopee'?'Shopee':'Lazada')];})), bar);
    var storeNote=h('p',{class:'p-note',role:'status'});panel.appendChild(storeNote);
    function syncStoreOptions(fromStore) {
      var picked=EV_STORES.filter(function(x){return x.id===filters.store.value;})[0];
      if(fromStore&&picked)filters.channel.value=picked.kanal;
      else if(picked&&filters.channel.value!=='total'&&picked.kanal!==filters.channel.value){filters.store.value='all';picked=null;}
      Array.from(filters.store.options).forEach(function(o){var item=EV_STORES.filter(function(x){return x.id===o.value;})[0];o.disabled=!!item&&filters.channel.value!=='total'&&item.kanal!==filters.channel.value;});
      var limited=picked&&!evStoreFull(picked.id);
      filters.basis.options[0].disabled=!!limited;
      if(limited)filters.basis.value='kotor';
      storeNote.textContent=limited?'Toko memakai sumber Data Varian: biaya varian dan omzet kotor. Biaya platform, omzet bersih, dan retur toko belum tersedia. Sumber lengkap bisa dihubungkan melalui sheet Evaluasi Per Toko.':picked?'Toko memakai data lengkap dari sheet Evaluasi Per Toko.':'Semua toko mengikuti total data Marketplace pada kanal yang dipilih.';
    }
    filters.store.addEventListener('change',function(){syncStoreOptions(true);});
    filters.channel.addEventListener('change',function(){syncStoreOptions(false);});

    var rangeBar = h('div', { class: 'ev-grid' }), doubleBar = h('div', { class: 'ev-grid', hidden: true });
    var syncingRanges = false, compareMode;
    function syncCompareRange() {
      if (!compareMode || compareMode.value === 'custom' || !filters.aStart.value || !filters.aEnd.value) return;
      var a = filters.aStart.value, b = filters.aEnd.value, start, end;
      if (compareMode.value === 'month') { start = evAddMonths(a,-1); end = evAddMonths(b,-1); }
      else {
        var days = Math.round((evParse(b)-evParse(a))/86400000)+1;
        end = evIso(new Date(+evParse(a)-86400000)); start = evIso(new Date(+evParse(a)-days*86400000));
      }
      syncingRanges = true; pickerB.set(start,end); syncingRanges = false;
    }
    var pickerA = evRangePicker('Periode A',function(){syncCompareRange();});
    var pickerB = evRangePicker('Periode B',function(){if(!syncingRanges && compareMode)compareMode.value='custom';});
    filters.aStart = pickerA.start; filters.aEnd = pickerA.end;
    filters.bStart = pickerB.start; filters.bEnd = pickerB.end;
    rangeBar.appendChild(pickerA.el); rangeBar.appendChild(pickerB.el);
    compareMode = select('Periode B otomatis', [['month','Tanggal sama · bulan sebelumnya'],['previous','Periode sebelumnya · durasi sama'],['custom','Pilih / tempel sendiri']], rangeBar);
    compareMode.addEventListener('change',function(){syncCompareRange();});
    rangeBar.appendChild(h('p',{class:'p-note',text:'Tempel rentang sekaligus, klik dua tanggal, atau tarik tanggal awal–akhir dengan mouse. Periode B bisa otomatis mengikuti A.'}));
    filters.anchor = input('Bulan akhir (12 bulan termasuk bulan ini)', 'anchor', 'month', doubleBar);
    filters.mode.addEventListener('change', function () { rangeBar.hidden = filters.mode.value !== 'range'; doubleBar.hidden = filters.mode.value !== 'double'; });
    panel.appendChild(bar); panel.appendChild(rangeBar); panel.appendChild(doubleBar);
    panel.appendChild(h('div', { class: 'filters' },
      h('button', { type: 'button', class: 'btn', text: 'Bandingkan', onclick: compare }),
      h('button', { type: 'button', class: 'btn', text: 'Muat ulang data', onclick: function () { Z.load(true); } })));
    panel.appendChild(h('p', { class: 'p-note', text: 'Tanggal awal dan akhir ikut dihitung. CAC = total biaya ÷ total omzet. Retur % = nilai retur ÷ omzet kotor. Angka 0 pada baris yang tersedia dihitung sebagai 0; data yang tidak tersedia ditandai. Hari berjalan bisa belum lengkap.' }));
    pg.el.appendChild(panel); pg.el.appendChild(result);
    var form = h('form', { class: 'panel' }), formGrid = h('div', { class: 'ev-grid' });
    form.appendChild(h('h2', { text: 'Catatan evaluasi' })); form.appendChild(snapLabel);
    fields.title = input('Judul *', 'title', 'text', formGrid, { required: true });
    fields.date = input('Tanggal evaluasi *', 'date', 'date', formGrid, { required: true });
    fields.author = input('Oleh *', 'author', 'text', formGrid, { required: true, maxlength: 120 });
    fields.deadline = input('Deadline', 'deadline', 'date', formGrid);
    fields.status = select('Status', [['Belum dikerjakan','Belum dikerjakan'],['Proses','Proses'],['Selesai','Selesai']], formGrid);
    form.appendChild(formGrid);
    fields.evaluation = input('Evaluasi / temuan *', 'evaluation', 'textarea', form, { required: true, rows: 3 });
    var saveBtn = h('button', { type: 'submit', class: 'btn', text: 'Simpan evaluasi' });
    var newBtn = h('button', { type: 'button', class: 'btn', text: 'Catatan baru', onclick: function () { reset(); say('Catatan baru. Jalankan Bandingkan untuk memilih konteksnya.'); } });
    form.appendChild(h('div', { class: 'filters' }, saveBtn, newBtn)); form.appendChild(msg);
    form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
    pg.el.appendChild(form);
    var histPanel = h('section', { class: 'panel' });
    histPanel.appendChild(h('div', { class: 'filters' }, h('h2', { text: 'Riwayat evaluasi' }),
      h('button', { type: 'button', class: 'btn', text: 'Muat riwayat', onclick: refreshHistory })));
    var historySearch = input('Cari judul atau pembuat', 'search', 'text', histPanel);
    historySearch.addEventListener('input', renderHistory);
    histPanel.appendChild(historyBox); pg.el.appendChild(histPanel);
    function reset() {
      editing = null; snapshot = null; requestId = '';
      Object.keys(fields).forEach(function (k) { fields[k].value = ''; });
      fields.date.value = evToday(); fields.status.value = 'Belum dikerjakan';
      saveBtn.textContent = 'Simpan evaluasi'; snapLabel.textContent = 'Belum ada hasil compare yang dipilih.'; clear(result);
    }
    function setSnapLabel() {
      snapLabel.textContent = (editing ? 'Mengedit catatan. Snapshot awal tetap tersimpan: ' : 'Snapshot yang akan disimpan: ') +
        (snapshot.mode === 'double' ? 'Tanggal kembar 12 bulan' : 'Range bebas') + ' · ' + MP_CH[snapshot.channel] + ' · ' + evStoreName(snapshot.store) +
        ' · omzet ' + snapshot.basis + ' · dihitung ' + new Date(snapshot.computedAt).toLocaleString('id-ID') +
        '. Perubahan filter berlaku setelah klik Bandingkan.';
    }
    function compare() {
      try {
        if (busy) return;
        if (editing) { say('Klik Catatan baru untuk membuat perbandingan baru. Snapshot catatan lama tetap disimpan.'); return; }
        if (!Z.DATA) throw new Error('Data belum tersedia.');
        syncStoreOptions(true);
        if (filters.store.value==='all' && !Z.DATA.marketplace) throw new Error('Data Marketplace belum tersedia.');
        var index = Z.DATA.marketplace?evIndex():{}, periods = [], mode = filters.mode.value;
        function period(a,b){return filters.store.value==='all'?evPeriod(a,b,filters.channel.value,filters.basis.value,index):evStorePeriod(a,b,filters.store.value,filters.basis.value);}
        if (mode === 'range') {
          pickerA.validate(); if (compareMode.value === 'custom') pickerB.validate();
          periods.push(period(filters.aStart.value, filters.aEnd.value));
          periods.push(period(filters.bStart.value, filters.bEnd.value));
        } else {
          if (!/^\d{4}-\d{2}$/.test(filters.anchor.value)) throw new Error('Pilih bulan akhir.');
          var anchor = evParse(filters.anchor.value + '-01');
          for (var i = 11; i >= 0; i--) {
            var date = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - i, 1));
            date.setUTCDate(date.getUTCMonth() + 1);
            var key = evIso(date);
            periods.push(period(key, key));
          }
        }
        snapshot = { schema: 1, mode: mode, channel: filters.channel.value, basis: filters.basis.value,
          computedAt: new Date().toISOString(), sourceGeneratedAt: Z.DATA.generatedAt, periods: periods,
          store:filters.store.value,costLabel:periods[0].source==='store-variant'?'Biaya varian':'Total biaya' };
        snapshot.analysis=evAnalyse(snapshot);
        requestId = ''; drawSnapshot(); setSnapLabel(); say('Perbandingan siap. Lengkapi catatan lalu klik Simpan evaluasi.');
        if (!fields.title.value) fields.title.value = mode === 'double' ? 'Evaluasi Double Date 12 Bulan Terakhir' : 'Evaluasi ' + periods[0].start + '–' + periods[0].end + ' vs ' + periods[1].start + '–' + periods[1].end;
      } catch (e) { say(e.message); }
    }
    function drawSnapshot() {
      clear(result); if (!snapshot) return;
      var ps = snapshot.periods, panel = h('section', { class: 'panel' });
      panel.appendChild(h('h2', { text: 'Hasil perbandingan · omzet ' + snapshot.basis + ' · ' + MP_CH[snapshot.channel] + ' · ' + evStoreName(snapshot.store) }));
      function value(p, k, fmt) { return p.available && p.metrics[k] != null ? fmt(p.metrics[k]) : 'Tidak tersedia'; }
      var specs = [[snapshot.costLabel||'Total biaya','biaya',rpFull],['Biaya iklan','iklan',rpFull],['Biaya platform','platform',rpFull],['Biaya non-iklan','nonIklan',rpFull],['Omzet','omzet',rpFull],['CAC','cac',pct],['Nilai retur','retur',rpFull],
        ['Paket retur','paket',f0],['Botol retur','botol',f0],['Retur %','returPct',pct],
        ['Rata-rata omzet / hari tersedia','avgOmzet',rpFull],['Rata-rata biaya / hari tersedia','avgBiaya',rpFull]];
      var table = h('table', { class: 'narrow wide' });
      if (snapshot.mode === 'range') {
        var a = ps[0], b = ps[1];
        table.appendChild(h('thead', null, h('tr', null, ['Metrik','Periode A','Periode B','A − B'].map(function (x) { return th(x); }))));
        var rows = specs.map(function (sp) {
          var av = a.metrics[sp[1]], bv = b.metrics[sp[1]], delta = '–';
          if (a.available && b.available && av != null && bv != null) {
            delta = sp[1] === 'cac' || sp[1] === 'returPct' ? f2((av - bv) * 100) + ' poin persen' :
              sp[2](av - bv) + (bv > 0 ? ' (' + growthText(av / bv - 1) + ')' : ' (basis B nol/tidak positif)');
          }
          return h('tr', null, h('td', { text: sp[0] }), h('td', { text: value(a,sp[1],sp[2]) }), h('td', { text: value(b,sp[1],sp[2]) }), h('td', { text: delta, class:delta==='–'?'ev-neutral':evGrowthClass(av-bv) }));
        }); table.appendChild(h('tbody', null, rows));
      } else {
        table.appendChild(h('thead', null, h('tr', null, ['Tanggal',snapshot.costLabel||'Total biaya','Biaya iklan','Biaya platform','Biaya non-iklan','Omzet','CAC','Retur','Retur %','Growth biaya','Growth omzet','Data'].map(function (x) { return th(x); }))));
        table.appendChild(h('tbody', null, ps.map(function (p,idx) { return h('tr', null, h('td', { text: p.start }),
          ['biaya','iklan','platform','nonIklan','omzet','cac','retur','returPct'].map(function (k) { return h('td', { text: value(p,k,k === 'cac' || k === 'returPct' ? pct : rpFull) }); }),
          ['biaya','omzet'].map(function(k){var prev=ps[idx-1],v=prev&&prev.available&&p.available&&p.metrics[k]!=null&&prev.metrics[k]>0?p.metrics[k]/prev.metrics[k]-1:null;
            return h('td',{text:v==null?'–':growthText(v),class:v==null?'ev-neutral':evGrowthClass(v)});}),
          h('td', { text: p.complete ? 'Tersedia' : 'Belum lengkap' })); })));
      }
      panel.appendChild(h('div', { class: 'tscroll' }, table));
      ps.forEach(function (p, i) {
        panel.appendChild(h('p', { class: 'p-sub', text: (snapshot.mode === 'range' ? 'Periode ' + (i ? 'B' : 'A') + ': ' : '') +
          p.start + ' – ' + p.end + ' · ' + p.available + '/' + p.days + ' hari tersedia' + (!p.complete ? ' · DATA BELUM LENGKAP / MASIH SEMENTARA, angka belum final.' : '') }));
      });
      if (ps.some(function (p) { return !p.complete; })) panel.appendChild(h('p', { class: 'notice', text: 'Perbandingan dengan data belum lengkap belum mewakili periode penuh. Tanggal yang tidak tersedia tidak dianggap penjualan nol. Data hari berjalan atau setelah hari penjualan terakhir masih sementara.' }));
      if (snapshot.mode === 'range' && ps[0].days !== ps[1].days) panel.appendChild(h('p', { class: 'notice', text: 'Jumlah hari berbeda. Gunakan rata-rata harian bersama total untuk menilai performa.' }));
      var warns = [];
      ps.forEach(function (p) { (p.warnings || []).forEach(function (w) { if (warns.indexOf(w) < 0) warns.push(w); }); });
      warns.forEach(function (w) { panel.appendChild(h('p', { class: 'notice', text: w })); });
      result.appendChild(panel);
      result.appendChild(h('p',{class:'p-note',text:'Warna growth menunjukkan arah angka: positif hijau, negatif merah. Biaya atau CAC yang naik belum tentu baik; baca analisis efisiensinya. Growth tanggal kembar dibandingkan baris tepat sebelumnya.'}));
      result.appendChild(evChart(snapshot));
      var analysis=snapshot.analysis||evAnalyse(snapshot);
      var ap=h('section',{class:'panel'},h('h2',{text:'Analisis otomatis'}),h('h3',{text:analysis.title}));
      analysis.points.forEach(function(t){ap.appendChild(h('p',{class:'p-sub',text:t}));});
      ap.appendChild(h('h3',{text:'Saran pemeriksaan'}));
      ap.appendChild(h('ul',null,analysis.suggestions.map(function(t){return h('li',{text:t});})));
      ap.appendChild(h('p',{class:'p-note',text:'Aturan: perubahan omzet per hari di atas ±1% dianggap berubah; kenaikan CAC di atas 0,1 poin persen dianggap memburuk. Rekomendasi tidak menjalankan perubahan anggaran otomatis.'}));
      if(!editing)ap.appendChild(h('button',{type:'button',class:'btn',text:'Gunakan analisis sebagai catatan',onclick:function(){
        fields.evaluation.value=[analysis.title].concat(analysis.points,analysis.suggestions).join('\n');say('Analisis dimasukkan ke catatan. Bisa diedit sebelum disimpan.');
      }}));
      result.appendChild(ap);
    }
    function save() {
      if (busy) return;
      if (!snapshot) { say('Jalankan Bandingkan terlebih dahulu.'); return; }
      var payload = { snapshot: snapshot };
      Object.keys(fields).forEach(function (k) { payload[k] = fields[k].value; });
      if (!payload.title.trim() || !payload.author.trim() || !payload.evaluation.trim()) { say('Judul, evaluasi, dan oleh wajib diisi.'); return; }
      if (editing) { payload.id = editing.id; payload.version = editing.version; }
      else { requestId = requestId || (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'ev-' + Date.now() + '-' + Math.random().toString(36).slice(2)); payload.requestId = requestId; }
      busy = true; saveBtn.disabled = true; newBtn.disabled = true; say('Menyimpan...');
      rpc('saveEvaluation', payload, function (saved) {
        busy = false; saveBtn.disabled = false; newBtn.disabled = false;
        editing = saved; snapshot = saved.snapshot; saveBtn.textContent = 'Simpan perubahan'; setSnapLabel();
        say('Evaluasi berhasil tersimpan.'); refreshHistory();
      });
    }
    function refreshHistory() {
      historyBox.textContent = 'Memuat riwayat...';
      rpc('getEvaluations', null, function (items) { historyItems = items; historyLoaded = true; renderHistory(); });
    }
    function renderHistory() {
      clear(historyBox); var q = historySearch.value.toLowerCase();
      var items = historyItems.filter(function (x) { return [x.title,x.author,x.status].join(' ').toLowerCase().indexOf(q) >= 0; });
      if (!items.length) { historyBox.textContent = 'Belum ada catatan yang cocok.'; return; }
      var t = h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, ['Tanggal','Judul','Oleh','Deadline','Status',''].map(function (x) { return th(x); }))));
      t.appendChild(h('tbody', null, items.map(function (x) {
        return h('tr', null, h('td', { text: x.date }), h('td', { text: x.title }), h('td', { text: x.author }),
          h('td', { text: x.deadline || '–' }), h('td', { text: x.status }),
          h('td', null, h('button', { type: 'button', class: 'btn', text: 'Buka / edit', onclick: function () {
            if (busy) return;
            editing = x; snapshot = x.snapshot;
            Object.keys(fields).forEach(function (k) { fields[k].value = x[k] || ''; });
            saveBtn.textContent = 'Simpan perubahan'; setSnapLabel(); drawSnapshot(); say('Catatan dibuka. Snapshot angka tetap seperti saat pertama disimpan.');
            form.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } })));
      }))); historyBox.appendChild(h('div', { class: 'tscroll' }, t));
    }
    var defaultsSet = false;
    pg.render = function () {
      syncStoreOptions(false);
      if (!defaultsSet && Z.DATA && Z.DATA.marketplace && Z.DATA.marketplace.months.length) {
        var m = Z.DATA.marketplace.months[0], day = Math.max(1, m.lastDay), end = m.key + '-' + String(day).padStart(2,'0');
        filters.aStart.value = m.key + '-01'; filters.aEnd.value = end;
        var prev = new Date(Date.UTC(m.year, m.month - 2, 1)), pk = evIso(prev).slice(0,7);
        var max = new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth()+1,0)).getUTCDate();
        filters.bStart.value = pk + '-01'; filters.bEnd.value = pk + '-' + String(Math.min(day,max)).padStart(2,'0');
        pickerA.set(filters.aStart.value,filters.aEnd.value);
        syncCompareRange();
        filters.anchor.value = m.key; defaultsSet = true;
      }
      if (!defaultsSet) {
        var today=evToday();pickerA.set(today.slice(0,7)+'-01',today);filters.anchor.value=today.slice(0,7);defaultsSet=true;
      }
      if (!historyLoaded) { historyLoaded = true; refreshHistory(); }
    };
    reset(); return pg;
  })();
  pages.evaluasi = evalPage;
})(window.ZymunoApp);
