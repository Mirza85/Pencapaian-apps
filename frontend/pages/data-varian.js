/* Pencapaian Zymuno — Halaman Data Varian */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, f0 = Z.f0, f1 = Z.f1, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, VAR_NAME = Z.VAR_NAME, VAR_COLOR = Z.VAR_COLOR, growthText = Z.growthText, th = Z.th, money = Z.money, growthTd = Z.growthTd, dayTitle = Z.dayTitle, maxBy = Z.maxBy, dailyTable = Z.dailyTable, tileEl = Z.tileEl, setTile = Z.setTile, bridgeRow = Z.bridgeRow, stackBlock = Z.stackBlock, growthLine = Z.growthLine, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, stackConfig = Z.stackConfig, rpNoPrefix = Z.rpNoPrefix, stackedChart = Z.stackedChart, lineChart = Z.lineChart, legend = Z.legend, cacLinesConfig = Z.cacLinesConfig, segTable = Z.segTable, kanalName = Z.kanalName, storeColor = Z.storeColor, poinText = Z.poinText, poinTd = Z.poinTd, storeSummary = Z.storeSummary, storeLabelTd = Z.storeLabelTd, storeCompare = Z.storeCompare, vrPick = Z.vrPick, vrSum = Z.vrSum, storePage = Z.storePage, storeMonthsTable = Z.storeMonthsTable, swatch = Z.swatch;

  /* ================= Data Varian ================= */
  function vrStoreIndex(src, s) {
    for (var i = 0; i < src.stores.length; i++) if (src.stores[i].id === s.id) return i;
    return 0;
  }

  storePage({
    id: 'vr', nav: 'varian', title: 'Data Varian', what: 'Data varian',
    sub: function (m, sel, u, src) { return m.label + ', ' + storeSummary(src, u.store) + ', omzet kotor per varian'; },

    build: function (pg) {
      var r = pg.r;
      r.minis = h('dl', { class: 'minis' });
      r.cardsA = h('div', { class: 'cards-group' });
      r.cardsB = h('div', { class: 'cards-group' });
      r.pMatrix = tablePanel(pg, 'Matrix', 'Per toko dan varian');
      r.content.appendChild(h('div', { class: 'stack' },
        h('section', { class: 'eq', 'aria-label': 'Biaya, omzet, dan CAC varian' }, tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '÷'), tileEl(pg, 'Cac', '=')),
        r.minis,
        h('section', { class: 'panel' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Kontribusi omzet varian per toko' }),
            h('p', { class: 'p-sub', text: 'Dua sudut pandang: isi tiap toko, dan sumber omzet tiap varian. Semua memakai omzet kotor.' }))),
          r.cardsA, r.cardsB),
        panelEl(pg, 'Omzet', 'Omzet harian per varian'),
        h('div', { class: 'grid2' }, panelEl(pg, 'Biaya', 'Biaya harian per varian'), panelEl(pg, 'Cac', 'CAC harian')),
        tablePanel(pg, 'Seg', 'Per varian'),
        r.pMatrix,
        tablePanel(pg, 'Months', 'Antar bulan'),
        tablePanel(pg, 'Daily', 'Data harian')));
    },

    render: function (pg, c) {
      var r = pg.r, m = c.m, sel = c.sel, u = c.u, src = c.src, V = src.variants;
      var S = vrSum(src, m, sel, 'all');
      var cmp = storeCompare('vr', m, function (mm, up) { return vrSum(src, mm, sel, 'all', up); });
      var keys = V.filter(function (k) { return S.by[k].biaya !== 0 || S.by[k].omz !== 0 || S.by[k].pes !== 0; });
      var multi = keys.length > 1;
      var parts = function (get, fmt, total) {
        return keys.map(function (k) {
          var v = get(S.by[k]) || 0;
          return { name: VAR_NAME[k], value: v, text: fmt(v), sub: total > 0 ? pct(v / total) : '–', color: VAR_COLOR[k] };
        });
      };

      /* biaya */
      setTile(pg, 'Biaya', 'Biaya', rpShort(S.biaya), rpFull(S.biaya));
      var d = clear(r.dBiaya);
      if (multi && S.biaya > 0) d.appendChild(stackBlock('Biaya per varian', parts(function (x) { return x.biaya; }, rpShort, S.biaya)));
      else d.appendChild(h('p', { class: 't-note', text: S.biaya > 0 ? 'Biaya hanya ada di satu varian.' : 'Belum ada biaya tercatat.' }));

      /* omzet */
      setTile(pg, 'Omzet', 'Omzet kotor', rpShort(S.omz), rpFull(S.omz));
      var o = clear(r.dOmzet);
      if (multi && S.omz > 0) o.appendChild(stackBlock('Omzet per varian', parts(function (x) { return x.omz; }, rpShort, S.omz)));
      else o.appendChild(h('p', { class: 't-note', text: S.omz > 0 ? 'Omzet hanya ada di satu varian.' : 'Belum ada omzet tercatat.' }));
      o.appendChild(h('p', { class: 'p-note', text: 'Angka varian mengikuti kolom Biaya, Omzet, dan Pesanan di sheet tiap toko (omzet kotor).' }));

      /* CAC */
      setTile(pg, 'Cac', 'CAC', pct(S.cac), 'Biaya ÷ omzet kotor');
      var cd = clear(r.dCac);
      if (S.cac == null) cd.appendChild(h('p', { class: 't-note', text: 'CAC belum bisa dihitung karena belum ada omzet.' }));
      else cd.appendChild(h('p', { class: 'cac-line', text: 'Dari tiap Rp100 omzet kotor, Rp' + f1(S.cac * 100) + ' jadi biaya.' + (S.cac > 1 ? ' Biaya lebih besar dari omzetnya.' : '') }));
      if (multi) {
        cd.appendChild(h('div', { class: 'contrib' }, h('p', { class: 'contrib-title', text: 'CAC per varian' }),
          h('ul', { class: 'rows' }, keys.map(function (k) { return bridgeRow(VAR_NAME[k], pct(S.by[k].cac), '', VAR_COLOR[k]); }))));
      }
      growthLine(r.gBiaya, cmp, 'biaya');
      growthLine(r.gOmzet, cmp, 'omz');
      growthLine(r.gCac, cmp, 'cac');

      /* ringkasan kecil */
      var topV = null;
      keys.forEach(function (k) { if (topV == null || S.by[k].omz > S.by[topV].omz) topV = k; });
      var withSales = S.rows.filter(function (x) { return vrPick(x, V, 'all').omz > 0; }).length;
      minisFill(r.minis, [
        ['Pesanan', f0(S.pes)],
        ['Omzet per pesanan', S.pes > 0 ? rpShort(S.omz / S.pes) : '–'],
        ['Varian terbesar', topV == null || S.omz <= 0 ? '–' : VAR_NAME[topV] + ' · ' + pct(S.by[topV].omz / S.omz, 0)],
        ['Rata-rata omzet per hari', withSales > 0 ? rpShort(S.omz / withSales) : '–']
      ]);

      vrCards(pg, src, m, sel, S);
      drawVr(pg, src, m, S);
      vrSegTable(pg, src, m, sel, u, S);
      vrMatrixTable(pg, src, m, sel, S);
      vrMonthsTable(pg, src, m, sel, u);

      /* data harian */
      var rows = S.rows.map(function (x) {
        var p = vrPick(x, V, 'all');
        V.forEach(function (k) { p['o_' + k] = x.v[k].omz; });
        return p;
      });
      r.sDaily.textContent = 'Rupiah penuh, sampai tgl ' + m.lastDay + '. Omzet adalah omzet kotor per varian.';
      var cols = [{ k: 'd', t: 'Tgl' }];
      V.forEach(function (k) { cols.push({ k: 'o_' + k, t: 'Omzet ' + VAR_NAME[k], f: rpNoPrefix }); });
      cols.push({ k: 'omz', t: 'Total omzet', f: rpNoPrefix }, { k: 'pes', t: 'Pesanan', f: f0 }, { k: 'biaya', t: 'Biaya', f: rpNoPrefix }, { k: 'cac', t: 'CAC', f: function (v) { return pct(v); } });
      var tot = { omz: S.omz, pes: S.pes, biaya: S.biaya, cac: S.cac };
      V.forEach(function (k) { tot['o_' + k] = S.by[k].omz; });
      dailyTable(pg, r.tDaily, cols, rows, tot, m);
    }
  });

  /* kartu kontribusi: komposisi varian tiap toko, dan kontribusi tiap toko pada tiap varian */
  function vrCards(pg, src, m, sel, S) {
    var r = pg.r, V = src.variants;
    var perStore = sel.map(function (s) { return { s: s, i: vrStoreIndex(src, s), X: vrSum(src, m, [s], 'all') }; });
    var single = sel.length < 2;

    var gA = clear(r.cardsA);
    gA.appendChild(h('p', { class: 'cards-title' }, 'Komposisi varian di tiap toko',
      h('small', { text: 'Omzet kotor tiap toko dibagi per varian.' + (single ? ' Pilih Semua toko atau satu kanal untuk melihat kontribusi beberapa toko.' : ' Porsi di kanan atas adalah kontribusi toko pada omzet toko terpilih.') })));
    var cardsA = h('div', { class: 'cards' });
    perStore.slice().sort(function (a, b) { return b.X.omz - a.X.omz; }).forEach(function (x) {
      var keys = V.filter(function (k) { return x.X.by[k].omz > 0; });
      var card = h('article', { class: 'card' },
        h('div', { class: 'card-h' }, swatch(storeColor(x.i)), h('span', { class: 'nm', text: x.s.name, title: x.s.name }),
          !single && S.omz > 0 ? h('span', { class: 'card-tag', text: pct(x.X.omz / S.omz) }) : null),
        h('div', { class: 'card-v', text: rpShort(x.X.omz) }),
        h('div', { class: 'card-s', text: kanalName(x.s.kanal) + (x.s.status ? ' · ' + x.s.status : '') + ' · omzet kotor ' + rpFull(x.X.omz) }));
      if (keys.length) {
        card.appendChild(stackBlock(null, keys.map(function (k) {
          var v = x.X.by[k].omz;
          return { name: VAR_NAME[k], value: v, text: rpShort(v), sub: x.X.omz > 0 ? pct(v / x.X.omz) : '–', color: VAR_COLOR[k] };
        })));
      } else {
        card.appendChild(h('p', { class: 't-note', text: 'Belum ada omzet varian.' }));
      }
      card.appendChild(h('div', { class: 'card-foot' },
        h('span', null, 'Biaya ', h('b', { text: rpShort(x.X.biaya) })),
        h('span', null, 'CAC ', h('b', { text: pct(x.X.cac) })),
        h('span', null, 'Pesanan ', h('b', { text: f0(x.X.pes) }))));
      cardsA.appendChild(card);
    });
    gA.appendChild(cardsA);

    var gB = clear(r.cardsB);
    gB.hidden = single;
    if (single) return;
    gB.appendChild(h('p', { class: 'cards-title' }, 'Kontribusi tiap toko pada tiap varian',
      h('small', { text: 'Omzet kotor tiap varian dibagi per toko. Porsi di kanan atas adalah kontribusi varian pada total omzet.' })));
    var cardsB = h('div', { class: 'cards' });
    V.forEach(function (k) {
      var T = S.by[k];
      var list = perStore.map(function (x) { return { s: x.s, i: x.i, v: x.X.by[k] }; })
        .filter(function (x) { return x.v.omz > 0; }).sort(function (a, b) { return b.v.omz - a.v.omz; });
      var card = h('article', { class: 'card' },
        h('div', { class: 'card-h' }, swatch(VAR_COLOR[k]), h('span', { class: 'nm', text: 'Zymuno ' + VAR_NAME[k] }),
          S.omz > 0 ? h('span', { class: 'card-tag', text: pct(T.omz / S.omz) }) : null),
        h('div', { class: 'card-v', text: rpShort(T.omz) }),
        h('div', { class: 'card-s', text: 'omzet kotor ' + rpFull(T.omz) }));
      if (list.length) {
        card.appendChild(stackBlock(null, list.map(function (x) {
          return { name: x.s.name, value: x.v.omz, text: rpShort(x.v.omz), sub: T.omz > 0 ? pct(x.v.omz / T.omz) : '–', color: storeColor(x.i) };
        })));
      } else {
        card.appendChild(h('p', { class: 't-note', text: 'Belum ada omzet varian ini.' }));
      }
      card.appendChild(h('div', { class: 'card-foot' },
        h('span', null, 'Biaya ', h('b', { text: rpShort(T.biaya) })),
        h('span', null, 'CAC ', h('b', { text: pct(T.cac) })),
        h('span', null, 'Pesanan ', h('b', { text: f0(T.pes) }))));
      cardsB.appendChild(card);
    });
    gB.appendChild(cardsB);
  }

  function drawVr(pg, src, m, S) {
    var r = pg.r, V = src.variants;
    var rows = S.rows.map(function (x) { return vrPick(x, V, 'all'); });
    var keys = V.filter(function (k) { return S.by[k].biaya !== 0 || S.by[k].omz !== 0; });
    var series = function (f) {
      return keys.map(function (k) { return { color: VAR_COLOR[k], label: 'Zymuno ' + VAR_NAME[k], val: function (x) { return x.v[k][f]; } }; });
    };

    var sO = series('omz');
    var cfgO = stackConfig(m, rows, sO, {
      last: m.lastDay, height: 260, aria: 'Omzet kotor harian ' + m.label + ', batang bertumpuk per varian',
      foot: function (x) { return [{ label: 'Total omzet kotor', value: rpFull(x.omz) }, { label: 'Pesanan', value: f0(x.pes) }]; }
    });
    var topO = maxBy(rows, function (x) { return x.omz; });
    r.sOmzet.textContent = topO && topO.omz > 0 ? 'Tinggi batang adalah omzet kotor semua varian. Tertinggi tgl ' + topO.d + ' (' + rpShort(topO.omz) + ').' : 'Belum ada omzet tercatat.';
    legend(r.lgOmzet, sO);
    r.nOmzet.hidden = true;

    var sB = series('biaya');
    var cfgB = stackConfig(m, rows, sB, {
      last: m.lastDay, height: 240, aria: 'Biaya harian ' + m.label + ', batang bertumpuk per varian',
      foot: function (x) { return [{ label: 'Total biaya', value: rpFull(x.biaya) }]; }
    });
    var topB = maxBy(rows, function (x) { return x.biaya; });
    r.sBiaya.textContent = topB && topB.biaya > 0 ? 'Tertinggi tgl ' + topB.d + ' (' + rpShort(topB.biaya) + ').' : 'Belum ada biaya tercatat.';
    legend(r.lgBiaya, sB);
    r.nBiaya.hidden = true;

    var byDay = {}; rows.forEach(function (x) { byDay[x.d] = x; });
    var lines = [{ color: 'var(--ink-2)', label: 'Semua varian', value: function (dd) { var x = byDay[dd]; return x ? x.cac : null; } }];
    keys.forEach(function (k) {
      lines.push({ color: VAR_COLOR[k], label: 'Zymuno ' + VAR_NAME[k], value: function (dd) { var x = byDay[dd]; return x ? x.vcac[k] : null; } });
    });
    legend(r.lgCac, lines.map(function (L) { return { color: L.color, label: L.label }; }));
    r.sCac.textContent = 'Biaya ÷ omzet kotor pada hari yang sama.';
    r.nCac.hidden = true;
    var cacCfg = cacLinesConfig(m, rows, lines, S, {
      aria: 'CAC harian ' + m.label,
      refs: S.cac != null ? [{ v: S.cac, label: 'Rata-rata bulan ' + pct(S.cac), side: 'right' }] : [],
      tip: function (dd) {
        var x = byDay[dd];
        return {
          title: dayTitle(m, dd),
          rows: lines.filter(function (L) { return L.value(dd) != null; }).map(function (L) { return { color: L.color, value: pct(L.value(dd)), label: L.label }; }),
          foot: [{ label: 'Biaya', value: rpFull(x.biaya) }, { label: 'Omzet kotor', value: rpFull(x.omz) }]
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

  function vrSegTable(pg, src, m, sel, u, S) {
    var r = pg.r, V = src.variants;
    var keys = V.filter(function (k) { return S.by[k].biaya !== 0 || S.by[k].omz !== 0 || S.by[k].pes !== 0; });
    r.sSeg.textContent = m.label + ', ' + storeSummary(src, u.store) + '. Growth dibanding bulan sebelumnya pada rentang tanggal yang sama.';
    var cm = {}, cols = [];
    keys.forEach(function (k) {
      cm[k] = storeCompare('vr', m, function (mm, up) { var X = vrSum(src, mm, sel, k, up); X.cac = X.omz > 0 ? X.biaya / X.omz : null; return X; });
      cols.push({ key: k, label: VAR_NAME[k] });
    });
    var pickS = function (k) { return k === 'total' ? S : { biaya: S.by[k].biaya, omz: S.by[k].omz, pes: S.by[k].pes, cac: S.by[k].cac }; };
    if (keys.length > 1) {
      cm.total = storeCompare('vr', m, function (mm, up) { return vrSum(src, mm, sel, 'all', up); });
      cols.push({ key: 'total', label: 'Total' });
    }
    var X = function (c) { return pickS(c.key); };
    var defs = [
      ['Omzet kotor', function (c) { return money(X(c).omz); }],
      ['Growth omzet', function (c) { return cm[c.key] ? growthText(cm[c.key].omz) : '–'; }]
    ];
    if (keys.length > 1) defs.push(['Porsi dari total omzet', function (c) { return S.omz > 0 ? pct(X(c).omz / S.omz) : '–'; }]);
    defs.push(
      ['Pesanan', function (c) { return f0(X(c).pes); }],
      ['Omzet per pesanan', function (c) { return X(c).pes > 0 ? money(X(c).omz / X(c).pes) : '–'; }],
      ['Biaya', function (c) { return money(X(c).biaya); }],
      ['Growth biaya', function (c) { return cm[c.key] ? growthText(cm[c.key].biaya) : '–'; }]
    );
    if (keys.length > 1) defs.push(['Porsi dari total biaya', function (c) { return S.biaya > 0 ? pct(X(c).biaya / S.biaya) : '–'; }]);
    defs.push(
      ['CAC', function (c) { return pct(X(c).cac); }],
      ['Selisih CAC', function (c) { return cm[c.key] ? poinText(cm[c.key].cac) : '–'; }]
    );
    segTable(r.tSeg, cols, defs);
  }

  /* baris = toko, kolom = omzet tiap varian; angka kecil di bawahnya adalah porsi varian di toko itu */
  function vrMatrixTable(pg, src, m, sel, S) {
    var r = pg.r, V = src.variants;
    r.pMatrix.hidden = sel.length < 2;
    if (sel.length < 2) return;
    r.sMatrix.textContent = m.label + '. Omzet kotor tiap varian di tiap toko; angka kecil adalah porsi varian di toko itu.';
    var list = sel.map(function (s) { return { s: s, X: vrSum(src, m, [s], 'all') }; }).sort(function (a, b) { return b.X.omz - a.X.omz; });
    var heads = ['Toko'].concat(V.map(function (k) { return 'Omzet ' + VAR_NAME[k]; }), ['Total omzet', 'Porsi total', 'Biaya', 'CAC', 'Pesanan']);
    var vcell = function (X, k) {
      var v = X.by[k].omz;
      return h('td', null, money(v), h('small', { text: X.omz > 0 ? pct(v / X.omz) : '–' }));
    };
    var body = h('tbody', null, list.map(function (x) {
      return h('tr', null, storeLabelTd(x.s),
        V.map(function (k) { return vcell(x.X, k); }),
        h('td', { text: money(x.X.omz) }), h('td', { text: S.omz > 0 ? pct(x.X.omz / S.omz) : '–' }),
        h('td', { text: money(x.X.biaya) }), h('td', { text: pct(x.X.cac) }), h('td', { text: f0(x.X.pes) }));
    }));
    var foot = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }),
      V.map(function (k) { return vcell(S, k); }),
      h('td', { text: money(S.omz) }), h('td', { text: '' }), h('td', { text: money(S.biaya) }), h('td', { text: pct(S.cac) }), h('td', { text: f0(S.pes) })));
    clear(r.tMatrix).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body, foot));
  }

  function vrMonthsTable(pg, src, m, sel, u) {
    var r = pg.r;
    r.sMonths.textContent = storeSummary(src, u.store) + ', semua varian. Bulan yang belum penuh dibandingkan pada rentang tanggal yang sama.';
    storeMonthsTable(r.tMonths, 'vr', src, m,
      ['Bulan', 'Omzet kotor', 'Growth omzet', 'Biaya', 'Growth biaya', 'CAC', 'Selisih CAC', 'Pesanan'],
      function (mm, up) { return vrSum(src, mm, sel, 'all', up); },
      function (mm, X, c) {
        return [
          h('td', { text: money(X.omz) }), growthTd(c ? c.omz : null, true, c && c.partial ? 'dibanding ' + c.label : null),
          h('td', { text: money(X.biaya) }), growthTd(c ? c.biaya : null, false, null),
          h('td', { text: pct(X.cac) }), poinTd(c ? c.cac : null), h('td', { text: f0(X.pes) })
        ];
      });
  }
})(window.ZymunoApp);
