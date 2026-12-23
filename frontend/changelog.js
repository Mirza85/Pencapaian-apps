(function(Z,hy){
  'use strict';
  const h=Z.h, trigger=document.querySelector('#release-open'), badge=document.querySelector('#release-badge');
  const dialog=h('dialog',{id:'release-dialog','aria-labelledby':'release-title'});
  document.body.append(dialog);
  const kinds=['Fitur baru','Peningkatan','Perbaikan','AI','Penting','Sistem'];
  const rank=v=>v?v.split('.').reduce((a,n)=>a*100000+Number(n),0):0;
  const date=s=>new Date(s+'T12:00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'});
  let active;
  function read(key){try{return localStorage.getItem(key);}catch{return null;}}
  function remember(key,value){try{localStorage.setItem(key,value);}catch{}}
  function unread(s){
    const releases=s.list.filter(r=>r.notify && rank(r.version)>rank(s.read));
    return s.read?releases:releases.slice(0,1);
  }
  function update(s){
    const n=unread(s).length;
    badge.hidden=!n;
    badge.textContent=n||'';
    trigger.title='Zymuno Dashboard v'+s.latest.version;
    trigger.setAttribute('aria-label','Apa yang baru?'+(n?' · '+n+' pembaruan belum dibaca':''));
  }
  function entry(release){
    const [category,title,text,page]=release;
    const target=Z.NAV.find(item=>item.id===page);
    const link=target?h('button',{class:'rel-link',type:'button',text:'Buka '+target.name+' →',onclick:()=>{
      dialog.close();
      document.querySelector('#nav button[data-p="'+page+'"]')?.click();
    }}):null;
    return h('article',null,h('div',{class:'rel-tag rel-kind-'+kinds.indexOf(category),text:category}),
      h('div',null,h('h3',{text:title}),h('p',{text}),link));
  }
  function timeline(s){
    return s.list.map((item,i)=>h('details',{open:i===0||unread(s).includes(item)},
      h('summary',null,h('small',{text:(item.version?'v'+item.version+' · ':'')+date(item.date)}),
        h('strong',{text:item.title})),item.items.map(entry)));
  }
  function show(s,all){
    if(active!==s)return;
    const current=s.latest, n=unread(s).length;
    const msg=h('span',{role:'status',class:'rel-msg'});
    const close=h('button',{type:'button',class:'rel-x','aria-label':'Tutup sementara',text:'×',onclick:()=>dialog.close()});
    const done=h('button',{type:'button',class:'rel-done',text:n?(all?'Tandai semua dibaca':'Mengerti'):'Tutup',onclick:async()=>{
      if(!n){dialog.close();return;}
      done.disabled=true;
      try{
        const result=await hy.changelog(current.version);
        if(active!==s)return;
        if(!result.read)throw Error();
        s.read=result.read;remember(s.key,s.read);update(s);dialog.close();
      }catch{
        msg.textContent='Status belum tersimpan. Coba lagi.';
        done.disabled=false;
      }
    }});
    const body=h('div',{class:'rel-scroll',tabindex:0},
      all?timeline(s):current.items.map(entry));
    dialog.replaceChildren(h('header',null,h('div',null,
      h('small',{text:'Zymuno Dashboard  ·  v'+current.version}),
      h('h2',{id:'release-title',text:all?'Riwayat pembaruan':'Apa yang baru?'}),
      h('p',{text:all?'Pembaruan terbaru ditampilkan di atas.':date(current.date)+' · '+current.title})),close),
      body,msg,h('footer',null,
        h('button',{type:'button',class:'rel-link',text:all?'← Terbaru':'Semua pembaruan'+(n>1?' ('+n+' baru)':'')+' →',onclick:()=>show(s,!all)}),done));
    if(!dialog.open)dialog.showModal();
    body.scrollTop=0;
    body.focus({preventScroll:true});
  }
  async function session(sess){
    if(active && active.token===sess?.token)return;
    dialog.close();trigger.hidden=badge.hidden=true;
    active=null;
    if(!sess?.token||!sess.user)return;
    const user=sess.user;
    const s=active={token:sess.token,key:'zymuno:release:'+encodeURIComponent(user.uid||user.id||user.username||user.email)};
    const error=()=>{trigger.hidden=false;trigger.onclick=()=>{active=null;session(sess);};trigger.title='Gagal memuat pembaruan. Klik untuk mencoba lagi.';};
    try{
      const [list,state]=await Promise.all([
        fetch('./changelog.json',{cache:'no-cache'}).then(res=>res.json()),
        hy.changelog().catch(()=>null)
      ]);
      if(active!==s)return;
      s.list=list;s.latest=list.find(x=>x.notify);
      if(!s.latest)throw Error();
      const cached=read(s.key);
      s.read=rank(cached)>rank(state?.read)?cached:state?.read;
      update(s);
      trigger.hidden=false;
      trigger.onclick=()=>show(s,true);
      if(!state)trigger.title+=' · Status baca belum tersinkron';
      if(state && Object.hasOwn(state,'read') && unread(s).length && !document.querySelector('dialog[open]'))show(s,false);
    }catch{if(active===s)error();}
  }
  Z.releases={session};
})(window.ZymunoApp,window.ZymunoHybrid);
