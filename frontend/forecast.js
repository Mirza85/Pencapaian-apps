// Data Entry only. Missing dates stay absent. Day zero is never a sample.
(function (root) {
  'use strict';
  const methods = {weighted:'Berbobot', month:'Rata-rata bulan', week:'7 hari terakhir', recent:'3 hari terakhir', custom:'Rentang khusus'};
  const channels = {mp:'marketplace',ak:'akuisisi',crm:'crm'};
  const sum = rows => rows.reduce((a,b) => {
    for (const key of Object.keys(b)) if(key !== 'd') a[key]=(a[key]||0)+b[key];
    return a;
  },{});
  const scale = (row,n) => Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v*n]));
  function average(rows,method,range) {
    if (!rows.length) return null;
    const last=rows.at(-1).d;
    const mean=a=>a.length ? scale(sum(a),1/a.length) : null;
    if(method==='weighted'){
      const blocks=[[0,7,5],[7,14,3],[14,32,2]].map(([lo,hi,w])=>
        [mean(rows.filter(x=>last-x.d>=lo && last-x.d<hi)),w]).filter(([v])=>v);
      const total=blocks.reduce((a,b)=>a+b[1],0);
      return sum(blocks.map(([v,w])=>scale(v,w/total)));
    }
    if(method==='custom') return mean(rows.filter(x=>x.d>=range[0] && x.d<=range[1]));
    return mean(rows.filter(x=>x.d>last-({week:7,recent:3}[method]||31)));
  }
  function predict(rows,dim,method,range) {
    const pace=average(rows,method,range);
    if(!pace) return null;
    const actual=sum(rows), rest=scale(pace,dim-rows.length);
    return {actual,pace,rest,end:sum([actual,rest])};
  }
  function series(data,id,month,net,part='total'){
    const source=data[channels[id]], m=source?.months?.find(v=>v.key===month);
    if(!m) return [];
    const fields=source.fields;
    const days=new Map();
    function add(d,values){
      if (!values || d>m.lastDay || d<1) return;
      const read=name=>values[fields.indexOf(name)];
      const omz=read(id==='crm'?'omzet':net?'nOmzet':'gOmzet');
      if(!Number.isFinite(omz)) return;
      const clo=read(id==='mp'?(net?'nClosing':'gClosing'):'closing')||0;
      const row={omz,clo,biaya:read('biaya')||0,iklan:read('iklan')||0,platform:read('platform')||0,nonIklan:read('nonIklan')||0};
      days.set(d, sum([days.get(d)||{},row]));
    }
    if(id==='mp'){
      const index=source.channels.indexOf(part);
      if(index>=0) for(const row of m.days) add(row[0],row[index+1]);
    }else{
      for(const [k,rows] of Object.entries(m.variants)) if(part==='total'||part===k)
        for(const [d,...v] of rows) add(d,v);
    }
    return Array.from(days,([d,v])=>({d,...v})).sort((a,b)=>a.d-b.d);
  }
  function align(lists,limit) {
    if(!lists.length || lists.some(a=>!a.length)) return [];
    const maps=lists.map(a=>new Map(a.map(r=>[r.d,r])));
    return lists[0].filter(r=>r.d<=limit && maps.every(m=>m.has(r.d))).map(({d})=>({d,...sum(maps.map(m=>m.get(d)))}));
  }
  function scenarios(rows,pace){
    const values=rows.map(x=>x.omz).sort((a,b)=>a-b);
    const quantile=p=>values[Math.floor((values.length-1)*p)];
    return [Math.min(quantile(.25),pace),pace,Math.max(quantile(.75),pace)];
  }
  function snapshot(data,month,day){
    const dim=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();
    const result={};
    for(const basis of ['bersih','kotor']){
      const sets=Object.fromEntries(Object.keys(channels).map(id=>[id,series(data,id,month,basis==='bersih')]));
      for(const id of ['total',...Object.keys(sets)]){
        const rows=align(id==='total'?Object.values(sets):[sets[id]],day-1);
        if(!rows.length) continue;
        const estimates={};
        for(const method of Object.keys(methods)) if(method!=='custom')
          estimates[method]=Math.round(predict(rows,dim,method).end.omz);
        result[basis+'-'+id]={through:rows.at(-1).d,count:rows.length,estimates};
      }
    }
    return result;
  }
  root.Forecast={snapshot,methods,channels,sum,scale,average,predict,series,align,scenarios};
})(globalThis);
