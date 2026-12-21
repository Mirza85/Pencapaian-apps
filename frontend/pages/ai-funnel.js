/* AI Center: read only the same daily rows shown in the dashboard. */
(function(Z){
  'use strict';
  const day=86400000;
  const stamp=(ym,d)=>ym+'-'+String(d).padStart(2,'0');
  const sum=(rows,k)=>rows.reduce((a,x)=>a+x[k],0);
  const total=(rows,k)=>rows.length&&rows.every(r=>Number.isFinite(r[k]))?sum(rows,k):null;
  const ratio=(a,b)=>Number.isFinite(a)&&b>0?+(a/b).toFixed(4):null;
  const compact=(columns,rows)=>({kolom:columns,baris:rows.map(r=>columns.map(k=>r[k]??null))});
  const tp=()=>Z.DATA?.tinjauanProduk?.length?Z.DATA.tinjauanProduk:window.ZymunoHybrid.getTinjauanLocal?.()||[];
  const shopKey=x=>[x.kanal,x.storeId||x.storeName].join('/');
  const shopTitle=x=>(x.storeName||x.storeId)+' ('+x.kanal+')';
  Z.trafficStores=()=>[...new Map(tp().map(x=>[shopKey(x),shopTitle(x)])).entries()];
  const fields={
    ak:['iklan','biaya','lead','closing','botol','gOmzet','nOmzet'],
    mp:['iklan','platform','nonIklan','biaya','gClosing','nClosing','gOmzet','rValue','nOmzet'],
    crm:['biaya','closing','botol','omzet']
  };
  const trafficFields=['pengunjungProduk','halamanDilihat','klikPencarian','pengunjungKeranjang','melihatTanpaMembeli','pembeliDibuat','pembeliSiapDikirim','produkKeranjang','konversiDibuat'];
  const num=n=>n==null?'—':n.toLocaleString('id-ID',{maximumFractionDigits:2});
  function entry(id,seg,inside){
    const rows=[];
    for(const m of Z.monthsOf(id)||[]){
      if(id!=='mp'&&seg!=='total'&&!m.variants?.[seg])continue;
      for(const x of Z.rowsOf(id,m,seg)){
        const date=stamp(m.key,x.d);
        if(!inside(date)||!fields[id].some(k=>Number.isFinite(x[k])&&x[k]!==0))continue;
        const r={date};
        for(const k of fields[id]){
          const sales=!['biaya','iklan','platform','nonIklan','lead'].includes(k);
          r[k]=sales&&x.d>m.lastDay?null:x[k];
          if(id==='mp'&&!m.breakdown&&['iklan','platform','nonIklan'].includes(k))r[k]=null;
        }
        if(id==='mp'){
          // A return can be posted even when there were no new paid orders that day.
          if(x.d>m.lastDay && Number.isFinite(x.rValue) && x.rValue!==0){
            r.gOmzet=x.gOmzet;
            r.rValue=x.rValue;
          }
          r.nOmzet=Number.isFinite(r.gOmzet)&&Number.isFinite(r.rValue)?r.gOmzet-r.rValue:null;
        }
        rows.push(r);
      }
    }
    return rows.sort((a,b)=>a.date.localeCompare(b.date));
  }
  function traffic(key,inside){
    const seen=new Map();
    for(const x of tp()){
      const date=String(x.date||'').slice(0,10);
      if(!inside(date)||(key!=='all'&&key!==shopKey(x)))continue;
      const row={date,toko:shopTitle(x)};
      for(const k of trafficFields)row[k]=Number.isFinite(x[k])?x[k]:null;
      seen.set(shopKey(x)+'|'+date,row);
    }
    return [...seen.values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  // Pair actual calendar dates. Never shift array positions across a missing upload.
  function lagStats(ak,visits,today){
    const stores=new Set(visits.map(x=>x.toko)),byDate=new Map();
    for(const x of visits){
      if(x.date>=today||x.pengunjungProduk==null)continue;
      if(!byDate.has(x.date))byDate.set(x.date,[]);
      byDate.get(x.date).push(x);
    }
    return [0,1,3,7,14].map(lag=>{
      const pairs=[];
      for(const x of ak){
        if(!Number.isFinite(x.iklan))continue;
        const d=new Date(Date.parse(x.date)+lag*day).toISOString().slice(0,10);
        const target=byDate.get(d);
        if(target?.length&&target.length===stores.size)pairs.push([x.iklan,sum(target,'pengunjungProduk')]);
      }
      const n=pairs.length;
      let r=null;
      if(n>=28){
        const a=sum(pairs,0)/n,b=sum(pairs,1)/n;
        let xy=0,xx=0,yy=0;
        for(const [x,y] of pairs){xy+=(x-a)*(y-b);xx+=(x-a)**2;yy+=(y-b)**2;}
        if(xx>0&&yy>0)r=+(xy/Math.sqrt(xx*yy)).toFixed(3);
      }
      return {jedaHari:lag,pasangan:n,r};
    });
  }
  Z.funnelBrief=({mode,start,end,today,variant='total',shop='all',activities})=>{
    if(!Z.DATA||Z.DATA.sourceMode==='sandbox-demo')throw Error('Data dashboard belum siap. Muat ulang halaman.');
    if(Date.parse(end)-Date.parse(start)>89*day)throw Error('Pilih maksimal 90 hari untuk data dashboard.');
    const inside=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&d>=start&&d<=end;
    const report={periode:[start,end],basis:Z.state.basis,dimuat:Z.DATA.generatedAt||null};
    const notes=[],lines=[];
    const count=(Date.parse(end)-Date.parse(start))/day+1;
    let ak=[],visits=[];
    if(mode!=='traffic'){
      report.dataEntry={varianAkuisisiCRM:Z.VAR_NAME[variant]||'Semua',marketplace:'Semua produk, Shopee dan Lazada'};
      for(const id of ['ak','mp','crm']){
        const rows=entry(id,id==='mp'?'total':variant,inside);
        if(id==='ak')ak=rows;
        const name=Z.SRC_NAME[id];
        const booked=rows.filter(r=>Number.isFinite(r[id==='crm'?'omzet':'gOmzet']));
        const key=id==='crm'?'omzet':Z.state.basis==='bersih'?'nOmzet':'gOmzet';
        const sales=total(booked,key);
        const biaya=total(rows,'biaya');
        const cacPct=ratio(biaya,sales);
        report.dataEntry[name]={...compact(['date',...fields[id]],rows),hariPenjualan:booked.length,omzet:sales,biaya,
          cacInternalPersen:cacPct==null?null:+(cacPct*100).toFixed(2)};
        if(id==='mp'){
          const mp=report.dataEntry[name];
          mp.kolom=mp.kolom.map(k=>({gOmzet:'omzetDibayar',rValue:'returRefund',nOmzet:'omzetBersih'})[k]||k);
          mp.omzetDibayar=total(booked,'gOmzet');
          mp.returRefund=total(booked,'rValue');
          mp.omzetBersih=total(booked,'nOmzet');
          delete mp.omzet;
          lines.push(name+' · '+booked.length+'/'+count+' hari',
            'Dibayar Rp'+num(mp.omzetDibayar)+' · Retur Rp'+num(mp.returRefund),
            'Omzet bersih MP Rp'+num(mp.omzetBersih));
        }else{
          const label=id==='crm'?'dilaporkan':Z.state.basis==='bersih'?'estimasi bersih':'sebelum retur';
          lines.push(name+' ('+label+') · '+booked.length+'/'+count+' hari penjualan · Rp'+num(sales));
        }
        if(booked.length<count)notes.push(name+' tidak mencakup semua hari penjualan. Biaya tersedia untuk '+rows.length+' hari.');
      }
      if(variant!=='total')notes.push('Filter varian hanya berlaku pada Akuisisi dan CRM. Jangan hitung total brand lintas cakupan.');
      notes.push('Marketplace: omzet bersih = omzet dibayar dikurangi retur/refund Data Entry satu kali (tanpa memotong biaya iklan/platform/operasional). Akuisisi: gOmzet sebelum retur, nOmzet = Est. Omset Real (7-10 hari terakhir COD bisa masih 0). CRM memakai omzet dilaporkan tanpa menjumlahkan Omzet Acq + CRM. CAC internal (%) = total biaya divisi / omzet acuan x 100%. Jangan anggap biaya iklan Akuisisi khusus Meta tanpa konfirmasi cakupan. Baris seluruhnya nol dikecualikan karena bisa belum diisi.');
      if(!Object.values(report.dataEntry).some(v=>v.baris?.length))throw Error('Data Entry kosong untuk periode ini.');
    }
    if(mode!=='entry'){
      visits=traffic(shop,inside);
      const stores=[...new Set(visits.map(r=>r.toko))];
      const visitors=total(visits,'pengunjungProduk'),views=total(visits,'halamanDilihat');
      const cart=ratio(total(visits,'pengunjungKeranjang'),visitors);
      const made=total(visits,'pembeliDibuat'),cartItems=total(visits,'produkKeranjang');
      report.trafik={...compact(['date','toko',...trafficFields],visits),pengunjung:visitors,halaman:views,
        produkMasukKeranjang:cartItems,
        halamanPerPengunjung:ratio(views,visitors),rasioKeranjang:cart,
        conversionRateDibuat:ratio(made,visitors)};
      for(const s of stores)lines.push(s+' · '+visits.filter(x=>x.toko===s).length+'/'+count+' hari');
      if(!stores.length&&mode==='traffic')throw Error('Belum ada unggahan ADV untuk toko dan tanggal ini.');
      if(!stores.length)notes.push('Trafik belum tersedia. Jangan simpulkan dampak terhadap pengunjung.');
      else lines.push(num(visitors)+' pengunjung · '+num(views)+' halaman · keranjang '+(cart==null?'—':num(cart*100)+'%'));
      notes.push('Trafik berasal dari unggahan ADV, hanya untuk toko yang tercantum. Pengunjung dijumlahkan per hari dan toko, bukan orang unik lintas periode. Klik pencarian tidak mengidentifikasi asal Meta.');
    }
    if(mode==='full'&&visits.length&&ak.length){
      const stats=lagStats(ak,visits,today);
      report.korelasiBiayaIklanAkuisisiDanPengunjung=stats;
      lines.push(...stats.map(x=>'H+'+x.jedaHari+' · '+x.pasangan+' pasang tanggal · r '+num(x.r)));
      notes.push('Korelasi Pearson deskriptif. H+n membandingkan biaya hari H dengan trafik n hari kemudian. Minimal 28 pasang tanggal lengkap untuk semua toko yang tercantum, kedua seri harus bervariasi. Hari ini dikecualikan. Tidak mengukur atribusi, elastisitas atau sebab-akibat.');
    }
    if(end===today)notes.push('Hari ini parsial.');
    const actList=Array.isArray(activities)?activities:(Array.isArray(Z.DATA.aktivitas)?Z.DATA.aktivitas:[]);
    if(actList.length){
      const winStart=new Date(Date.parse(start)-7*day).toISOString().slice(0,10);
      const actCols=['id','mulai','selesai','divisi','marketplace','toko','varian','jenis','sebelum','sesudah','tujuan','catatan'];
      const matched=actList.filter(a=>{
        const sd=String(a&&a.startDate||'').slice(0,10);
        const ed=String((a&&a.endDate)||sd).slice(0,10);
        return /^\d{4}-\d\d-\d\d$/.test(sd)&&ed>=winStart&&sd<=end;
      }).map(a=>({
        id:a.id||'',mulai:a.startDate||'',selesai:a.endDate||a.startDate||'',
        divisi:a.division||'',marketplace:a.marketplace||'',toko:a.store||'',varian:a.variant||'',
        jenis:a.activityType||'',sebelum:a.beforeState||'',sesudah:a.afterState||'',
        tujuan:a.goal||'',catatan:a.notes||''
      }));
      if(matched.length){
        report.aktivitasMarketing={...compact(actCols,matched),jumlah:matched.length};
        lines.push('Aktivitas marketing terkait ('+winStart+' s/d '+end+'): '+matched.length+' catatan');
      }
    }
    report.catatan=notes;
    return {report,lines};
  };
})(window.ZymunoApp);
