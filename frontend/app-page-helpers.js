/* Pencapaian Zymuno — Helper Halaman Kanal & Toko */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, f1 = Z.f1, rpFull = Z.rpFull, rpShort = Z.rpShort, tickShort = Z.tickShort, pct = Z.pct, ui = Z.ui, VAR_NAME = Z.VAR_NAME, VAR_COLOR = Z.VAR_COLOR, srcData = Z.srcData, monthsOf = Z.monthsOf, monthByKey = Z.monthByKey, prevOf = Z.prevOf, monthName = Z.monthName, rowsOf = Z.rowsOf, sumRows = Z.sumRows, summary = Z.summary, dayOf = Z.dayOf, growthOf = Z.growthOf, compareMonth = Z.compareMonth, attachGrowth = Z.attachGrowth, pageShell = Z.pageShell, fillMonths = Z.fillMonths, setStatus = Z.setStatus, setNotices = Z.setNotices, guard = Z.guard, statusMsg = Z.statusMsg, th = Z.th, cell = Z.cell, dayTitle = Z.dayTitle, maxBy = Z.maxBy, stackedChart = Z.stackedChart, legend = Z.legend, pages = Z.pages;

  /* ================= halaman per kanal (Marketplace, Akuisisi, CRM) ================= */

  function channelPage(spec) {
    var pg = { id: spec.id, nav: spec.nav, r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': spec.nav, hidden: true });
    pageShell(pg, spec.title, { month: true, segs: spec.segs, segLabel: spec.segLabel });
    spec.build(pg);
    pg.draw = function () { pg.redraws.forEach(function (fn) { fn(); }); };
    pg.render = function () {
      var r = pg.r;
      if (!guard(pg, spec.id, spec.title)) return;
      var months = monthsOf(spec.id);
      var u = ui(pg.id);
      if (!months.some(function (m) { return m.key === u.month; })) u.month = months[0].key;
      fillMonths(r.month, months, u.month);
      r.seg.set(u.seg);
      var m = monthByKey(spec.id, u.month);
      var rows = rowsOf(spec.id, m, u.seg);
      r.sub.textContent = spec.sub(m, u.seg);
      var st = statusMsg(m);
      setStatus(pg, st.warn, st.msg);
      setNotices(pg, m.warnings.concat(spec.notices ? spec.notices(m) : []));
      if (!rows.length) {
        r.content.hidden = true;
        r.empty.hidden = false;
        r.empty.textContent = 'Belum ada data ' + (u.seg === 'total' ? '' : VAR_NAME[u.seg] + ' ') + 'untuk ' + m.label + '.';
        pg.redraws = [];
        return;
      }
      var S = sumRows(spec.id, rows, m);
      attachGrowth(spec.id, m, rows, u.seg);
      spec.render(pg, { m: m, seg: u.seg, rows: rows, S: S });
    };
    pages[spec.nav] = pg;
    return pg;
  }

  /* omzet bersih + retur (= kotor) per hari; dipakai Marketplace dan satu varian Akuisisi */
  function netReturChart(pg, m, rows, ariaPrefix, subPrefix) {
    var r = pg.r;
    var salesRows = rows.filter(function (x) { return x.d <= m.lastDay; });
    var byDay = {}, max = 0;
    salesRows.forEach(function (x) {
      var bersih = Math.max(x.nOmzet, 0);
      var retur = x.nOmzet < 0 ? Math.min(x.retur, x.gOmzet) : Math.max(x.retur, 0);
      byDay[x.d] = [bersih, retur];
      max = Math.max(max, bersih + retur, x.gOmzet);
    });
    var top = maxBy(salesRows, function (x) { return x.gOmzet; });
    r.sOmzet.textContent = top ? 'Tinggi batang adalah omzet kotor. Tertinggi tgl ' + top.d + ' (' + rpShort(top.gOmzet) + ').' : 'Belum ada penjualan terisi.';
    legend(r.lgOmzet, [{ color: 'var(--c-bersih)', label: 'Omzet bersih' }, { color: 'var(--c-retur)', label: 'Retur' }]);
    return function () {
      stackedChart(r.chOmzet, {
        n: m.daysInMonth, last: m.lastDay, max: max, height: 260, fmtTick: tickShort,
        aria: ariaPrefix + m.label + ', batang bertumpuk omzet bersih dan retur',
        series: [{ color: 'var(--c-bersih)' }, { color: 'var(--c-retur)' }],
        byDay: byDay,
        has: function (d) { return !!byDay[d]; },
        tip: function (d) {
          var x = dayOf(rows, d);
          return {
            title: dayTitle(m, d),
            rows: [{ color: 'var(--c-bersih)', value: rpFull(x.nOmzet), label: 'Omzet bersih' }, { color: 'var(--c-retur)', value: rpFull(x.retur), label: 'Retur' }],
            foot: [{ label: 'Omzet kotor', value: rpFull(x.gOmzet) }]
          };
        }
      });
    };
  }

  /* hasil gabungan beberapa varian per hari: [{d, v:{varian: angka}, sum}] */
  function mergeVariants(keys, perRows, pick) {
    var by = {};
    keys.forEach(function (k) {
      perRows[k].forEach(function (x) {
        var o = by[x.d] || (by[x.d] = { d: x.d, v: {}, sum: 0 });
        var val = pick(x) || 0;
        o.v[k] = val; o.sum += val;
      });
    });
    return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return by[d]; });
  }
  function variantSeries(keys) {
    return keys.map(function (k) { return { color: VAR_COLOR[k], label: 'Zymuno ' + VAR_NAME[k], val: function (x) { return x.v[k]; } }; });
  }
  function variantParts(keys, m, id, get, fmt, total) {
    return keys.map(function (k) {
      var X = summary(id, m, k), v = get(X) || 0;
      return { name: VAR_NAME[k], value: v, text: fmt(v), sub: total > 0 ? pct(v / total) : '–', color: VAR_COLOR[k] };
    });
  }

  /* garis CAC: satu garis ungu, atau beberapa garis (total + varian) */
  function cacLinesConfig(m, salesRows, lines, S, o) {
    var maxC = 0;
    lines.forEach(function (L) {
      for (var d = 1; d <= m.daysInMonth; d++) { var v = L.value(d); if (v != null) maxC = Math.max(maxC, v); }
    });
    if (S.cac != null) maxC = Math.max(maxC, S.cac * 1.1);
    if (o.minMax) maxC = Math.max(maxC, o.minMax);
    return {
      n: m.daysInMonth, last: m.lastDay, max: maxC, height: 240, fmtTick: function (v) { return pct(v, 0); },
      aria: o.aria, lines: lines, refs: o.refs || [],
      has: function (d) { return !!dayOf(salesRows, d); },
      tip: o.tip
    };
  }

  /* tabel "Per channel" / "Per varian": kolom = segmen, baris = ukuran */
  function segTable(host, cols, defs) {
    var tbl = h('table', { class: 'narrow' },
      h('thead', null, h('tr', null, th('Ukuran'), cols.map(function (c) { return th(c.label); }))),
      h('tbody', null, defs.map(function (dfn) {
        return h('tr', null, h('td', { text: dfn[0] }), cols.map(function (c) { return cell(dfn[1](c)); }));
      })));
    clear(host).appendChild(tbl);
  }

  /* tabel antar bulan: baris = bulan, kolom ditentukan halaman */
  function monthsTable(host, id, m, seg, heads, rowFn) {
    var body = h('tbody', null, monthsOf(id).map(function (mm) {
      var rs = rowsOf(id, mm, seg);
      var partial = mm.lastDay < mm.daysInMonth;
      var tds = rs.length
        ? rowFn(mm, sumRows(id, rs, mm), compareMonth(id, mm, seg))
        : heads.slice(1).map(function () { return h('td', { text: '–', class: 'muted' }); });
      return h('tr', { class: mm.key === m.key ? 'cur' : null, 'aria-current': mm.key === m.key ? 'true' : null },
        h('td', null, mm.label, partial && rs.length ? h('small', { text: 'sampai tgl ' + mm.lastDay }) : null), tds);
    }));
    clear(host).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body));
  }

  function cacTargetLegend() {
    return h('p', { class: 'target-line' },
      h('span', { class: 'tgt-key' }, h('b', { class: 'lv-ok', text: 'Hijau' }), 'di bawah 25,5%'),
      h('span', { class: 'tgt-key' }, h('b', { class: 'lv-warn', text: 'Kuning' }), '25,5–25,9%'),
      h('span', { class: 'tgt-key' }, h('b', { class: 'lv-bad', text: 'Merah' }), '26,0% ke atas'));
  }

  /* ================= data toko: iklan dan varian =================
     Dipakai halaman Iklan, Data Varian, dan bagian Marketplace di Estimasi.
     Semua penjumlahan hanya sampai m.lastDay (hari terakhir yang sudah lengkap), supaya biaya dan omzet
     dihitung pada hari yang sama. */

  var KANAL_NAME = { shopee: 'Shopee', lazada: 'Lazada' };
  function kanalName(k) { return KANAL_NAME[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : '–'); }
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function sumArr(a) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i] || 0; return t; }
  function storeColor(i) { return 'var(--s' + (i % 8 + 1) + ')'; }
  function poinText(v) {
    if (v == null) return '–';
    if (Math.abs(v) < 0.05) return '0,0 poin';
    return (v > 0 ? '+' : '−') + f1(Math.abs(v)) + ' poin';
  }
  /* selisih CAC dalam poin: CAC turun = baik */
  function poinTd(v, note) {
    var cls = (v != null && Math.abs(v) >= 0.05) ? (v < 0 ? 'good' : 'bad') : null;
    return h('td', { class: cls }, poinText(v), note ? h('small', { text: note }) : null);
  }
  function shortAd(label) { return String(label).replace(/^Iklan\s+/i, ''); }

  /* ---------- pilihan toko: 'all', 'k:<kanal>', 's:<id toko>' ---------- */
  function pickStores(src, key) {
    var list = src.stores || [];
    if (key && key.indexOf('k:') === 0) return list.filter(function (s) { return s.kanal === key.slice(2); });
    if (key && key.indexOf('s:') === 0) return list.filter(function (s) { return s.id === key.slice(2); });
    return list.slice();
  }
  function validStoreKey(src, key) {
    if (!key || key === 'all') return 'all';
    return pickStores(src, key).length ? key : 'all';
  }
  function kanalsOf(src) {
    var out = [];
    (src.stores || []).forEach(function (s) { if (out.indexOf(s.kanal) < 0) out.push(s.kanal); });
    return out;
  }
  function fillStoreSelect(sel, src, key) {
    clear(sel);
    sel.appendChild(h('option', { value: 'all', text: 'Semua toko (' + src.stores.length + ')', selected: key === 'all' }));
    var ks = kanalsOf(src);
    if (ks.length > 1) {
      var g = h('optgroup', { label: 'Per kanal' });
      ks.forEach(function (k) {
        var n = pickStores(src, 'k:' + k).length;
        g.appendChild(h('option', { value: 'k:' + k, text: 'Semua ' + kanalName(k) + ' (' + n + ' toko)', selected: key === 'k:' + k }));
      });
      sel.appendChild(g);
    }
    var g2 = h('optgroup', { label: 'Per toko' });
    src.stores.forEach(function (s) { g2.appendChild(h('option', { value: 's:' + s.id, text: s.name, selected: key === 's:' + s.id })); });
    sel.appendChild(g2);
  }
  /* label kanal yang muncul otomatis di samping pilihan toko */
  function fillChip(chip, src, key) {
    clear(chip);
    var list = pickStores(src, key);
    var dot = function (k) { return h('i', { class: k ? 'k-' + k : null }); };
    if (key.indexOf('s:') === 0 && list.length === 1) {
      var s = list[0];
      chip.appendChild(dot(s.kanal));
      chip.appendChild(h('span', null, kanalName(s.kanal), s.status ? h('small', { text: ' · ' + s.status }) : null));
    } else if (key.indexOf('k:') === 0) {
      var k = key.slice(2);
      chip.appendChild(dot(k));
      chip.appendChild(h('span', null, kanalName(k), h('small', { text: ' · ' + list.length + ' toko' })));
    } else {
      chip.appendChild(dot(null));
      chip.appendChild(h('span', null, list.length + ' toko', h('small', { text: ' · ' + kanalsOf(src).map(function (k) { return kanalName(k) + ' ' + pickStores(src, 'k:' + k).length; }).join(', ') })));
    }
  }
  function storeSummary(src, key) {
    var list = pickStores(src, key);
    if (key.indexOf('s:') === 0 && list.length === 1) return list[0].name + ' (' + kanalName(list[0].kanal) + ')';
    if (key.indexOf('k:') === 0) return 'semua toko ' + kanalName(key.slice(2));
    return 'semua toko';
  }
  function storeLabelTd(s) {
    return h('td', null, s.name, h('small', { text: kanalName(s.kanal) + (s.status ? ' · ' + s.status : '') }));
  }

  /* ---------- perbandingan dengan bulan sebelumnya (rentang tanggal yang sama) ---------- */
  /* sumFn(bulan, batasTanggal) → {biaya, omz, cac, days} */
  function storeCompare(id, m, sumFn) {
    var pm = prevOf(id, m);
    if (!pm || m.lastDay === 0) return null;
    var complete = m.lastDay >= m.daysInMonth;
    var limitCur = complete ? m.daysInMonth : m.lastDay;
    var limitPrev = complete ? pm.daysInMonth : Math.min(m.lastDay, pm.daysInMonth);
    var cur = sumFn(m, limitCur), prv = sumFn(pm, limitPrev);
    if (!prv.days) return null;
    return {
      pm: pm, cur: cur, prv: prv, partial: !complete,
      label: complete ? monthName(pm) : monthName(pm) + ' tgl 1–' + limitPrev,
      omz: growthOf(cur.omz, prv.omz),
      biaya: growthOf(cur.biaya, prv.biaya),
      cac: (cur.cac != null && prv.cac != null) ? (cur.cac - prv.cac) * 100 : null
    };
  }

  /* ---------- iklan ---------- */
  /* Baris sheet: [tgl, biaya jenis 1..T, subsidi, omzet jenis 1..T]. Subsidi bernilai minus dan mengurangi biaya. */
  function adDay(src, m, stores, upTo) {
    var T = src.types.length, by = {};
    stores.forEach(function (s) {
      (m.stores[s.id] || []).forEach(function (r) {
        var d = r[0];
        if (d > upTo) return;
        var o = by[d] || (by[d] = { d: d, b: zeros(T), o: zeros(T), sub: 0 });
        for (var i = 0; i < T; i++) { o.b[i] += r[1 + i] || 0; o.o[i] += r[T + 2 + i] || 0; }
        o.sub += r[T + 1] || 0;
      });
    });
    return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return by[d]; });
  }
  /* ti = -1: semua jenis (biaya sudah dikurangi subsidi); selain itu satu jenis (tanpa subsidi) */
  function adPick(x, ti) {
    var o = { d: x.d, b: x.b, o: x.o, sub: ti < 0 ? x.sub : 0 };
    if (ti < 0) { o.biaya = sumArr(x.b) + x.sub; o.omz = sumArr(x.o); }
    else { o.biaya = x.b[ti]; o.omz = x.o[ti]; }
    o.cac = o.omz > 0 ? o.biaya / o.omz : null;
    return o;
  }
  function adSum(src, m, stores, ti, upTo) {
    var T = src.types.length;
    var rows = adDay(src, m, stores, upTo == null ? m.lastDay : upTo);
    var S = { b: zeros(T), o: zeros(T), sub: 0, days: rows.length, rows: rows };
    rows.forEach(function (x) {
      for (var i = 0; i < T; i++) { S.b[i] += x.b[i]; S.o[i] += x.o[i]; }
      S.sub += x.sub;
    });
    S.gross = sumArr(S.b);
    if (ti < 0) { S.biaya = S.gross + S.sub; S.omz = sumArr(S.o); }
    else { S.biaya = S.b[ti]; S.omz = S.o[ti]; S.sub = 0; }
    S.cac = S.omz > 0 ? S.biaya / S.omz : null;
    return S;
  }
  function adTypeIndex(src, key) {
    if (!key || key === 'all') return -1;
    for (var i = 0; i < src.types.length; i++) if (src.types[i].key === key) return i;
    return -1;
  }
  /* Warna jenis iklan mengikuti besar biaya dan omzet sepanjang semua bulan, jadi tetap sama saat filter berganti. */
  var AD_TOP = 7;
  var AD_HINT = { keyword: 'Iklan toko manual kata kunci' };
  function adStyle(src) {
    if (src._style) return src._style;
    var T = src.types.length, totB = zeros(T), totO = zeros(T);
    src.months.forEach(function (m) {
      Object.keys(m.stores).forEach(function (id) {
        m.stores[id].forEach(function (r) {
          for (var i = 0; i < T; i++) { totB[i] += Math.max(r[1 + i] || 0, 0); totO[i] += Math.max(r[T + 2 + i] || 0, 0); }
        });
      });
    });
    /* urutan warna: jumlah porsi biaya dan porsi omzet, supaya jenis dengan omzet besar tidak masuk "lainnya" */
    var sB = sumArr(totB) || 1, sO = sumArr(totO) || 1, score = [];
    for (var j = 0; j < T; j++) score.push(totB[j] / sB + totO[j] / sO);
    var order = [];
    for (var i = 0; i < T; i++) order.push(i);
    order.sort(function (a, b) { return score[b] - score[a] || a - b; });
    var color = zeros(T), top = [], rest = [];
    order.forEach(function (ti, rank) {
      if (rank < AD_TOP) { color[ti] = 'var(--a' + (rank + 1) + ')'; top.push(ti); }
      else { color[ti] = 'var(--a-other)'; rest.push(ti); }
    });
    src._style = { color: color, order: order, top: top, rest: rest };
    return src._style;
  }
  /* Deret untuk batang bertumpuk: jenis terbesar satu per satu, sisanya digabung jadi "Lainnya". */
  function adSeries(src, ti, field, S) {
    var st = adStyle(src);
    var key = field === 'o' ? 'o' : 'b';
    if (ti >= 0) return [{ color: st.color[ti], label: src.types[ti].label, val: function (x) { return key === 'o' ? x.omz : x.biaya; } }];
    var series = st.top.map(function (i) { return { color: st.color[i], label: src.types[i].label, val: function (x) { return x[key][i]; } }; });
    if (st.rest.length) series.push({ color: 'var(--a-other)', label: 'Jenis lain (' + st.rest.length + ')', val: function (x) { return st.rest.reduce(function (t, i) { return t + (x[key][i] || 0); }, 0); } });
    return series;
  }

  /* ---------- varian ---------- */
  /* Baris sheet: [tgl, (biaya, omzet, pesanan) untuk tiap varian sesuai src.variants]. */
  function vrDay(src, m, stores, upTo) {
    var V = src.variants, F = (src.fields && src.fields.length) || 3, by = {};
    stores.forEach(function (s) {
      (m.stores[s.id] || []).forEach(function (r) {
        var d = r[0];
        if (d > upTo) return;
        var o = by[d];
        if (!o) { o = by[d] = { d: d, v: {} }; V.forEach(function (k) { o.v[k] = { biaya: 0, omz: 0, pes: 0 }; }); }
        V.forEach(function (k, vi) {
          var base = 1 + vi * F, t = o.v[k];
          t.biaya += r[base] || 0; t.omz += r[base + 1] || 0; t.pes += r[base + 2] || 0;
        });
      });
    });
    return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return by[d]; });
  }
  /* vk = 'all' atau kunci varian */
  function vrPick(x, V, vk) {
    var o = { d: x.d, v: x.v, biaya: 0, omz: 0, pes: 0, vcac: {} };
    V.forEach(function (k) {
      o.vcac[k] = x.v[k].omz > 0 ? x.v[k].biaya / x.v[k].omz : null;
      if (vk !== 'all' && vk !== k) return;
      o.biaya += x.v[k].biaya; o.omz += x.v[k].omz; o.pes += x.v[k].pes;
    });
    o.cac = o.omz > 0 ? o.biaya / o.omz : null;
    return o;
  }
  function vrSum(src, m, stores, vk, upTo) {
    var V = src.variants;
    var rows = vrDay(src, m, stores, upTo == null ? m.lastDay : upTo);
    var S = { by: {}, days: rows.length, rows: rows, biaya: 0, omz: 0, pes: 0 };
    V.forEach(function (k) { S.by[k] = { biaya: 0, omz: 0, pes: 0 }; });
    rows.forEach(function (x) {
      V.forEach(function (k) {
        S.by[k].biaya += x.v[k].biaya; S.by[k].omz += x.v[k].omz; S.by[k].pes += x.v[k].pes;
        if (vk === 'all' || vk === k) { S.biaya += x.v[k].biaya; S.omz += x.v[k].omz; S.pes += x.v[k].pes; }
      });
    });
    V.forEach(function (k) { var b = S.by[k]; b.cac = b.omz > 0 ? b.biaya / b.omz : null; });
    S.cac = S.omz > 0 ? S.biaya / S.omz : null;
    return S;
  }

  /* ---------- halaman dengan filter toko ---------- */
  function storePage(spec) {
    var pg = { id: spec.id, nav: spec.nav, r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': spec.nav, hidden: true });
    pageShell(pg, spec.title, {
      month: true, basis: false,
      extra: function (bar) {
        var r = pg.r;
        r.store = h('select', { class: 'sel', 'aria-label': 'Toko' });
        r.store.addEventListener('change', function (e) { ui(pg.id).store = e.target.value; pg.render(); });
        r.chip = h('span', { class: 'chip' });
        bar.appendChild(r.store);
        bar.appendChild(r.chip);
        if (spec.filters) spec.filters(bar, pg);
      }
    });
    spec.build(pg);
    pg.draw = function () { pg.redraws.forEach(function (fn) { fn(); }); };
    pg.render = function () {
      var r = pg.r;
      if (!guard(pg, spec.id, spec.title.replace(/^Data /, ''))) return;
      var src = srcData(spec.id), u = ui(pg.id), months = src.months || [];
      if (!months.length || !(src.stores || []).length) {
        r.content.hidden = true; r.empty.hidden = false;
        r.empty.textContent = 'Belum ada ' + spec.what.toLowerCase() + ' di spreadsheet.';
        clear(r.status); clear(r.sub); setNotices(pg, src.warnings || []);
        pg.redraws = [];
        return;
      }
      if (!months.some(function (m) { return m.key === u.month; })) u.month = months[0].key;
      fillMonths(r.month, months, u.month);
      u.store = validStoreKey(src, u.store);
      fillStoreSelect(r.store, src, u.store);
      fillChip(r.chip, src, u.store);
      if (spec.syncFilters) spec.syncFilters(pg, src, u);
      var m = monthByKey(spec.id, u.month), sel = pickStores(src, u.store);
      r.sub.textContent = spec.sub(m, sel, u, src);
      var st = statusMsg(m, spec.what);
      setStatus(pg, st.warn, st.msg);
      setNotices(pg, (m.warnings || []).concat(src.warnings || []));
      var has = sel.some(function (s) { return (m.stores[s.id] || []).length > 0; });
      if (!has || m.lastDay === 0) {
        r.content.hidden = true; r.empty.hidden = false;
        r.empty.textContent = m.lastDay === 0
          ? 'Belum ada ' + spec.what.toLowerCase() + ' yang terisi untuk ' + m.label + '.'
          : 'Belum ada ' + spec.what.toLowerCase() + ' untuk ' + storeSummary(src, u.store) + ' di ' + m.label + '.';
        pg.redraws = [];
        return;
      }
      r.empty.hidden = true; r.content.hidden = false;
      spec.render(pg, { m: m, sel: sel, u: u, src: src });
    };
    pages[spec.nav] = pg;
    return pg;
  }

  /* tabel antar bulan: baris = bulan; sumFn(bulan, batas) dan rowFn(bulan, S, cmp) ditentukan halaman */
  function storeMonthsTable(host, id, src, m, heads, sumFn, rowFn) {
    var body = h('tbody', null, src.months.map(function (mm) {
      var S = sumFn(mm, mm.lastDay);
      var partial = mm.lastDay < mm.daysInMonth;
      var tds = S.days
        ? rowFn(mm, S, storeCompare(id, mm, sumFn))
        : heads.slice(1).map(function () { return h('td', { text: '–', class: 'muted' }); });
      return h('tr', { class: mm.key === m.key ? 'cur' : null, 'aria-current': mm.key === m.key ? 'true' : null },
        h('td', null, mm.label, partial && S.days ? h('small', { text: 'sampai tgl ' + mm.lastDay }) : null), tds);
    }));
    clear(host).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body));
  }
  function swatch(color, ring) {
    var sw = h('i', { class: 'sw' + (ring ? ' ring' : '') });
    if (color && !ring) sw.style.background = color;
    return sw;
  }

  var exports = {
    channelPage: channelPage,
    netReturChart: netReturChart,
    mergeVariants: mergeVariants,
    variantSeries: variantSeries,
    variantParts: variantParts,
    cacLinesConfig: cacLinesConfig,
    segTable: segTable,
    monthsTable: monthsTable,
    cacTargetLegend: cacTargetLegend,
    KANAL_NAME: KANAL_NAME,
    kanalName: kanalName,
    zeros: zeros,
    sumArr: sumArr,
    storeColor: storeColor,
    poinText: poinText,
    poinTd: poinTd,
    shortAd: shortAd,
    pickStores: pickStores,
    validStoreKey: validStoreKey,
    kanalsOf: kanalsOf,
    fillStoreSelect: fillStoreSelect,
    fillChip: fillChip,
    storeSummary: storeSummary,
    storeLabelTd: storeLabelTd,
    storeCompare: storeCompare,
    adDay: adDay,
    adPick: adPick,
    adSum: adSum,
    adTypeIndex: adTypeIndex,
    AD_TOP: AD_TOP,
    AD_HINT: AD_HINT,
    adStyle: adStyle,
    adSeries: adSeries,
    vrDay: vrDay,
    vrPick: vrPick,
    vrSum: vrSum,
    storePage: storePage,
    storeMonthsTable: storeMonthsTable,
    swatch: swatch
  };
  Object.keys(exports).forEach(function (k) { Z[k] = exports[k]; });
})(window.ZymunoApp);
