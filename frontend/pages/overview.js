/* Pencapaian Zymuno — Halaman Overview */
(function (Z) {
  'use strict';
  var h = Z.h, clear = Z.clear, f0 = Z.f0, f1 = Z.f1, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, state = Z.state, ui = Z.ui, SRC_NAME = Z.SRC_NAME, SRC_COLOR = Z.SRC_COLOR, srcData = Z.srcData, monthsOf = Z.monthsOf, monthByKey = Z.monthByKey, midx = Z.midx, monthName = Z.monthName, rowsOf = Z.rowsOf, sumRows = Z.sumRows, dayOf = Z.dayOf, growthOf = Z.growthOf, pageShell = Z.pageShell, fillMonths = Z.fillMonths, setStatus = Z.setStatus, setNotices = Z.setNotices, guard = Z.guard, th = Z.th, money = Z.money, growthTd = Z.growthTd, dayTitle = Z.dayTitle, maxBy = Z.maxBy, dailyTable = Z.dailyTable, tileEl = Z.tileEl, setTile = Z.setTile, bridgeRow = Z.bridgeRow, stackBlock = Z.stackBlock, growthLine = Z.growthLine, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, stackConfig = Z.stackConfig, rpNoPrefix = Z.rpNoPrefix, CH_IDS = Z.CH_IDS, chAvailable = Z.chAvailable, stackedChart = Z.stackedChart, lineChart = Z.lineChart, legend = Z.legend, pages = Z.pages, cacLinesConfig = Z.cacLinesConfig, poinTd = Z.poinTd;

  /* bulan yang ada di semua kanal yang berhasil dimuat, terbaru di atas */
  function commonMonths() {
    var ids = chAvailable();
    if (!ids.length) return [];
    return monthsOf(ids[0]).filter(function (m) {
      return ids.every(function (id) { return !!monthByKey(id, m.key); });
    }).sort(function (a, b) { return midx(b) - midx(a); });
  }
  function prevKeyOf(key) {
    var p = key.split('-'), idx = (+p[0]) * 12 + (+p[1]) - 2;
    var mo = idx % 12 + 1;
    return Math.floor(idx / 12) + '-' + (mo < 10 ? '0' : '') + mo;
  }
  /* L = hari terakhir yang penjualannya sudah terisi di semua kanal; total dihitung sampai hari itu */
  function monthData(key, ids) {
    ids = ids || chAvailable();
    var ms = {};
    ids.forEach(function (id) { ms[id] = monthByKey(id, key); });
    var first = ms[ids[0]];
    var lasts = {}, L = first.daysInMonth;
    ids.forEach(function (id) { lasts[id] = ms[id].lastDay; L = Math.min(L, ms[id].lastDay); });
    return { key: key, ids: ids, ms: ms, dim: first.daysInMonth, L: L, lasts: lasts, complete: L >= first.daysInMonth, label: first.label, first: first };
  }
  function totalsOf(md, limit) {
    var per = {}, rowsBy = {}, t = { biaya: 0, omz: 0, clo: 0, bot: 0 };
    md.ids.forEach(function (id) {
      var rows = rowsOf(id, md.ms[id], 'total').filter(function (x) { return x.d <= limit; });
      var S = sumRows(id, rows, md.ms[id]);
      rowsBy[id] = rows; per[id] = S;
      t.biaya += S.biaya; t.omz += S.omz; t.clo += S.clo; t.bot += S.bot;
    });
    t.per = per; t.rowsBy = rowsBy;
    t.cac = t.omz > 0 ? t.biaya / t.omz : null;
    return t;
  }
  function compareTotals(md) {
    if (md.L === 0) return null;
    var pk = prevKeyOf(md.key);
    if (!md.ids.every(function (id) { return !!monthByKey(id, pk); })) return null;
    var pmd = monthData(pk, md.ids);
    var limitCur = md.complete ? md.dim : md.L;
    var limitPrev = md.complete ? pmd.dim : Math.min(md.L, pmd.dim);
    var cur = totalsOf(md, limitCur), prv = totalsOf(pmd, limitPrev);
    return {
      cur: cur, prv: prv, partial: !md.complete, pmd: pmd,
      label: md.complete ? monthName(pmd.first) : monthName(pmd.first) + ' tgl 1–' + limitPrev,
      omz: growthOf(cur.omz, prv.omz),
      biaya: growthOf(cur.biaya, prv.biaya),
      cac: (cur.cac != null && prv.cac != null) ? (cur.cac - prv.cac) * 100 : null
    };
  }
  /* baris harian gabungan sampai hari L, lengkap dengan growth harian */
  function combinedRows(md, tot, cmp) {
    var rows = [];
    for (var d = 1; d <= md.L; d++) {
      var o = { d: d, biaya: 0, omz: 0 };
      md.ids.forEach(function (id) {
        var x = dayOf(tot.rowsBy[id], d) || { biaya: 0, omz: 0 };
        o[id + 'Biaya'] = x.biaya || 0; o[id + 'Omz'] = x.omz || 0;
        o.biaya += x.biaya || 0; o.omz += x.omz || 0;
      });
      o.cac = o.omz > 0 ? o.biaya / o.omz : null;
      rows.push(o);
    }
    var carry = null;
    if (cmp) {
      carry = 0;
      md.ids.forEach(function (id) {
        var x = dayOf(rowsOf(id, cmp.pmd.ms[id], 'total'), cmp.pmd.dim);
        carry += x ? x.omz : 0;
      });
    }
    rows.forEach(function (o, i) {
      var before = i > 0 ? rows[i - 1].omz : carry;
      o.growth = (o.omz > 0 && before != null && before > 0) ? o.omz / before - 1 : null;
    });
    return rows;
  }

  var ovPage = (function () {
    var pg = { id: 'ov', nav: 'overview', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'overview', hidden: true });
    pageShell(pg, 'Overview', { month: true });
    var r = pg.r;
    r.analyst = h('section', { class: 'za', 'aria-label': 'AI Analyst', hidden: true });
    r.minis = h('dl', { class: 'minis' });
    r.content.appendChild(h('div', { class: 'stack' },
      h('section', { class: 'eq', 'aria-label': 'Total biaya, omzet, dan CAC' }, tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '÷'), tileEl(pg, 'Cac', '=')),
      r.minis,
      r.analyst,
      panelEl(pg, 'Omzet', 'Omzet harian per kanal'),
      h('div', { class: 'grid2' }, panelEl(pg, 'Biaya', 'Biaya harian per kanal'), panelEl(pg, 'Cac', 'CAC harian gabungan')),
      tablePanel(pg, 'Ch', 'Ringkasan per kanal'),
      tablePanel(pg, 'Months', 'Antar bulan'),
      tablePanel(pg, 'Daily', 'Data harian')));

    pg.draw = function () { pg.redraws.forEach(function (fn) { fn(); }); };
    pg.render = function () {
      var ids = chAvailable();
      if (!ids.length) { guard(pg, CH_IDS, 'Overview'); return; }
      r.error.hidden = true; r.empty.hidden = true; r.content.hidden = false;
      var months = commonMonths();
      var u = ui('ov');
      if (!months.length) {
        r.content.hidden = true; r.empty.hidden = false;
        r.empty.textContent = 'Belum ada bulan yang datanya tersedia di semua kanal.';
        clear(r.status); clear(r.notices); r.sub.textContent = '';
        return;
      }
      if (!months.some(function (m) { return m.key === u.month; })) u.month = months[0].key;
      fillMonths(r.month, months, u.month);
      var md = monthData(u.month);
      r.sub.textContent = md.label + ', ' + ids.map(function (id) { return SRC_NAME[id]; }).join(' + ');

      /* status dan pemberitahuan */
      var notes = [];
      CH_IDS.forEach(function (id) {
        if (!srcData(id)) notes.push('Data ' + SRC_NAME[id] + ' belum bisa dimuat (' + (Z.DATA.errors[id === 'mp' ? 'marketplace' : (id === 'ak' ? 'akuisisi' : 'crm')] || 'kosong') + '). Total di halaman ini belum termasuk ' + SRC_NAME[id] + '.');
      });
      var lastsTxt = ids.map(function (id) { return SRC_NAME[id] + ' tgl ' + md.lasts[id]; }).join(', ');
      var differ = ids.some(function (id) { return md.lasts[id] !== md.L; });
      if (differ && md.L > 0) notes.push('Penjualan terisi sampai tanggal berbeda (' + lastsTxt + '). Semua angka dihitung sampai tgl ' + md.L + ' supaya sebanding.');
      setNotices(pg, notes);
      if (md.L === 0) setStatus(pg, true, 'Belum ada penjualan yang terisi di semua kanal untuk ' + md.label + '.');
      else if (md.complete) setStatus(pg, false, 'Data terisi sebulan penuh.');
      else setStatus(pg, true, 'Total dihitung sampai tgl ' + md.L + ' ' + monthName(md.first) + ', hari terakhir yang penjualannya sudah terisi di semua kanal.');
      if (md.L === 0) { r.content.hidden = true; r.empty.hidden = false; r.empty.textContent = 'Belum ada data untuk ' + md.label + '.'; pg.redraws = []; return; }

      var limit = md.complete ? md.dim : md.L;
      var tot = totalsOf(md, limit);
      var cmp = compareTotals(md);
      var rows = combinedRows(md, tot, cmp);
      var lo = state.basis === 'bersih' ? 'Omzet bersih' : 'Omzet kotor';

      if (Z.analyst) {
        var prev = cmp && cmp.pmd;
        var days = prev ? Math.min(md.L, prev.L) : 0;
        Z.analyst.render(r.analyst, {
          md: md, basis: lo, days: days, current: tot,
          prior: prev && prev.label,
          a: days ? totalsOf(md, days) : null,
          b: days ? totalsOf(prev, days) : null,
          history: prev && prev.complete ? { days: prev.L, rows: totalsOf(prev, prev.L).rowsBy } : null
        });
      }

      /* tile */
      var chParts = function (get, fmt, total) {
        return ids.map(function (id) {
          var v = get(tot.per[id]) || 0;
          return { name: SRC_NAME[id], value: v, text: fmt(v), sub: total > 0 ? pct(v / total) : '–', color: SRC_COLOR[id] };
        });
      };
      setTile(pg, 'Biaya', 'Total biaya', rpShort(tot.biaya), rpFull(tot.biaya));
      clear(r.dBiaya).appendChild(stackBlock('Kontribusi biaya per kanal', chParts(function (S) { return S.biaya; }, rpShort, tot.biaya)));
      setTile(pg, 'Omzet', 'Total ' + lo.toLowerCase(), rpShort(tot.omz), rpFull(tot.omz));
      clear(r.dOmzet).appendChild(stackBlock('Kontribusi omzet per kanal', chParts(function (S) { return S.omz; }, rpShort, tot.omz)));
      setTile(pg, 'Cac', 'CAC', pct(tot.cac), 'Total biaya ÷ ' + lo.toLowerCase());
      var cd = clear(r.dCac);
      if (tot.cac == null) cd.appendChild(h('p', { class: 't-note', text: 'CAC belum bisa dihitung karena belum ada omzet.' }));
      else cd.appendChild(h('p', { class: 'cac-line', text: 'Dari tiap Rp100 ' + lo.toLowerCase() + ', Rp' + f0(Math.round(tot.cac * 100)) + ' jadi biaya.' }));
      cd.appendChild(h('div', { class: 'contrib' }, h('p', { class: 'contrib-title', text: 'CAC per kanal' }),
        h('ul', { class: 'rows' }, ids.map(function (id) { return bridgeRow(SRC_NAME[id], pct(tot.per[id].cac), '', SRC_COLOR[id]); }))));
      growthLine(r.gBiaya, cmp, 'biaya');
      growthLine(r.gOmzet, cmp, 'omz');
      growthLine(r.gCac, cmp, 'cac');

      minisFill(r.minis, [
        ['Closing', f0(tot.clo)],
        ['Botol', f0(tot.bot)],
        ['Omzet per closing', tot.clo > 0 ? rpShort(tot.omz / tot.clo) : '–'],
        ['Rata-rata omzet per hari', md.L > 0 ? rpShort(tot.omz / md.L) : '–']
      ]);

      drawOv(pg, md, rows, tot, ids, lo);

      /* tabel per kanal */
      r.sCh.textContent = md.label + (md.complete ? '' : ', tgl 1–' + md.L) + '.' + (cmp ? ' Growth dibanding ' + cmp.label + '.' : '') + ' Biaya Akuisisi hanya biaya iklan, sesuai sheet Akuisisi.';
      ovChannelTable(r.tCh, ids, tot, cmp, lo);
      r.sMonths.textContent = 'Total semua kanal. Porsi adalah kontribusi tiap kanal terhadap total omzet. Growth dibanding bulan sebelumnya; bulan yang belum penuh dibandingkan pada rentang tanggal yang sama.';
      ovMonthsTable(r.tMonths, months, md.key, lo);
      r.sDaily.textContent = 'Rupiah penuh. Omzet per kanal mengikuti pilihan ' + lo.toLowerCase() + '. Growth adalah perubahan total omzet dibanding hari sebelumnya.';
      var rp = rpNoPrefix;
      var cols = [{ k: 'd', t: 'Tgl' }];
      ids.forEach(function (id) { cols.push({ k: id + 'Omz', t: 'Omzet ' + SRC_NAME[id], f: rp }); });
      cols.push({ k: 'omz', t: 'Total omzet', f: rp }, { k: 'growth', t: 'Growth omzet', tip: 'Dibanding hari sebelumnya. Tgl 1 dibanding hari terakhir bulan sebelumnya.' });
      ids.forEach(function (id) { cols.push({ k: id + 'Biaya', t: 'Biaya ' + SRC_NAME[id], f: rp }); });
      cols.push({ k: 'biaya', t: 'Total biaya', f: rp }, { k: 'cac', t: 'CAC', f: function (v) { return pct(v); } });
      var S = { omz: tot.omz, biaya: tot.biaya, cac: tot.cac };
      ids.forEach(function (id) { S[id + 'Omz'] = tot.per[id].omz; S[id + 'Biaya'] = tot.per[id].biaya; });
      dailyTable(pg, r.tDaily, cols, rows, S, { lastDay: md.dim });
    };
    pages.overview = pg;
    return pg;
  })();

  function drawOv(pg, md, rows, tot, ids, lo) {
    var r = pg.r, m = { daysInMonth: md.dim, label: md.label, lastDay: md.L, month: md.first.month, year: md.first.year };
    var series = ids.map(function (id) { return { color: SRC_COLOR[id], label: SRC_NAME[id], val: function (x) { return x[id + 'Omz']; } }; });
    var cfgO = stackConfig(m, rows, series, {
      last: md.L, height: 260, aria: 'Omzet harian ' + md.label + ', batang bertumpuk per kanal',
      foot: function (x) { return [{ label: 'Total ' + lo.toLowerCase(), value: rpFull(x.omz) }]; }
    });
    var topO = maxBy(rows, function (x) { return x.omz; });
    r.sOmzet.textContent = topO ? 'Tinggi batang adalah total ' + lo.toLowerCase() + '. Tertinggi tgl ' + topO.d + ' (' + rpShort(topO.omz) + ').' : 'Belum ada penjualan terisi.';
    legend(r.lgOmzet, series);
    r.nOmzet.hidden = true;

    var seriesB = ids.map(function (id) { return { color: SRC_COLOR[id], label: SRC_NAME[id], val: function (x) { return x[id + 'Biaya']; } }; });
    var cfgB = stackConfig(m, rows, seriesB, {
      last: md.L, height: 240, aria: 'Biaya harian ' + md.label + ', batang bertumpuk per kanal',
      foot: function (x) { return [{ label: 'Total biaya', value: rpFull(x.biaya) }]; }
    });
    var topB = maxBy(rows, function (x) { return x.biaya; });
    r.sBiaya.textContent = topB ? 'Tertinggi tgl ' + topB.d + ' (' + rpShort(topB.biaya) + ').' : 'Belum ada biaya tercatat.';
    legend(r.lgBiaya, seriesB);

    r.sCac.textContent = 'Total biaya semua kanal ÷ total ' + lo.toLowerCase() + ' pada hari yang sama.';
    r.nCac.hidden = true; clear(r.lgCac);
    var cacCfg = cacLinesConfig(m, rows, [{ color: 'var(--c-cac)', value: function (d) { var x = dayOf(rows, d); return x ? x.cac : null; } }], tot, {
      aria: 'CAC harian gabungan ' + md.label,
      refs: tot.cac != null ? [{ v: tot.cac, label: 'Rata-rata bulan ' + pct(tot.cac), side: 'right' }] : [],
      tip: function (d) {
        var x = dayOf(rows, d);
        return {
          title: dayTitle(m, d),
          rows: [{ color: 'var(--c-cac)', value: pct(x.cac), label: 'CAC' }],
          foot: [{ label: 'Total biaya', value: rpFull(x.biaya) }, { label: 'Total ' + lo.toLowerCase(), value: rpFull(x.omz) }]
        };
      }
    });
    pg.redraws = [
      function () { stackedChart(r.chOmzet, cfgO); },
      function () { stackedChart(r.chBiaya, cfgB); },
      function () { lineChart(r.chCac, cacCfg); }
    ];
    if (!pg.el.hidden) pg.draw();
  }

  function ovChannelTable(host, ids, tot, cmp, lo) {
    var head = h('thead', null, h('tr', null, ['Kanal', 'Total biaya', 'Kontribusi biaya', 'Growth biaya', lo, 'Kontribusi omzet', 'Growth omzet', 'CAC', 'Perubahan CAC'].map(function (t) { return th(t); })));
    var pcs = function (cur, prv) { return (cur != null && prv != null) ? (cur - prv) * 100 : null; };
    var poin = function (v) { return v == null ? '–' : (Math.abs(v) < 0.05 ? '0,0 poin' : (v > 0 ? '+' : '−') + f1(Math.abs(v)) + ' poin'); };
    var poinTd = function (v) { return h('td', { class: (v != null && Math.abs(v) >= 0.05) ? (v < 0 ? 'good' : 'bad') : null, text: poin(v) }); };
    var line = function (name, S, P, color, strong) {
      var nm = h('td', null, color ? (function () { var sw = h('i', { class: 'sw' }); sw.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px;background:' + color; return sw; })() : null, name);
      return h('tr', null, nm,
        h('td', { text: money(S.biaya) }),
        h('td', { text: tot.biaya > 0 ? pct(S.biaya / tot.biaya) : '–' }),
        growthTd(P ? growthOf(S.biaya, P.biaya) : null, false),
        h('td', { text: money(S.omz) }),
        h('td', { text: tot.omz > 0 ? pct(S.omz / tot.omz) : '–' }),
        growthTd(P ? growthOf(S.omz, P.omz) : null, true),
        h('td', { text: pct(S.cac) }),
        poinTd(P ? pcs(S.cac, P.cac) : null));
    };
    var body = h('tbody', null, ids.map(function (id) { return line(SRC_NAME[id], tot.per[id], cmp ? cmp.prv.per[id] : null, SRC_COLOR[id]); }));
    var foot = h('tfoot', null, line('Total', tot, cmp ? cmp.prv : null, null));
    clear(host).appendChild(h('table', { class: 'narrow wide' }, head, body, foot));
  }

  function ovMonthsTable(host, months, curKey, lo) {
    var heads = ['Bulan', 'Total ' + lo.toLowerCase(), 'Growth omzet', 'Total biaya', 'Growth biaya', 'CAC', 'Porsi Marketplace', 'Porsi Akuisisi', 'Porsi CRM'];
    var ids = chAvailable();
    var body = h('tbody', null, months.map(function (mm) {
      var md = monthData(mm.key);
      var cur = h('tr', { class: mm.key === curKey ? 'cur' : null, 'aria-current': mm.key === curKey ? 'true' : null });
      if (md.L === 0) {
        cur.appendChild(h('td', { text: mm.label }));
        for (var i = 1; i < heads.length; i++) cur.appendChild(h('td', { text: '–', class: 'muted' }));
        return cur;
      }
      var tot = totalsOf(md, md.complete ? md.dim : md.L), c = compareTotals(md);
      cur.appendChild(h('td', null, mm.label, md.complete ? null : h('small', { text: 'sampai tgl ' + md.L })));
      cur.appendChild(h('td', { text: money(tot.omz) }));
      cur.appendChild(growthTd(c ? c.omz : null, true, c && c.partial ? 'dibanding ' + c.label : null));
      cur.appendChild(h('td', { text: money(tot.biaya) }));
      cur.appendChild(growthTd(c ? c.biaya : null, false));
      cur.appendChild(h('td', { text: pct(tot.cac) }));
      CH_IDS.forEach(function (id) { cur.appendChild(h('td', { text: ids.indexOf(id) >= 0 && tot.omz > 0 ? pct(tot.per[id].omz / tot.omz) : '–' })); });
      return cur;
    }));
    clear(host).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body));
  }
})(window.ZymunoApp);
