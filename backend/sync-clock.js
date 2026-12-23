import { DurableObject } from 'cloudflare:workers';

// One coordinator per shared archive index. Business rows stay in ZYMUNO_KV.
// RPC is internal; the Worker checks the admin session before exposing controls.
const minute = 60000;
const hour = 60 * minute;
const wib = 7 * hour;
const kinds = ['orders', 'ads', 'returns', 'reviews'];
const date = t => new Date(t + wib).toISOString().slice(0, 10);
const initial = () => ({
  enabled: true, intervals: { orders: 1, ads: 1, returns: 3, reviews: 3 },
  jobs: {}, history: [], manualUntil: 0, stats: {}, heartbeat: 0
});

export class ShopeeClock extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.storage = ctx.storage;
  }

  async activity(method,user,body) {
    const {handleActivity}=await import('./activities.js');
    const run=()=>handleActivity(this.storage,this.env,method,user,body);
    const task=(this.activityQueue||Promise.resolve()).then(run);
    this.activityQueue=task.catch(()=>{});
    return task;
  }

  async status() {
    const s = await this.storage.get('clock') || initial();
    s.intervals.reviews ??= 3;
    return { reviewDays:s.reviewDays||90,enabled:s.enabled, intervals:s.intervals, history:s.history, heartbeat:s.heartbeat,
      stats:s.stats, manualUntil:s.manualUntil, busyUntil:s.busyUntil || 0,
      jobs:Object.values(s.jobs).map(({id,name,fn,night,ok,attempts,due,sheet,failed}) =>
        ({id,name,fn,night,ok,attempts,due,sheet:!!sheet,failed})) };
  }

  async configure(input) {
    const s = await this.storage.get('clock') || initial();
    s.intervals.reviews ??= 3;
    if (typeof input.enabled === 'boolean') s.enabled=input.enabled;
    for (const fn of kinds) {
      const interval=Number(input.intervals?.[fn]);
      if ([1,2,3,6,12,24].includes(interval) && interval!==s.intervals[fn]) {
        s.intervals[fn]=interval;
        for (const j of Object.values(s.jobs)) if (j.fn===fn && !j.night && !j.attempts && !j.sheet) j.due=0;
      }
    }
    if([90,365].includes(input.reviewDays)){
      s.reviewDays=input.reviewDays;
      s.reviewRun=Date.now();
      for(const j of Object.values(s.jobs))if(j.fn==='reviews'){j.due=0;j.historyOnly=false;}
    }
    if (input.run && s.enabled) {
      for (const j of Object.values(s.jobs)) {
        if (!j.night && !j.pending) j.due=0;
      }
    }
    await this.storage.put('clock',s);
    return this.status();
  }

  async manual() {
    const s=await this.storage.get('clock') || initial();
    s.intervals.reviews ??= 3;
    if (s.busyUntil>Date.now() && !s.reviewOnly) return false;
    s.manualUntil=Date.now()+3*minute;
    // An interrupted snapshot must never overwrite a fresher manual import.
    for (const j of Object.values(s.jobs)) {
      if (j.fn!=='reviews' && j.pending) { delete j.pending; j.due=0; }
    }
    await this.storage.put('clock',s);
    return true;
  }

  async claim(shops,now) {
    const s=await this.storage.get('clock') || initial();
    s.intervals.reviews ??= 3;
    if (!s.enabled || s.busyUntil>now || s.heartbeat>=now) return null;
    // Review snapshots neither update the shared archive index nor replace order records.
    const manual=s.manualUntil>now;
    const safe=new Set(shops.filter(x=>x.reviewSafe).map(x=>String(x.id)));
    if(manual&&!safe.size)return null;
    const ids=new Set(shops.map(x=>String(x.id)));
    for (const [key,j] of Object.entries(s.jobs)) if (!ids.has(j.id)) delete s.jobs[key];
    s.heartbeat=now;
    for (const shop of shops) {
      for (const fn of kinds) {
        for (const night of (fn==='reviews'?[false]:[false,true])) {
          const key=[shop.id,fn,Number(night)].join(':');
          const j=s.jobs[key] ||= {key,id:String(shop.id),fn,night,attempts:0,ok:0,
            due:fn==='reviews'?(manual?now:now+3*minute):night?Date.parse(date(now)+'T01:00:00+07:00'):Math.floor(now/hour)*hour};
          if(fn==='reviews'&&!j.ratingV2){
            j.ratingV2=true;
            if(j.ok)j.due=0;
          }
          j.name=shop.name;
          if (night && !j.ok && !j.pending && !j.attempts && !j.sheet && now-j.due>=hour)
            j.due+=24*hour;
        }
      }
    }
    const queue=Object.values(s.jobs).filter(j=>j.due<=now&&(!manual||(j.fn==='reviews'&&safe.has(j.id))))
      .sort((a,b)=>Number(!!b.sheet)-Number(!!a.sheet) || a.due-b.due || Number(a.night)-Number(b.night));
    const j=queue[0];
    if (!j) {
      if (now-(s.idleSaved||0)>=5*minute) {
        s.idleSaved=now;
        await this.storage.put('clock',s);
      }
      return null;
    }
    const token=crypto.randomUUID();
    s.reviewOnly=j.fn==='reviews'&&safe.has(j.id);
    s.token=token;
    s.busyUntil=now+12*minute;
    j.day=j.pending?.day || j.sheet?.day || date(now-(j.night?24*hour:0));
    await this.storage.put('clock',s);
    return {token,job:{...j,reviewOnly:s.reviewOnly,reviewDays:s.reviewDays||90,reviewRun:s.reviewRun||0}};
  }

  async finish(token,key,result) {
    const s=await this.storage.get('clock');
    if (!s || token!==s.token) return;
    const j=s.jobs[key], now=Date.now();
    s.busyUntil=0;
    delete s.token;
    delete s.reviewOnly;
    if (s.stats.date!==date(now)) s.stats={date:date(now),requests:0,rows:0,retries:0};
    s.stats.requests+=result.requests||0;
    s.stats.rows+=result.rows||0;
    if (result.pending) {
      delete j.sheet;
      j.pending=result.pending;
      j.due=now;
      j.attempts=0;
    } else {
      if (result.sheet) { j.sheet=result.sheet; delete j.pending; }
      if (result.error) {
        j.attempts++;
        s.stats.retries++;
        j.failed=result.error;
        j.due=now+[3,10,30,60][Math.min(j.attempts-1,3)]*minute;
        if (j.attempts>=3) delete j.pending;
      } else {
        delete j.sheet;
        delete j.pending;
        j.ok=now;
        j.failed='';
        j.attempts=0;
        const interval=s.intervals[j.fn]*hour;
        j.due=j.night ? Date.parse(date(now)+'T01:00:00+07:00')+24*hour :
          (Math.floor((now+wib)/interval)+1)*interval-wib;
        if(j.fn==='reviews'){
          j.historyOnly=!!result.continueReviews;
          if(j.historyOnly)j.due=now+2*minute;
        }
      }
    }
    s.history.unshift({at:now,name:j.name,fn:j.fn,night:j.night,rows:result.rows||0,
      calls:result.requests||0, status:result.error || (result.pending?'Lanjut halaman berikutnya':result.note || 'Berhasil')});
    s.history=s.history.slice(0,80);
    await this.storage.put('clock',s);
  }
}
