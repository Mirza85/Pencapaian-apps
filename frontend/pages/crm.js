/* Pencapaian Zymuno — Halaman CRM */
(function (Z) {
  'use strict';
  var h = Z.h, clear = Z.clear, f0 = Z.f0, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, state = Z.state, VAR_NAME = Z.VAR_NAME, VAR_COLOR = Z.VAR_COLOR, monthByKey = Z.monthByKey, varsIn = Z.varsIn, rowsOf = Z.rowsOf, summary = Z.summary, dayOf = Z.dayOf, growthText = Z.growthText, compareMonth = Z.compareMonth, money = Z.money, growthTd = Z.growthTd, dayTitle = Z.dayTitle, maxBy = Z.maxBy, dailyTable = Z.dailyTable, tileEl = Z.tileEl, setTile = Z.setTile, bridgeRow = Z.bridgeRow, stackBlock = Z.stackBlock, growthLine = Z.growthLine, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, stackConfig = Z.stackConfig, VAR_SEGS = Z.VAR_SEGS, varSub = Z.varSub, rpNoPrefix = Z.rpNoPrefix, stackedChart = Z.stackedChart, lineChart = Z.lineChart, legend = Z.legend, channelPage = Z.channelPage, mergeVariants = Z.mergeVariants, variantSeries = Z.variantSeries, variantParts = Z.variantParts, cacLinesConfig = Z.cacLinesConfig, segTable = Z.segTable, monthsTable = Z.monthsTable;

  /* ================= CRM ================= */
  channelPage({
    id: 'crm', nav: 'crm', title: 'CRM', segLabel: 'Varian', segs: VAR_SEGS, sub: varSub,
    notices: function () { return Z.DATA.crm.warnings || []; },

    build: function (pg) {
      var r = pg.r;
      r.minis = h('dl', { class: 'minis' });
      r.gab = h('dl', { class: 'minis' });
      r.gabNote = h('p', { class: 'p-note' });
      r.sGab = h('p', { class: 'p-sub' });
      r.content.appendChild(h('div', { class: 'stack' },
        h('section', { class: 'eq', 'aria-label': 'Biaya marketing, omzet, dan CAC CRM' }, tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '÷'), tileEl(pg, 'Cac', '=')),
        r.minis,
        h('section', { class: 'panel', 'aria-label': 'Gabungan Akuisisi dan CRM' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Gabungan Akuisisi + CRM' }), r.sGab)),
          r.gab, r.gabNote),
        panelEl(pg, 'Omzet', 'Omzet harian'),
        h('div', { class: 'grid2' }, panelEl(pg, 'Biaya', 'Biaya marketing harian'), panelEl(pg, 'Cac', 'CAC harian')),
        tablePanel(pg, 'Seg', 'Per varian'),
        tablePanel(pg, 'Months', 'Antar bulan'),
        tablePanel(pg, 'Daily', 'Data harian')));
    },

    render: function (pg, c) {
      var m = c.m, S = c.S, rows = c.rows, seg = c.seg, r = pg.r;
      var keys = varsIn(m), multi = seg === 'total' && keys.length > 1;
      var cmp = compareMonth('crm', m, seg);
      var acqMonth = monthByKey('ak', m.key);

      /* biaya */
      setTile(pg, 'Biaya', 'Biaya marketing', rpShort(S.biaya), rpFull(S.biaya));
      var d = clear(r.dBiaya);
      d.appendChild(h('ul', { class: 'rows' },
        bridgeRow('Per closing', S.closing > 0 ? rpShort(S.biaya / S.closing) : '–'),
        bridgeRow('Per botol', S.botol > 0 ? rpShort(S.biaya / S.botol) : '–')));
      if (multi) d.appendChild(h('div', { class: 'contrib' }, stackBlock('Biaya per varian', variantParts(keys, m, 'crm', function (X) { return X.biaya; }, rpShort, S.biaya))));

      /* omzet */
      setTile(pg, 'Omzet', 'Omzet CRM', rpShort(S.omz), rpFull(S.omz));
      var o = clear(r.dOmzet);
      if (multi) o.appendChild(stackBlock('Omzet per varian', variantParts(keys, m, 'crm', function (X) { return X.omz; }, rpShort, S.omz)));
      else o.appendChild(h('ul', { class: 'rows' }, bridgeRow('Per closing', S.closing > 0 ? rpShort(S.omz / S.closing) : '–'), bridgeRow('Per botol', S.botol > 0 ? rpShort(S.omz / S.botol) : '–')));
      o.appendChild(h('p', { class: 'p-note', text: 'Sheet CRM tidak mencatat retur, jadi omzet bersih dan kotor sama.' }));

      /* CAC */
      setTile(pg, 'Cac', 'CAC CRM', pct(S.cac), 'Biaya marketing ÷ omzet CRM');
      var cd = clear(r.dCac);
      if (S.cac == null) cd.appendChild(h('p', { class: 't-note', text: 'CAC belum bisa dihitung karena belum ada omzet.' }));
      else cd.appendChild(h('p', { class: 'cac-line', text: 'Dari tiap Rp100 omzet CRM, Rp' + f0(Math.round(S.cac * 100)) + ' jadi biaya marketing.' }));
      if (multi) {
        cd.appendChild(h('div', { class: 'contrib' }, h('p', { class: 'contrib-title', text: 'CAC CRM per varian' }),
          h('ul', { class: 'rows' }, keys.map(function (k) { return bridgeRow(VAR_NAME[k], pct(summary('crm', m, k).cac), '', VAR_COLOR[k]); }))));
      }
      growthLine(r.gBiaya, cmp, 'biaya');
      growthLine(r.gOmzet, cmp, 'omz');
      growthLine(r.gCac, cmp, 'cac');

      var withSales = rows.filter(function (x) { return x.omzet > 0; }).length;
      minisFill(r.minis, [
        ['Closing', f0(S.closing)],
        ['Botol', f0(S.botol)],
        ['Omzet per closing', S.closing > 0 ? rpShort(S.omz / S.closing) : '–'],
        ['Rata-rata omzet per hari', withSales > 0 ? rpShort(S.omz / withSales) : '–']
      ]);

      /* gabungan Akuisisi + CRM */
      var lo = state.basis === 'bersih' ? 'bersih' : 'kotor';
      r.sGab.textContent = 'Omzet CRM ditambah omzet ' + lo + ' Akuisisi, biaya marketing CRM ditambah biaya Akuisisi.';
      if (acqMonth) {
        minisFill(r.gab, [
          ['Omzet Akuisisi + CRM', rpShort(S.gabOmz)],
          ['Biaya Akuisisi + CRM', rpShort(S.gabBiaya)],
          ['CAC Akuisisi + CRM', pct(S.gabCac)],
          ['Porsi CRM dari omzet', S.kontrib == null ? '–' : pct(S.kontrib)]
        ]);
        r.gabNote.textContent = 'Baris total di sheet CRM memakai omzet kotor Akuisisi, sedangkan baris hariannya memakai Est. Omset Real. Pilih "Omzet kotor" di atas untuk mencocokkan baris total itu.' +
          (Z.DATA.akuisisi.includesNonIklan ? '' : ' Biaya Akuisisi hanya biaya iklan, sesuai sheet.');
      } else {
        minisFill(r.gab, [['Omzet Akuisisi + CRM', '–'], ['Biaya Akuisisi + CRM', '–'], ['CAC Akuisisi + CRM', '–'], ['Porsi CRM dari omzet', '–']]);
        r.gabNote.textContent = 'Sheet Akuisisi belum punya data untuk ' + m.label + ', jadi gabungan belum bisa dihitung.';
      }

      drawCrm(pg, m, rows, S, seg, keys, multi, !!acqMonth);
      crmSegTable(pg, m, keys, !!acqMonth);
      crmMonthsTable(pg, m, seg);
      r.sDaily.textContent = 'Rupiah penuh. Growth adalah perubahan omzet CRM dibanding hari sebelumnya. Kolom gabungan memakai omzet Akuisisi sesuai pilihan di atas.';
      var cols = [
        { k: 'd', t: 'Tgl' },
        { k: 'closing', t: 'Closing', f: f0, sales: true },
        { k: 'botol', t: 'Botol', f: f0, sales: true },
        { k: 'omzet', t: 'Omzet CRM', f: rpNoPrefix, sales: true },
        { k: 'growth', t: 'Growth omzet', sales: true, tip: 'Dibanding hari sebelumnya. Tgl 1 dibanding hari terakhir bulan sebelumnya.' },
        { k: 'biaya', t: 'Biaya marketing', f: rpNoPrefix },
        { k: 'cac', t: 'CAC CRM', f: function (v) { return pct(v); } }
      ];
      if (acqMonth) {
        cols.push(
          { k: 'acqOmz', t: 'Omzet Akuisisi', f: rpNoPrefix, sales: true },
          { k: 'gabOmz', t: 'Omzet Akuisisi + CRM', f: rpNoPrefix, sales: true },
          { k: 'kontrib', t: 'Porsi CRM', f: function (v) { return pct(v); }, sales: true },
          { k: 'gabCac', t: 'CAC Akuisisi + CRM', f: function (v) { return pct(v); }, sales: true });
      }
      dailyTable(pg, r.tDaily, cols, rows, S, m);
    }
  });

  function drawCrm(pg, m, rows, S, seg, keys, multi, hasAcq) {
    var r = pg.r;
    var anyLast = rows.length ? rows[rows.length - 1].d : 0;
    var salesRows = rows.filter(function (x) { return x.d <= m.lastDay; });
    var per = {};
    if (multi) keys.forEach(function (k) { per[k] = rowsOf('crm', m, k); });
    var oneColor = VAR_COLOR[seg !== 'total' ? seg : keys[0]];
    var partial = function (d) { return d > m.lastDay ? 'Penjualan tgl ' + d + ' belum masuk, biaya baru sebagian.' : null; };

    /* omzet CRM harian */
    var drawOmzet, drawBiaya;
    if (multi) {
      var mergedO = mergeVariants(keys, per, function (x) { return x.omz; });
      var seriesO = variantSeries(keys);
      var cfgO = stackConfig(m, mergedO, seriesO, {
        last: m.lastDay, height: 260, filter: function (x) { return x.d <= m.lastDay; },
        aria: 'Omzet CRM harian ' + m.label + ', batang bertumpuk per varian',
        foot: function (x) { return [{ label: 'Total omzet CRM', value: rpFull(x.sum) }]; }
      });
      var topO = maxBy(mergedO.filter(function (x) { return x.d <= m.lastDay; }), function (x) { return x.sum; });
      r.sOmzet.textContent = topO ? 'Tinggi batang adalah omzet CRM semua varian. Tertinggi tgl ' + topO.d + ' (' + rpShort(topO.sum) + ').' : 'Belum ada penjualan terisi.';
      legend(r.lgOmzet, seriesO);
      drawOmzet = function () { stackedChart(r.chOmzet, cfgO); };

      var mergedB = mergeVariants(keys, per, function (x) { return x.biaya; });
      var cfgB = stackConfig(m, mergedB, seriesO, {
        last: anyLast, height: 240, aria: 'Biaya marketing harian ' + m.label + ', batang bertumpuk per varian',
        foot: function (x) { return [{ label: 'Total biaya marketing', value: rpFull(x.sum) }]; }, note: partial
      });
      legend(r.lgBiaya, seriesO);
      drawBiaya = function () { stackedChart(r.chBiaya, cfgB); };
    } else {
      var sO = [{ color: oneColor, label: 'Omzet CRM', val: function (x) { return x.omz; } }];
      var cfgO1 = stackConfig(m, rows, sO, {
        last: m.lastDay, height: 260, filter: function (x) { return x.d <= m.lastDay; }, aria: 'Omzet CRM harian ' + m.label,
        foot: function (x) { return [{ label: 'Closing', value: f0(x.closing) }, { label: 'Botol', value: f0(x.botol) }]; }
      });
      var top1 = maxBy(salesRows, function (x) { return x.omz; });
      r.sOmzet.textContent = top1 ? 'Tertinggi tgl ' + top1.d + ' (' + rpShort(top1.omz) + ').' : 'Belum ada penjualan terisi.';
      clear(r.lgOmzet);
      drawOmzet = function () { stackedChart(r.chOmzet, cfgO1); };

      var sB = [{ color: oneColor, label: 'Biaya marketing', val: function (x) { return x.biaya; } }];
      var cfgB1 = stackConfig(m, rows, sB, { last: anyLast, height: 240, aria: 'Biaya marketing harian ' + m.label, note: partial });
      clear(r.lgBiaya);
      drawBiaya = function () { stackedChart(r.chBiaya, cfgB1); };
    }
    r.nOmzet.hidden = true;
    var topB = maxBy(rows, function (x) { return x.biaya; });
    r.sBiaya.textContent = topB ? 'Tertinggi tgl ' + topB.d + ' (' + rpShort(topB.biaya) + ').' : 'Belum ada biaya tercatat.';

    /* CAC harian: CRM sendiri dan gabungan dengan Akuisisi */
    var lines = [{ color: 'var(--c-cac)', label: 'CAC CRM', value: function (d) { var x = dayOf(salesRows, d); return x ? x.cac : null; } }];
    if (hasAcq) lines.push({ color: 'var(--c-bersih)', label: 'CAC Akuisisi + CRM', value: function (d) { var x = dayOf(salesRows, d); return x ? x.gabCac : null; } });
    if (hasAcq) legend(r.lgCac, lines.map(function (L) { return { color: L.color, label: L.label }; })); else clear(r.lgCac);
    r.sCac.textContent = 'Biaya marketing ÷ omzet CRM pada hari yang sama' + (hasAcq ? ', dan gabungannya dengan Akuisisi.' : '.');
    r.nCac.hidden = true;
    var cacCfg = cacLinesConfig(m, salesRows, lines, S, {
      aria: 'CAC CRM harian ' + m.label,
      tip: function (d) {
        var x = dayOf(salesRows, d);
        return {
          title: dayTitle(m, d),
          rows: lines.map(function (L) { return { color: L.color, value: pct(L.value(d)), label: L.label }; }),
          foot: [{ label: 'Biaya marketing', value: rpFull(x.biaya) }, { label: 'Omzet CRM', value: rpFull(x.omz) }]
        };
      }
    });
    if (hasAcq && S.gabCac != null) cacCfg.max = Math.max(cacCfg.max, S.gabCac * 1.1);
    var drawCac = function () { lineChart(r.chCac, cacCfg); };

    pg.redraws = [drawOmzet, drawBiaya, drawCac];
    if (!pg.el.hidden) pg.draw();
  }

  function crmSegTable(pg, m, keys, hasAcq) {
    var r = pg.r;
    var all = keys.slice();
    if (keys.length > 1) all.push('total');
    var base = compareMonth('crm', m, 'total');
    r.sSeg.textContent = m.label + '.' + (base ? ' Growth dibanding ' + base.label + '.' : '') + ' Kolom gabungan memakai omzet Akuisisi sesuai pilihan di atas.';
    var sm = {}, cm = {};
    all.forEach(function (k) { sm[k] = summary('crm', m, k); cm[k] = compareMonth('crm', m, k); });
    var T = sm.total || sm[keys[0]];
    var cols = all.map(function (k) { return { key: k, label: k === 'total' ? 'Total' : VAR_NAME[k] }; });
    var defs = [
      ['Omzet CRM', function (c) { return money(sm[c.key].omz); }],
      ['Growth omzet', function (c) { return cm[c.key] ? growthText(cm[c.key].omz) : '–'; }]
    ];
    if (keys.length > 1) defs.push(['Porsi dari total omzet CRM', function (c) { return T.omz > 0 ? pct(sm[c.key].omz / T.omz) : '–'; }]);
    defs.push(
      ['Closing', function (c) { return f0(sm[c.key].closing); }],
      ['Botol', function (c) { return f0(sm[c.key].botol); }],
      ['Biaya marketing', function (c) { return money(sm[c.key].biaya); }],
      ['Growth biaya marketing', function (c) { return cm[c.key] ? growthText(cm[c.key].biaya) : '–'; }]
    );
    if (keys.length > 1) defs.push(['Porsi dari total biaya CRM', function (c) { return T.biaya > 0 ? pct(sm[c.key].biaya / T.biaya) : '–'; }]);
    defs.push(['CAC CRM', function (c) { return pct(sm[c.key].cac); }]);
    if (hasAcq) {
      defs.push(
        ['Omzet Akuisisi + CRM', function (c) { return money(sm[c.key].gabOmz); }],
        ['Biaya Akuisisi + CRM', function (c) { return money(sm[c.key].gabBiaya); }],
        ['CAC Akuisisi + CRM', function (c) { return pct(sm[c.key].gabCac); }],
        ['Porsi CRM dari omzet gabungan', function (c) { return sm[c.key].kontrib == null ? '–' : pct(sm[c.key].kontrib); }]);
    }
    segTable(r.tSeg, cols, defs);
  }

  function crmMonthsTable(pg, m, seg) {
    var r = pg.r;
    r.sMonths.textContent = (seg === 'total' ? 'Semua varian' : 'Zymuno ' + VAR_NAME[seg]) + '. Growth dibanding bulan sebelumnya; bulan yang belum penuh dibandingkan pada rentang tanggal yang sama.';
    monthsTable(r.tMonths, 'crm', m, seg,
      ['Bulan', 'Omzet CRM', 'Growth omzet', 'Biaya marketing', 'Growth biaya', 'CAC CRM', 'CAC Akuisisi + CRM', 'Porsi CRM', 'Closing'],
      function (mm, X, c) {
        var hasAcq = !!monthByKey('ak', mm.key);
        return [
          h('td', { text: money(X.omz) }),
          growthTd(c ? c.omz : null, true, c && c.partial ? 'dibanding ' + c.label : null),
          h('td', { text: money(X.biaya) }),
          growthTd(c ? c.biaya : null, false, null),
          h('td', { text: pct(X.cac) }),
          h('td', { text: hasAcq ? pct(X.gabCac) : '–' }),
          h('td', { text: hasAcq && X.kontrib != null ? pct(X.kontrib) : '–' }),
          h('td', { text: f0(X.closing) })
        ];
      });
  }
})(window.ZymunoApp);
