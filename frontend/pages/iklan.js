/* Pencapaian Zymuno — Halaman Iklan */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, f1 = Z.f1, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, ui = Z.ui, th = Z.th, money = Z.money, growthTd = Z.growthTd, dayTitle = Z.dayTitle, maxBy = Z.maxBy, dailyTable = Z.dailyTable, tileEl = Z.tileEl, setTile = Z.setTile, bridgeRow = Z.bridgeRow, stackBlock = Z.stackBlock, growthLine = Z.growthLine, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, stackConfig = Z.stackConfig, rpNoPrefix = Z.rpNoPrefix, stackedChart = Z.stackedChart, lineChart = Z.lineChart, legend = Z.legend, cacLinesConfig = Z.cacLinesConfig, poinTd = Z.poinTd, shortAd = Z.shortAd, storeSummary = Z.storeSummary, storeLabelTd = Z.storeLabelTd, storeCompare = Z.storeCompare, adPick = Z.adPick, adSum = Z.adSum, adTypeIndex = Z.adTypeIndex, AD_HINT = Z.AD_HINT, adStyle = Z.adStyle, adSeries = Z.adSeries, storePage = Z.storePage, storeMonthsTable = Z.storeMonthsTable, swatch = Z.swatch;

  /* ================= Iklan ================= */
  storePage({
    id: 'ik', nav: 'iklan', title: 'Iklan', what: 'Data iklan',
    sub: function (m, sel, u, src) {
      var ti = adTypeIndex(src, u.type);
      return m.label + ', ' + storeSummary(src, u.store) + ', ' + (ti < 0 ? 'semua jenis iklan' : src.types[ti].label);
    },
    filters: function (bar, pg) {
      var r = pg.r;
      r.type = h('select', { class: 'sel', 'aria-label': 'Jenis iklan' });
      r.type.addEventListener('change', function (e) { ui('ik').type = e.target.value; pg.render(); });
      bar.appendChild(r.type);
    },
    syncFilters: function (pg, src, u) {
      var r = pg.r;
      if (!u.type || (u.type !== 'all' && adTypeIndex(src, u.type) < 0)) u.type = 'all';
      clear(r.type);
      r.type.appendChild(h('option', { value: 'all', text: 'Semua jenis iklan', selected: u.type === 'all' }));
      src.types.forEach(function (t) { r.type.appendChild(h('option', { value: t.key, text: t.label, selected: u.type === t.key })); });
    },

    build: function (pg) {
      var r = pg.r;
      r.minis = h('dl', { class: 'minis' });
      r.pStore = tablePanel(pg, 'Store', 'Per toko');
      r.content.appendChild(h('div', { class: 'stack' },
        h('section', { class: 'eq', 'aria-label': 'Biaya, omzet, dan CAC iklan' }, tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '÷'), tileEl(pg, 'Cac', '=')),
        r.minis,
        panelEl(pg, 'Omzet', 'Omzet iklan harian'),
        h('div', { class: 'grid2' }, panelEl(pg, 'Biaya', 'Biaya iklan harian'), panelEl(pg, 'Cac', 'CAC iklan harian')),
        tablePanel(pg, 'Type', 'Per jenis iklan'),
        r.pStore,
        tablePanel(pg, 'Months', 'Antar bulan'),
        tablePanel(pg, 'Daily', 'Data harian')));
    },

    render: function (pg, c) {
      var r = pg.r, m = c.m, sel = c.sel, u = c.u, src = c.src;
      var ti = adTypeIndex(src, u.type), st = adStyle(src), T = src.types.length;
      var S = adSum(src, m, sel, ti);
      var SA = ti < 0 ? S : adSum(src, m, sel, -1);
      var cmp = storeCompare('ik', m, function (mm, up) { return adSum(src, mm, sel, ti, up); });
      var typeLow = ti < 0 ? '' : src.types[ti].label.toLowerCase();
      var byDesc = function (arr, f) { return arr.slice().sort(function (a, b) { return f(b) - f(a) || a - b; }); };
      var idxAll = []; for (var q = 0; q < T; q++) idxAll.push(q);

      /* biaya */
      setTile(pg, 'Biaya', ti < 0 ? 'Biaya iklan' : 'Biaya ' + typeLow, rpShort(S.biaya), rpFull(S.biaya));
      var d = clear(r.dBiaya);
      if (ti < 0) {
        var pb = byDesc(idxAll.filter(function (i) { return S.b[i] > 0; }), function (i) { return S.b[i]; }).map(function (i) {
          return { name: shortAd(src.types[i].label), value: S.b[i], text: rpShort(S.b[i]), sub: S.gross > 0 ? pct(S.b[i] / S.gross) : '–', color: st.color[i] };
        });
        if (S.sub !== 0) pb.push({ name: 'Subsidi', value: 0, text: rpShort(S.sub), sub: '', ring: true });
        if (pb.length) {
          d.appendChild(stackBlock(null, pb));
          d.appendChild(h('p', { class: 'p-note', text: S.sub !== 0 ? 'Subsidi mengurangi biaya. Porsi dihitung dari biaya sebelum subsidi.' : 'Porsi dihitung dari total biaya iklan.' }));
        } else d.appendChild(h('p', { class: 't-note', text: 'Belum ada biaya iklan tercatat.' }));
      } else {
        d.appendChild(h('p', { class: 't-note', text: 'Biaya satu jenis iklan. Subsidi tidak ikut karena tidak dicatat per jenis.' }));
      }

      /* omzet */
      setTile(pg, 'Omzet', ti < 0 ? 'Omzet iklan' : 'Omzet ' + typeLow, rpShort(S.omz), rpFull(S.omz));
      var o = clear(r.dOmzet);
      if (ti < 0) {
        var po = byDesc(idxAll.filter(function (i) { return S.o[i] > 0; }), function (i) { return S.o[i]; }).map(function (i) {
          return { name: shortAd(src.types[i].label), value: S.o[i], text: rpShort(S.o[i]), sub: S.omz > 0 ? pct(S.o[i] / S.omz) : '–', color: st.color[i] };
        });
        if (po.length) o.appendChild(stackBlock(null, po));
        else o.appendChild(h('p', { class: 't-note', text: 'Belum ada omzet iklan tercatat.' }));
      }
      o.appendChild(h('p', { class: 'p-note', text: 'Omzet dijumlah per jenis iklan. Satu pembeli bisa tercatat di dua jenis iklan, jadi total omzet iklan bisa lebih besar dari omzet toko.' }));

      /* CAC */
      setTile(pg, 'Cac', 'CAC iklan', pct(S.cac), 'Biaya iklan ÷ omzet iklan');
      var cd = clear(r.dCac);
      if (S.cac == null) {
        cd.appendChild(h('p', { class: 't-note', text: 'CAC belum bisa dihitung karena belum ada omzet iklan.' }));
      } else {
        cd.appendChild(h('p', { class: 'cac-line', text: 'Dari tiap Rp100 omzet iklan, Rp' + f1(S.cac * 100) + ' jadi biaya iklan.' + (S.cac > 1 ? ' Biaya lebih besar dari omzetnya.' : '') }));
      }
      if (ti < 0) {
        var pc = byDesc(idxAll.filter(function (i) { return S.b[i] > 0 || S.o[i] > 0; }), function (i) { return S.b[i]; });
        if (pc.length > 1) {
          cd.appendChild(h('div', { class: 'contrib' }, h('p', { class: 'contrib-title', text: 'CAC per jenis' }),
            h('ul', { class: 'rows' }, pc.map(function (i) {
              var cac = S.o[i] > 0 && S.b[i] > 0 ? S.b[i] / S.o[i] : null;
              return bridgeRow(shortAd(src.types[i].label), pct(cac), cac == null ? (S.o[i] > 0 ? '' : 'tanpa omzet') : '', st.color[i]);
            }))));
        }
      }
      growthLine(r.gBiaya, cmp, 'biaya');
      growthLine(r.gOmzet, cmp, 'omz');
      growthLine(r.gCac, cmp, 'cac');

      /* ringkasan kecil */
      var days = S.rows.length;
      var withCost = S.rows.filter(function (x) { return adPick(x, ti).biaya > 0; }).length;
      if (ti < 0) {
        var act = idxAll.filter(function (i) { return S.b[i] > 0 || S.o[i] > 0; });
        var topC = byDesc(idxAll.filter(function (i) { return S.b[i] > 0; }), function (i) { return S.b[i]; })[0];
        var okC = idxAll.filter(function (i) { return S.b[i] > 0 && S.o[i] > 0; });
        var lowC = null;
        okC.forEach(function (i) { if (lowC == null || S.b[i] / S.o[i] < S.b[lowC] / S.o[lowC]) lowC = i; });
        minisFill(r.minis, [
          ['Jenis iklan aktif', act.length + ' dari ' + T],
          ['Biaya terbesar', topC == null ? '–' : shortAd(src.types[topC].label) + ' · ' + pct(S.b[topC] / S.gross, 0)],
          ['CAC terendah', lowC == null ? '–' : shortAd(src.types[lowC].label) + ' · ' + pct(S.b[lowC] / S.o[lowC])],
          ['Subsidi', S.sub !== 0 ? rpShort(S.sub) : '–']
        ]);
      } else {
        minisFill(r.minis, [
          ['Porsi dari biaya iklan', SA.gross > 0 ? pct(S.biaya / SA.gross) : '–'],
          ['Porsi dari omzet iklan', SA.omz > 0 ? pct(S.omz / SA.omz) : '–'],
          ['Rata-rata biaya per hari', withCost > 0 ? rpShort(S.biaya / withCost) : '–'],
          ['Rata-rata omzet per hari', days > 0 ? rpShort(S.omz / days) : '–']
        ]);
      }

      drawAd(pg, src, m, ti, S);
      adTypeTable(pg, src, m, sel, u, ti, SA);
      adStoreTable(pg, src, m, sel, u, ti, S);
      adMonthsTable(pg, src, m, sel, u, ti);

      /* data harian */
      var rows = S.rows.map(function (x) { return adPick(x, ti); });
      r.sDaily.textContent = 'Rupiah penuh, sampai tgl ' + m.lastDay + '. Biaya iklan sudah dikurangi subsidi. Omzet iklan adalah jumlah semua jenis dan bisa beririsan.';
      var cols = [{ k: 'd', t: 'Tgl' }, { k: 'biaya', t: 'Biaya iklan', f: rpNoPrefix }];
      if (ti < 0 && S.sub !== 0) cols.push({ k: 'sub', t: 'Subsidi', f: rpNoPrefix });
      cols.push({ k: 'omz', t: 'Omzet iklan', f: rpNoPrefix }, { k: 'cac', t: 'CAC', f: function (v) { return pct(v); } });
      dailyTable(pg, r.tDaily, cols, rows, { biaya: S.biaya, sub: S.sub, omz: S.omz, cac: S.cac }, m);
    }
  });

  function drawAd(pg, src, m, ti, S) {
    var r = pg.r;
    var rows = S.rows.map(function (x) { return adPick(x, ti); });
    var has = function (sr) { return rows.some(function (x) { return sr.val(x) > 0; }); };

    /* omzet harian */
    var seriesO = adSeries(src, ti, 'o').filter(has);
    var cfgO = stackConfig(m, rows, seriesO, {
      last: m.lastDay, height: 260, aria: 'Omzet iklan harian ' + m.label + ', batang bertumpuk per jenis iklan',
      foot: ti < 0 ? function (x) { return [{ label: 'Total omzet iklan', value: rpFull(x.omz) }]; } : null
    });
    var topO = maxBy(rows, function (x) { return x.omz; });
    r.sOmzet.textContent = topO && topO.omz > 0
      ? 'Tinggi batang adalah omzet iklan, dijumlah per jenis. Tertinggi tgl ' + topO.d + ' (' + rpShort(topO.omz) + ').'
      : 'Belum ada omzet iklan tercatat.';
    if (seriesO.length > 1) legend(r.lgOmzet, seriesO); else clear(r.lgOmzet);
    r.nOmzet.hidden = ti >= 0;
    if (ti < 0) r.nOmzet.textContent = 'Satu pembeli bisa masuk di dua jenis iklan, jadi tinggi batang bisa melebihi omzet toko pada hari yang sama.';

    /* biaya harian */
    var seriesB = adSeries(src, ti, 'b').filter(has);
    var cfgB = stackConfig(m, rows, seriesB, {
      last: m.lastDay, height: 240, aria: 'Biaya iklan harian ' + m.label + ', batang bertumpuk per jenis iklan',
      foot: ti < 0 ? function (x) {
        var f = [];
        if (x.sub !== 0) f.push({ label: 'Subsidi', value: rpFull(x.sub) });
        f.push({ label: 'Total biaya iklan', value: rpFull(x.biaya) });
        return f;
      } : null
    });
    var topB = maxBy(rows, function (x) { return x.biaya; });
    r.sBiaya.textContent = topB && topB.biaya > 0 ? 'Tertinggi tgl ' + topB.d + ' (' + rpShort(topB.biaya) + ').' : 'Belum ada biaya iklan tercatat.';
    if (seriesB.length > 1) legend(r.lgBiaya, seriesB); else clear(r.lgBiaya);
    r.nBiaya.hidden = !(ti < 0 && S.sub !== 0);
    if (ti < 0 && S.sub !== 0) r.nBiaya.textContent = 'Subsidi mengurangi biaya dan tidak digambar sebagai batang. Angkanya ada di keterangan tiap hari dan di tabel.';

    /* CAC harian */
    var byDay = {}; rows.forEach(function (x) { byDay[x.d] = x; });
    r.sCac.textContent = 'Biaya iklan ÷ omzet iklan pada hari yang sama. Garis tipis adalah rata-rata bulan.';
    var spike = rows.some(function (x) { return x.cac != null && x.cac > 1; });
    r.nCac.hidden = !spike;
    if (spike) r.nCac.textContent = 'Ada hari ketika biaya iklan lebih besar dari omzet iklannya, jadi lebih aman membaca CAC per bulan.';
    clear(r.lgCac);
    var cacCfg = cacLinesConfig(m, rows, [{
      color: 'var(--c-cac)', value: function (dd) { var x = byDay[dd]; return x ? x.cac : null; }
    }], S, {
      aria: 'CAC iklan harian ' + m.label,
      refs: S.cac != null ? [{ v: S.cac, label: 'Rata-rata bulan ' + pct(S.cac), side: 'right' }] : [],
      tip: function (dd) {
        var x = byDay[dd];
        return {
          title: dayTitle(m, dd),
          rows: [{ color: 'var(--c-cac)', value: pct(x.cac), label: 'CAC iklan' }],
          foot: [{ label: 'Biaya iklan', value: rpFull(x.biaya) }, { label: 'Omzet iklan', value: rpFull(x.omz) }]
        };
      }
    });

    pg.redraws = [
      function () { stackedChart(r.chOmzet, cfgO); },
      function () { stackedChart(r.chBiaya, cfgB); },
      function () { lineChart(r.chCac, cacCfg); }
    ];
    if (!r.content.hidden && !pg.el.hidden) pg.draw();
  }

  function adTypeTable(pg, src, m, sel, u, ti, SA) {
    var r = pg.r, st = adStyle(src), T = src.types.length;
    var idx = [];
    for (var i = 0; i < T; i++) if (SA.b[i] !== 0 || SA.o[i] !== 0) idx.push(i);
    idx.sort(function (a, b) { return SA.b[b] - SA.b[a] || a - b; });
    var cmpAll = storeCompare('ik', m, function (mm, up) { return adSum(src, mm, sel, -1, up); });
    r.sType.textContent = m.label + ', ' + storeSummary(src, u.store) + '. Porsi dihitung dari biaya sebelum subsidi. Omzet dijumlah per jenis dan bisa beririsan.' +
      (T - idx.length > 0 ? ' ' + (T - idx.length) + ' jenis lain belum ada angka bulan ini.' : '') +
      (ti >= 0 ? ' Baris yang diberi blok warna adalah jenis yang dipilih di atas.' : '');
    var heads = ['Jenis iklan', 'Biaya', 'Porsi biaya', 'Omzet', 'CAC', 'Growth biaya', 'Growth omzet', 'Selisih CAC'];
    var body = h('tbody', null, idx.map(function (i) {
      var c = storeCompare('ik', m, function (mm, up) { return adSum(src, mm, sel, i, up); });
      var key = src.types[i].key;
      var cac = SA.o[i] > 0 && SA.b[i] !== 0 ? SA.b[i] / SA.o[i] : null;
      return h('tr', { class: i === ti ? 'cur' : null },
        h('td', null, swatch(st.color[i]), src.types[i].label, AD_HINT[key] ? h('small', { text: AD_HINT[key] }) : null),
        h('td', { text: money(SA.b[i]) }),
        h('td', { text: SA.gross > 0 ? pct(SA.b[i] / SA.gross) : '–' }),
        h('td', { text: money(SA.o[i]) }),
        h('td', { text: pct(cac) }),
        growthTd(c ? c.biaya : null, false, null),
        growthTd(c ? c.omz : null, true, null),
        poinTd(c ? c.cac : null));
    }));
    if (SA.sub !== 0) {
      body.appendChild(h('tr', null,
        h('td', null, swatch(null, true), 'Subsidi', h('small', { text: 'Potongan biaya iklan' })),
        h('td', { text: money(SA.sub) }),
        h('td', { text: '–', class: 'muted' }), h('td', { text: '–', class: 'muted' }), h('td', { text: '–', class: 'muted' }),
        h('td', { text: '–', class: 'muted' }), h('td', { text: '–', class: 'muted' }), h('td', { text: '–', class: 'muted' })));
    }
    var foot = h('tfoot', null, h('tr', null,
      h('td', { text: 'Total' }), h('td', { text: money(SA.biaya) }), h('td', { text: '' }), h('td', { text: money(SA.omz) }), h('td', { text: pct(SA.cac) }),
      growthTd(cmpAll ? cmpAll.biaya : null, false, null), growthTd(cmpAll ? cmpAll.omz : null, true, null), poinTd(cmpAll ? cmpAll.cac : null)));
    clear(r.tType).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body, foot));
  }

  function adStoreTable(pg, src, m, sel, u, ti, S) {
    var r = pg.r;
    r.pStore.hidden = sel.length < 2;
    if (sel.length < 2) return;
    var typeTxt = ti < 0 ? 'semua jenis iklan' : src.types[ti].label;
    r.sStore.textContent = m.label + ', ' + typeTxt + '. Growth dibanding bulan sebelumnya pada rentang tanggal yang sama.';
    var cmpAll = storeCompare('ik', m, function (mm, up) { return adSum(src, mm, sel, ti, up); });
    var list = sel.map(function (s) {
      return { s: s, X: adSum(src, m, [s], ti), c: storeCompare('ik', m, function (mm, up) { return adSum(src, mm, [s], ti, up); }) };
    }).sort(function (a, b) { return b.X.biaya - a.X.biaya; });
    var heads = ['Toko', 'Biaya', 'Porsi biaya', 'Omzet', 'Porsi omzet', 'CAC', 'Growth omzet', 'Selisih CAC'];
    var body = h('tbody', null, list.map(function (x) {
      return h('tr', null, storeLabelTd(x.s),
        h('td', { text: money(x.X.biaya) }), h('td', { text: S.biaya > 0 ? pct(x.X.biaya / S.biaya) : '–' }),
        h('td', { text: money(x.X.omz) }), h('td', { text: S.omz > 0 ? pct(x.X.omz / S.omz) : '–' }),
        h('td', { text: pct(x.X.cac) }), growthTd(x.c ? x.c.omz : null, true, null), poinTd(x.c ? x.c.cac : null));
    }));
    var foot = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }), h('td', { text: money(S.biaya) }), h('td', { text: '' }), h('td', { text: money(S.omz) }), h('td', { text: '' }),
      h('td', { text: pct(S.cac) }), growthTd(cmpAll ? cmpAll.omz : null, true, null), poinTd(cmpAll ? cmpAll.cac : null)));
    clear(r.tStore).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body, foot));
  }

  function adMonthsTable(pg, src, m, sel, u, ti) {
    var r = pg.r;
    r.sMonths.textContent = storeSummary(src, u.store) + ', ' + (ti < 0 ? 'semua jenis iklan' : src.types[ti].label) + '. Bulan yang belum penuh dibandingkan pada rentang tanggal yang sama.';
    storeMonthsTable(r.tMonths, 'ik', src, m,
      ['Bulan', 'Biaya iklan', 'Growth biaya', 'Omzet iklan', 'Growth omzet', 'CAC', 'Selisih CAC'],
      function (mm, up) { return adSum(src, mm, sel, ti, up); },
      function (mm, X, c) {
        return [
          h('td', { text: money(X.biaya) }), growthTd(c ? c.biaya : null, false, null),
          h('td', { text: money(X.omz) }), growthTd(c ? c.omz : null, true, c && c.partial ? 'dibanding ' + c.label : null),
          h('td', { text: pct(X.cac) }), poinTd(c ? c.cac : null)
        ];
      });
  }
})(window.ZymunoApp);
