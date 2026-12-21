/* Shopee performance — report calculations never send requests. */
(function (Z) {
  'use strict';
  const {h, clear, f0, f2, pct, rpFull:money, rpShort:short} = Z;
  const labels = {orders:'Pesanan',ads:'Iklan',returns:'Retur',livestream:'Live',video:'Video'};
  const keys = Object.keys(labels);
  const day = 86400000;
  const iso = t => new Date(t).toISOString().slice(0,10);
  const shift = (d,n) => iso(Date.parse(d)+n*day);
  const length = (a,b) => (Date.parse(b)-Date.parse(a))/day+1;
  const valid = d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && iso(d) === d;
  const display = d => new Date(d).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric', timeZone:'UTC'});
  const num = v => Number.isFinite(+v) ? +v : 0;
  const sum = (rows,key) => rows.reduce((a,r)=>a+num(r[key]),0);
  const ratio = (a,b) => b > 0 ? a/b : null;
  const fmt = (v,fn) => v == null ? '—' : fn(v);
  const rate = v => fmt(v,x=>pct(x,1));
  const mult = v => fmt(v,x=>f2(x)+'×');
  const card = (...children) => h('section',{class:'panel spm-card'},...children);
  const note = text => h('p',{class:'p-sub',text});
  const head = text => h('h2',{text});
  const opt = (value,text) => h('option',{value,text});
  const field = (label,control) => h('label',{},label,control);
  const same = (a,b) => a.size === b.size && [...a].every(k=>b.has(k));
  function totals(data) {
    const {orders:o,ads:a,livestream:l,video:v,returns:r} = data;
    const orders = sum(o,'seller_orders')+sum(o,'fbs_orders');
    const omzet = sum(o,'seller_omzet')+sum(o,'fbs_omzet');
    const spend = sum(a,'expense'), adsGmv = sum(a,'broad_gmv');
    const clicks = sum(a,'clicks'), impressions = sum(a,'impression'), conversions = sum(a,'orders');
    const cancel = sum(o,'cancelled_orders'), unpaid = sum(o,'unpaid_orders');
    const match = o.length && a.length && same(...[o,a].map(rows=>new Set(rows.map(x=>x.shop_id+'|'+x.date))));
    const minutes = sum(l,'duration_min');
    return {
      omzet:o.length?omzet:null, orders:o.length?orders:null, aov:ratio(omzet,orders),
      cancel:ratio(cancel,orders+cancel+unpaid), fbs:ratio(sum(o,'fbs_orders'),orders),
      sellerAOV:ratio(sum(o,'seller_omzet'),sum(o,'seller_orders')),
      fbsAOV:ratio(sum(o,'fbs_omzet'),sum(o,'fbs_orders')),
      spend:a.length?spend:null, adsGmv:a.length?adsGmv:null, roas:ratio(adsGmv,spend),
      acos:ratio(spend,adsGmv), tacos:match?ratio(spend,omzet):null,
      ctr:ratio(clicks,impressions), cpc:ratio(spend,clicks), cpo:ratio(spend,conversions),
      cpm:ratio(spend*1000,impressions), cvr:ratio(conversions,clicks), adAOV:ratio(adsGmv,conversions),
      live:l.length?sum(l,'gmv'):null, hourly:l.every(x=>num(x.duration_min)>0)?ratio(sum(l,'gmv')*60,minutes):null,
      video:v.length?sum(v,'gmv'):null, perK:ratio(sum(v,'gmv')*1000,sum(v,'views')),
      returns:r.length || null, refund:sum(r.filter(x=>x.category==='refund'),'refund_amount')
    };
  }
  function scoped(data,shop,from,to) {
    return Object.fromEntries(keys.map(k=>[k,data[k].filter(x=>(shop==='all'||x.shop_id===shop) && x.date>=from && x.date<=to)]));
  }
  function ranking(rows) {
    const map = new Map();
    for (const r of rows) {
      for (const p of Array.isArray(r.sku_json)?r.sku_json:[]) {
        const id = JSON.stringify([r.shop_id,p.item_id,p.sku||p.product_name]);
        if (!map.has(id)) map.set(id,{id,name:p.product_name,sku:p.sku,shop:r.shop_name,units:0,orders:0,fbs:0,gmv:0});
        const item=map.get(id);
        item.gmv+=num(p.seller_omzet)+num(p.fbs_omzet);
        item.units+=num(p.seller_qty)+num(p.fbs_qty);
        item.orders+=num(p.seller_orders)+num(p.fbs_orders);
        item.fbs+=num(p.fbs_orders);
      }
    }
    return [...map.values()].sort((a,b)=>b.gmv-a.gmv);
  }
  async function load(hy,demo) {
    const session = hy.getSession();
    const data = {failures:[],sources:{},campaigns:[],demo,session:session.token};
    const shops = new Map();
    await Promise.all(keys.map(async k=>{
      data[k]=[];
      try {
        const res = await hy.readMarketingArchive(k,demo);
        const seen = new Set();
        for (const raw of res.items) {
          const date = String(raw.date||'').slice(0,10);
          if (!valid(date)) { data.invalid = true; continue; }
          const shop_id = String(raw.shop_id || 'manual');
          const shop_name = raw.shop_name || 'Toko '+shop_id;
          const id = ['orders','ads'].includes(k)?shop_id+'|'+date:(raw.id && shop_id+'|'+raw.id);
          if (id && seen.has(id)) continue;
          if (id) seen.add(id);
          shops.set(shop_id,{shop_id,shop_name});
          data[k].push({...raw,shop_id,shop_name,date});
          if (!data.latest || date>data.latest) data.latest=date;
        }
        data.sources[k] = {source:res.source,lastSync:res.lastSync};
        if (k==='ads') data.campaigns=res.campaigns||[];
      } catch (_) { data.failures.push(labels[k]); }
    }));
    data.shops=[...shops.values()].sort((a,b)=>a.shop_name.localeCompare(b.shop_name));
    return data;
  }
  function table(headers,rows,empty='Belum ada data pada periode ini.') {
    if (!rows.length) return note(empty);
    return h('div',{class:'spm-scroll'},h('table',{class:'narrow'},
      h('thead',{},h('tr',{},headers.map(text=>h('th',{text})))),
      h('tbody',{},rows.map(row=>h('tr',{},row.map(cell=>h('td',{},cell)))))));
  }
  function delta(v,b) {
    if (v==null || b==null) return '—';
    if (b===0) return v===0?'Tetap':'Basis nol';
    return (v>b?'+':'')+rate((v-b)/Math.abs(b));
  }
  function metrics(list,a,b,comparable) {
    return h('div',{class:'spm-grid'},list.map(([key,label,format,source])=>{
      const ok = comparable[source] && a[key]!=null && b[key]!=null;
      return h('div',{class:'spm-kpi'},h('span',{text:label}),
        h('strong',{title:fmt(a[key],format===short?money:format),text:fmt(a[key],format)}),
        h('small',{text:ok?delta(a[key],b[key])+' · dari '+fmt(b[key],format):'Tanpa pembanding'}));
    }));
  }
  function coverage(rows,days) {
    const shops = new Set(rows.map(x=>x.shop_id));
    return rows.length>0 && rows.length===days*shops.size ? shops : new Set();
  }
  function compare(a,b,days) {
    const result={};
    for(const k of ['orders','ads']) {
      const shops=coverage(a[k],days);
      result[k]=!!shops.size && same(shops,coverage(b[k],days));
    }
    result.both=result.orders && result.ads;
    return result;
  }
  function periods(from,to,kind) {
    const n=length(from,to);
    if(kind==='monthly') {
      const m=shift(from.slice(0,7)+'-01',-1);
      const prev=d=>m.slice(0,8)+String(Math.min(+m.slice(-2),+d.slice(-2))).padStart(2,'0');
      return [prev(from),prev(to)];
    }
    return [shift(from,-n),shift(from,-1)];
  }

  Z.shopeePerformance = function(root) {
    let data,shop,tab='Ringkasan',target=0;
    const preset=h('select',{class:'sel'},opt('month','Bulan data terakhir'),opt('1','Hari terakhir'),
      ...[7,14,30].map(n=>opt(String(n),n+' hari terakhir')),opt('custom','Rentang khusus'));
    const from=h('input',{type:'date'}),to=h('input',{type:'date'});
    const comparison=h('select',{class:'sel'},opt('prior','Periode sebelumnya'),opt('monthly','Tanggal sama bulan lalu'));
    const goal=h('input',{type:'number',min:'0.01',step:'0.1',placeholder:'Mis. 4',class:'spm-goal'});
    const main=h('div',{class:'spm-body'}),tabs=h('div',{class:'spm-tabs'});
    const controls=h('div',{class:'spm-controls'},field('Rentang',preset),field('Mulai',from),field('Sampai',to),
      field('Bandingkan',comparison),field('Target ROAS ×',goal));
    for (const text of ['Ringkasan','Iklan','Produk','Insight']) {
      tabs.append(h('button',{type:'button',text,onclick:()=>{tab=text;render();}}));
    }
    function dates() {
      const activePreset=preset.value;
      if (activePreset!=='custom') {
        to.value=data.latest;
        from.value=activePreset==='month'?data.latest.slice(0,8)+'01':shift(data.latest,1-Number(activePreset));
      }
      render();
    }
    preset.onchange=dates;
    from.onchange=to.onchange=()=>{preset.value='custom';dates();};
    comparison.onchange=render;
    goal.oninput=()=>{target=Math.max(0,num(goal.value));render();};
    function render() {
      if (!data || !data.latest) return;
      clear(main);
      for (const btn of tabs.children) btn.setAttribute('aria-pressed',String(btn.textContent===tab));
      const start=from.value,end=to.value;
      if(!valid(start)||!valid(end)||start>end) return main.append(note('Pilih tanggal awal dan akhir yang valid.'));
      if(comparison.value==='monthly' && start.slice(0,7)!==end.slice(0,7)) {
        return main.append(note('Untuk perbandingan bulan lalu, pilih rentang dalam satu bulan.'));
      }
      const [p,q]=periods(start,end,comparison.value);
      const n=length(start,end);
      const cur=scoped(data,shop,start,end),prev=scoped(data,shop,p,q);
      const a=totals(cur),b=totals(prev);
      const ok=length(p,q)===n?compare(cur,prev,n):{};
      const products=ranking(cur.orders);
      const lastMonth=end.slice(0,7);
      const names=new Map(data.shops.map(s=>[s.shop_id,s.shop_name]));
      const campaigns=data.campaigns.filter(c=>c.month===lastMonth && (shop==='all'||String(c.shop_id)===shop))
        .map(c=>({...c,roas:ratio(num(c.broad_gmv),num(c.expense))})).sort((x,y)=>num(y.expense)-num(x.expense));
      main.append(note(display(start)+' – '+display(end)+' dibanding '+display(p)+' – '+display(q)+
        '. Rentang cepat berakhir pada tanggal arsip terbaru, '+display(data.latest)+'.'));
      const warnings=[];
      const absent = ['orders','ads'].filter(k=>!cur[k].length).map(k=>labels[k]);
      if (absent.length) warnings.push('Tidak ada baris untuk filter ini · '+absent.join(', ')+'.');
      const incomplete = ['orders','ads'].filter(k=>cur[k].length && !coverage(cur[k],n).size).map(k=>labels[k]);
      if (incomplete.length) warnings.push('Total parsial · '+incomplete.join(', ')+'.');
      if (data.invalid) warnings.push('Baris tanpa tanggal valid dilewati.');
      if (!ok.orders || !ok.ads) warnings.push('Perbandingan hanya tampil bila tanggal dan toko lengkap di kedua periode. Total tetap mengikuti baris yang tersedia.');
      if (a.spend!==null && a.omzet!==null && a.tacos===null) warnings.push('TACOS perlu omzet positif dan pasangan toko–tanggal yang sama.');
      if (warnings.length) main.append(h('div',{class:'spm-warning',text:warnings.join(' ')}));
      const catalog=[
        ['omzet','Omzet pesanan',short,'orders'],['orders','Pesanan valid',f0,'orders'],['aov','Nilai per pesanan',short,'orders'],
        ['cancel','Porsi pembatalan',rate,'orders'],['spend','Biaya iklan',short,'ads'],['roas','ROAS broad',mult,'ads'],
        ['acos','ACOS',rate,'ads'],['tacos','TACOS',rate,'both']
      ];
      if (tab==='Ringkasan') {
        main.append(metrics(catalog,a,b,ok));
        const rows=data.shops.filter(s=>shop==='all'||s.shop_id===shop).map(s=>{
          const t=totals(scoped(cur,s.shop_id,start,end));
          return {name:s.shop_name,t};
        }).sort((x,y)=>num(y.t.omzet)-num(x.t.omzet));
        main.append(card(head('Performa per toko'),table(['Toko','Omzet','Pesanan','AOV','FBS','Batal','Iklan','ROAS','TACOS'],
          rows.map(({name,t})=>[name,fmt(t.omzet,money),fmt(t.orders,f0),fmt(t.aov,money),rate(t.fbs),rate(t.cancel),fmt(t.spend,money),mult(t.roas),rate(t.tacos)])),
          note('Omzet termasuk pesanan dalam proses. Porsi batal dihitung dari pesanan valid, batal dan belum dibayar. FBS adalah porsi pesanan gudang Shopee.')));
        const dates=[...new Set([...cur.orders,...cur.ads].map(x=>x.date))].sort().reverse();
        const byDate = new Map(dates.map(d => [d, {orders:[],ads:[],returns:[],livestream:[],video:[]}]));
        for (const k of ['orders','ads']) for (const row of cur[k]) byDate.get(row.date)[k].push(row);
        const daily=dates.map(d=>[d,totals(byDate.get(d))]);
        const max=Math.max(1,...daily.map(([,t])=>num(t.omzet)));
        main.append(card(head('Tren harian'),table(['Tanggal','Omzet pesanan','Pesanan','Biaya iklan','ROAS','TACOS'],
          daily.map(([d,t])=>[display(d),h('div',{class:'spm-bar',style:'--fill:'+100*num(t.omzet)/max+'%'},fmt(t.omzet,money)),
            fmt(t.orders,f0),fmt(t.spend,money),mult(t.roas),rate(t.tacos)]))));
        main.append(card(head('Live, video dan retur'),table(['GMV Live','GMV per jam','GMV Video','GMV / 1.000 tayangan','Kasus retur & refund','Nominal refund tercatat'],
          [[fmt(a.live,money),fmt(a.hourly,money),fmt(a.video,money),fmt(a.perK,money),fmt(a.returns,f0),a.returns?money(a.refund):'—']]),
          note('GMV iklan, live dan video dapat tumpang tindih. Nilainya tidak ditambahkan ke omzet. Video mengikuti tanggal pada arsip, bukan tanggal tiap transaksi.')));
      }
      if (tab==='Iklan') {
        main.append(metrics([['adsGmv','Broad GMV',short,'ads'],['ctr','CTR',rate,'ads'],['cpc','CPC',money,'ads'],['cvr','Konversi klik',rate,'ads'],
          ['cpo','Biaya per pesanan',money,'ads'],['cpm','CPM',money,'ads'],['adAOV','AOV iklan',money,'ads'],catalog[5]],a,b,ok));
        const spent=sum(campaigns,'expense');
        const zero=campaigns.filter(c=>num(c.orders)===0 && c.expense>0);
        main.append(card(head('Evaluasi kampanye · '+lastMonth),
          note('Arsip kampanye tersedia per bulan. Tabel memakai bulan tanggal akhir, tidak mengikuti filter harian. Cakupan dapat parsial dan dibatasi 60 kampanye per toko.'),
          note(target?'Target evaluasi '+mult(target)+' · tidak mengubah anggaran.':'Isi target ROAS sesuai margin untuk menilai kampanye.'),
          ...(campaigns.length?[note('Biaya tanpa pesanan tercatat · '+money(sum(zero,'expense'))+' dari '+money(spent)+' biaya kampanye yang ditampilkan.')]:[]),
          table(['Kampanye','Toko','Biaya','Porsi','Broad GMV','Order','ROAS','Evaluasi'],
            campaigns.map(c=>[c.ad_name||c.campaign_id,names.get(String(c.shop_id))||c.shop_id,money(c.expense),rate(ratio(c.expense,spent)),
              money(c.broad_gmv),f0(c.orders),mult(c.roas),c.roas==null?'Tanpa biaya':!num(c.orders)?'Periksa atribusi':!target?'Isi target':c.roas<target?'Di bawah target':'Mencapai target']))));
      }
      if (tab==='Produk') {
        const old=new Map(ranking(prev.orders).map(x=>[x.id,x]));
        main.append(metrics([['sellerAOV','AOV gudang sendiri',money,'orders'],['fbsAOV','AOV FBS',money,'orders'],
          ['fbs','Porsi pesanan FBS',rate,'orders'],catalog[3]],a,b,ok),
          card(head('Peringkat produk berdasarkan omzet'),
            note('Unit mengikuti jumlah item, bukan isi botol per paket. Pesanan dengan beberapa SKU dapat muncul di lebih dari satu baris.'),
            table(['Produk','SKU','Toko','Unit','Pesanan','Porsi FBS','Omzet','Kontribusi','Perubahan'],
              products.map(x=>[x.name,x.sku||'—',x.shop,f0(x.units),f0(x.orders),rate(ratio(x.fbs,x.orders)),money(x.gmv),
                rate(ratio(x.gmv,a.omzet)),ok.orders?delta(x.gmv,old.get(x.id)?.gmv):'—']))));
      }
      if (tab==='Insight') {
        const notes=[];
        if (ok.orders && b.omzet>0) notes.push(['Omzet '+delta(a.omzet,b.omzet),'Pesanan '+delta(a.orders,b.orders)+' · AOV '+delta(a.aov,b.aov)+'. Periksa perubahan komposisi paket dan volume pesanan.']);
        if (ok.ads && a.roas!=null && b.roas!=null) notes.push(['ROAS '+mult(b.roas)+' → '+mult(a.roas),'CPC '+delta(a.cpc,b.cpc)+' · konversi klik '+delta(a.cvr,b.cvr)+'. Bandingkan biaya traffic dan konversi sebelum mengubah anggaran.']);
        if (products.length) notes.push(['Produk dengan omzet tertinggi',products[0].name+' · '+products[0].shop+' · '+money(products[0].gmv)+'. Cek ketersediaan stok sebelum menambah promosi.']);
        const noSales=cur.ads.filter(x=>x.expense>0 && Number(x.orders)===0);
        if(noSales.length) notes.push(['Biaya tanpa pesanan · '+money(sum(noSales,'expense')),noSales.length+' baris toko per hari. Periksa jeda atribusi sebelum menghentikan iklan.']);
        if(target && a.roas!=null) notes.push([a.roas<target?'ROAS di bawah target':'Target ROAS tercapai',mult(a.roas)+' dibanding '+mult(target)+'. Buka Iklan untuk mengecek kontribusi per kampanye.']);
        if (target) {
          const under = campaigns.filter(c=>c.roas!=null && c.roas<target && c.orders>0);
          if (under.length) {
            const lead=under[0];
            notes.push(['Prioritas evaluasi · '+lastMonth,lead.ad_name+' · '+(names.get(String(lead.shop_id))||lead.shop_id)+
              ' memiliki biaya terbesar di bawah target ROAS. Biaya '+money(lead.expense)+' · ROAS '+mult(lead.roas)+
              '. Periksa penawaran dan konversi. Angka kampanye berasal dari arsip bulanan, bukan rentang harian.']);
          }
        }
        if (ok.orders) {
          const before=new Map(ranking(prev.orders).map(x=>[x.id,x]));
          const losses=products.filter(x=>before.has(x.id)).map(x=>({...x,loss:before.get(x.id).gmv-x.gmv})).sort((x,y)=>y.loss-x.loss);
          const worst=losses[0];
          if (worst && worst.loss>0) notes.push(['Penurunan SKU terbesar yang tercatat',worst.name+' · '+worst.shop+
            ' turun '+money(worst.loss)+'. Cek stok dan perubahan promosi untuk SKU yang ada di kedua periode.']);
        }
        if(a.returns) notes.push(['Retur dan refund',f0(a.returns)+' kasus dalam arsip. Cocokkan dengan tanggal pesanan asal sebelum menghitung tingkat retur.']);
        if (!notes.length) main.append(note('Belum ada cukup data untuk menyusun rekomendasi.'));
        for(const [title,body] of notes) main.append(card(head(title),note(body)));
      }
      main.append(h('details',{class:'panel'},h('summary',{text:'Cakupan dan sumber data'}),
        table(['Sumber','Arsip','Baris periode','Hari tercatat','Terakhir sinkron'],
          keys.map(k=>[labels[k],data.sources[k]?.source||'Gagal',f0(cur[k].length),new Set(cur[k].map(x=>x.date)).size+' / '+n,
            data.sources[k]?.lastSync?new Date(data.sources[k].lastSync).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB':'—'])),
        note('Tanda — berarti tidak ada baris atau pembagi tidak valid. Hari tanpa aktivitas bisa tidak memiliki baris. Tanggal sinkronisasi berlaku per sumber, bukan per toko.')));
    }
    return {load,range:()=>[from.value,to.value],ready:hy=>!!data && data.session===hy.getSession()?.token,
      clear(){data=null;clear(root);},
      filter(id){shop=id;render();},
      show(next,id){
        data=next;shop=id;clear(root);
        if (!data.latest && data.failures.length===keys.length) return root.append(card(head('Koneksi arsip gagal'),note('Periksa akses dan versi Worker untuk /api/shopee/archive. Tidak ada sinkronisasi otomatis.')));
        if (!data.latest) return root.append(card(head('Arsip belum tersedia'),note('Pilih sumber data dari menu API Shopee. Admin dapat menjalankan Sync Shopee atau mengunggah laporan.')));
        root.append(controls,tabs,main);
        dates();
      }};
  };
})(window.ZymunoApp);
