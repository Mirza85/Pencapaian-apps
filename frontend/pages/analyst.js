/* Analisis lokal. Model hanya melihat data sampai akhir periode yang dipilih. */
(function (Z) {
  'use strict';
  const { h, rpFull: rp, pct, f0, f1, SRC_NAME } = Z;
  const sum = xs => xs.reduce((s, x) => s + x, 0);
  const mean = xs => sum(xs) / xs.length;
  const signed = x => (x > 0 ? '+' : '') + rp(x);
  const change = (a,b) => a === b ? 'stabil' :
    (a > b ? 'naik ' : 'turun ') + (b > 0 ? pct(Math.abs(a-b)/b) : rp(Math.abs(a-b)));

  // Pisahkan efek volume dan nilai transaksi dengan membagi efek interaksi secara merata.
  function factors(a, b) {
    if (!(a.clo > 0 && b.clo > 0)) return null;
    const volume = (a.clo-b.clo) * (a.omz/a.clo + b.omz/b.clo) / 2;
    return { volume, value: a.omz-b.omz-volume };
  }

  function series(ids, rows, count) {
    const data = [];
    for (let d=1; d<=count; d++) {
      const values = ids.map(id => rows[id].find(r => r.d === d)?.omz);
      if (values.some(v => !Number.isFinite(v))) data.length = 0;
      else data.push(sum(values));
    }
    return data;
  }

  // Regresi linear antara omzet hari ini dan hari yang sama seminggu lalu.
  function fit(xs) {
    const x = xs.slice(0,-7), y = xs.slice(7);
    const mx = mean(x), my = mean(y);
    const variance = sum(x.map(v => (v-mx)**2));
    const slope = variance ? sum(x.map((v,i) => (v-mx)*(y[i]-my))) / variance : 0;
    return v => Math.max(0, my + slope*(v-mx));
  }

  function forecast(xs, remaining) {
    if (xs.length < 7 || !remaining || xs.some(v => v < 0)) return null;
    const avg = mean(xs.slice(-7));
    let useModel = false, error = null;
    if (xs.length >= 28) {
      // Simulasi satu minggu ke depan tanpa menggunakan data minggu uji.
      const train = xs.slice(0,-7), test = xs.slice(-7);
      const fn = fit(train), baseline = mean(train.slice(-7));
      const mae = mean(test.map((v,i) => Math.abs(v-fn(train[train.length-7+i]))));
      const naive = mean(test.map(v => Math.abs(v-baseline)));
      useModel = mae < naive;
      error = Math.min(mae,naive);
    }
    const next = useModel ? fit(xs) : () => avg;
    const week = xs.slice(-7).map(next);
    return { extra: sum(Array.from({length:remaining}, (_,i) => week[i%7])), useModel, error };
  }

  function render(root, {md,basis,days,current,prior,a,b,history}) {
    const {ids,L,dim,label} = md;
    const detailOpen = root.querySelector('details')?.open;
    Z.clear(root);
    root.hidden = false;
    const el = (tag,cls,...children) => h(tag,{class:cls},...children);
    const note = text => el('p','za-note',text);
    const card = (title,metric,body) => el('div','za-card',el('span','za-label',title),el('strong','',metric),body);
    const grid = el('div','za-grid');
    let headline = basis + ' ' + rp(current.omz);
    let period = label + ' · tanggal 1–' + L;
    let action = 'Lengkapi data bulan sebelumnya untuk membandingkan kanal pada tanggal yang sama.';
    let details = null;
    if (days && [a,b].some(t => series(ids,t.rowsBy,days).length !== days)) {
      action = 'Ada tanggal dengan data omzet yang hilang. Lengkapi baris harian sebelum membandingkan kedua periode.';
    } else if (days) {
      const delta = a.omz-b.omz;
      headline = basis + ' ' + change(a.omz,b.omz) + (delta ? ' (' + signed(delta) + ')' : '');
      period = label + ' dibanding ' + prior + ' · tanggal 1–' + days + ' di kedua bulan';
      const channels = ids.map(id => ({id, diff:a.per[id].omz-b.per[id].omz}))
        .sort((x,y) => Math.abs(y.diff)-Math.abs(x.diff));
      const lead = channels.find(c => c.diff*delta > 0) || channels[0];
      const name = SRC_NAME[lead.id], now = a.per[lead.id], before = b.per[lead.id];
      const f = factors(now,before);
      grid.append(card('Perubahan kanal' + (lead.diff ? ' · ' + name : ''),
        lead.diff ? signed(lead.diff) : 'Semua kanal stabil',
        note(lead.diff ? rp(before.omz) + ' → ' + rp(now.omz) :
          'Omzet tiap kanal sama dengan periode pembanding.')));
      if (f && lead.diff) {
        const volume = Math.abs(f.volume) >= Math.abs(f.value);
        grid.append(card('Pengaruh terbesar · ' + name, volume ? 'Jumlah closing' : 'Omzet per closing',
          note('Efek jumlah closing ' + signed(f.volume) + ', efek nilai per closing ' + signed(f.value) + '.')));
        action = volume ? 'Cek jumlah kunjungan atau lead dan rasio konversi ' + name +
          '. Closing berubah dari ' + f0(before.clo) + ' menjadi ' + f0(now.clo) + '.' :
          'Bandingkan komposisi produk, paket dan diskon di ' + name + '. Nilai per closing berubah dari ' +
          rp(before.omz/before.clo) + ' menjadi ' + rp(now.omz/now.clo) + '.';
      } else {
        action = lead.diff ? 'Cek kelengkapan data closing ' + name + ' di kedua periode sebelum membandingkan nilai transaksi.' :
          'Bandingkan biaya tiap kanal untuk melihat apakah omzet yang sama memerlukan biaya lebih besar.';
      }
      if (a.cac != null && b.cac != null) {
        const diff = (a.cac-b.cac)*100;
        grid.append(card('Rasio biaya terhadap omzet', pct(b.cac)+' → '+pct(a.cac),
          note('Biaya ' + change(a.biaya,b.biaya) + '. Rasio ' + (Math.abs(diff)<0.05 ? 'relatif stabil' :
            (diff>0?'naik ':'turun ') + f1(Math.abs(diff))+' poin persentase') + '.')));
      }
      details = h('details',{open:detailOpen},h('summary',{text:'Lihat perhitungan per kanal'}),
        ...channels.map(({id,diff}) => el('div','za-row',h('b',{text:SRC_NAME[id]}),
          el('span','',rp(b.per[id].omz)+' → '+rp(a.per[id].omz)),el('strong','',signed(diff)))),
        el('div','za-row',h('b',{text:'Total'}),el('span','',rp(b.omz)+' → '+rp(a.omz)),el('strong','',signed(delta))),
        note('Efek jumlah closing memakai perubahan jumlah dikali rata-rata nilai per closing kedua periode. Sisanya adalah efek nilai per closing. Angka ini menjelaskan perubahan secara matematis, bukan penyebab bisnisnya.'));
    }
    if (L < dim) {
      const xs = series(ids,current.rowsBy,L);
      const older = history && xs.length === L ? series(ids,history.rows,history.days) : [];
      const pred = xs.length === L ? forecast(older.concat(xs),dim-L) : null;
      grid.append(card('Proyeksi akhir ' + label, pred ? rp(current.omz+pred.extra) : 'Data belum cukup',
        note(pred ? 'Aktual sampai tanggal ' + L + ' ditambah ' + rp(pred.extra) + ' untuk ' + (dim-L) +
          ' hari tersisa. ' + (pred.useModel ? 'Regresi mingguan dengan pola 7 hari berulang.' : 'Rata-rata 7 hari terakhir.') +
          (pred.error == null ? '' : ' Rata-rata selisih absolut pada 7 hari uji ' + rp(pred.error) + ' per hari.') :
          'Perlu 7 hari berurutan dengan omzet nonnegatif di seluruh kanal yang dimuat.')));
    }
    root.append(el('div','za-head',h('h2',{text:'AI Analyst'}),el('span','za-label','Analisis lokal')),
      el('h3','',headline),note(period + ' · ' + ids.map(id=>SRC_NAME[id]).join(', ')),grid,
      el('p','za-action',h('b',{text:'Langkah berikutnya'}),' · '+action));
    if (details) root.append(details);
  }
  Z.analyst = {render, factors, series, forecast};
})(window.ZymunoApp);
