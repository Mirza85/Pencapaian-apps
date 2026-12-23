(function (Z) {
  'use strict';
  const {h,clear}=Z;
  const labels={orders:'Pesanan',ads:'Iklan',returns:'Retur & refund',reviews:'Penilaian'};
  const stamp=t=>t?new Date(t).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}):'—';
  const note=text=>h('p',{class:'p-sub',text});
  function list(title,headers,rows) {
    return h('section',{class:'panel spm-card'},h('h2',{text:title}),
      rows.length?h('div',{class:'spm-scroll'},h('table',{class:'narrow'},
        h('thead',{},h('tr',{},headers.map(text=>h('th',{text})))),
        h('tbody',{},rows.map(row=>h('tr',{},row.map(text=>h('td',{text}))))))):note('Belum ada pekerjaan tercatat.'));
  }
  const sources={...labels,livestream:'Live Streaming',video:'Shopee Video'};
  Z.coveragePanel=(hy,fn,shop='all')=>{
    const overview=fn==='auto'||fn==='performance';
    const root=h('details',{class:'panel spm-card sp-coverage'});
    root.open=fn!=='performance';
    const head=h('summary',{text:'Progres arsip · 365 hari'});
    const body=h('div',{class:'spm-body'});
    root.append(head,body);
    let loaded=false;
    async function load(){
      if(loaded||!root.open)return;
      loaded=true;
      const keys=overview?Object.keys(sources):[fn];
      const parts=keys.map(k=>h('div',{class:'sp-coverage-shops'},note('Membaca '+sources[k]+'…')));
      const period=note('');
      body.replaceChildren(period,...parts,note('Tanggal unik di KV, termasuk hari ini (WIB). Hari tanpa retur atau ulasan bisa kosong meski sinkronisasi berhasil. Live dan Video hanya mengikuti unggahan yang tersimpan.'));
      await Promise.all(keys.map(async(k,i)=>{
        const box=parts[i];
        try{
          const data=await hy.shopeeCoverage(k);
          period.textContent=data.start+' sampai '+data.end+' · Tidak mengikuti filter bulan';
          const rows=data.items.filter(r=>shop==='all'||r.id===shop);
          box.replaceChildren();
          if(overview)box.append(h('b',{class:'sp-coverage-title',text:sources[k]}));
          if(!rows.length)box.append(note(sources[k]+' · Belum ada toko'));
          for(const r of rows){
            const title=sources[k]+' · '+r.name;
            const text=r.count+'/365 hari';
            box.append(h('div',{class:'review-progress'},h('b',{text:r.name}),h('span',{text}),
              h('progress',{value:r.count,max:365,'aria-label':title+' · '+text}),
              note(r.count?'Pertama '+r.first+' · Terakhir '+r.last:'Belum ada catatan harian')));
          }
        }catch{
          box.replaceChildren(note(sources[k]+' · Arsip tidak terbaca. Klik Muat ulang untuk mencoba lagi.'));
        }
      }));
    }
    root.ontoggle=load;
    load();
    return root;
  };
  Z.renderShopeeClock=async (root,hy,current,status)=>{
    async function refresh(payload) {
      if (!current()) return;
      root.querySelectorAll('button').forEach(b=>b.disabled=true);
      try {
        if(payload) await hy.autoShopee(payload);
        const s=await hy.autoShopee();
        if (!current()) return;
        const now=Date.now();
        const enabled=h('input',{type:'checkbox',checked:s.enabled});
        const inputs={};
        const controls=h('div',{class:'spm-controls'});
        for(const [key,name] of Object.entries(labels)) {
          const select=h('select',{class:'sel'},[1,2,3,6,12,24].map(n=>h('option',{value:n,text:n+' jam',selected:(s.intervals[key]??3)===n})));
          inputs[key]=select;
          controls.append(h('label',{},name,select));
        }
        const save=h('button',{type:'button',class:'btn sp-btn-pri',text:'Simpan jadwal',onclick:()=>{
          const intervals=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,Number(v.value)]));
          refresh({enabled:enabled.checked,intervals});
        }});
        const ready=s.live && s.shops>0 && s.sheets;
        const run=h('button',{type:'button',class:'btn',text:'Antrekan sekarang',disabled:!ready||!s.enabled,
          onclick:()=>refresh({run:true})});
        controls.append(save,run);
        const history=h('div',{class:'spm-controls'});
        for(const days of [90,365]){
          history.append(h('button',{class:'btn',type:'button',text:'Backfill '+days+' hari',disabled:!ready||!s.enabled,
            onclick:()=>{if(confirm('Telusuri ulang ulasan '+days+' hari untuk semua toko live? Proses berjalan bertahap dan memakai kuota API Shopee.'))refresh({reviewDays:days});}}));
        }
        const message=!s.enabled?'Jadwal dijeda':!ready?'Periksa mode live, koneksi toko dan konfigurasi Sheets':
          s.busyUntil>now?'Sinkronisasi sedang berjalan':s.manualUntil>now?'Menunggu sinkronisasi manual selesai':
          !s.heartbeat?'Menunggu pemicu pertama':now-s.heartbeat>15*60000?'Pemicu belum terdeteksi dalam 15 menit':'Jadwal aktif';
        status(message+' · '+s.shops+' toko live · Pemicu terakhir '+stamp(s.heartbeat)+' WIB',!ready || !s.heartbeat || now-s.heartbeat>15*60000);
        const stats=s.stats||{};
        const kind=j=>labels[j.fn]+(j.night?' · Rekonsiliasi':'');
        clear(root).append(h('section',{class:'panel spm-card'},
          h('h2',{text:'Sinkronisasi otomatis'}),
          h('label',{},enabled,' Aktifkan untuk seluruh toko live'),controls,
          h('b',{text:'Histori penilaian · '+(s.reviewDays||90)+' hari'}),history,
          note('Penelusuran mengikuti produk yang ditemukan di arsip. Ulasan setahun bergantung pada riwayat yang disediakan Shopee. Pencocokan pesanan unik tetap 90 hari.'),
          note('Antrean berjalan bergiliran per toko. Rekonsiliasi dimulai pukul 01.00 WIB untuk pesanan dan iklan kemarin serta retur 48 jam terakhir.'),
          note('Stok, SKU, Live dan Video tidak dijadwalkan. Menjeda jadwal tidak membatalkan pekerjaan yang sedang berlangsung.'),
          note('Aktivitas otomatis '+(stats.date||'')+' · '+(stats.requests||0)+' permintaan Shopee · '+(stats.rows||0)+' baris berubah · '+(stats.retries||0)+' percobaan ulang dijadwalkan.')),
          list('Status per toko',['Toko','Data','Sukses terakhir','Jadwal WIB','Status'],
            s.jobs.map(j=>[j.name,kind(j),stamp(j.ok),!s.enabled?'—':stamp(j.due),
              !s.enabled?'Dijeda':j.failed||(j.ok && now-j.ok>(j.night?25:s.intervals[j.fn]+1)*3600000?'Terlambat':j.due<=now?'Dalam antrean':'Terjadwal')])),
          list('Riwayat otomatis',['Waktu WIB','Toko','Data','Permintaan','Baris','Status'],
            s.history.map(j=>[stamp(j.at),j.name,kind(j),j.calls,j.rows,j.status])));
      } catch (_) {
        if(current()) {
          status('Gagal memuat atau menyimpan jadwal. Muat ulang untuk memeriksa status.',true);
          root.querySelectorAll('button').forEach(b=>b.disabled=false);
        }
      }
    }
    await refresh();
  };
})(window.ZymunoApp);
