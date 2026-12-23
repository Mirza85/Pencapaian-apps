const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
function fixture() {
  let now=Date.parse('2026-12-20T00:00:00+07:00');
  const store=new Map(),storage=new Map(),calls=[],sheets=[];
  const context={Date:class extends Date{static now(){return now;}},URL,Request,Response,AbortSignal,crypto,console,
    DurableObject:class {},TextEncoder,TextDecoder,fetch:async (url,opts)=>{
      assert.equal(new URL(url).hostname,'script.google.com');
      const payload=JSON.parse(opts.body).payload;
      sheets.push(payload);
      return Response.json({ok:!context.brokenSheet,inserted:payload.records.length,updated:0});
    }};
  const worker=fs.readFileSync('backend/worker.js','utf8').replace(/^export \{ (?:GeminiDesk|ShopeeClock) .*$/gm,'').replace('export default {','const worker = {');
  const clock=fs.readFileSync('backend/sync-clock.js','utf8').replace(/^import .*$/m,'').replace('export class','class');
  vm.runInNewContext(clock+'\nthis.Clock=ShopeeClock;',context);
  vm.runInNewContext(worker+'\nthis.worker=worker;',context);
  const obj=new context.Clock({storage:{get:async k=>structuredClone(storage.get(k)),put:async(k,v)=>storage.set(k,structuredClone(v))}},{});
  const env={SHOPEE_SHEET_URL:'https://script.google.com/macros/s/demo/exec',
    SHOPEE_CLOCK:{getByName:()=>obj},ZYMUNO_KV:{get:async k=>store.get(k)||null,put:async(k,v)=>store.set(k,v)}};
  store.set('shopee:config',JSON.stringify({env:'live',partnerKey:'dummy'}));
  store.set('shopee:shops',JSON.stringify([{shop_id:'1',shop_name:'Demo',env:'live',access_token:'test',expire_at:9999999999},
    {shop_id:'2',env:'sandbox',access_token:'test'}]));
  context.shopeeShopCall=async (cfg,shop,path,method,params)=>{
    cfg.meter.requests++;
    calls.push(path);
    assert.equal(shop.shop_id,'1');
    if(path.endsWith('get_order_list'))return {response:{order_list:params.order_status?[]:[{order_sn:'abc',order_status:'READY_TO_SHIP'}]}};
    if(path.endsWith('get_order_detail'))return {response:{order_list:context.partial?[]:[{order_sn:'abc',order_status:'READY_TO_SHIP',total_amount:150,item_list:[{item_id:3,model_quantity_purchased:1,model_discounted_price:150}]}]}};
    if(path.endsWith('get_all_cpc_ads_daily_performance'))return {response:[{date:params.end_date,expense:100,broad_gmv:300}]};
    if(path.endsWith('get_product_level_campaign_id_list'))return {response:{campaign_list:[]}};
    if(path.endsWith('get_return_list'))return {response:{return:[]}};
    if(path.endsWith('get_comment'))return {response:{item_comment_list:[],more:false}};
    throw Error('unexpected endpoint');
  };
  const run=async t=>{now=Date.parse('2026-12-20T'+t+':00+07:00');await context.worker.scheduled({scheduledTime:now},env);};
  return {context,env,run,obj,calls,sheets,store,storage};
}
test('hourly orders/ads, 3-hour returns, WIB reconciliation, unchanged data and exclusions',async()=>{
  const f=fixture();
  for(const time of ['00:00','00:01','00:02','00:03'])await f.run(time);
  assert.equal(f.sheets.filter(x=>x.fn!=='reviews').length,2);
  assert.equal(f.sheets[0].records[0].total_omzet,150);
  assert.equal((await f.obj.status()).jobs.length,7);
  await f.run('00:59');
  assert.equal((await f.obj.status()).history.length,4);
  for(const time of ['01:00','01:01','01:02','01:03','01:04','01:05'])await f.run(time);
  const s=await f.obj.status();
  assert.equal(s.history.filter(x=>x.night).length,3);
  assert.equal(s.history.filter(x=>x.status==='Tidak ada perubahan' && !x.night).length,3);
  assert.equal(f.calls.filter(x=>x.endsWith('get_order_detail')).length,2);
  assert(f.sheets.some(x=>x.records[0].date==='2026-12-19'));
  assert(!f.calls.some(x=>/livestream|video|stock|sku/.test(x)));
  assert.equal(s.history.filter(x=>x.fn==='returns'&&!x.night).length,1);
  await f.run('03:00');await f.run('03:01');await f.run('03:02');
  assert.equal((await f.obj.status()).history.filter(x=>x.fn==='returns'&&!x.night).length,2);
});
test('Sheets retry reads KV without a second Shopee request',async()=>{
  const f=fixture();f.context.brokenSheet=true;await f.run('00:00');
  assert.equal((await f.obj.status()).jobs[0].sheet,true);
  const before=f.calls.length;f.context.brokenSheet=false;await f.run('00:04');
  assert.equal(f.calls.length,before);assert.equal(f.sheets.length,2);
  assert.equal((await f.obj.status()).jobs[0].sheet,false);
});
test('no publication on missing order details or incomplete pages',async()=>{
  const f=fixture();f.context.partial=true;await f.run('00:00');
  assert.equal(f.sheets.length,0);
  assert.equal(f.store.has('shopee:archive:orders:1:2026-12'),false);
  assert.equal((await f.obj.status()).stats.retries,1);
});
test('manual pause, disabling schedule and admin authorization',async()=>{
  const f=fixture();
  const shops=JSON.parse(f.store.get('shopee:shops'));
  shops[0].expire_at=0;
  f.store.set('shopee:shops',JSON.stringify(shops));
  await f.obj.manual();await f.run('00:01');assert.equal(f.calls.length,0);
  await f.obj.configure({enabled:false});await f.run('00:05');assert.equal(f.calls.length,0);
  f.context.requireSession=async()=>({role:'member'});
  const res=await f.context.worker.fetch(new Request('https://example.test/api/shopee/auto-sync'),f.env,{});
  assert.equal(res.status,403);
});
test('daily campaign metric replaces only its day',()=>{
  const {context:c}=fixture();
  const [r]=c.mergeCampaignDays([{campaign_id:1,days:{'2026-12-01':[20,50],'2026-12-02':[40,100]}}],
    [{campaign_id:1,days:{'2026-12-02':[45,105]}}],'2026-12-02',false);
  assert.equal(r.expense,65);assert.equal(r.broad_gmv,155);
});
test('valid refunds survive unavailable failed delivery scan',async()=>{
  const f=fixture();
  await f.run('00:00');await f.run('00:01');
  const original=f.context.shopeeShopCall;
  let scanned;
  f.context.shopeeShopCall=async(cfg,shop,path,method,params)=>{
    if(path.endsWith('get_return_list'))return {response:{return:[{return_sn:'r1',status:'REFUND_PAID',refund_amount:100}]}};
    if(path.endsWith('get_order_list')){scanned=params;throw Error('error_param');}
    return original(cfg,shop,path,method,params);
  };
  await f.run('00:02');
  assert.equal(scanned.response_optional_fields,'order_status');
  assert.equal(scanned.order_status,undefined);
  assert.equal(f.sheets.at(-1).records[0].category,'refund');
  assert.match((await f.obj.status()).history[0].status,/gagal kirim/);
});
test('delivery cursor survives Sheets retry and does not repeat the refund query',async()=>{
  const f=fixture();
  await f.run('00:00');await f.run('00:01');
  const original=f.context.shopeeShopCall, scans=[];
  let refunds=0;
  f.context.shopeeShopCall=async(cfg,shop,path,method,params)=>{
    if(path.endsWith('get_return_list')){
      refunds++;
      return {response:{return:[{return_sn:'r2',status:'REFUND_PAID',refund_amount:200}]}};
    }
    if(path.endsWith('get_order_list')&&params.time_range_field!=='create_time'){
      scans.push(params);
      return {response:{order_list:[{order_sn:'x',order_status:'SHIPPED'}],more:scans.length<16,next_cursor:String(scans.length)}};
    }
    return original(cfg,shop,path,method,params);
  };
  f.context.brokenSheet=true;await f.run('00:02');
  f.context.brokenSheet=false;await f.run('00:06');
  assert.equal(scans.length,15);
  await f.run('00:07');
  await f.run('00:08');
  assert.equal(refunds,1);
  assert.equal(scans[15].cursor,'15');
  assert.equal(scans[15].time_to,scans[0].time_to);
  assert.equal((await f.obj.status()).history[0].status,'Tidak ada perubahan');
});

test('ratings sync preserves unique order counts, masks raw reviews and only publishes daily counts',async()=>{
 const f=fixture(),orig=f.context.shopeeShopCall;
 f.store.set('shopee:archive:orders:1:2026-12',JSON.stringify([{date:'2026-12-20',seller_orders:17,fbs_orders:4,sku_json:[{item_id:'15',product_name:'Zymuno For Femme'}]}]));
 f.store.set('shopee:archive:returns:1:2026-12',JSON.stringify([{order_sn:'private',record_type:'RETURN_REFUND'}]));
 const r={item_id:15,order_sn:'private',create_time:Date.parse('2026-12-20T00:00:00+07:00')/1000,comment:'bocor secret',rating_star:1,comment_id:'1'};
 f.context.shopeeShopCall=async(cfg,shop,path,m,p)=>{
   cfg.meter.requests++;
   if(path.endsWith('get_comment'))return {response:{item_comment_list:[r,r,{...r,comment_id:'2',rating_star:5}],more:false}};
   if(path.endsWith('get_order_list'))return {response:{order_list:p.time_from===r.create_time?[{order_sn:'private',order_status:'COMPLETED'},{order_sn:'omit',order_status:'CANCELLED'}]:[]}};
   throw Error('unexpected');
 };
 const cfg={meter:{requests:0}};
 const shops=JSON.parse(f.store.get('shopee:shops'));
 await f.context.syncRatings(f.env,cfg,shops[0],shops,{id:'1',name:'Demo'});
 const out=await f.context.readRatings(f.env);
 const a=out[0].rows[0];
 assert.equal(a.apiClosing,21);assert.equal(out[0].rows[1].apiClosing,null);
 assert.equal(a.closing,1);assert.equal(a.rated,1);assert.equal(a.ratedDone,1);
 assert.equal(a.bands[0],1);assert.equal(a.stars[4],1);assert.equal(a.unanswered,1);
 assert.equal(a.issues.Kemasan,2);assert.equal(a.variants['for femme'][0],1);assert.equal(a.withReturn,2);
 assert.doesNotMatch(JSON.stringify([out,f.sheets]),/private|secret/);
 assert.equal(f.sheets[0].fn,'reviews');
 assert(cfg.meter.requests<=38);
});

test('only isolated reviews with a fresh token may run during order import',async()=>{
 const f=fixture();
 await f.obj.manual();
 const claim=await f.obj.claim([{id:'1',name:'Test',reviewSafe:true}],Date.parse('2026-12-20T00:01:00+07:00'));
 assert.equal(claim.job.fn,'reviews');
 assert.equal(claim.job.reviewOnly,true);
 assert.equal(await f.obj.manual(),true);
});

test('product backfill resumes, deduplicates alerts and separates yearly rows',async()=>{
 const f=fixture(),shop=JSON.parse(f.store.get('shopee:shops'))[0];
 const now=Date.parse('2026-12-20T00:00:00+07:00')/1000;
 const row=(n,days,star,replied)=>({item_id:21,comment_id:n,create_time:now-days*86400,
   rating_star:star,comment_reply:replied?{reply:'ok'}:null});
 const seen=[];
 f.context.shopeeShopCall=async(cfg,shop,path,method,p)=>{
   cfg.meter.requests++;
   if(path.endsWith('get_order_list'))return {response:{order_list:[]}};
   const i=Number(p.cursor||0);
   if(!p.item_id)return {response:{item_comment_list:[row(1,0,1,false)],more:true,next_cursor:String(i+1)}};
   seen.push(i);
   return {response:{item_comment_list:[row(1,0,1,false),row(2,10,2,true),row(3,10,5,false),row(4,200,4,true)],
     more:i<10,next_cursor:String(i+1)}};
 };
 const job={id:'1',name:'Test',reviewDays:365};
 const run=()=>f.context.syncRatings(f.env,{meter:{requests:0}},shop,[shop],job);
 assert.equal((await run()).continueReviews,true);
 job.historyOnly=true;
 assert.equal((await run()).continueReviews,false);
 assert.deepEqual(seen,Array.from({length:11},(_,i)=>i));
 const [out]=await f.context.readRatings(f.env);
 assert.equal(out.progress.done,1);
 assert.equal(out.alerts,3);
 assert.equal(out.rows.reduce((n,r)=>n+r.stars[3],0),1);
 assert.equal(out.rows.reduce((n,r)=>n+r.open,0),2);
});

test('365-day WIB coverage counts unique dates, zero sales, and only actual review days',async()=>{
 const f=fixture(),day='2026-12-20';
 f.store.set('shopee:archive:index',JSON.stringify({monthsByFn:{orders:['2026-12','2025-12']}}));
 f.store.set('shopee:archive:orders:1:2025-12',JSON.stringify([{date:'2025-12-20'},{date:'2025-12-21'}]));
 f.store.set('shopee:archive:orders:1:2026-12',JSON.stringify([{date:day,total_orders:0},{date:day},{date:'2026-12-21'}]));
 const report=await f.context.archiveCoverage(f.env,'orders');
 assert.equal(report.start,'2025-12-21');
 assert.equal(report.items[0].count,2);
 assert.equal(report.items[0].last,day);
 f.store.set('shopee:ratings:v1:1:summary',JSON.stringify({rows:[{date:day,stars:[0,0,0,0,0]},{date:'2026-12-19',stars:[1,0,0,0,0]}]}));
 assert.equal((await f.context.archiveCoverage(f.env,'reviews')).items[0].count,1);
});
