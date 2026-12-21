const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
function fixture(){
  const store=new Map(),calls=[];
  let now=Date.parse('2026-12-21T23:59:00+07:00');
  const ctx={console:{warn(){}},crypto,TextEncoder,TextDecoder,AbortSignal,Response,Date:class extends Date{static now(){return now;}},
    DurableObject:class{constructor(ctx,env){Object.assign(this,{ctx,env});}},
    fetch:async(url,opts)=>{
      assert.equal(new URL(url).hostname,'generativelanguage.googleapis.com');
      assert.equal(opts.redirect,'manual');
      if(ctx.redirect)return new Response(null,{status:302,headers:{Location:'https://example.org/'}});
      if(ctx.invalid)return Response.json({error:{details:[{reason:'API_KEY_INVALID'}]}},{status:400});
      if(!opts.body)return Response.json({models:['flash','pro','flash-lite'].map(k=>({name:'models/gemini-3.1-'+k,supportedGenerationMethods:['generateContent']}))});
      calls.push({url,opts});
      if(ctx.rejection && calls.length===1)return Response.json({error:{message:ctx.rejection.message}},{status:ctx.rejection.status});
      return ctx.fail?new Response('',{status:429}):Response.json({usageMetadata:{totalTokenCount:800},candidates:[{content:{parts:[{text:'Jawaban'}]}}]});
    }};
  const src=fs.readFileSync('backend/gemini.js','utf8').replace(/^import .*$/m,'').replace('export class','class');
  vm.runInNewContext(src+'\nthis.Desk=GeminiDesk;',ctx);
  const db={get:k=>structuredClone(store.get(k)),put:(k,v)=>store.set(k,structuredClone(v)),delete:k=>store.delete(k)};
  const env={AI_DESK:{getByName:()=>({secret:()=>new Uint8Array(32)})}};
  const desk=new ctx.Desk({storage:{kv:db}},env);
  const users=[{id:'a',admin:true},{id:'b',admin:false}];
  const run=(id,b)=>desk.run(users.find(u=>u.id===id),users,b,{scope:'A'});
  return {ctx,store,run,calls,desk,tick:()=>now+=60000};
}
const connect={action:'connect',key:'test-only-key-abcdefghijk',source:'workspace'};
const chat={action:'chat',question:'kenapa?',mode:'auto',source:'workspace'};
const status={action:'status'},policy={action:'policy',id:'b',limit:1,personal:true,pro:true};
test('one last workspace chat, private history, reset WIB, separate personal billing',async()=>{
  const {run,store,tick,calls}=fixture();
  assert.equal((await run('b',connect)).ok,false);
  assert.equal((await run('b',policy)).ok,false);
  await run('a',connect);await run('a',policy);
  assert(!JSON.stringify([...store]).includes(connect.key));
  const res=await Promise.all([run('b',chat),run('b',chat)]);
  assert.equal(res.filter(r=>r.ok).length,1);
  assert.equal((await run('b',chat)).ok,false);
  assert.match(calls[0].url,/pro:generateContent/);
  assert.equal((await run('a',status)).history.length,0);
  assert.equal((await run('b',status)).users,undefined);
  await run('b',{...connect,source:'personal',key:connect.key+'2'});
  assert((await run('b',{...chat,source:'personal'})).ok);
  assert.equal(calls[1].opts.headers['x-goog-api-key'],connect.key+'2');
  assert(!calls[1].opts.body.includes('Jawaban'));
  assert.equal((await run('b',status)).me.used,1);
  assert.equal((await run('b',status)).spent,800);
  tick();assert.equal((await run('b',status)).me.used,0);
  assert((await run('b',chat)).ok);
});
test('revocation, model restrictions, failure refund, token budget',async()=>{
  const {run,ctx,calls}=fixture();
  await run('a',connect);await run('b',{...connect,source:'personal'});
  await run('a',{...policy,personal:false,pro:false});
  assert(!(await run('b',{...chat,source:'personal'})).ok);
  assert(!(await run('b',{...chat,mode:'pro'})).ok);
  ctx.fail=true;
  assert(!(await run('b',chat)).ok);
  assert.match(calls[0].url,/flash:generateContent/);
  assert.equal((await run('b',status)).me.used,0);
  await run('a',{action:'budget',value:1});
  ctx.fail=false;assert(!(await run('b',chat)).ok);
  assert.equal(calls.length,1);
  assert((await run('b',{action:'remove',source:'personal'})).ok);
  assert(!(await run('b',status)).me.connected);
});
test('authenticated access, archived aggregates only, no buyer details or Shopee requests',async()=>{
  const {desk,calls,run}=fixture();
  const ctx={URL,Request,Response,TextEncoder,TextDecoder,crypto,btoa,atob,console};
  const src=fs.readFileSync('backend/worker.js','utf8').replace(/^export \{ .*$/gm,'').replace('export default {','const worker = {');
  vm.runInNewContext(src,ctx);
  const user={id:'b',username:'demo',role:'member'};
  const kv={'auth:users':[user],'shopee:shops':[{shop_id:1,shop_name:'Toko A'}],
    'shopee:archive:orders:1:2026-01':[{date:'2026-01-10',seller_orders:2,seller_omzet:40000,order_sn:'PRIVATE'}]};
  const env={AUTH_SECRET:'local-test-only',AI_DESK:{getByName:()=>desk},ZYMUNO_KV:{get:k=>JSON.stringify(kv[k])}};
  const url=new URL('https://test.local/api/shopee/gemini');
  const req=async(role,b)=>{
    const token=await ctx.signSessionToken({role,uid:'b',username:'demo'},env);
    return ctx.handleApi(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(b)}),url,env);
  };
  await run('a',connect);
  assert.equal((await req('reviewer',status)).status,403);
  assert.equal((await req('admin',status)).status,403);
  const body={...chat,action:'brief',start:'2026-01-01',end:'2026-01-25',shop:'all'};
  const res=await req('member',body);
  assert.equal(res.status,200);
  const value=await res.text();
  assert(value.includes('20000'));assert(!value.includes('PRIVATE'));
  assert.equal((await req('member',chat)).status,410);
  assert.equal((await req('member',{action:'center'})).status,200);
  assert.equal(calls.length,0);
  user.active=false;
  assert.equal((await req('member',status)).status,403);
});

test('reject redirects and invalid keys without overwriting the working connection',async()=>{
  const {run,ctx,calls}=fixture();
  assert((await run('a',connect)).ok);
  ctx.redirect=true;
  const replacement={...connect,key:connect.key+'2'};
  assert.match((await run('a',replacement)).error,/mengalihkan/);
  ctx.redirect=false;
  ctx.invalid=true;
  assert.match((await run('a',replacement)).error,/API key tidak valid/);
  ctx.invalid=false;
  assert((await run('b',chat)).ok);
  assert.equal(calls[0].opts.headers['x-goog-api-key'],connect.key);
});

test('Auto retries inaccessible Pro on Flash using one reservation and the same account',async()=>{
  const {run,ctx,calls}=fixture();
  await run('a',connect);await run('a',policy);
  ctx.rejection={status:403,message:'Permission denied'};
  assert((await run('b',chat)).ok);
  assert.equal(calls.length,2);
  assert.match(calls[1].url,/flash:generateContent/);
  assert.equal(calls[1].opts.headers['x-goog-api-key'],connect.key);
  const data=await run('b',status);
  assert.equal(data.me.used,1);
  assert.equal(data.spent,800);
  assert.equal(data.history[0].model,'gemini-3.1-flash');
});
test('billing and manual model errors are actionable, redacted and refunded',async()=>{
  for(const [mode,code] of [['auto','BILLING'],['pro','ACCESS']]){
    const {run,ctx,calls}=fixture();
    await run('a',connect);
    ctx.rejection={status:403,message:(mode==='auto'?'requires billing ':'permission denied ')+connect.key};
    const res=await run('b',{...chat,mode});
    assert(res.error.includes(code));
    assert(!res.error.includes(connect.key));
    assert.equal(calls.length,1);
    assert.equal((await run('b',status)).me.used,0);
  }
});

test('Auto can use Flash Lite after unavailable Flash',async()=>{
  const {run,ctx,calls}=fixture();
  await run('a',connect);
  ctx.rejection={status:404,message:'model not found'};
  assert((await run('b',{...chat,question:'Omzet hari ini?'})).ok);
  assert.match(calls[1].url,/flash-lite:generateContent/);
});
