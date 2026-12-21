/* Pencapaian Zymuno — Halaman Marketplace */
(function (Z) {
  'use strict';
  var h = Z.h, clear = Z.clear, f0 = Z.f0, f1 = Z.f1, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, state = Z.state, MP_CH = Z.MP_CH, summary = Z.summary, dayOf = Z.dayOf, labelOmzet = Z.labelOmzet, growthText = Z.growthText, compareMonth = Z.compareMonth, TARGET_CAC = Z.TARGET_CAC, cacLevel = Z.cacLevel, cacClass = Z.cacClass, money = Z.money, growthTd = Z.growthTd, cacTd = Z.cacTd, dayTitle = Z.dayTitle, maxBy = Z.maxBy, dailyTable = Z.dailyTable, tileEl = Z.tileEl, setTile = Z.setTile, bridgeRow = Z.bridgeRow, stackBlock = Z.stackBlock, growthLine = Z.growthLine, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, stackConfig = Z.stackConfig, stackedChart = Z.stackedChart, lineChart = Z.lineChart, legend = Z.legend, channelPage = Z.channelPage, netReturChart = Z.netReturChart, cacLinesConfig = Z.cacLinesConfig, segTable = Z.segTable, monthsTable = Z.monthsTable, cacTargetLegend = Z.cacTargetLegend;

  /* ================= Marketplace ================= */
  var LV_LABEL = { ok: 'Sesuai target', warn: 'Mendekati batas', bad: 'Di atas target' };
  var LV_MARK = { ok: '✓', warn: '!', bad: '▲' };

  channelPage({
    id: 'mp', nav: 'marketplace', title: 'Marketplace', segLabel: 'Channel',
    segs: [{ key: 'total', label: 'Semua' }, { key: 'shopee', label: 'Shopee' }, { key: 'lazada', label: 'Lazada' }],
    sub: function (m, seg) { return m.label + ', ' + MP_CH[seg]; },

    build: function (pg) {
      var r = pg.r;
      r.minis = h('dl', { class: 'minis' });
      r.content.appendChild(h('div', { class: 'stack' },
        h('section', { class: 'eq', 'aria-label': 'Biaya, omzet, dan CAC' }, tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '÷'), tileEl(pg, 'Cac', '=')),
        r.minis,
        panelEl(pg, 'Omzet', 'Omzet harian', 'Retur dicatat pada tanggal retur diproses, bukan tanggal order. Angka lengkap ada di tabel data harian.'),
        h('div', { class: 'grid2' }, panelEl(pg, 'Biaya', 'Biaya harian'), panelEl(pg, 'Cac', 'CAC harian')),
        tablePanel(pg, 'Seg', 'Per channel'),
        tablePanel(pg, 'Months', 'Antar bulan'),
        tablePanel(pg, 'Daily', 'Data harian')));
    },

    render: function (pg, c) {
      var m = c.m, S = c.S, rows = c.rows, seg = c.seg, r = pg.r;
      var cmp = compareMonth('mp', m, seg);
      var lo = labelOmzet('mp');

      /* biaya */
      setTile(pg, 'Biaya', 'Total biaya', rpShort(S.biaya), rpFull(S.biaya));
      var d = clear(r.dBiaya);
      if (m.breakdown && S.biaya > 0) {
        var parts = [
          { k: 'platform', n: 'Biaya platform', c: 'var(--c-platform)' },
          { k: 'iklan', n: 'Biaya iklan', c: 'var(--c-iklan)' },
          { k: 'nonIklan', n: 'Biaya non iklan', c: 'var(--c-nonik)' }
        ].map(function (p) {
          return { name: p.n, value: S[p.k], text: rpShort(S[p.k]), sub: S.omz > 0 ? pct(S[p.k] / S.omz) + ' omzet' : '–', color: p.c };
        });
        d.appendChild(stackBlock(null, parts));
      } else if (!m.breakdown) {
        d.appendChild(h('p', { class: 't-note', text: 'Rincian biaya iklan, platform, dan non iklan belum ada di sheet untuk ' + m.label + '.' }));
      } else {
        d.appendChild(h('p', { class: 't-note', text: 'Belum ada biaya tercatat.' }));
      }

      /* omzet */
      setTile(pg, 'Omzet', lo, rpShort(S.omz), rpFull(S.omz));
      var o = clear(r.dOmzet);
      var bridge = h('ul', { class: 'rows' },
        bridgeRow('Omzet dibayar', rpShort(S.gOmzet), '', null, true, state.basis === 'kotor'),
        bridgeRow('Retur', rpShort(-S.rValue), S.returPct == null ? '' : pct(S.returPct), 'var(--c-retur)', false, false),
        bridgeRow('Omzet bersih', rpShort(S.nOmzet), '', 'var(--c-bersih)', false, state.basis === 'bersih'));
      o.appendChild(bridge);
      o.appendChild(h('p', { class: 'p-note', text: 'Omzet dibayar berasal dari Data Entry. Omzet bersih = omzet dibayar dikurangi retur dan refund.' }));

      /* CAC */
      var lv = cacLevel(S.cac);
      setTile(pg, 'Cac', 'CAC', pct(S.cac), 'Total biaya ÷ ' + lo.toLowerCase(), lv ? 'lv-' + lv : null);
      var cd = clear(r.dCac);
      if (S.cac == null) {
        cd.appendChild(h('p', { class: 't-note', text: 'CAC belum bisa dihitung karena belum ada omzet.' }));
      } else {
        cd.appendChild(h('p', { class: 'cac-line', text: 'Dari tiap Rp100 ' + lo.toLowerCase() + ', Rp' + f0(Math.round(S.cac * 100)) + ' jadi biaya.' + (S.cac > 1 ? ' Biaya lebih besar dari omzetnya.' : '') }));
        var diff = (S.cac - TARGET_CAC) * 100;
        cd.appendChild(h('p', { class: 'target-line' },
          h('b', { class: 'lv-' + lv, text: LV_MARK[lv] + ' ' + LV_LABEL[lv] }),
          h('span', { text: 'Target 25%' + (Math.abs(diff) < 0.05 ? ', pas di target.' : ', ' + (diff > 0 ? 'lebih tinggi ' : 'lebih rendah ') + f1(Math.abs(diff)) + ' poin.') })));
        cd.appendChild(cacTargetLegend());
      }
      growthLine(r.gBiaya, cmp, 'biaya');
      growthLine(r.gOmzet, cmp, 'omz');
      growthLine(r.gCac, cmp, 'cac');

      /* ringkasan kecil */
      var withSales = rows.filter(function (x) { return x.gOmzet > 0; }).length;
      minisFill(r.minis, [
        ['Closing', f0(S.clo)],
        ['Botol', f0(S.bot)],
        ['Omzet per closing', S.clo > 0 ? rpShort(S.omz / S.clo) : '–'],
        ['Rata-rata omzet per hari', withSales > 0 ? rpShort(S.omz / withSales) : '–']
      ]);

      drawMp(pg, m, rows, S, seg);

      /* tabel */
      mpSegTable(pg, m, lo);
      mpMonthsTable(pg, m, seg, lo);
      r.sDaily.textContent = 'Rupiah penuh. Closing, botol, dan growth mengikuti pilihan ' + lo.toLowerCase() + '. Growth adalah perubahan omzet dibanding hari sebelumnya. Warna CAC mengikuti target 25%.';
      var rp = function (v) { return (v < 0 ? '−' : '') + f0(Math.abs(Math.round(v))); };   // tanpa "Rp", judul tabel sudah menyebut rupiah
      var cols = [
        { k: 'd', t: 'Tgl' },
        { k: 'clo', t: 'Closing', f: f0, sales: true },
        { k: 'bot', t: 'Botol', f: f0, sales: true },
        { k: 'gOmzet', t: 'Omzet dibayar', f: rp, sales: true },
        { k: 'rValue', t: 'Retur', f: rp, sales: true },
        { k: 'nOmzet', t: 'Omzet bersih', f: rp, sales: true },
        { k: 'growth', t: 'Growth omzet', sales: true, tip: 'Dibanding hari sebelumnya. Tgl 1 dibanding hari terakhir bulan sebelumnya.' }
      ];
      if (m.breakdown) cols.push({ k: 'iklan', t: 'Biaya iklan', f: rp }, { k: 'platform', t: 'Biaya platform', f: rp }, { k: 'nonIklan', t: 'Biaya non iklan', f: rp });
      cols.push({ k: 'biaya', t: 'Total biaya', f: rp }, { k: 'cac', t: 'CAC', f: function (v) { return pct(v); }, cls: cacClass, lv: true });
      dailyTable(pg, r.tDaily, cols, rows, S, m);
    }
  });

  function drawMp(pg, m, rows, S, seg) {
    var r = pg.r, n = m.daysInMonth;
    var anyLast = rows.length ? rows[rows.length - 1].d : 0;
    var salesRows = rows.filter(function (x) { return x.d <= m.lastDay; });
    var lo = labelOmzet('mp');
    var drawOmzet = netReturChart(pg, m, rows, 'Omzet harian ', '');

    /* biaya harian */
    var series = m.breakdown
      ? [{ k: 'platform', color: 'var(--c-platform)', label: 'Biaya platform' }, { k: 'iklan', color: 'var(--c-iklan)', label: 'Biaya iklan' }, { k: 'nonIklan', color: 'var(--c-nonik)', label: 'Biaya non iklan' }]
      : [{ k: 'biaya', color: 'var(--c-total)', label: 'Total biaya' }];
    series = series.map(function (sr) { return { color: sr.color, label: sr.label, val: function (x) { return x[sr.k]; } }; });
    var bcfg = stackConfig(m, rows, series, {
      last: anyLast, height: 240, aria: 'Biaya harian ' + m.label,
      foot: m.breakdown ? function (x) { return [{ label: 'Total biaya', value: rpFull(x.biaya) }]; } : null,
      note: function (d) { return d > m.lastDay ? 'Penjualan tgl ' + d + ' belum masuk, biaya baru sebagian.' : null; }
    });
    var topB = maxBy(rows, function (x) { return x.biaya; });
    r.sBiaya.textContent = topB ? 'Tertinggi tgl ' + topB.d + ' (' + rpShort(topB.biaya) + ').' : 'Belum ada biaya tercatat.';
    if (m.breakdown) legend(r.lgBiaya, series); else clear(r.lgBiaya);
    var drawBiaya = function () { stackedChart(r.chBiaya, bcfg); };

    /* CAC harian dengan garis target 25% */
    r.sCac.textContent = 'Total biaya ÷ ' + lo.toLowerCase() + ' pada hari yang sama. Garis tipis adalah target 25%.';
    var spike = salesRows.some(function (x) { return x.cac != null && x.cac > 1; });
    r.nCac.hidden = !spike;
    if (spike) r.nCac.textContent = 'Ada hari ketika biaya lebih besar dari omzet. Pada Lazada ini bisa terjadi karena biaya platform tercatat di tanggal yang berbeda dari omzetnya, jadi lebih aman membaca CAC per bulan.';
    var refs = [{ v: TARGET_CAC, label: 'Target 25%', side: 'left' }];
    if (S.cac != null) refs.push({ v: S.cac, label: 'Rata-rata bulan ' + pct(S.cac), side: 'right' });
    var cacCfg = cacLinesConfig(m, salesRows, [{
      color: 'var(--c-cac)',
      value: function (d) { var x = dayOf(salesRows, d); return x ? x.cac : null; }
    }], S, {
      aria: 'CAC harian ' + m.label, refs: refs, minMax: TARGET_CAC * 1.08,
      tip: function (d) {
        var x = dayOf(salesRows, d), cl = cacClass(x.cac);
        return {
          title: dayTitle(m, d),
          rows: [{ color: 'var(--c-cac)', value: pct(x.cac), label: 'CAC', cls: cl }],
          foot: [{ label: 'Total biaya', value: rpFull(x.biaya) }, { label: lo, value: rpFull(x.omz) }]
        };
      }
    });
    var drawCac = function () { lineChart(r.chCac, cacCfg); };

    pg.redraws = [drawOmzet, drawBiaya, drawCac];
    if (!r.content.hidden && !pg.el.hidden) pg.draw();
  }

  function mpSegTable(pg, m, lo) {
    var r = pg.r;
    var base = compareMonth('mp', m, 'total');
    r.sSeg.textContent = m.label + '. ' + lo + ' dan CAC mengikuti pilihan di atas.' + (base ? ' Growth dibanding ' + base.label + '.' : '') + ' Warna CAC mengikuti target 25%.';
    var chs = [['shopee', 'Shopee'], ['lazada', 'Lazada'], ['total', 'Total']];
    var sm = {}, cm = {};
    chs.forEach(function (c) { sm[c[0]] = summary('mp', m, c[0]); cm[c[0]] = compareMonth('mp', m, c[0]); });
    var cols = chs.map(function (c) { return { key: c[0], label: c[1] }; });
    var defs = [
      [lo, function (c) { return money(sm[c.key].omz); }],
      ['Growth omzet', function (c) { return cm[c.key] ? growthText(cm[c.key].omz) : '–'; }],
      ['Porsi dari total omzet', function (c) { return sm.total.omz > 0 ? pct(sm[c.key].omz / sm.total.omz) : '–'; }],
      ['Closing', function (c) { return f0(sm[c.key].clo); }],
      ['Botol', function (c) { return f0(sm[c.key].bot); }]
    ];
    if (m.breakdown) {
      defs.push(['Biaya platform', function (c) { return money(sm[c.key].platform); }]);
      defs.push(['Biaya iklan', function (c) { return money(sm[c.key].iklan); }]);
      defs.push(['Biaya non iklan', function (c) { return money(sm[c.key].nonIklan); }]);
    }
    defs.push(['Total biaya', function (c) { return money(sm[c.key].biaya); }]);
    defs.push(['Growth total biaya', function (c) { return cm[c.key] ? growthText(cm[c.key].biaya) : '–'; }]);
    defs.push(['CAC', function (c) { return cacTd(sm[c.key].cac, true); }]);
    defs.push(['Retur', function (c) { return money(sm[c.key].rValue); }]);
    defs.push(['Retur dari omzet kotor', function (c) { return pct(sm[c.key].returPct); }]);
    segTable(r.tSeg, cols, defs);
  }

  function mpMonthsTable(pg, m, seg, lo) {
    var r = pg.r;
    r.sMonths.textContent = 'Channel: ' + MP_CH[seg] + '. Growth dibanding bulan sebelumnya; bulan yang belum penuh dibandingkan pada rentang tanggal yang sama.';
    monthsTable(r.tMonths, 'mp', m, seg,
      ['Bulan', lo, 'Growth omzet', 'Total biaya', 'Growth biaya', 'CAC', 'Retur dari omzet kotor', 'Closing'],
      function (mm, X, c) {
        return [
          h('td', { text: money(X.omz) }),
          growthTd(c ? c.omz : null, true, c && c.partial ? 'dibanding ' + c.label : null),
          h('td', { text: money(X.biaya) }),
          growthTd(c ? c.biaya : null, false, null),
          cacTd(X.cac, true), h('td', { text: pct(X.returPct) }), h('td', { text: f0(X.clo) })
        ];
      });
  }
})(window.ZymunoApp);
