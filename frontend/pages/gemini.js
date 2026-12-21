(function(Z){
  'use strict';
  const {h,$}=Z;
  const dialog=h('dialog',{id:'ai-desk','aria-label':'Zymuno AI'});
  document.body.append(dialog);
  const note=text=>h('small',{text});
  const row=(...children)=>h('div',{class:'ai-row'},...children);
  const card=(...children)=>h('section',{},...children);
  const btn=(text,onclick,active=false)=>h('button',{type:'button',text,onclick,class:active?'ai-main':''});
  const field=(text,input)=>h('label',{},text,input);
  const select=(choices,value)=>h('select',{},choices.map(([id,text])=>h('option',{value:id,text,selected:id===value})));
  const num=(value,max)=>h('input',{type:'number',min:0,max,value});
  const format=n=>n.toLocaleString('id-ID');
  const link=(text,href)=>h('a',{text,href,target:'_blank',rel:'noopener noreferrer'});
  let generation=0;
  Z.closeAI=()=>{generation++;dialog.close();dialog.replaceChildren();};
  dialog.onclose=()=>{if(!dialog.open)Z.closeAI();};
  window.addEventListener('storage',e=>{if(e.key==='zymuno_auth_session_v1'||!e.key)Z.closeAI();});
  $('#ai-settings').onclick=()=>{
    $('#z-account').close();
    $('#z-drawer').close();
    Z.openAI('settings');
  };
  Z.openAI=async function(tab,shop='all',month='',range){
    const hy=window.ZymunoHybrid, token=hy.getSession()?.token;
    if(!token||hy.isReviewerRole())return;
    const id=++generation;
    const current=()=>generation===id&&dialog.open&&hy.getSession()?.token===token;
    const body=h('div',{class:'ai-body'}),tabs=row(),status=h('div',{role:'status'});
    const main=h('fieldset',{},tabs,body);
    dialog.replaceChildren(row(h('strong',{text:'✦  Zymuno AI'}),note('Shopee · Gemini'),btn('Tutup',Z.closeAI)),main,status);
    dialog.showModal();
    let data,source='workspace',mode='auto',start,end,draft='';
    async function update(payload){
      if(!current()||main.disabled)return;
      main.disabled=true;
      status.textContent=payload?.action==='chat'?'Menganalisis arsip Shopee…':'Memuat…';
      try{
        const result=payload&&await hy.gemini(payload);
        if(!current())return;
        if(payload?.action==='chat')draft='';
        if(payload?.action==='connect'&&payload.source==='personal')source='personal';
        data=await hy.gemini({action:'status'});
        if(!current())return;
        if(!start){
          const useMonth=/^\d{4}-\d\d$/.test(month)&&month<=data.date.slice(0,7);
          end=useMonth&&month<data.date.slice(0,7)?new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10):data.date;
          start=useMonth?month+'-01':new Date(Date.parse(end)-13*86400000).toISOString().slice(0,10);
          if(range?.[0]&&range[1]&&range[1]<=data.date&&range[0]<=range[1]){
            [start,end]=range;
            if(start===end)start=new Date(Date.parse(end)-86400000).toISOString().slice(0,10);
          }
          if(!data.shops.some(x=>x.id===shop))shop='all';
        }
        if(!payload)source=data.preferred||'workspace';
        if(!data.me.personal||!data.me.connected)source='workspace';
        if(!data.me.pro&&mode==='pro')mode='auto';
        render();
        status.textContent=result?.flash?'Kunci tersimpan · Daftar model tersedia · '+[result.flash,result.pro].filter(Boolean).join(' / '):
          payload&&payload.action!=='chat'?'Perubahan tersimpan.':'';
      }catch(e){
        if(current()){
          status.textContent=e.message;
          if(data&&payload?.action==='chat'){
            const actions=row(btn('Coba lagi',()=>update({...payload,question:draft.trim(),mode,shop,start,end})));
            if(mode==='pro')actions.append(btn('Pilih Flash',()=>{mode='flash';go('chat');}));
            if(/BILLING|QUOTA|PROJECT/.test(e.message))actions.append(link('AI Studio ↗','https://aistudio.google.com/'));
            status.append(actions);
          }
          if(!data)body.replaceChildren(btn('Coba lagi',()=>update()));
        }
      }finally{main.disabled=false;}
    }
    function go(to){tab=to;status.textContent='';render();}
    function render(){
      const p=data.me;
      tabs.replaceChildren(...[['chat','Chat'],['settings','Koneksi'],...(p.admin?[['team','Kuota tim']]:[])].map(([key,title])=>btn(title,()=>go(key),tab===key)));
      body.replaceChildren();
      const quota='Workspace · '+p.used+' / '+(p.limit??'∞')+' chat hari ini';
      if(tab==='team'){
        const budget=num(data.budget,1e8);
        body.append(card(h('b',{text:'Batas token bulanan workspace'}),
          note(format(data.spent)+' token terpakai · 0 berarti tanpa batas. Batas ini bukan tagihan Google.'),
          row(budget,btn('Simpan batas',()=>update({action:'budget',value:budget.valueAsNumber})))));
        for(const u of data.users){
          const limit=num(u.limit??'',10000);
          if(u.admin)limit.placeholder='Tanpa batas';
          const personal=h('input',{type:'checkbox',checked:u.personal}),pro=h('input',{type:'checkbox',checked:u.pro});
          body.append(card(h('b',{text:u.name+' · '+(u.admin?'Admin':'Member')}),
            note(u.used+' chat workspace hari ini · Pribadi '+(u.connected?'terhubung':'belum terhubung')),
            note('Token bulan ini · Workspace '+format(u.tokens.workspace)+' · Pribadi '+format(u.tokens.personal)),
            field('Chat workspace per hari'+(u.admin?' (kosong = tanpa batas)':''),limit),
            row(field('Izinkan pribadi',personal),field('Izinkan Pro',pro)),
            btn('Simpan kuota',()=>update({action:'policy',id:u.id,limit:u.admin&&!limit.value?null:limit.valueAsNumber,personal:personal.checked,pro:pro.checked}))));
        }
      }else if(tab==='settings'){
        body.append(card(h('b',{text:quota}),note('Reset 00.00 WIB · '+p.name),
          note('Token bulan ini · Workspace '+format(p.tokens.workspace)+' · Pribadi '+format(p.tokens.personal))));
        function connect(key,title,connected,allowed){
          const box=card(h('b',{text:title}),note(connected?'Terhubung':'Belum terhubung'));
          if(allowed){
            if(key==='personal')box.append(note('Setelah tersimpan, chat berikutnya memakai proyek pribadimu sampai kamu mengganti sumber.'));
            const input=h('input',{type:'password',placeholder:'Tempel Gemini API key',autocomplete:'off','aria-label':title});
            box.append(input,btn('Tes koneksi & simpan',()=>{
              const value=input.value.trim();input.value='';
              update({action:'connect',source:key,key:value});
            },true));
          }else box.append(note('Dikelola oleh admin.'));
          if(connected&&(key==='personal'||p.admin))box.append(btn('Putuskan koneksi',()=>{
            if(confirm('Hapus kunci '+title+'?'))update({action:'remove',source:key});
          }));
          body.append(box);
        }
        connect('personal','Gemini pribadi',p.connected,p.personal);
        connect('workspace','Gemini workspace',data.workspace,p.admin);
        body.append(card(h('b',{text:'Cara menghubungkan Gemini'}),
          note('Buat API key pada proyek Google yang disetujui untuk data bisnis. Masukkan kunci di atas. Tes memeriksa daftar model. Izin chat dikonfirmasi saat pertanyaan pertama berhasil. Biaya API mengikuti proyek Google yang dipilih.'),
          link('Buka Google AI Studio ↗','https://aistudio.google.com/apikey'),
          link('Cek benefit Google AI Pro ↗','https://developers.google.com/profile/help/benefits')));
      }else{
        const personal=p.personal&&p.connected;
        const src=select([['workspace','Workspace'],...(personal?[['personal','Gemini pribadi']]:[])],source);
        src.onchange=()=>{source=src.value;update({action:'prefer',source});};
        const models=select([['auto','Otomatis'],['flash','Flash'],...(p.pro?[['pro','Pro']]:[])],mode);
        models.onchange=()=>mode=models.value;
        const stores=select([['all','Semua toko'],...data.shops.map(x=>[x.id,x.name])],shop);
        stores.onchange=()=>shop=stores.value;
        const date=(value,fn)=>h('input',{type:'date',value,max:data.date,onchange:e=>fn(e.target.value)});
        body.append(row(field('Sumber',src),field('Model',models)),note(quota+' · Reset 00.00 WIB'),
          field('Toko',stores),row(field('Mulai',date(start,x=>start=x)),field('Sampai',date(end,x=>end=x))));
        const log=h('div',{class:'ai-log'});
        const input=h('textarea',{placeholder:'Tanya tentang performa toko…',maxlength:1200,rows:3,'aria-label':'Pertanyaan'});
        input.value=draft;
        input.oninput=()=>draft=input.value;
        for(const item of data.history){
          log.append(note(item.scope+' · '+item.source+' · '+item.model),h('div',{class:'ai-question',text:item.question}),h('div',{text:item.answer}));
        }
        if(data.history.length)body.append(row(note('16 percakapan terakhir'),btn('Hapus riwayat',()=>{if(confirm('Hapus seluruh riwayat chat kamu?'))update({action:'clear'});})));
        else log.append(h('b',{text:'Apa yang ingin kamu evaluasi?'}),
          ...['Apa yang paling memengaruhi omzet pada periode ini?','Bandingkan ROAS tiap toko dan jelaskan risikonya.'].map(q=>btn(q,()=>{draft=input.value=q;input.focus();})));
        body.append(log);
        const empty=p.limit!==null&&p.used>=p.limit;
        if(source==='workspace'&&(empty||!data.workspace)){
          body.append(card(h('b',{text:empty?'Kuota workspace habis':'Workspace belum terhubung'}),
            personal?btn('Gunakan Gemini pribadi',()=>{source='personal';update({action:'prefer',source});},true):
            btn('Buka pengaturan koneksi',()=>go('settings'))));
        }else{
          const send=()=>update({action:'chat',question:draft.trim(),shop,start,end,mode,source});
          input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send();}};
          body.append(input,note('Ringkasan KV (maks. 31 hari), pertanyaan dan konteks terkait dikirim ke proyek '+(source==='personal'?'pribadi':'workspace')+'. Hindari data sensitif.'),
            btn('Kirim pertanyaan ↗',send,true));
        }
        log.scrollTop=log.scrollHeight;
      }
    }
    await update();
  };
})(window.ZymunoApp);
