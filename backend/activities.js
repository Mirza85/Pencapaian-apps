function normalizeMarketingActivity(raw, session, existing) {
  const clean = (v, max = 300) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const startDate = clean(raw.startDate, 10);
  const endDate = clean(raw.endDate || startDate, 10);
  const validIso = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  if (!validIso(startDate)) return { error: 'Tanggal mulai harus valid (YYYY-MM-DD).' };
  if (!validIso(endDate) || endDate < startDate) return { error: 'Tanggal selesai harus sama atau setelah tanggal mulai.' };
  const activityType = clean(raw.activityType, 120);
  if (!activityType) return { error: 'Jenis aktivitas wajib dipilih atau diisi.' };
  const division = clean(raw.division || 'Semua Divisi', 60);
  const marketplace = clean(raw.marketplace || 'Semua', 60);
  const store = clean(raw.store || 'Semua Toko', 100);
  const variant = clean(raw.variant || 'Semua Varian', 80);
  const beforeState = clean(raw.beforeState, 240);
  const afterState = clean(raw.afterState, 240);
  const goal = clean(raw.goal, 240);
  const notes = clean(raw.notes, 600);
  const nowIso = new Date().toISOString();
  const id = existing && existing.id
    ? String(existing.id)
    : (clean(raw.id, 60) || ('ACT-' + startDate.replace(/-/g, '') + '-' + crypto.randomUUID().slice(0, 12).toUpperCase()));
  const createdBy = (existing && existing.createdBy)
    ? String(existing.createdBy)
    : clean((session && (session.displayName || session.username || session.email)) || 'Admin', 80);
  return {
    id,
    startDate,
    endDate,
    division,
    marketplace,
    store,
    variant,
    activityType,
    beforeState,
    afterState,
    goal,
    notes,
    createdBy,
    timestamp: nowIso,
  };
}

// Dedicated object name marketing-v2 serializes edits, sync and recovery.
// Only trusted worker RPC supplies session.uid. Spreadsheet columns never grant ownership.
const fields=["id","startDate","endDate","division","marketplace","store","variant","activityType","beforeState","afterState","goal","notes","createdBy","timestamp"];
const key='marketing:activities', logKey='marketing:activity_logs';
const values=item=>fields.map(k=>String(item[k]??''));
const signature=item=>JSON.stringify(values(item).slice(0,12));
const canEdit=(user,item)=>user.role==='admin'||(!!user.uid&&item.ownerUid===user.uid);
const fail=(status,error)=>({ok:false,status,error});
const iso=()=>new Date().toISOString();
function audit(s,user,action,item,detail){
  s.logs.unshift({id:'LOG-'+crypto.randomUUID(),timestamp:iso(),action,activityId:item.id||'-',
    activityType:item.activityType||'Sinkronisasi',startDate:item.startDate||iso().slice(0,10),endDate:item.endDate||item.startDate||iso().slice(0,10),
    division:item.division||'Semua Divisi',store:item.store||'Semua Toko',actor:user.displayName||user.username||'Sistem',detail});
  s.logs.length=Math.min(s.logs.length,1500);
}
function view(s,user){
  const items=s.items.filter(a=>!a.deleted).map(({ownerUid,base,pending,conflict,...item})=>({
    ...item,editable:canEdit(user,{ownerUid}),pending:!!pending,conflict:!!conflict
  }));
  const archived=user.role==='admin'?s.items.filter(a=>a.deleted).map(a=>({id:a.id,activityType:a.activityType,startDate:a.startDate})): [];
  return {ok:true,items,archived,logs:s.logs,updatedAt:s.updatedAt,sheetSync:s.sync||null};
}
function mergeSheet(s,rows,user){
  if(!Array.isArray(rows))throw Error('Respons SPS tidak valid.');
  const map=new Map();
  for(const row of rows){
    if(!Array.isArray(row)||row.length<14||!row[0]||map.has(row[0]))throw Error('ID di SPS kosong atau ganda.');
    const item=Object.fromEntries(fields.map((k,i)=>[k,String(row[i]??'')]));
    item.deleted=row[14]==='ARSIP';
    if(!item.activityType || !validDate(item.startDate) || (item.endDate&&(!validDate(item.endDate)||item.endDate<item.startDate)))throw Error('Periksa tanggal dan jenis aktivitas di SPS.');
    map.set(item.id,item);
  }
  const next=[];
  for(const old of s.items){
    const remote=map.get(old.id);
    map.delete(old.id);
    if(!remote){
      next.push({...old,conflict:'ID tidak ditemukan di SPS'});continue;
    }
    if(old.pending && (signature(remote)!==signature(old)||remote.deleted!==!!old.deleted)){
      next.push({...old,conflict:'SPS dan web sama-sama berubah'});continue;
    }
    const changed=signature(remote)!==signature(old)||remote.deleted!==!!old.deleted;
    const row={...remote,ownerUid:old.ownerUid,createdBy:old.createdBy||remote.createdBy,
      source:old.source||'Website',timestamp:changed?iso():old.timestamp,base:values(remote)};
    if(changed)audit(s,user,'IMPORT',row,'Perubahan dari SPS');
    next.push(row);
  }
  for(const row of map.values()){
    next.push({...row,base:values(row),source:'SPS',timestamp:row.timestamp||iso()});
    audit(s,user,'IMPORT',row,'Ditambahkan dari SPS');
  }
  s.items=next;
}
const validDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
// Split large timelines well below the per-value Durable Object storage limit.
async function saveState(storage,state){
  const raw=JSON.stringify(state), count=Math.ceil(raw.length/24000);
  await storage.transaction(async tx=>{
    const old=await tx.get('timeline-count')||0;
    for(let i=0;i<count;i++)await tx.put('timeline:'+i,raw.slice(i*24000,(i+1)*24000));
    for(let i=count;i<old;i++)await tx.delete('timeline:'+i);
    await tx.put('timeline-count',count);
  });
}
async function loadState(storage){
  const count=await storage.get('timeline-count');
  if(!count)return null;
  const chunks=await Promise.all(Array.from({length:count},(_,i)=>storage.get('timeline:'+i)));
  return JSON.parse(chunks.join(''));
}
async function commit(storage,env,s){
  s.items.sort((a,b)=>b.startDate.localeCompare(a.startDate)||b.timestamp.localeCompare(a.timestamp));
  const items=s.items.filter(x=>!x.deleted).map(({base,ownerUid,...a})=>a);
  await saveState(storage,s);
  try {
    await Promise.all([env.ZYMUNO_KV.put(key,JSON.stringify({items,updatedAt:s.updatedAt})),env.ZYMUNO_KV.put(logKey,JSON.stringify({logs:s.logs}))]);
  } catch {
    s.sync={...s.sync,ok:false,error:'Perubahan tersimpan. Salinan KV tertunda. '+(s.sync.error||'')};
    await saveState(storage,s);
  }
}
async function exchange(env,s,secret,user){
  const url=new URL(env.SHOPEE_SHEET_URL);
  if(url.protocol!=='https:'||url.hostname!=='script.google.com')throw Error('URL Apps Script tidak valid.');
  const changes=s.items.filter(x=>x.pending).map(x=>({row:values(x),base:x.base||null,deleted:!!x.deleted,wasDeleted:!!x.wasDeleted}));
  const res=await fetch(url.href,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},signal:AbortSignal.timeout(24000),
    body:JSON.stringify({action:'reconcileActivitiesV2',apiKey:env.SHOPEE_SHEET_KEY||'',payload:{secret,changes,logs:s.logs}})});
  const body=res.ok?await res.json().catch(()=>null):null;
  if(!body?.ok||body.version!==2)throw Error(body?.issue||'Periksa deployment Apps Script v3.1 dan kunci sinkronisasi.');
  mergeSheet(s,body.rows,user);
  const conflicts=s.items.filter(x=>x.conflict).map(x=>x.id);
  s.sync={ok:!conflicts.length,at:iso(),synced:body.rows.filter(r=>r[14]!=='ARSIP').length,logsSynced:body.logsSynced,
    sheetName:'Zymuno AI Knowledge · Aktivitas',error:conflicts.length?'Konflik, data dipertahankan di kedua sisi. Periksa ID '+conflicts.join(', '):''};
}
export async function handleActivity(storage,env,method,user,body){
  const admin=user.role==='admin';
  if(!['member','admin','system'].includes(user.role))return fail(403,'Akses ditolak.');
  let s=await loadState(storage);
  if(!s){
    const initial=JSON.parse(await env.ZYMUNO_KV.get(key)||'{}');
    const logs=JSON.parse(await env.ZYMUNO_KV.get(logKey)||'{}').logs||[];
    s={...initial,items:(initial.items||[]).map(x=>({...x,base:values(x)})),logs};
    await saveState(storage,s);
  }
  if(method==='GET')return view(s,user);
  let secret=await storage.get('bridge');
  if(method==='POST'&&body.action==='bridge'){
    if(!admin)return fail(403,'Khusus admin.');
    if(!secret){secret=crypto.randomUUID()+crypto.randomUUID();await storage.put('bridge',secret);}
    return {ok:true,secret};
  }
  if(method==='POST'&&body.action==='sync_sheet'){
    if(user.role!=='system')audit(s,user,'SYNC_SHEET',{},'Permintaan sinkronisasi dua arah');
    if(user.role==='system'&&!secret)return {ok:false};
  }else{
    if(!user.uid || !['POST','DELETE'].includes(method))return fail(403,'Akses ditolak.');
    if(body.id!=null && typeof body.id!=='string')return fail(400,'ID tidak valid.');
    const existing=s.items.find(x=>x.id===body.id);
    if(body.id&&!existing)return fail(404,'ID aktivitas tidak ditemukan.');
    if(existing&&!canEdit(user,existing))return fail(403,'Hanya pemilik atau admin yang bisa mengubah aktivitas.');
    if(existing&&body.revision&&body.revision!==existing.timestamp)return fail(409,'Aktivitas berubah. Muat ulang dahulu.');
    if(body.action==='restore'){
      if(!admin||!existing?.deleted)return fail(403,'Hanya admin dapat memulihkan arsip.');
      existing.deleted=false;existing.wasDeleted=existing.pending?existing.wasDeleted:true;
      existing.pending=true;existing.timestamp=iso();audit(s,user,'RESTORE',existing,'Dipulihkan admin');
    }else if(method==='DELETE'){
      if(!existing||existing.deleted)return fail(404,'Aktivitas tidak ditemukan.');
      existing.deleted=true;existing.pending=true;existing.timestamp=iso();audit(s,user,'DELETE',existing,'Dipindahkan ke arsip');
    }else{
      if(existing?.deleted)return fail(409,'Aktivitas sudah diarsipkan.');
      const item=normalizeMarketingActivity(body,user,existing);
      if(item.error)return fail(400,item.error);
      const entry={...existing,...item,ownerUid:existing?existing.ownerUid:user.uid,pending:true,source:existing?.source||'Website'};
      if(existing)Object.assign(existing,entry);else s.items.push(entry);
      audit(s,user,existing?'UPDATE':'CREATE',item,existing?'Diubah melalui dashboard':'Dibuat melalui dashboard');
    }
  }
  s.updatedAt=iso();
  s.sync={...s.sync,ok:false,error:secret?'Menunggu sinkronisasi SPS.':'Admin perlu mengaktifkan koneksi SPS v3.1.'};
  await saveState(storage,s);
  if(secret){
    try{await exchange(env,s,secret,user);}
    catch(e){s.sync.error='Sinkronisasi tertunda. '+e.message;}
  }
  await commit(storage,env,s);
  return user.role==='system'?{ok:s.sync.ok}:view(s,user);
}
