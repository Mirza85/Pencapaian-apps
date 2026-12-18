/* Pencapaian Zymuno — Halaman Estimasi */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, f0 = Z.f0, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, state = Z.state, ui = Z.ui, SRC_NAME = Z.SRC_NAME, SRC_COLOR = Z.SRC_COLOR, VAR_NAME = Z.VAR_NAME, VAR_COLOR = Z.VAR_COLOR, MP_CH = Z.MP_CH, srcData = Z.srcData, monthsOf = Z.monthsOf, monthByKey = Z.monthByKey, midx = Z.midx, prevOf = Z.prevOf, monthName = Z.monthName, varsIn = Z.varsIn, rowsOf = Z.rowsOf, sumRows = Z.sumRows, summary = Z.summary, growthOf = Z.growthOf, pageShell = Z.pageShell, setStatus = Z.setStatus, setNotices = Z.setNotices, guard = Z.guard, th = Z.th, money = Z.money, tileEl = Z.tileEl, setTile = Z.setTile, stackBlock = Z.stackBlock, growthLine = Z.growthLine, CH_IDS = Z.CH_IDS, chAvailable = Z.chAvailable, pages = Z.pages, pickStores = Z.pickStores, validStoreKey = Z.validStoreKey, fillStoreSelect = Z.fillStoreSelect, fillChip = Z.fillChip, storeSummary = Z.storeSummary, storeLabelTd = Z.storeLabelTd, adSum = Z.adSum, AD_HINT = Z.AD_HINT, adStyle = Z.adStyle, vrSum = Z.vrSum, swatch = Z.swatch;

  /* ================= Estimasi bulan ini =================
     Rata-rata harian = total tgl 1 sampai hari data terakhir ÷ jumlah hari data (misal tgl 23: 22 hari).
     Estimasi bulan ini = rata-rata harian × jumlah hari dalam bulan itu (Oktober: 31). */

  function estimateOf(id, m, seg) {
    var L = m.lastDay, dim = m.daysInMonth;
    var rows = rowsOf(id, m, seg).filter(function (x) { return x.d <= L; });
    var S = sumRows(id, rows, m);
    var e = { id: id, seg: seg, m: m, L: L, dim: dim, S: S };
    if (L > 0) {
      e.avg = { biaya: S.biaya / L, omz: S.omz / L };
      e.est = { biaya: e.avg.biaya * dim, omz: e.avg.omz * dim };
      e.cac = e.est.omz > 0 ? e.est.biaya / e.est.omz : null;
    }
    return e;
  }
  /* rincian biaya yang diestimasi dengan cara yang sama: nilai ÷ hari data × hari dalam bulan */
  function estField(e, f) {
    var v = e.S[f];
    return (e.L > 0 && v != null) ? v / e.L * e.dim : null;
  }
  function sumEst(list) {
    var t = { avg: { biaya: 0, omz: 0 }, est: { biaya: 0, omz: 0 }, S: { biaya: 0, omz: 0 }, n: 0 };
    list.forEach(function (e) {
      if (!e || !e.avg) return;
      t.n++;
      ['biaya', 'omz'].forEach(function (k) { t.avg[k] += e.avg[k]; t.est[k] += e.est[k]; t.S[k] += e.S[k]; });
    });
    t.cac = t.est.omz > 0 ? t.est.biaya / t.est.omz : null;
    return t;
  }

  function estCompute() {
    var newest = null;
    chAvailable().forEach(function (id) {
      var m = monthsOf(id)[0];
      if (m && (!newest || midx(m) > midx(newest))) newest = m;
    });
    if (!newest) return null;
    var E = { key: newest.key, label: newest.label, dim: newest.daysInMonth, first: newest, ch: {}, missing: [] };
    CH_IDS.forEach(function (id) {
      var m = srcData(id) ? monthByKey(id, E.key) : null;
      if (!m) { E.missing.push(id); return; }
      var e = estimateOf(id, m, 'total');
      e.parts = id === 'mp' ? ['shopee', 'lazada'] : varsIn(m);
      e.sub = {};
      e.parts.forEach(function (p) { e.sub[p] = estimateOf(id, m, p); });
      E.ch[id] = e;
    });
    return E;
  }

  /* total bulan lalu (penuh) untuk pilihan yang sama, sebagai pembanding estimasi */
  function estPrevious(sel, ids, E) {
    var tb = 0, to = 0, label = null;
    for (var i = 0; i < ids.length; i++) {
      var e = E.ch[ids[i]], pm = prevOf(ids[i], e.m);
      if (!pm || pm.lastDay < pm.daysInMonth) return null;
      var S = summary(ids[i], pm, 'total');
      tb += S.biaya; to += S.omz; label = monthName(pm);
    }
    return { biaya: tb, omz: to, cac: to > 0 ? tb / to : null, label: label };
  }

  var estPage = (function () {
    var pg = { id: 'est', nav: 'estimasi', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'estimasi', hidden: true });
    pageShell(pg, 'Estimasi', {
      segLabel: 'Kanal',
      segs: [{ key: 'total', label: 'Semua' }, { key: 'mp', label: 'Marketplace' }, { key: 'ak', label: 'Akuisisi' }, { key: 'crm', label: 'CRM' }]
    });
    var r = pg.r;
    r.capA = h('div', { class: 'blockcap' });
    r.capB = h('div', { class: 'blockcap' });
    r.dyn = h('div', { class: 'stack' });
    r.content.appendChild(h('div', { class: 'stack' },
      r.capA,
      h('section', { class: 'eq', 'aria-label': 'Rata-rata harian: biaya, omzet, dan CAC' }, tileEl(pg, 'ABiaya'), tileEl(pg, 'AOmzet', '÷'), tileEl(pg, 'ACac', '=')),
      r.capB,
      h('section', { class: 'eq', 'aria-label': 'Estimasi bulan ini: biaya, omzet, dan CAC' }, tileEl(pg, 'EBiaya', null, true), tileEl(pg, 'EOmzet', '÷', true), tileEl(pg, 'ECac', '=', true)),
      r.dyn));

    /* bagian bawah: estimasi khusus Marketplace (iklan dan varian per toko), dengan filter toko sendiri */
    r.mpSel = h('select', { class: 'sel', 'aria-label': 'Toko untuk estimasi Marketplace' });
    r.mpSel.addEventListener('change', function (e) { ui('est').store = e.target.value; estMarketplace(pg); });
    r.mpChip = h('span', { class: 'chip' });
    r.mpBody = h('div', { class: 'stack' });
    r.mpx = h('section', { class: 'mpx', 'aria-label': 'Estimasi khusus Marketplace', hidden: true },
      h('div', { class: 'mpx-head' },
        h('div', null, h('h2', { text: 'Estimasi khusus Marketplace' }),
          h('p', { text: 'Iklan dan varian per toko. Bagian ini terpisah dari estimasi semua kanal di atas dan punya filter toko sendiri.' })),
        h('div', { class: 'mpx-ctl' }, r.mpSel, r.mpChip)),
      r.mpBody);
    pg.el.appendChild(r.mpx);

    pg.draw = function () {};
    var renderTop = function () {
      var ids = chAvailable();
      if (!ids.length) { guard(pg, CH_IDS, 'Estimasi'); return; }
      r.error.hidden = true; r.empty.hidden = true; r.content.hidden = false;
      var E = estCompute();
      var u = ui('est');
      r.seg.set(u.seg);
      var sel = u.seg;
      var lo = state.basis === 'bersih' ? 'omzet bersih' : 'omzet kotor';
      r.sub.textContent = E.label + ', estimasi sampai akhir bulan';

      /* kanal yang ikut dihitung */
      var useIds = (sel === 'total' ? CH_IDS : [sel]).filter(function (id) { return E.ch[id] && E.ch[id].L > 0; });
      var notes = [];
      CH_IDS.forEach(function (id) {
        if (!srcData(id)) notes.push('Data ' + SRC_NAME[id] + ' belum bisa dimuat, jadi belum ikut dihitung.');
        else if (E.missing.indexOf(id) >= 0) notes.push(SRC_NAME[id] + ' belum punya data untuk ' + E.label + ', jadi belum ikut dihitung.');
        else if (E.ch[id].L === 0) notes.push(SRC_NAME[id] + ' belum punya penjualan terisi untuk ' + E.label + ', jadi belum ikut dihitung.');
      });
      setNotices(pg, notes);

      if (!useIds.length) {
        r.content.hidden = true; r.empty.hidden = false;
        r.empty.textContent = 'Belum ada data ' + (sel === 'total' ? '' : SRC_NAME[sel] + ' ') + 'yang terisi untuk ' + E.label + ', jadi belum bisa diestimasi.';
        setStatus(pg, true, 'Belum ada data untuk diestimasi.');
        return;
      }
      var Ls = useIds.map(function (id) { return E.ch[id].L; });
      var sameL = Ls.every(function (x) { return x === Ls[0]; });
      var Lmax = Math.max.apply(null, Ls);
      var rangeTxt = sameL ? 'tgl 1–' + Ls[0] : 'tgl 1–' + Lmax + ' (tiap kanal sampai hari terakhirnya)';
      setStatus(pg, Lmax < E.dim,
        sameL ? 'Berdasarkan ' + Ls[0] + ' hari data (tgl 1–' + Ls[0] + '), dikalikan ' + E.dim + ' hari di bulan ' + monthName(E.first) + '.'
              : 'Tiap kanal dihitung dari jumlah hari datanya sendiri (' + useIds.map(function (id) { return SRC_NAME[id] + ' ' + E.ch[id].L + ' hari'; }).join(', ') + '), dikalikan ' + E.dim + ' hari.');

      var agg = sumEst(useIds.map(function (id) { return E.ch[id]; }));
      var prev = estPrevious(sel, useIds, E);

      /* blok A: rata-rata harian */
      clear(r.capA).appendChild(h('h2', { text: 'Rata-rata harian' }));
      r.capA.appendChild(h('p', { text: sameL ? 'Total ' + rangeTxt + ' ÷ ' + Ls[0] + ' hari data' : 'Total tiap kanal ÷ jumlah hari datanya, lalu dijumlahkan' }));
      setTile(pg, 'ABiaya', 'Biaya per hari', rpShort(agg.avg.biaya), rpFull(agg.avg.biaya));
      setTile(pg, 'AOmzet', 'Omzet per hari (' + lo.replace('omzet ', '') + ')', rpShort(agg.avg.omz), rpFull(agg.avg.omz));
      setTile(pg, 'ACac', 'CAC', pct(agg.cac), 'Biaya per hari ÷ omzet per hari');
      var aux = function (el, label, val) { clear(el).appendChild(h('p', { class: 't-aux' }, label + ' ', h('b', { text: val }))); };
      aux(r.dABiaya, 'Aktual ' + rangeTxt + ':', rpShort(agg.S.biaya));
      aux(r.dAOmzet, 'Aktual ' + rangeTxt + ':', rpShort(agg.S.omz));
      aux(r.dACac, 'Aktual ' + rangeTxt + ':', pct(agg.S.omz > 0 ? agg.S.biaya / agg.S.omz : null));

      /* blok B: estimasi bulan ini */
      clear(r.capB).appendChild(h('h2', { text: 'Estimasi ' + monthName(E.first) }));
      r.capB.appendChild(h('p', { text: 'Rata-rata harian × ' + E.dim + ' hari' }));
      setTile(pg, 'EBiaya', 'Estimasi biaya bulan ini', rpShort(agg.est.biaya), rpFull(agg.est.biaya));
      setTile(pg, 'EOmzet', 'Estimasi omzet bulan ini (' + lo.replace('omzet ', '') + ')', rpShort(agg.est.omz), rpFull(agg.est.omz));
      setTile(pg, 'ECac', 'Estimasi CAC', pct(agg.cac), 'Estimasi biaya ÷ estimasi omzet');
      aux(r.dEBiaya, 'Rata-rata harian ' + rpShort(agg.avg.biaya) + ' ×', E.dim + ' hari');
      aux(r.dEOmzet, 'Rata-rata harian ' + rpShort(agg.avg.omz) + ' ×', E.dim + ' hari');
      clear(r.dECac).appendChild(h('p', { class: 't-aux', text: 'Rasio ini sama dengan CAC berjalan, karena biaya dan omzet sama-sama dikalikan ' + E.dim + ' hari.' }));
      var cmp = prev ? {
        prv: prev, label: prev.label + ' penuh',
        biaya: growthOf(agg.est.biaya, prev.biaya), omz: growthOf(agg.est.omz, prev.omz),
        cac: (agg.cac != null && prev.cac != null) ? (agg.cac - prev.cac) * 100 : null
      } : null;
      growthLine(r.gEBiaya, cmp, 'biaya');
      growthLine(r.gEOmzet, cmp, 'omz');
      growthLine(r.gECac, cmp, 'cac');

      /* bagian bawah */
      clear(r.dyn);
      r.dyn.appendChild(estDetailPanel(sel, useIds, E, agg, lo));
      r.dyn.appendChild(estCostPanel(sel, useIds, E, lo));
      r.dyn.appendChild(estChannelContrib(sel, E, lo));
      ['ak', 'crm'].forEach(function (id) {
        if ((sel === 'total' || sel === id) && E.ch[id] && E.ch[id].L > 0 && E.ch[id].parts.length > 1) r.dyn.appendChild(estVariantContrib(id, E, lo));
      });
      r.dyn.appendChild(h('section', { class: 'panel' },
        h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Cara menghitung' }))),
        h('p', { class: 'p-sub', text: 'Rata-rata harian = total dari tgl 1 sampai hari data terakhir ÷ jumlah hari data. Hari data adalah hari yang penjualannya sudah terisi, jadi hari berjalan yang belum lengkap tidak ikut. Estimasi bulan ini = rata-rata harian × jumlah hari dalam bulan. Estimasi mengasumsikan sisa hari sama dengan rata-rata sejauh ini.' }),
        h('p', { class: 'p-note', text: 'Biaya Akuisisi hanya biaya iklan, mengikuti kolom Total Biaya di sheet Akuisisi. Kontribusi dihitung dari angka estimasi, bukan angka aktual.' })));
    };
    pg.render = function () { renderTop(); estMarketplace(pg); };
    pages.estimasi = pg;
    return pg;
  })();

  function estRowsFor(sel, useIds, E) {
    if (sel === 'total') return useIds.map(function (id) { return { name: SRC_NAME[id], color: SRC_COLOR[id], e: E.ch[id] }; });
    var ch = E.ch[sel];
    return ch.parts.map(function (p) {
      return { name: sel === 'mp' ? MP_CH[p] : VAR_NAME[p], color: sel === 'mp' ? null : VAR_COLOR[p], e: ch.sub[p] };
    }).filter(function (x) { return x.e.L > 0; });
  }

  function estDetailPanel(sel, useIds, E, agg, lo) {
    var rows = estRowsFor(sel, useIds, E);
    var first = sel === 'total' ? 'Kanal' : (sel === 'mp' ? 'Channel' : 'Varian');
    var heads = [first, 'Hari data', 'Biaya per hari', 'Omzet per hari', 'Biaya estimasi', 'Omzet estimasi', 'CAC estimasi', 'Porsi biaya', 'Porsi omzet'];
    var line = function (name, color, e, S, strong) {
      var sw = null;
      if (color) { sw = h('i', { class: 'sw' }); sw.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px;background:' + color; }
      return h('tr', null, h('td', null, sw, name),
        h('td', { text: e ? String(e.L) : '–' }),
        h('td', { text: money(S.avg.biaya) }), h('td', { text: money(S.avg.omz) }),
        h('td', { text: money(S.est.biaya) }), h('td', { text: money(S.est.omz) }),
        h('td', { text: pct(S.cac) }),
        h('td', { text: agg.est.biaya > 0 ? pct(S.est.biaya / agg.est.biaya) : '–' }),
        h('td', { text: agg.est.omz > 0 ? pct(S.est.omz / agg.est.omz) : '–' }));
    };
    var body = h('tbody', null, rows.map(function (x) {
      return line(x.name, x.color, x.e, { avg: x.e.avg, est: x.e.est, cac: x.e.cac });
    }));
    var foot = h('tfoot', null, line('Total', null, null, agg));
    var Lall = rows.map(function (x) { return x.e.L; });
    if (Lall.every(function (v) { return v === Lall[0]; })) foot.querySelector('td:nth-child(2)').textContent = String(Lall[0]);
    var sub = sel === 'total' ? 'Porsi adalah kontribusi tiap kanal terhadap total estimasi.' : 'Porsi adalah kontribusi terhadap total estimasi ' + SRC_NAME[sel] + '.';
    return h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Rincian estimasi' }), h('p', { class: 'p-sub', text: sub }))),
      h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body, foot)));
  }

  /* rincian jenis biaya (iklan, platform, non iklan, marketing CRM) */
  function estCostPanel(sel, useIds, E, lo) {
    var rows = estRowsFor(sel, useIds, E);
    var inc = Z.DATA.akuisisi ? Z.DATA.akuisisi.includesNonIklan : false;
    var heads = ['', 'Biaya iklan', 'Biaya platform', 'Non iklan / subsidi ongkir', 'Biaya marketing CRM', 'Total biaya'];
    heads[0] = sel === 'total' ? 'Kanal' : (sel === 'mp' ? 'Channel' : 'Varian');
    var cellOf = function (e, f) {
      var v = estField(e, f);
      return h('td', { text: v == null ? '–' : money(v), class: v == null ? 'muted' : null });
    };
    var line = function (x) {
      var e = x.e, id = e.id;
      var sw = null;
      if (x.color) { sw = h('i', { class: 'sw' }); sw.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px;background:' + x.color; }
      var noOpt = function () { return h('td', { text: '–', class: 'muted' }); };
      return h('tr', null, h('td', null, sw, x.name),
        id === 'crm' ? noOpt() : cellOf(e, 'iklan'),
        id === 'mp' ? cellOf(e, 'platform') : noOpt(),
        id === 'crm' ? noOpt() : (function () {
          var c = cellOf(e, 'nonIklan');
          if (id === 'ak' && !inc && estField(e, 'nonIklan') != null) c.appendChild(h('small', { text: 'di luar total' }));
          return c;
        })(),
        id === 'crm' ? cellOf(e, 'biaya') : noOpt(),
        h('td', { text: money(e.est.biaya) }));
    };
    var mpNoBreak = rows.some(function (x) { return x.e.id === 'mp' && !x.e.m.breakdown; });
    return h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Rincian biaya estimasi' }), h('p', { class: 'p-sub', text: 'Tiap jenis biaya diestimasi dengan cara yang sama.' + (mpNoBreak ? ' Rincian Marketplace belum ada di sheet untuk bulan ini.' : '') }))),
      h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), h('tbody', null, rows.map(line)))));
  }

  function estChannelContrib(sel, E, lo) {
    var ids = CH_IDS.filter(function (id) { return E.ch[id] && E.ch[id].L > 0; });
    var tot = sumEst(ids.map(function (id) { return E.ch[id]; }));
    var parts = function (k, total) {
      return ids.map(function (id) {
        var v = E.ch[id].est[k];
        return { name: SRC_NAME[id], value: v, text: rpShort(v), sub: total > 0 ? pct(v / total) : '–', color: SRC_COLOR[id], on: sel === id };
      });
    };
    return h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Kontribusi per kanal' }),
        h('p', { class: 'p-sub', text: 'Porsi tiap kanal dari estimasi total biaya dan total ' + lo + ' semua kanal.' }))),
      h('div', { class: 'grid2' },
        h('div', { class: 'contrib' }, stackBlock('Kontribusi omzet', parts('omz', tot.est.omz))),
        h('div', { class: 'contrib' }, stackBlock('Kontribusi biaya', parts('biaya', tot.est.biaya)))));
  }

  function estVariantContrib(id, E, lo) {
    var ch = E.ch[id];
    var parts = ch.parts.filter(function (p) { return ch.sub[p].L > 0; });
    var tot = sumEst(parts.map(function (p) { return ch.sub[p]; }));
    var mk = function (k, total) {
      return parts.map(function (p) {
        var v = ch.sub[p].est[k];
        return { name: VAR_NAME[p], value: v, text: rpShort(v), sub: total > 0 ? pct(v / total) : '–', color: VAR_COLOR[p] };
      });
    };
    return h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Kontribusi per varian, ' + SRC_NAME[id] }),
        h('p', { class: 'p-sub', text: 'Porsi tiap varian dari estimasi total ' + SRC_NAME[id] + '.' }))),
      h('div', { class: 'grid2' },
        h('div', { class: 'contrib' }, stackBlock('Kontribusi omzet', mk('omz', tot.est.omz))),
        h('div', { class: 'contrib' }, stackBlock('Kontribusi biaya', mk('biaya', tot.est.biaya)))));
  }


  /* ================= Estimasi khusus Marketplace: iklan dan varian per toko =================
     Cara hitungnya sama dengan bagian atas: total tgl 1 sampai hari data terakhir ÷ jumlah hari data × hari dalam bulan. */

  function estAuxLine(el, label, val) { clear(el).appendChild(h('p', { class: 't-aux' }, label + ' ', h('b', { text: val }))); }
  function estMsg(text, bad) {
    return h('section', { class: 'panel' }, h('p', { class: bad ? 'p-sub' : 'p-sub', text: text }));
  }
  function estCaption(title, text) {
    return h('div', { class: 'blockcap' }, h('h2', { text: title }), h('p', { text: text }));
  }
  /* bulan yang diestimasi dan faktor pengalinya; null kalau belum ada penjualan terisi */
  function estFactor(m) {
    var L = m.lastDay, dim = m.daysInMonth;
    return L > 0 ? { L: L, dim: dim, k: dim / L, full: L >= dim } : null;
  }
  function estRange(F) { return 'tgl 1–' + F.L; }
  function estPrevFull(id, m) {
    var pm = prevOf(id, m);
    return pm && pm.lastDay >= pm.daysInMonth ? pm : null;
  }

  function estMarketplace(pg) {
    var r = pg.r, ik = Z.DATA.iklan, vr = Z.DATA.varian;
    if (!ik && !vr) { r.mpx.hidden = true; return; }
    r.mpx.hidden = false;
    var u = ui('est'), base = ik || vr;
    u.store = validStoreKey(base, u.store);
    fillStoreSelect(r.mpSel, base, u.store);
    fillChip(r.mpChip, base, u.store);
    var sel = pickStores(base, u.store);
    var body = clear(r.mpBody);
    body.appendChild(estAdBlock(pg, ik, sel, u));
    body.appendChild(estVarBlock(pg, vr, sel, u));
    body.appendChild(h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Cara menghitung estimasi Marketplace' }))),
      h('p', { class: 'p-sub', text: 'Sama seperti bagian atas: total dari tgl 1 sampai hari data terakhir ÷ jumlah hari data × jumlah hari dalam bulan. Hari berjalan yang belum lengkap tidak ikut.' }),
      h('p', { class: 'p-note', text: 'Biaya iklan sudah dikurangi subsidi. Omzet iklan adalah jumlah semua jenis iklan dan bisa beririsan, jadi bisa lebih besar dari omzet toko. Omzet varian adalah omzet kotor. Bagian ini tidak terpengaruh pilihan omzet bersih atau kotor di atas.' })));
  }

  function estAdBlock(pg, src, sel, u) {
    var r = pg.r, wrap = h('div', { class: 'stack' });
    if (!src) { wrap.appendChild(estMsg('Data iklan belum bisa dimuat: ' + (Z.DATA.errors.iklan || 'data kosong') + '. Estimasi iklan belum bisa dihitung.')); return wrap; }
    var m = src.months[0];
    if (!m) { wrap.appendChild(estMsg('Belum ada data iklan di spreadsheet, jadi estimasi iklan belum bisa dihitung.')); return wrap; }
    var F = estFactor(m);
    var has = sel.some(function (s) { return (m.stores[s.id] || []).length > 0; });
    if (!F || !has) {
      wrap.appendChild(estMsg(!F ? 'Belum ada data iklan yang terisi untuk ' + m.label + ', jadi belum bisa diestimasi.'
        : 'Belum ada data iklan untuk ' + storeSummary(src, u.store) + ' di ' + m.label + '.'));
      return wrap;
    }
    var st = adStyle(src), T = src.types.length;
    var S = adSum(src, m, sel, -1), k = F.k;
    var est = { biaya: S.biaya * k, omz: S.omz * k };
    est.cac = est.omz > 0 ? est.biaya / est.omz : null;
    var pm = estPrevFull('ik', m), prv = null;
    if (pm && adSum(src, pm, sel, -1, pm.daysInMonth).days) {
      var P = adSum(src, pm, sel, -1, pm.daysInMonth);
      prv = { biaya: P.biaya, omz: P.omz, cac: P.cac };
    }
    var cmp = prv ? {
      prv: prv, label: monthName(pm) + ' penuh',
      biaya: growthOf(est.biaya, prv.biaya), omz: growthOf(est.omz, prv.omz),
      cac: (est.cac != null && prv.cac != null) ? (est.cac - prv.cac) * 100 : null
    } : null;

    wrap.appendChild(estCaption('Estimasi iklan ' + monthName(m), F.full ? 'Bulan sudah terisi penuh, jadi estimasi sama dengan angka sebenarnya' : 'Total ' + estRange(F) + ' ÷ ' + F.L + ' hari × ' + F.dim + ' hari'));
    wrap.appendChild(h('section', { class: 'eq', 'aria-label': 'Estimasi iklan: biaya, omzet, dan CAC' },
      tileEl(pg, 'MBiaya', null, true), tileEl(pg, 'MOmzet', '÷', true), tileEl(pg, 'MCac', '=', true)));
    setTile(pg, 'MBiaya', 'Estimasi biaya iklan', rpShort(est.biaya), rpFull(est.biaya));
    setTile(pg, 'MOmzet', 'Estimasi omzet iklan', rpShort(est.omz), rpFull(est.omz));
    setTile(pg, 'MCac', 'Estimasi CAC iklan', pct(est.cac), 'Estimasi biaya ÷ estimasi omzet');
    estAuxLine(r.dMBiaya, 'Aktual ' + estRange(F) + ':', rpShort(S.biaya));
    estAuxLine(r.dMOmzet, 'Aktual ' + estRange(F) + ':', rpShort(S.omz));
    estAuxLine(r.dMCac, 'Aktual ' + estRange(F) + ':', pct(S.cac));
    growthLine(r.gMBiaya, cmp, 'biaya');
    growthLine(r.gMOmzet, cmp, 'omz');
    growthLine(r.gMCac, cmp, 'cac');

    /* per jenis iklan */
    var idx = [];
    for (var i = 0; i < T; i++) if (S.b[i] !== 0 || S.o[i] !== 0) idx.push(i);
    idx.sort(function (a, b) { return S.b[b] - S.b[a] || a - b; });
    var heads = ['Jenis iklan', 'Biaya aktual', 'Biaya estimasi', 'Omzet estimasi', 'CAC estimasi', 'Porsi biaya'];
    var dash = function () { return h('td', { text: '–', class: 'muted' }); };
    var rowsT = idx.map(function (i) {
      var cac = S.o[i] > 0 && S.b[i] !== 0 ? S.b[i] / S.o[i] : null;
      return h('tr', null,
        h('td', null, swatch(st.color[i]), src.types[i].label, AD_HINT[src.types[i].key] ? h('small', { text: AD_HINT[src.types[i].key] }) : null),
        h('td', { text: money(S.b[i]) }), h('td', { text: money(S.b[i] * k) }), h('td', { text: money(S.o[i] * k) }),
        h('td', { text: pct(cac) }), h('td', { text: S.gross > 0 ? pct(S.b[i] / S.gross) : '–' }));
    });
    if (S.sub !== 0) rowsT.push(h('tr', null, h('td', null, swatch(null, true), 'Subsidi', h('small', { text: 'Potongan biaya iklan' })),
      h('td', { text: money(S.sub) }), h('td', { text: money(S.sub * k) }), dash(), dash(), dash()));
    var footT = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }), h('td', { text: money(S.biaya) }), h('td', { text: money(est.biaya) }), h('td', { text: money(est.omz) }), h('td', { text: pct(est.cac) }), h('td', { text: '' })));
    wrap.appendChild(h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi per jenis iklan' }),
        h('p', { class: 'p-sub', text: monthName(m) + ', ' + storeSummary(src, u.store) + '. Biaya aktual adalah total ' + estRange(F) + '. Porsi dihitung dari biaya sebelum subsidi.' }))),
      h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), h('tbody', null, rowsT), footT))));

    /* per toko */
    if (sel.length > 1) {
      var list = sel.map(function (s) {
        var X = adSum(src, m, [s], -1);
        return { s: s, X: X, eb: X.biaya * k, eo: X.omz * k };
      }).sort(function (a, b) { return b.eb - a.eb; });
      var headsS = ['Toko', 'Biaya estimasi', 'Porsi biaya', 'Omzet estimasi', 'Porsi omzet', 'CAC estimasi'];
      var bodyS = h('tbody', null, list.map(function (x) {
        return h('tr', null, storeLabelTd(x.s), h('td', { text: money(x.eb) }), h('td', { text: est.biaya > 0 ? pct(x.eb / est.biaya) : '–' }),
          h('td', { text: money(x.eo) }), h('td', { text: est.omz > 0 ? pct(x.eo / est.omz) : '–' }), h('td', { text: pct(x.eo > 0 ? x.eb / x.eo : null) }));
      }));
      var footS = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }), h('td', { text: money(est.biaya) }), h('td', { text: '' }), h('td', { text: money(est.omz) }), h('td', { text: '' }), h('td', { text: pct(est.cac) })));
      wrap.appendChild(h('section', { class: 'panel' },
        h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi iklan per toko' }),
          h('p', { class: 'p-sub', text: monthName(m) + ', semua jenis iklan.' }))),
        h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, headsS.map(function (t) { return th(t); }))), bodyS, footS))));
    }
    return wrap;
  }

  function estVarBlock(pg, src, sel, u) {
    var wrap = h('div', { class: 'stack' });
    if (!src) { wrap.appendChild(estMsg('Data varian belum bisa dimuat: ' + (Z.DATA.errors.varian || 'data kosong') + '. Estimasi varian belum bisa dihitung.')); return wrap; }
    var m = src.months[0];
    if (!m) { wrap.appendChild(estMsg('Belum ada data varian di spreadsheet, jadi estimasi varian belum bisa dihitung.')); return wrap; }
    var F = estFactor(m), V = src.variants;
    var has = sel.some(function (s) { return (m.stores[s.id] || []).length > 0; });
    if (!F || !has) {
      wrap.appendChild(estMsg(!F ? 'Belum ada data varian yang terisi untuk ' + m.label + ', jadi belum bisa diestimasi.'
        : 'Belum ada data varian untuk ' + storeSummary(src, u.store) + ' di ' + m.label + '.'));
      return wrap;
    }
    var k = F.k, S = vrSum(src, m, sel, 'all');
    var pm = estPrevFull('vr', m);
    var P = pm ? vrSum(src, pm, sel, 'all', pm.daysInMonth) : null;
    if (P && !P.days) P = null;
    var keys = V.filter(function (x) { return S.by[x].biaya !== 0 || S.by[x].omz !== 0 || S.by[x].pes !== 0; });

    wrap.appendChild(estCaption('Estimasi omzet varian ' + monthName(m), F.full ? 'Bulan sudah terisi penuh, jadi estimasi sama dengan angka sebenarnya' : 'Omzet kotor ' + estRange(F) + ' ÷ ' + F.L + ' hari × ' + F.dim + ' hari'));
    var growthEl = function (cur, prv, label) {
      var g = h('p', { class: 't-grow', hidden: true });
      growthLine(g, { omz: growthOf(cur, prv), prv: { omz: prv }, label: label }, 'omz');
      return g;
    };
    var card = function (title, color, tag, X, prvOmz) {
      var estO = X.omz * k, estB = X.biaya * k;
      return h('article', { class: 'card' },
        h('div', { class: 'card-h' }, color ? swatch(color) : null, h('span', { class: 'nm', text: title }), tag ? h('span', { class: 'card-tag', text: tag }) : null),
        h('div', { class: 'card-v', text: rpShort(estO) }),
        h('div', { class: 'card-s', text: 'Estimasi omzet kotor · aktual ' + estRange(F) + ' ' + rpShort(X.omz) }),
        growthEl(estO, prvOmz, monthName(pm || m) + ' penuh'),
        h('div', { class: 'card-foot' },
          h('span', null, 'Biaya ', h('b', { text: rpShort(estB) })),
          h('span', null, 'CAC ', h('b', { text: pct(estO > 0 ? estB / estO : null) })),
          h('span', null, 'Pesanan ', h('b', { text: f0(Math.round(X.pes * k)) }))));
    };
    var estTotal = S.omz * k;
    var cards = h('div', { class: 'cards' });
    cards.appendChild(card('Semua varian', null, null, S, P ? P.omz : null));
    keys.forEach(function (x) {
      cards.appendChild(card('Zymuno ' + VAR_NAME[x], VAR_COLOR[x], estTotal > 0 ? pct(S.by[x].omz * k / estTotal) : null, S.by[x], P ? P.by[x].omz : null));
    });
    wrap.appendChild(h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi omzet per varian' }),
        h('p', { class: 'p-sub', text: monthName(m) + ', ' + storeSummary(src, u.store) + '. Porsi di kanan atas adalah kontribusi varian pada estimasi total.' + (P ? ' Growth dibanding ' + monthName(pm) + ' penuh.' : '') }))),
      cards));

    if (sel.length > 1) {
      var list = sel.map(function (s) { return { s: s, X: vrSum(src, m, [s], 'all') }; }).sort(function (a, b) { return b.X.omz - a.X.omz; });
      var heads = ['Toko'].concat(keys.map(function (x) { return 'Omzet ' + VAR_NAME[x]; }), ['Omzet total', 'Porsi total', 'Biaya estimasi', 'CAC estimasi']);
      var vcell = function (X, x) { return h('td', null, money(X.by[x].omz * k), h('small', { text: X.omz > 0 ? pct(X.by[x].omz / X.omz) : '–' })); };
      var body = h('tbody', null, list.map(function (y) {
        return h('tr', null, storeLabelTd(y.s), keys.map(function (x) { return vcell(y.X, x); }),
          h('td', { text: money(y.X.omz * k) }), h('td', { text: S.omz > 0 ? pct(y.X.omz / S.omz) : '–' }),
          h('td', { text: money(y.X.biaya * k) }), h('td', { text: pct(y.X.cac) }));
      }));
      var foot = h('tfoot', null, h('tr', null, h('td', { text: 'Total' }), keys.map(function (x) { return vcell(S, x); }),
        h('td', { text: money(S.omz * k) }), h('td', { text: '' }), h('td', { text: money(S.biaya * k) }), h('td', { text: pct(S.cac) })));
      wrap.appendChild(h('section', { class: 'panel' },
        h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Estimasi omzet varian per toko' }),
          h('p', { class: 'p-sub', text: monthName(m) + '. Angka kecil di bawah omzet adalah porsi varian di toko itu.' }))),
        h('div', { class: 'tscroll' }, h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, heads.map(function (t) { return th(t); }))), body, foot))));
    }
    return wrap;
  }
})(window.ZymunoApp);
