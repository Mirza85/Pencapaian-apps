/* Pencapaian Zymuno — Halaman Akuisisi */
(function (Z) {
  'use strict';
  var h = Z.h, clear = Z.clear, f0 = Z.f0, f2 = Z.f2, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, state = Z.state, VAR_NAME = Z.VAR_NAME, VAR_COLOR = Z.VAR_COLOR, varsIn = Z.varsIn, rowsOf = Z.rowsOf, summary = Z.summary, dayOf = Z.dayOf, labelOmzet = Z.labelOmzet, growthText = Z.growthText, compareMonth = Z.compareMonth, money = Z.money, growthTd = Z.growthTd, dayTitle = Z.dayTitle, maxBy = Z.maxBy, dailyTable = Z.dailyTable, tileEl = Z.tileEl, setTile = Z.setTile, bridgeRow = Z.bridgeRow, stackBlock = Z.stackBlock, growthLine = Z.growthLine, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, stackConfig = Z.stackConfig, VAR_SEGS = Z.VAR_SEGS, varSub = Z.varSub, rpNoPrefix = Z.rpNoPrefix, stackedChart = Z.stackedChart, lineChart = Z.lineChart, legend = Z.legend, channelPage = Z.channelPage, netReturChart = Z.netReturChart, mergeVariants = Z.mergeVariants, variantSeries = Z.variantSeries, variantParts = Z.variantParts, cacLinesConfig = Z.cacLinesConfig, segTable = Z.segTable, monthsTable = Z.monthsTable;

  channelPage({
    id: 'ak', nav: 'akuisisi', title: 'Akuisisi', segLabel: 'Varian', segs: VAR_SEGS, sub: varSub,
    notices: function () { return Z.DATA.akuisisi.warnings || []; },

    build: function (pg) {
      var r = pg.r;
      r.minis = h('dl', { class: 'minis five' });
      r.content.appendChild(h('div', { class: 'stack' },
        h('section', { class: 'eq', 'aria-label': 'Biaya, omzet, dan CAC' }, tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '÷'), tileEl(pg, 'Cac', '=')),
        r.minis,
        panelEl(pg, 'Omzet', 'Omzet harian'),
        h('div', { class: 'grid2' }, panelEl(pg, 'Biaya', 'Biaya harian'), panelEl(pg, 'Cac', 'CAC harian')),
        tablePanel(pg, 'Seg', 'Per varian'),
        tablePanel(pg, 'Months', 'Antar bulan'),
        tablePanel(pg, 'Daily', 'Data harian')));
    },

    render: function (pg, c) {
      var m = c.m, S = c.S, rows = c.rows, seg = c.seg, r = pg.r;
      var inc = Z.DATA.akuisisi.includesNonIklan, total = seg === 'total';
      var keys = varsIn(m), multi = total && keys.length > 1;
      var cmp = compareMonth('ak', m, seg);
      var lo = labelOmzet('ak');

      /* biaya */
      setTile(pg, 'Biaya', inc ? 'Total biaya' : 'Biaya iklan', rpShort(S.biaya), rpFull(S.biaya));
      var d = clear(r.dBiaya);
      d.appendChild(h('ul', { class: 'rows' },
        bridgeRow('Biaya iklan', rpShort(S.iklan), S.omz > 0 ? pct(S.iklan / S.omz) + ' omzet' : '–', 'var(--c-iklan)', false, true),
        bridgeRow('Subsidi ongkir', rpShort(S.nonIklan), inc ? (S.omz > 0 ? pct(S.nonIklan / S.omz) + ' omzet' : '–') : 'di luar total', 'var(--c-nonik)', !inc, inc)));
      if (!inc) d.appendChild(h('p', { class: 'p-note', text: 'Biaya iklan sudah termasuk PPN 11%. Total mengikuti kolom Total Biaya di sheet Akuisisi, yang hanya berisi biaya iklan; subsidi ongkir tidak dijumlahkan.' }));
      if (multi) d.appendChild(h('div', { class: 'contrib' }, stackBlock('Biaya per varian', variantParts(keys, m, 'ak', function (X) { return X.biaya; }, rpShort, S.biaya))));

      /* omzet */
      setTile(pg, 'Omzet', lo, rpShort(S.omz), rpFull(S.omz));
      var o = clear(r.dOmzet);
      o.appendChild(h('ul', { class: 'rows' },
        bridgeRow('Omzet kotor', rpShort(S.gOmzet), '', null, true, state.basis === 'kotor'),
        bridgeRow('Retur (estimasi)', rpShort(-S.retur), S.returPct == null ? '' : pct(S.returPct), 'var(--c-retur)', false, false),
        bridgeRow('Omzet bersih', rpShort(S.nOmzet), '', 'var(--c-bersih)', false, state.basis === 'bersih')));
      o.appendChild(h('p', { class: 'p-note', text: 'Omzet bersih memakai kolom Est. Omset Real di sheet. Retur adalah selisihnya dengan omzet kotor.' }));
      if (multi) o.appendChild(h('div', { class: 'contrib' }, stackBlock('Omzet per varian', variantParts(keys, m, 'ak', function (X) { return X.omz; }, rpShort, S.omz))));

      /* CAC */
      setTile(pg, 'Cac', 'CAC', pct(S.cac), 'Total biaya ÷ ' + lo.toLowerCase());
      var cd = clear(r.dCac);
      if (S.cac == null) cd.appendChild(h('p', { class: 't-note', text: 'CAC belum bisa dihitung karena belum ada omzet.' }));
      else cd.appendChild(h('p', { class: 'cac-line', text: 'Dari tiap Rp100 ' + lo.toLowerCase() + ', Rp' + f0(Math.round(S.cac * 100)) + ' jadi biaya.' }));
      if (multi) {
        cd.appendChild(h('div', { class: 'contrib' }, h('p', { class: 'contrib-title', text: 'CAC per varian' }),
          h('ul', { class: 'rows' }, keys.map(function (k) { return bridgeRow(VAR_NAME[k], pct(summary('ak', m, k).cac), '', VAR_COLOR[k]); }))));
      }
      growthLine(r.gBiaya, cmp, 'biaya');
      growthLine(r.gOmzet, cmp, 'omz');
      growthLine(r.gCac, cmp, 'cac');

      /* ringkasan kecil */
      var withSales = rows.filter(function (x) { return x.gOmzet > 0; }).length;
      minisFill(r.minis, [
        ['Lead CS', f0(S.lead)],
        ['Closing', f0(S.closing)],
        ['Closing rate', pct(S.closingRate)],
        ['Botol', f0(S.botol)],
        ['Botol per closing', S.upsell == null ? '–' : f2(S.upsell)],
        ['Biaya per lead', S.perLead == null ? '–' : rpShort(S.perLead)],
        ['Omzet per closing', S.closing > 0 ? rpShort(S.omz / S.closing) : '–'],
        ['Rata-rata omzet per hari', withSales > 0 ? rpShort(S.omz / withSales) : '–'],
        ['Paket retur', f0(S.rPaket)],
        ['Paket retur dari closing', S.closing > 0 ? pct(S.rPaket / S.closing) : '–']
      ]);

      drawAk(pg, m, rows, S, seg, keys, multi);
      akSegTable(pg, m, keys, lo, inc);
      akMonthsTable(pg, m, seg, lo);
      r.sDaily.textContent = 'Rupiah penuh. Growth adalah perubahan omzet dibanding hari sebelumnya. Retur adalah estimasi: omzet kotor dikurangi Est. Omset Real.';
      var cols = [
        { k: 'd', t: 'Tgl' },
        { k: 'lead', t: 'Lead CS', f: f0, sales: true },
        { k: 'closing', t: 'Closing', f: f0, sales: true },
        { k: 'closingRate', t: 'Closing rate', f: function (v) { return pct(v); }, sales: true },
        { k: 'botol', t: 'Botol', f: f0, sales: true },
        { k: 'gOmzet', t: 'Omzet kotor', f: rpNoPrefix, sales: true },
        { k: 'retur', t: 'Retur (est.)', f: rpNoPrefix, sales: true },
        { k: 'nOmzet', t: 'Omzet bersih', f: rpNoPrefix, sales: true },
        { k: 'growth', t: 'Growth omzet', sales: true, tip: 'Dibanding hari sebelumnya. Tgl 1 dibanding hari terakhir bulan sebelumnya.' },
        { k: 'iklan', t: 'Biaya iklan', f: rpNoPrefix },
        { k: 'nonIklan', t: inc ? 'Non iklan / ongkir' : 'Subsidi ongkir (di luar total)', f: rpNoPrefix },
        { k: 'biaya', t: 'Total biaya', f: rpNoPrefix },
        { k: 'cac', t: 'CAC', f: function (v) { return pct(v); } }
      ];
      dailyTable(pg, r.tDaily, cols, rows, S, m);
    }
  });

  function drawAk(pg, m, rows, S, seg, keys, multi) {
    var r = pg.r, inc = Z.DATA.akuisisi.includesNonIklan;
    var anyLast = rows.length ? rows[rows.length - 1].d : 0;
    var salesRows = rows.filter(function (x) { return x.d <= m.lastDay; });
    var lo = labelOmzet('ak');
    var per = {};
    if (multi) keys.forEach(function (k) { per[k] = rowsOf('ak', m, k); });

    /* omzet harian */
    var drawOmzet;
    if (multi) {
      var mergedO = mergeVariants(keys, per, function (x) { return x.omz; });
      var seriesO = variantSeries(keys);
      var cfgO = stackConfig(m, mergedO, seriesO, {
        last: m.lastDay, height: 260, filter: function (x) { return x.d <= m.lastDay; },
        aria: 'Omzet harian ' + m.label + ', batang bertumpuk per varian',
        foot: function (x) { return [{ label: 'Total ' + lo.toLowerCase(), value: rpFull(x.sum) }]; }
      });
      var topO = maxBy(mergedO.filter(function (x) { return x.d <= m.lastDay; }), function (x) { return x.sum; });
      r.sOmzet.textContent = topO ? 'Tinggi batang adalah ' + lo.toLowerCase() + ' semua varian. Tertinggi tgl ' + topO.d + ' (' + rpShort(topO.sum) + ').' : 'Belum ada penjualan terisi.';
      legend(r.lgOmzet, seriesO);
      drawOmzet = function () { stackedChart(r.chOmzet, cfgO); };
      r.nOmzet.hidden = true;
    } else {
      drawOmzet = netReturChart(pg, m, rows, 'Omzet harian ', '');
      r.nOmzet.hidden = false;
      r.nOmzet.textContent = 'Retur adalah selisih omzet kotor dan Est. Omset Real di sheet, dicatat pada tanggal order.';
    }

    /* biaya harian */
    var drawBiaya;
    var partial = function (d) { return d > m.lastDay ? 'Penjualan tgl ' + d + ' belum masuk, biaya baru sebagian.' : null; };
    if (multi) {
      var mergedB = mergeVariants(keys, per, function (x) { return x.biaya; });
      var seriesB = variantSeries(keys);
      var cfgB = stackConfig(m, mergedB, seriesB, {
        last: anyLast, height: 240, aria: 'Biaya harian ' + m.label + ', batang bertumpuk per varian',
        foot: function (x) { return [{ label: 'Total biaya', value: rpFull(x.sum) }]; }, note: partial
      });
      legend(r.lgBiaya, seriesB);
      drawBiaya = function () { stackedChart(r.chBiaya, cfgB); };
    } else {
      var seriesS = [{ color: 'var(--c-iklan)', label: 'Biaya iklan', val: function (x) { return x.iklan; } }];
      if (inc) seriesS.push({ color: 'var(--c-nonik)', label: 'Non iklan / subsidi ongkir', val: function (x) { return x.nonIklan; } });
      var cfgS = stackConfig(m, rows, seriesS, {
        last: anyLast, height: 240, aria: 'Biaya harian ' + m.label,
        foot: inc ? function (x) { return [{ label: 'Total biaya', value: rpFull(x.biaya) }]; } : null, note: partial
      });
      if (inc) legend(r.lgBiaya, seriesS); else clear(r.lgBiaya);
      drawBiaya = function () { stackedChart(r.chBiaya, cfgS); };
    }
    var topB = maxBy(rows, function (x) { return x.biaya; });
    r.sBiaya.textContent = topB ? 'Tertinggi tgl ' + topB.d + ' (' + rpShort(topB.biaya) + ').' : 'Belum ada biaya tercatat.';

    /* CAC harian */
    var lines;
    if (multi) {
      lines = [{ color: 'var(--ink-2)', label: 'Semua varian', value: function (d) { var x = dayOf(salesRows, d); return x ? x.cac : null; } }];
      keys.forEach(function (k) {
        lines.push({ color: VAR_COLOR[k], label: 'Zymuno ' + VAR_NAME[k], value: function (d) { var x = d <= m.lastDay ? dayOf(per[k], d) : null; return x ? x.cac : null; } });
      });
      legend(r.lgCac, lines.map(function (L) { return { color: L.color, label: L.label }; }));
    } else {
      lines = [{ color: 'var(--c-cac)', label: 'CAC', value: function (d) { var x = dayOf(salesRows, d); return x ? x.cac : null; } }];
      clear(r.lgCac);
    }
    r.sCac.textContent = 'Total biaya ÷ ' + lo.toLowerCase() + ' pada hari yang sama.';
    r.nCac.hidden = true;
    var cacCfg = cacLinesConfig(m, salesRows, lines, S, {
      aria: 'CAC harian ' + m.label,
      refs: S.cac != null ? [{ v: S.cac, label: 'Rata-rata bulan ' + pct(S.cac), side: 'right' }] : [],
      tip: function (d) {
        var x = dayOf(salesRows, d);
        return {
          title: dayTitle(m, d),
          rows: lines.filter(function (L) { return L.value(d) != null; }).map(function (L) { return { color: L.color, value: pct(L.value(d)), label: L.label }; }),
          foot: [{ label: 'Total biaya', value: rpFull(x.biaya) }, { label: lo, value: rpFull(x.omz) }]
        };
      }
    });
    var drawCac = function () { lineChart(r.chCac, cacCfg); };

    pg.redraws = [drawOmzet, drawBiaya, drawCac];
    if (!pg.el.hidden) pg.draw();
  }

  function akSegTable(pg, m, keys, lo, inc) {
    var r = pg.r;
    var all = keys.slice();
    if (keys.length > 1) all.push('total');
    var base = compareMonth('ak', m, 'total');
    r.sSeg.textContent = m.label + '. ' + lo + ' dan CAC mengikuti pilihan di atas.' + (base ? ' Growth dibanding ' + base.label + '.' : '');
    var sm = {}, cm = {};
    all.forEach(function (k) { sm[k] = summary('ak', m, k); cm[k] = compareMonth('ak', m, k); });
    var T = sm.total || sm[keys[0]];
    var cols = all.map(function (k) { return { key: k, label: k === 'total' ? 'Total' : VAR_NAME[k] }; });
    var defs = [
      [lo, function (c) { return money(sm[c.key].omz); }],
      ['Growth omzet', function (c) { return cm[c.key] ? growthText(cm[c.key].omz) : '–'; }]
    ];
    if (keys.length > 1) defs.push(['Porsi dari total omzet', function (c) { return T.omz > 0 ? pct(sm[c.key].omz / T.omz) : '–'; }]);
    defs.push(
      ['Lead CS', function (c) { return f0(sm[c.key].lead); }],
      ['Closing', function (c) { return f0(sm[c.key].closing); }],
      ['Closing rate', function (c) { return pct(sm[c.key].closingRate); }],
      ['Botol', function (c) { return f0(sm[c.key].botol); }],
      ['Biaya iklan', function (c) { return money(sm[c.key].iklan); }],
      [inc ? 'Non iklan / subsidi ongkir' : 'Subsidi ongkir (di luar total)', function (c) { return money(sm[c.key].nonIklan); }],
      ['Total biaya', function (c) { return money(sm[c.key].biaya); }],
      ['Growth total biaya', function (c) { return cm[c.key] ? growthText(cm[c.key].biaya) : '–'; }]
    );
    if (keys.length > 1) defs.push(['Porsi dari total biaya', function (c) { return T.biaya > 0 ? pct(sm[c.key].biaya / T.biaya) : '–'; }]);
    defs.push(
      ['CAC', function (c) { return pct(sm[c.key].cac); }],
      ['Paket retur', function (c) { return f0(sm[c.key].rPaket); }],
      ['Paket retur dari closing', function (c) { return sm[c.key].closing > 0 ? pct(sm[c.key].rPaket / sm[c.key].closing) : '–'; }],
      ['Retur (estimasi)', function (c) { return money(sm[c.key].retur); }],
      ['Retur dari omzet kotor', function (c) { return pct(sm[c.key].returPct); }]
    );
    segTable(r.tSeg, cols, defs);
  }

  function akMonthsTable(pg, m, seg, lo) {
    var r = pg.r;
    r.sMonths.textContent = (seg === 'total' ? 'Semua varian' : 'Zymuno ' + VAR_NAME[seg]) + '. Growth dibanding bulan sebelumnya; bulan yang belum penuh dibandingkan pada rentang tanggal yang sama.';
    monthsTable(r.tMonths, 'ak', m, seg,
      ['Bulan', lo, 'Growth omzet', 'Total biaya', 'Growth biaya', 'CAC', 'Retur dari omzet kotor', 'Closing'],
      function (mm, X, c) {
        return [
          h('td', { text: money(X.omz) }),
          growthTd(c ? c.omz : null, true, c && c.partial ? 'dibanding ' + c.label : null),
          h('td', { text: money(X.biaya) }),
          growthTd(c ? c.biaya : null, false, null),
          h('td', { text: pct(X.cac) }), h('td', { text: pct(X.returPct) }), h('td', { text: f0(X.closing) })
        ];
      });
  }
})(window.ZymunoApp);
