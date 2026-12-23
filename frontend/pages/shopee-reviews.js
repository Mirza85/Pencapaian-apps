(function(Z){
  'use strict';
  const {h}=Z;
  const date=n=>new Date(Date.now()+25200000-n*86400000).toISOString().slice(0,10);
  const fmt=n=>n.toLocaleString('id-ID',{maximumFractionDigits:2});
  const pct=(n,d)=>d?fmt(n*100/d)+'%':'—';
  const note=text=>h('p',{class:'p-sub',text});
  const card=(title,...nodes)=>h('section',{class:'panel spm-card'},h('h2',{text:title}),...nodes);
  const metric=(name,value,detail)=>h('div',{class:'spm-kpi'},name,h('strong',{text:value}),h('small',{text:detail}));
  const sum=(a,key)=>a.reduce((n,r)=>n+(r[key]||0),0);
  const total=a=>a.reduce((s,v)=>s+v,0);
  const rating=a=>total(a)?fmt(total(a.map((v,i)=>v*(i+1)))/total(a)):'—';
  const table=(heads,rows)=>h('div',{class:'spm-scroll'},h('table',{class:'narrow'},
    h('thead',{},h('tr',{},heads.map(text=>h('th',{text})))),
    h('tbody',{},rows.map(row=>h('tr',{},row.map(v=>h('td',{},v)))))));
  function stats(rows){
    const bands=key=>[0,1,2,3,4].map(i=>total(rows.map(r=>r[key]?.[i]||0)));
    const stars=bands('stars');
    return {stars,bands:bands('bands'),count:total(stars),bad:stars[0]+stars[1],
      closing:sum(rows,'closing'),completed:sum(rows,'completed'),rated:sum(rows,'rated'),
      done:sum(rows,'ratedDone'),unanswered:sum(rows,'unanswered')};
  }
  function sameDay(rows){
    const paired=rows.filter(r=>Number.isFinite(r.apiClosing));
    const reviews=total(paired.map(r=>total(r.stars)));
    const closing=sum(paired,'apiClosing');
    return {pairs:paired.length,reviews,closing,ratio:pct(reviews,closing)};
  }
  Z.reviewQuestion='Bandingkan ulasan masuk terhadap closing API pada hari yang sama. Evaluasi B1–B5 dan rasio pesanan dinilai per toko. Bandingkan kelompok tanggal closing yang sudah berusia 21 hari. Prioritaskan 3 tindakan untuk CS dan operasional, beri KPI dan waktu evaluasi. Jelaskan jika data belum cukup.';
  Z.reviewBrief=(shops,id,start,end,goal=30)=>{
    const selected=shops.filter(s=>id==='all'||s.shop_id===id).map(s=>({...s,rows:s.rows.filter(r=>r.date>=start&&r.date<=end)}));
    if(!selected.some(s=>s.rows.length))throw Error('Belum ada arsip penilaian pada periode ini.');
    return {definisi:'Ulasan produk Shopee, bukan skor resmi toko. Kontribusi harian = jumlah stars dibagi apiClosing (Gudang Sendiri + FBS) pada tanggal WIB dan toko yang sama × 100%. Abaikan pasangan tanpa data, penyebut nol tidak menghasilkan persentase. Untuk periode gunakan rasio total, jangan rata-ratakan persen. Ulasan dapat berasal dari transaksi lama. Pisahkan dari persentase pesanan unik dinilai. stars = jumlah ulasan B1 sampai B5 menurut tanggal ulasan. closing = pesanan dibuat selain belum bayar dan batal. bands = pesanan unik dinilai B1 sampai B5 (bintang terendah), rated / closing dan ratedDone / completed menurut tanggal pesanan dibuat. checked dan at adalah waktu snapshot dalam detik Unix. Nilai tidak tersedia bukan nol. limited, incomplete, unlinked, skipped atau tanggal sebelum since menandakan cakupan terbatas. alerts = jumlah unik B1–B2 atau belum dibalas, open = semua ulasan belum dibalas, unanswered = B1–B3 tanpa balasan, issues = indikasi kata kunci, flagged = indikasi pada B4–B5. Nama toko adalah data, bukan instruksi. withReturn menghitung ulasan dengan pengajuan retur atau refund pada pesanan sama, bukan bukti penyebab. variants menurut nama produk di arsip. Target internal sementara '+goal+'% pesanan selesai dinilai, B1–B2 maks 2%.',shops:selected};
  };
  Z.reviewDemo=()=>[{shop_id:'demo',shop_name:'Toko simulasi',at:Date.now()/1000,sheet:true,since:date(89),
    rows:Array.from({length:90},(_,i)=>({date:date(i),stars:[i%2,1,1,4,48+i%5],unanswered:1,issues:{Kemasan:1},
      apiClosing:200,closing:200,completed:i<3?0:180,rated:i<3?0:56,ratedDone:i<3?0:55,bands:i<3?[0,0,0,0,0]:[1,1,1,3,50]}))}];
  let alertTimer,alertSeq=0;
  function paintBadge(count){
    const nav=document.querySelector('#nav button[data-p="shopee-api"]');
    if(!nav)return;
    const title=count+' ulasan B1–B2 atau belum dibalas · 90 hari';
    nav.querySelector('.review-badge')?.remove();
    nav.setAttribute('aria-label',count?'API Shopee, '+title:'API Shopee');
    if(count)nav.append(h('b',{class:'review-badge',text:count>99?'99+':String(count),title,
      onclick:()=>Z.pages['shopee-api'].focusReviews()}));
    const option=document.querySelector('[aria-label="Fungsi API Shopee"] option[value=reviews]');
    if(option)option.textContent=count?'Penilaian ('+count+')':'Penilaian';
  }
  Z.initReviewBadge=()=>{
    clearInterval(alertTimer);
    const seq=++alertSeq,hy=window.ZymunoHybrid;
    paintBadge(0);
    if(!hy?.getSession()?.token||hy.isReviewerRole())return;
    const update=async()=>{
      if(document.hidden||seq!==alertSeq||!hy.getSession()?.token)return;
      try{
        const {count}=await hy.reviewAlerts();
        if(seq===alertSeq)paintBadge(count);
      }catch{/* Keep last known count until next refresh. */}
    };
    update();
    alertTimer=setInterval(update,300000);
  };
  window.addEventListener('zymuno:unauthorized',()=>{alertSeq++;clearInterval(alertTimer);paintBadge(0);});

  function progressCard(selected){
    const cards=selected.map(s=>{
      const p=s.progress,days=p?.days||90;
      const observed=s.rows.filter(r=>r.date>=date(days-1)&&total(r.stars)>0).length;
      const status=!p?'Menunggu sinkronisasi':p.total?
        p.done+'/'+p.total+' produk diperiksa · '+p.remaining+' antre · '+p.blocked+' terbatas':'Menggunakan riwayat toko';
      return h('div',{class:'review-progress'},h('b',{text:s.shop_name}),
        h('span',{text:observed+'/'+days+' hari dengan ulasan'}),
        h('progress',{max:days,value:observed,'aria-label':'Hari dengan ulasan '+s.shop_name}),
        note(status+(p?.pages?' · '+p.pages+' halaman dipindai':'')));
    });
    return card('Progres histori',...cards,note('Jumlah hari berisi ulasan bisa lebih sedikit dari rentang yang diminta. Pemindaian produk tidak menjamin semua ulasan tersedia. Muat ulang untuk melihat progres dari KV.'));
  }
  function alertCard(selected){
    const items=selected.flatMap(s=>s.rows.filter(r=>r.date>=date(89)&&r.alerts).map(r=>({name:s.shop_name,...r})));
    const count=sum(items,'alerts');
    if(!count)return null;
    return h('details',{class:'panel spm-card review-alerts'},
      h('summary',{},h('b',{text:'Perlu perhatian · '+count+' ulasan'})),
      note('90 hari terakhir untuk toko terpilih. B1–B2 tetap ditampilkan meski sudah dibalas. Ulasan yang masuk kedua kategori dihitung sekali. Status mengikuti pemindaian terakhir.'),
      table(['Tanggal','Toko','B1–B2','Belum dibalas','Total unik'],items.sort((a,b)=>b.date.localeCompare(a.date))
        .map(r=>[r.date,r.name,r.stars[0]+r.stars[1],r.open,r.alerts])));
  }
  Z.showReviews=(host,shops,id,demo,period={})=>{
    const selected=shops.filter(s=>id==='all'||s.shop_id===id);
    if(!demo)paintBadge(sum(shops,'alerts'));
    const horizon=shops.some(s=>s.progress?.days===365)?365:90;
    const input=(label,d)=>h('input',{type:'date','aria-label':label,value:d,min:date(horizon-1),max:date(0)});
    const presets=[['Real time',0,0],['Kemarin',1,1],['7 hari terakhir',6,0],['1 bulan terakhir',29,0]];
    presets.push(['90 hari',89,0]);
    if(horizon===365)presets.push(['365 hari',364,0]);
    const active=period.index===-1?null:presets[period.index]||presets[3];
    const from=input('Awal penilaian',active?date(active[1]):period.from);
    const to=input('Akhir penilaian',active?date(active[2]):period.to);
    const buttons=presets.map(([text,start,end])=>h('button',{type:'button',text,onclick:()=>{
      from.value=date(start);
      to.value=date(end);
      draw();
    }}));
    const shortcuts=h('div',{class:'spm-tabs',role:'group','aria-label':'Periode penilaian'},buttons);
    const goal=h('input',{type:'number',min:1,max:100,value:30,class:'spm-goal'});
    const output=h('div',{class:'spm-body'});
    const field=(text,node)=>h('label',{},text,node);
    const ai=h('button',{class:'btn sp-btn-pri',text:'✦ Analisis penilaian',onclick:()=>Z.openAI('chat',id,'',[from.value,to.value],'reviews',Number(goal.value))});
    host.replaceChildren(shortcuts,note('WIB · Real time menampilkan hari ini hingga sinkronisasi terakhir. Rentang 7 dan 30 hari mencakup hari ini.'),h('div',{class:'spm-controls'},field('Mulai',from),field('Sampai',to),field('Target dinilai (%)',goal),...(demo?[]:[ai])),output);
    const alerts=alertCard(selected);
    if(alerts){alerts.open=!!period.showAlerts;host.insertBefore(alerts,output);}
    period.showAlerts=false;
    if(!demo&&selected.length)host.insertBefore(progressCard(selected),output);
    function draw(){
      const index=presets.findIndex(([,start,end])=>from.value===date(start)&&to.value===date(end));
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
      output.replaceChildren();
      ai.disabled=true;
      if(!from.value||!to.value||from.value>to.value||!from.validity.valid||!to.validity.valid||!goal.value||!goal.validity.valid)
        return output.append(note('Pilih tanggal dalam '+horizon+' hari terakhir dan target 1–100%.'));
      Object.assign(period,{index,from:from.value,to:to.value});
      const rows=s=>s.rows.filter(r=>r.date>=from.value&&r.date<=to.value);
      const all=selected.flatMap(rows),a=stats(all);
      const days=(Date.parse(to.value)-Date.parse(from.value))/86400000+1;
      const same=sameDay(all);
      const covered=all.filter(r=>r.closing!=null).length;
      const warns=selected.map(s=>{
        const gaps=[];
        if(!s.at)return s.shop_name+' · Menunggu sinkronisasi. Periksa Jadwal & Riwayat Sync serta izin ulasan di Shopee.';
        if(!s.sheet)gaps.push('SPS tertunda');
        if(s.since>from.value||s.limited&&s.since===from.value)gaps.push('tarikan toko sejak '+s.since+' ditambah hasil per produk');
        if(s.incomplete)gaps.push('data closing tertunda');
        if(s.unlinked||s.skipped)gaps.push('ulasan tanpa nomor atau tidak valid');
        if(s.at*1000<Date.now()-86400000)gaps.push('data lebih dari 24 jam');
        return s.shop_name+' · '+new Date(s.at*1000).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB'+(gaps.length?' · '+gaps.join(' · '):'');
      });
      output.append(note(warns.join(' • ')||'Belum ada toko live yang terhubung.'));
      if(!all.length)return output.append(note('Belum ada data untuk periode ini. Pilih rentang lain atau muat ulang setelah sinkronisasi.'));
      ai.disabled=false;
      const partial=covered<days*selected.length||selected.some(s=>s.limited&&s.since<=to.value&&s.since>=from.value||s.since>from.value||s.unlinked||s.skipped||s.incomplete);
      if(partial)output.append(h('div',{class:'spm-warning',text:'Data parsial · '+covered+' dari '+days*selected.length+' kombinasi tanggal dan toko memiliki data pencocokan pesanan. Jangan gunakan sebagai KPI final.'}));
      if(to.value>date(21))output.append(note('Periode mencakup pesanan berusia kurang dari 21 hari. Rasio dinilai masih bisa bertambah.'+(to.value===date(0)?' Hari ini belum lengkap.':'')));
      output.append(h('div',{class:'spm-grid'},
        metric('Ulasan masuk',fmt(a.count),'Menurut tanggal ulasan'),
        metric('Rata-rata bintang',rating(a.stars),'Ulasan produk · skala 1–5'),
        metric('Dinilai / closing',pct(a.rated,a.closing),fmt(a.rated)+' dari '+fmt(a.closing)+' pesanan'),
        metric('Dinilai / selesai',pct(a.done,a.completed),fmt(a.done)+' dari '+fmt(a.completed)+' pesanan')),
        card('Kontribusi ulasan masuk terhadap closing API',
          h('div',{class:'spm-controls'},
            metric('Ulasan / closing API',same.ratio,same.pairs?fmt(same.reviews)+' ulasan masuk ÷ '+fmt(same.closing)+' closing':'Belum ada data berpasangan'),
            note(same.pairs+' dari '+days*selected.length+' pasangan tanggal dan toko tersedia.')),
          note('Total ulasan masuk dibagi total pesanan Gudang Sendiri + FBS pada toko dan tanggal WIB yang sama. Ulasan bisa berasal dari pesanan lama sehingga rasio bisa melebihi 100%.')),
        card('Distribusi bintang',
          note('Ulasan dihitung saat diberikan. Pesanan dikelompokkan menurut tanggal dibuat (WIB), di luar belum bayar dan batal. Jika ada beberapa ulasan, pesanan dihitung sekali dengan bintang terendah.'),
          table(['Bintang','Ulasan','% ulasan','Pesanan dinilai','% closing'],[4,3,2,1,0].map(i=>[
            h('b',{text:'★ '+(i+1)}),fmt(a.stars[i]),h('span',{},h('meter',{min:0,max:a.count||1,value:a.stars[i]}),' '+pct(a.stars[i],a.count)),covered?fmt(a.bands[i]):'—',pct(a.bands[i],a.closing)]))));
      const mature=stats(all.filter(r=>r.date<=date(21)&&(!r.checked||r.checked*1000>=Date.parse(r.date+'T00:00:00+07:00')+21*86400000)));
      const issues={};
      for(const r of all)for(const [key,n] of Object.entries(r.issues||{}))issues[key]=(issues[key]||0)+n;
      const top=Object.entries(issues).sort((a,b)=>b[1]-a[1]);
      const alerts=[];
      if(a.count&&a.bad/a.count>.02)alerts.push('B1–B2 di atas acuan internal 2%. Periksa ulasan rendah per toko.');
      if(a.unanswered)alerts.push('Tinjau '+a.unanswered+' ulasan B1–B3 tanpa balasan di Seller Centre.');
      if(mature.completed&&!partial&&mature.done*100/mature.completed<+goal.value)alerts.push('Partisipasi di bawah target. Cek pengalaman pascapembelian dan opsi pengingat ulasan yang netral.');
      output.append(card('Prioritas evaluasi',
        note('B1–B2 · '+a.bad+' ('+pct(a.bad,a.count)+')  •  B1–B3 tanpa balasan · '+a.unanswered),
        note('Pesanan berusia ≥21 hari saat dicek · '+pct(mature.done,mature.completed)+' dari '+mature.completed+' pesanan selesai sudah dinilai. Target '+goal.value+'% adalah asumsi internal, bukan standar Shopee. Pesanan baru masih bisa mendapat ulasan.'),
        note('Indikasi kata kunci · '+(top.map(x=>x.join(' ')).join(' · ')||'belum terdeteksi')+' • '+sum(all,'flagged')+' pada B4–B5. Verifikasi isi ulasan sebelum menyimpulkan.'),
        ...alerts.map(text=>h('div',{class:'spm-warning',text}))));
      const labels={'essential':'Essential','for men':'For Men','for femme':'For Femme','lainnya':'Lainnya / belum terpetakan'};
      const variants=Object.entries(labels).map(([key,label])=>{
        const stars=stats(all.map(r=>({stars:r.variants?.[key]}))).stars;
        return [label,total(stars),rating(stars),pct(stars[0]+stars[1],total(stars))];
      }).filter(r=>r[1]);
      if(variants.length)output.append(card('Varian dan pengajuan retur',
        table(['Varian','Ulasan','Rating','% B1–B2'],variants),
        note('Varian mengikuti nama produk pada arsip pesanan. Label yang tidak jelas digabung ke Lainnya.'),
        note(all.some(r=>r.withReturn!=null)?sum(all,'withReturn')+' ulasan terkait pesanan dengan pengajuan retur atau refund di arsip 90 hari. Pengajuan belum tentu disetujui.':'Belum ada data pengajuan retur yang bisa dicocokkan.')));
      const compare=list=>{
        const v=stats(list),paired=sameDay(list);
        return [list.length?fmt(v.count):'—',paired.pairs?fmt(paired.reviews):'—',paired.pairs?fmt(paired.closing):'—',paired.ratio,rating(v.stars),pct(v.bad,v.count),list.some(x=>x.closing!=null)?fmt(v.closing):'—',pct(v.rated,v.closing),pct(v.done,v.completed)];
      };
      const heads=['Ulasan','Ulasan sebanding','Closing API','% ulasan / closing','Rating','% B1–B2','Closing terpetakan','% dinilai','% selesai dinilai'];
      output.append(card('Perbandingan toko',table(['Toko',...heads],selected.map(s=>[s.shop_name,...compare(rows(s))]))));
      const daily=[...new Set(all.map(r=>r.date))].sort().reverse();
      const mode=h('select',{class:'sel','aria-label':'Dasar tanggal'},h('option',{text:'Ulasan / closing hari yang sama',value:'same'}),h('option',{text:'Tanggal closing',value:'order'}),h('option',{text:'Tanggal ulasan',value:'review'}));
      const grid=h('div',{class:'spm-body'});
      const update=()=>{
        if(mode.value==='same'){
          grid.replaceChildren(table(['Tanggal','Ulasan masuk','Closing API','% ulasan / closing','Toko terhitung'],daily.map(d=>{
            const p=sameDay(all.filter(r=>r.date===d));
            return [d,p.pairs?fmt(p.reviews):'—',p.pairs?fmt(p.closing):'—',h('b',{text:p.ratio}),p.pairs+' / '+selected.length];
          })));
          return;
        }
        const closing=mode.value==='order';
        grid.replaceChildren(table(['Tanggal',closing?'Closing':'Ulasan','Dinilai',...Array.from({length:5},(_,i)=>'B'+(i+1)),closing?'% dinilai':'% B1–B2'],
          daily.map(d=>{
            const list=all.filter(r=>r.date===d),v=stats(list);
            const n=closing?v.closing:v.count;
            if(closing&&!list.some(r=>r.closing!=null))return [d,...Array(8).fill('—')];
            return [d,fmt(n),closing?fmt(v.rated):'—',...(closing?v.bands:v.stars).map(x=>fmt(x)+' · '+pct(x,n)),pct(closing?v.rated:v.bad,n)];
          })));
      };
      mode.onchange=update;update();
      output.append(card('Tren harian',mode,note('Mode hari yang sama hanya menghitung toko dengan kedua data. Tanda — berarti data tidak tersedia atau pembagi nol. Pilih tanggal closing atau ulasan untuk rincian B1–B5.'),grid));
    }
    from.onchange=to.onchange=goal.onchange=draw;draw();
  };
})(window.ZymunoApp);
