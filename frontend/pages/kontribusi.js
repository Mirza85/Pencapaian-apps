/* Pencapaian Zymuno — Halaman Kontribusi */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, nf = Z.nf, f0 = Z.f0, f2 = Z.f2, rpFull = Z.rpFull, rpShort = Z.rpShort, tickShort = Z.tickShort, pct = Z.pct, ui = Z.ui, VAR_NAME = Z.VAR_NAME, monthsOf = Z.monthsOf, monthByKey = Z.monthByKey, midx = Z.midx, shortMonth = Z.shortMonth, rowsOf = Z.rowsOf, sumRows = Z.sumRows, summary = Z.summary, labelOmzet = Z.labelOmzet, growthOf = Z.growthOf, growthText = Z.growthText, pageShell = Z.pageShell, fillMonths = Z.fillMonths, setStatus = Z.setStatus, setNotices = Z.setNotices, guard = Z.guard, th = Z.th, dayTitle = Z.dayTitle, growthTd = Z.growthTd, tileEl = Z.tileEl, setTile = Z.setTile, stackBlock = Z.stackBlock, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, CH_IDS = Z.CH_IDS, chAvailable = Z.chAvailable, comboChart = Z.comboChart, legend = Z.legend, pages = Z.pages, kanalName = Z.kanalName, pickStores = Z.pickStores, validStoreKey = Z.validStoreKey, fillStoreSelect = Z.fillStoreSelect, fillChip = Z.fillChip, adDay = Z.adDay, adPick = Z.adPick, vrDay = Z.vrDay, vrPick = Z.vrPick;

  /* ================= halaman Kontribusi (Biaya/Omzet x Trafik) ================= */
  var kontribusiPage = (function () {
    var pg = { id: 'kontribusi', nav: 'kontribusi', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'kontribusi', hidden: true });
    var u0 = ui('kontribusi');
    if (u0.seg !== 'daily' && u0.seg !== 'monthly') u0.seg = 'daily';
    u0.store = u0.store || 'all';
    u0.traf = u0.traf || 'pengunjungProduk';
    u0.variant = u0.variant || 'total';

    var TRAF_LABELS = {
      pengunjungProduk: 'Pengunjung Produk',
      halamanDilihat: 'Halaman Dilihat',
      klikPencarian: 'Klik Pencarian'
    };

    var upload = Z.createTinjauanUpload(pg, u0);
    pageShell(pg, 'Kontribusi & Trafik', {
      month: true,
      segs: [{ key: 'daily', label: 'Harian' }, { key: 'monthly', label: 'Antar Bulan' }],
      segLabel: 'Granularitas grafik',
      extra: function (bar) {
        var r = pg.r;
        r.store = h('select', { class: 'sel', 'aria-label': 'Toko / Kanal Marketplace' });
        r.store.addEventListener('change', function (e) { ui('kontribusi').store = e.target.value; pg.render(); });
        r.chip = h('span', { class: 'chip' });
        r.traf = h('select', { class: 'sel', 'aria-label': 'Metrik trafik' },
          h('option', { value: 'pengunjungProduk', text: 'Trafik: Pengunjung Produk' }),
          h('option', { value: 'halamanDilihat', text: 'Trafik: Halaman Dilihat' }),
          h('option', { value: 'klikPencarian', text: 'Trafik: Klik Pencarian' })
        );
        r.traf.addEventListener('change', function (e) { ui('kontribusi').traf = e.target.value; pg.render(); });
        r.variant = h('select', { class: 'sel', 'aria-label': 'Varian Akuisisi dan CRM' },
          h('option', { value: 'total', text: 'Semua Varian (Acq/CRM)' }),
          h('option', { value: 'essential', text: 'Acq/CRM: Essential' }),
          h('option', { value: 'men', text: 'Acq/CRM: For Men' }),
          h('option', { value: 'femme', text: 'Acq/CRM: For Femme' })
        );
        r.variant.addEventListener('change', function (e) { ui('kontribusi').variant = e.target.value; pg.render(); });
        bar.appendChild(r.store);
        bar.appendChild(r.chip);
        bar.appendChild(r.traf);
        bar.appendChild(r.variant);
        bar.appendChild(r.upBtn);
      }
    });

    var r = pg.r;
    r.notices.parentNode.insertBefore(upload.box, r.notices.nextSibling);
    r.minis = h('dl', { class: 'minis' });
    r.content.appendChild(h('div', { class: 'stack' },
      h('section', { class: 'eq', 'aria-label': 'Ringkasan kontribusi biaya, omzet, dan trafik' },
        tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '·'), tileEl(pg, 'Trafik', '=')),
      r.minis,
      panelEl(pg, 'Biaya', 'Kontribusi Biaya (Stacked Column) vs Trafik Marketplace (Line)'),
      panelEl(pg, 'Omzet', 'Kontribusi Omzet (Stacked Column) vs Trafik Marketplace (Line)'),
      tablePanel(pg, 'Table', 'Rincian Kontribusi & Trafik')
    ));

    function kbTpRecords() {
      var list = (Z.DATA && Z.DATA.tinjauanProduk) || [];
      if (!list.length && window.ZymunoHybrid) list = window.ZymunoHybrid.getTinjauanLocal();
      return list;
    }

    function kbStoreSource(tpRecs) {
      var base = (Z.DATA && (Z.DATA.varian || Z.DATA.iklan)) || { stores: [] };
      var map = {}, list = [];
      (base.stores || []).forEach(function (s) {
        if (!map[s.id]) { map[s.id] = s; list.push(s); }
      });
      (tpRecs || []).forEach(function (x) {
        if (x.storeId && !map[x.storeId]) {
          var obj = { id: x.storeId, name: x.storeName || x.storeId, kanal: x.kanal || 'shopee', status: '' };
          map[x.storeId] = obj;
          list.push(obj);
        }
      });
      return { stores: list };
    }

    function kbMonths() {
      var map = {};
      CH_IDS.forEach(function (id) {
        monthsOf(id).forEach(function (m) {
          if (!map[m.key]) map[m.key] = { key: m.key, label: m.label, year: m.year, month: m.month, daysInMonth: m.daysInMonth };
        });
      });
      return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return midx(b) - midx(a); });
    }

    function tpByDayMap(recs, mKey, selIds) {
      var targetMonth = String(mKey || '').slice(0, 7);
      var byDay = {};
      recs.forEach(function (x) {
        if (String(x.month || x.date || '').slice(0, 7) !== targetMonth) return;
        if (selIds && selIds.length && selIds.indexOf(x.storeId) < 0) return;
        var d = +String(x.date || '').slice(8, 10);
        if (!(d >= 1 && d <= 31)) return;
        var o = byDay[d] || (byDay[d] = { d: d, pengunjungProduk: 0, halamanDilihat: 0, klikPencarian: 0 });
        o.pengunjungProduk += Number(x.pengunjungProduk || 0);
        o.halamanDilihat += Number(x.halamanDilihat || 0);
        o.klikPencarian += Number(x.klikPencarian || 0);
      });
      return byDay;
    }

    function storeMpMapForMonth(mKey, selStores, isSingleStore) {
      var out = {};
      if (!isSingleStore) {
        var mpM = monthByKey('mp', mKey);
        if (!mpM) return out;
        var ch = selStores._channel || 'total';
        rowsOf('mp', mpM, ch).forEach(function (x) {
          out[x.d] = { biaya: x.biaya || 0, omz: x.omz || 0 };
        });
        return out;
      }
      var vr = Z.DATA && Z.DATA.varian, ik = Z.DATA && Z.DATA.iklan;
      var vm = vr && monthByKey('vr', mKey);
      if (vm) {
        vrDay(vr, vm, selStores, vm.daysInMonth).forEach(function (x) {
          var p = vrPick(x, vr.variants, 'all');
          out[p.d] = { biaya: p.biaya || 0, omz: p.omz || 0 };
        });
        return out;
      }
      var im = ik && monthByKey('ik', mKey);
      if (im) {
        adDay(ik, im, selStores, im.daysInMonth).forEach(function (x) {
          var p = adPick(x, -1);
          out[p.d] = { biaya: p.biaya || 0, omz: p.omz || 0 };
        });
      }
      return out;
    }

    function pearsonR(pairs) {
      if (pairs.length < 3) return null;
      var n = pairs.length, sx = 0, sy = 0;
      pairs.forEach(function (p) { sx += p[0]; sy += p[1]; });
      var mx = sx / n, my = sy / n, num = 0, dx2 = 0, dy2 = 0;
      pairs.forEach(function (p) {
        var dx = p[0] - mx, dy = p[1] - my;
        num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
      });
      var den = Math.sqrt(dx2 * dy2);
      return den > 0 ? num / den : null;
    }

    function rLabel(v) {
      if (v == null) return { text: 'Data belum cukup (min. 3 periode)', cls: null };
      var a = Math.abs(v), dir = v >= 0 ? 'searah' : 'berlawanan';
      var str = a >= 0.7 ? 'Kuat ' + dir : (a >= 0.4 ? 'Sedang ' + dir : (a >= 0.15 ? 'Lemah ' + dir : 'Netral / sangat lemah'));
      return { text: (v >= 0 ? '+' : '−') + f2(a) + ' (' + str + ')', cls: v >= 0.4 ? 'good' : (v <= -0.25 ? 'bad' : null) };
    }

    function fmtTrafTick(n) {
      if (!(n > 0)) return '0';
      if (n >= 1e6) return nf(0, 1).format(n / 1e6) + ' jt';
      if (n >= 1e3) return nf(0, 1).format(n / 1e3) + ' rb';
      return f0(n);
    }

    pg.draw = function () { pg.redraws.forEach(function (fn) { fn(); }); };

    pg.render = function () {
      var ids = chAvailable();
      if (!ids.length) { guard(pg, CH_IDS, 'Kontribusi & Trafik'); return; }
      var months = kbMonths();
      if (!months.length) {
        r.content.hidden = true; r.empty.hidden = false;
        r.empty.textContent = 'Belum ada data bulanan di spreadsheet.';
        return;
      }
      r.error.hidden = true; r.empty.hidden = true; r.content.hidden = false;

      var u = ui('kontribusi');
      if (u.seg !== 'daily' && u.seg !== 'monthly') u.seg = 'daily';
      if (r.seg && r.seg.set) r.seg.set(u.seg);
      var tpRecs = kbTpRecords();
      if (!months.some(function (m) { return m.key === u.month; })) {
        var tpSet = {};
        tpRecs.forEach(function (x) { tpSet[String(x.month || x.date || '').slice(0, 7)] = true; });
        var withTp = months.filter(function (m) { return tpSet[m.key]; })[0];
        u.month = (withTp || months[0]).key;
      }
      fillMonths(r.month, months, u.month);

      var storeSrc = kbStoreSource(tpRecs);
      u.store = validStoreKey(storeSrc, u.store);
      fillStoreSelect(r.store, storeSrc, u.store);
      fillChip(r.chip, storeSrc, u.store);
      r.traf.value = u.traf || 'pengunjungProduk';
      r.variant.value = u.variant || 'total';
      var isSingleStore = u.store.indexOf('s:') === 0;
      var isChannel = u.store.indexOf('k:') === 0;
      var selStores = pickStores(storeSrc, u.store);
      if (isChannel) selStores._channel = u.store.slice(2);
      var selIds = selStores.map(function (s) { return s.id; });
      var storeTitle = u.store === 'all' ? 'Semua Toko & Kanal' : (isChannel ? 'Kanal ' + kanalName(u.store.slice(2)) : (selStores[0] ? selStores[0].name : 'Toko'));
      var trafKey = u.traf || 'pengunjungProduk';
      var trafName = TRAF_LABELS[trafKey] || 'Pengunjung Produk';
      var varKey = u.variant || 'total';
      var varTxt = varKey === 'total' ? 'Semua varian' : 'Zymuno ' + VAR_NAME[varKey];

      var isDaily = (u.seg || 'daily') === 'daily';
      r.month.hidden = !isDaily;

      var periods = [];
      var mCur = months.filter(function (m) { return m.key === u.month; })[0] || months[0];
      var warns = [];

      if (isDaily) {
        var akM = monthByKey('ak', mCur.key), crmM = monthByKey('crm', mCur.key), mpM = monthByKey('mp', mCur.key);
        var akMap = {}, crmMap = {};
        if (akM) rowsOf('ak', akM, varKey).forEach(function (x) { akMap[x.d] = x; });
        if (crmM) rowsOf('crm', crmM, varKey).forEach(function (x) { crmMap[x.d] = x; });
        var mpMap = storeMpMapForMonth(mCur.key, selStores, isSingleStore);
        var tpMap = tpByDayMap(tpRecs, mCur.key, selIds);
        var maxDay = 0;
        [akMap, crmMap, mpMap, tpMap].forEach(function (mp) {
          Object.keys(mp).forEach(function (dk) { if (+dk > maxDay) maxDay = +dk; });
        });
        maxDay = Math.max(maxDay, (mpM && mpM.lastDay) || 0, (akM && akM.lastDay) || 0, (crmM && crmM.lastDay) || 0);
        for (var d = 1; d <= (maxDay || mCur.daysInMonth); d++) {
          var a = akMap[d] || {}, mp = mpMap[d] || {}, cr = crmMap[d] || {}, tp = tpMap[d];
          periods.push({
            idx: d,
            xLabel: String(d),
            title: dayTitle(mCur, d),
            akBiaya: a.biaya || 0, akOmz: a.omz || 0,
            mpBiaya: mp.biaya || 0, mpOmz: mp.omz || 0,
            crmBiaya: cr.biaya || 0, crmOmz: cr.omz || 0,
            trafik: tp ? (tp[trafKey] || 0) : 0,
            hasTrafik: !!tp
          });
        }
        r.sub.textContent = mCur.label + ' • ' + storeTitle + ' • ' + trafName + ' • ' + varTxt;
        if (isSingleStore) warns.push('Untuk filter per toko (' + storeTitle + '), biaya & omzet toko diambil dari sheet toko (omzet kotor). Biaya & Omzet Akuisisi/CRM tetap tampil sebagai penggerak top-funnel.');
        var tpFilledDays = periods.filter(function (p) { return p.hasTrafik; }).length;
        if (!tpFilledDays) warns.push('Belum ada data Tinjauan Produk (' + trafName + ') untuk ' + mCur.label + ' pada ' + storeTitle + '. Upload file Tinjauan Produk di menu Tinjauan Produk agar garis trafik muncul.');
        else if (!isSingleStore && selIds.length > 1) {
          var presentTpStores = {};
          tpRecs.forEach(function (x) { if (String(x.month || x.date || '').slice(0, 7) === mCur.key) presentTpStores[x.storeId] = true; });
          var missingStores = selStores.filter(function (s) { return !presentTpStores[s.id]; }).map(function (s) { return s.name; });
          if (missingStores.length) warns.push('Data trafik ' + mCur.label + ' belum mencakup toko: ' + missingStores.join(', ') + '. Garis trafik saat ini hanya menjumlahkan toko yang sudah di-upload.');
        }
      } else {
        var monthTotalsUpTo = function (moObj, upToDay) {
          var akMo = monthByKey('ak', moObj.key), crmMo = monthByKey('crm', moObj.key), mpMo = monthByKey('mp', moObj.key);
          var akRows = akMo ? rowsOf('ak', akMo, varKey).filter(function (x) { return x.d <= upToDay; }) : [];
          var crmRows = crmMo ? rowsOf('crm', crmMo, varKey).filter(function (x) { return x.d <= upToDay; }) : [];
          var akSum = akMo ? sumRows('ak', akRows, akMo) : { biaya: 0, omz: 0 };
          var crmSum = crmMo ? sumRows('crm', crmRows, crmMo) : { biaya: 0, omz: 0 };
          var mpB = 0, mpO = 0;
          if (!isSingleStore) {
            var ch = selStores._channel || 'total';
            var mpRows = mpMo ? rowsOf('mp', mpMo, ch).filter(function (x) { return x.d <= upToDay; }) : [];
            var mpSum = mpMo ? sumRows('mp', mpRows, mpMo) : { biaya: 0, omz: 0 };
            mpB = mpSum.biaya || 0; mpO = mpSum.omz || 0;
          } else {
            var sMap = storeMpMapForMonth(moObj.key, selStores, true);
            Object.keys(sMap).forEach(function (dk) {
              if (+dk <= upToDay) { mpB += sMap[dk].biaya; mpO += sMap[dk].omz; }
            });
          }
          var tMap = tpByDayMap(tpRecs, moObj.key, selIds);
          var tSum = 0, tCnt = 0;
          Object.keys(tMap).forEach(function (dk) {
            if (+dk <= upToDay) { tSum += tMap[dk][trafKey] || 0; tCnt++; }
          });
          return {
            biaya: (akSum.biaya || 0) + mpB + (crmSum.biaya || 0),
            omz: (akSum.omz || 0) + mpO + (crmSum.omz || 0),
            trafik: tSum,
            hasTrafik: tCnt > 0
          };
        };

        var chron = months.slice().reverse();
        chron.forEach(function (mo, ix) {
          var akM = monthByKey('ak', mo.key), crmM = monthByKey('crm', mo.key), mpM = monthByKey('mp', mo.key);
          var akS = akM ? summary('ak', akM, varKey) : { biaya: 0, omz: 0 };
          var crmS = crmM ? summary('crm', crmM, varKey) : { biaya: 0, omz: 0 };
          var mpBiaya = 0, mpOmz = 0, storeMaxDay = 0;
          if (!isSingleStore) {
            var ch = selStores._channel || 'total';
            var mpS = mpM ? summary('mp', mpM, ch) : { biaya: 0, omz: 0 };
            mpBiaya = mpS.biaya || 0; mpOmz = mpS.omz || 0;
          } else {
            var mMap = storeMpMapForMonth(mo.key, selStores, true);
            Object.keys(mMap).forEach(function (dk) {
              if (+dk > storeMaxDay) storeMaxDay = +dk;
              mpBiaya += mMap[dk].biaya; mpOmz += mMap[dk].omz;
            });
          }
          var tpMap = tpByDayMap(tpRecs, mo.key, selIds);
          var tpKeys = Object.keys(tpMap), trafTot = 0;
          tpKeys.forEach(function (dk) { trafTot += tpMap[dk][trafKey] || 0; });

          var lims = [];
          if (akM && akM.lastDay > 0) lims.push(akM.lastDay);
          if (crmM && crmM.lastDay > 0) lims.push(crmM.lastDay);
          if (!isSingleStore && mpM && mpM.lastDay > 0) lims.push(mpM.lastDay);
          if (isSingleStore && storeMaxDay > 0) lims.push(storeMaxDay);
          var curLast = lims.length ? Math.min(mo.daysInMonth, Math.max.apply(null, lims)) : mo.daysInMonth;
          var complete = curLast >= mo.daysInMonth;

          var prevMo = chron[ix - 1];
          var gBiaya = null, gOmz = null, gTrafik = null, cmpNote = null;
          if (prevMo && midx(mo) - midx(prevMo) === 1) {
            var limitCur = complete ? mo.daysInMonth : curLast;
            var limitPrev = complete ? prevMo.daysInMonth : Math.min(curLast, prevMo.daysInMonth);
            var curCmp = monthTotalsUpTo(mo, limitCur);
            var prevCmp = monthTotalsUpTo(prevMo, limitPrev);
            gBiaya = growthOf(curCmp.biaya, prevCmp.biaya);
            gOmz = growthOf(curCmp.omz, prevCmp.omz);
            gTrafik = (curCmp.hasTrafik && prevCmp.hasTrafik) ? growthOf(curCmp.trafik, prevCmp.trafik) : null;
            cmpNote = complete ? null : ('tgl 1–' + limitCur);
          }

          periods.push({
            idx: ix + 1,
            xLabel: shortMonth(mo) + (chron.length > 6 ? '' : ' ' + String(mo.year).slice(2)),
            title: mo.label,
            akBiaya: akS.biaya || 0, akOmz: akS.omz || 0,
            mpBiaya: mpBiaya, mpOmz: mpOmz,
            crmBiaya: crmS.biaya || 0, crmOmz: crmS.omz || 0,
            trafik: trafTot,
            hasTrafik: tpKeys.length > 0,
            gBiaya: gBiaya, gOmz: gOmz, gTrafik: gTrafik, cmpNote: cmpNote
          });
        });
        r.sub.textContent = 'Perbandingan antar bulan • ' + storeTitle + ' • ' + trafName + ' • ' + varTxt;
        if (isSingleStore) warns.push('Untuk filter per toko (' + storeTitle + '), biaya & omzet toko diambil dari sheet toko (omzet kotor).');
        var noTpM = periods.filter(function (p) { return !p.hasTrafik; }).map(function (p) { return p.title; });
        if (noTpM.length) warns.push('Bulan tanpa data Tinjauan Produk (' + storeTitle + '): ' + noTpM.join(', ') + '.');
      }

      setNotices(pg, warns);
      var covCount = periods.filter(function (p) { return p.hasTrafik; }).length;
      setStatus(pg, covCount === 0, (covCount > 0 ? 'Membandingkan belanja top-funnel Akuisisi, Marketplace/Toko, dan CRM terhadap ' + trafName + ' (' + covCount + '/' + periods.length + ' periode punya data trafik).' : 'Data biaya & omzet tersedia; upload Tinjauan Produk untuk menampilkan garis trafik.'));

      var totAkB = 0, totMpB = 0, totCrB = 0, totAkO = 0, totMpO = 0, totCrO = 0, totTraf = 0;
      periods.forEach(function (p) {
        totAkB += p.akBiaya; totMpB += p.mpBiaya; totCrB += p.crmBiaya;
        totAkO += p.akOmz; totMpO += p.mpOmz; totCrO += p.crmOmz;
        if (p.hasTrafik) totTraf += p.trafik;
      });
      var totB = totAkB + totMpB + totCrB;
      var totO = totAkO + totMpO + totCrO;
      var lo = isSingleStore ? 'Omzet toko (kotor)' : labelOmzet('mp');
      var mpName = isSingleStore ? storeTitle : (isChannel ? kanalName(u.store.slice(2)) : 'Marketplace');

      setTile(pg, 'Biaya', 'Total Biaya', rpShort(totB), rpFull(totB));
      clear(r.dBiaya).appendChild(stackBlock('Porsi biaya per kanal', [
        { name: 'Akuisisi (' + varTxt + ')', value: totAkB, text: rpShort(totAkB), sub: totB > 0 ? pct(totAkB / totB) : '–', color: 'var(--c-ak)' },
        { name: mpName, value: totMpB, text: rpShort(totMpB), sub: totB > 0 ? pct(totMpB / totB) : '–', color: 'var(--c-mp)' },
        { name: 'CRM', value: totCrB, text: rpShort(totCrB), sub: totB > 0 ? pct(totCrB / totB) : '–', color: 'var(--c-crm)' }
      ]));

      setTile(pg, 'Omzet', 'Total ' + (isSingleStore ? 'Omzet' : lo), rpShort(totO), rpFull(totO));
      clear(r.dOmzet).appendChild(stackBlock('Porsi omzet per kanal', [
        { name: 'Akuisisi (' + varTxt + ')', value: totAkO, text: rpShort(totAkO), sub: totO > 0 ? pct(totAkO / totO) : '–', color: 'var(--c-ak)' },
        { name: mpName, value: totMpO, text: rpShort(totMpO), sub: totO > 0 ? pct(totMpO / totO) : '–', color: 'var(--c-mp)' },
        { name: 'CRM', value: totCrO, text: rpShort(totCrO), sub: totO > 0 ? pct(totCrO / totO) : '–', color: 'var(--c-crm)' }
      ]));

      var p0 = [];
      periods.forEach(function (p) { if (p.hasTrafik && p.akBiaya > 0) p0.push([p.akBiaya, p.trafik]); });
      var r0 = pearsonR(p0), r0Info = rLabel(r0);
      var lagNote = '';
      if (isDaily) {
        var p1 = [], p2 = [];
        for (var i = 0; i < periods.length; i++) {
          if (periods[i].akBiaya > 0 && periods[i + 1] && periods[i + 1].hasTrafik) p1.push([periods[i].akBiaya, periods[i + 1].trafik]);
          if (periods[i].akBiaya > 0 && periods[i + 2] && periods[i + 2].hasTrafik) p2.push([periods[i].akBiaya, periods[i + 2].trafik]);
        }
        var r1 = pearsonR(p1), r2 = pearsonR(p2);
        if (r1 != null || r2 != null) {
          lagNote = 'Jeda waktu: Lag +1 hari ' + (r1 != null ? (r1 >= 0 ? '+' : '−') + f2(Math.abs(r1)) : '–') + ' • Lag +2 hari ' + (r2 != null ? (r2 >= 0 ? '+' : '−') + f2(Math.abs(r2)) : '–');
        }
      }

      setTile(pg, 'Trafik', trafName + ' (' + storeTitle + ')', covCount > 0 ? f0(totTraf) : '–', covCount + ' dari ' + periods.length + ' periode terisi data trafik');
      var dTraf = clear(r.dTrafik);
      dTraf.appendChild(h('p', { class: 'cac-line' },
        document.createTextNode('Korelasi Biaya Acq → Trafik: '),
        h('b', { class: r0Info.cls, text: r0Info.text })));
      if (lagNote) dTraf.appendChild(h('p', { class: 't-aux', text: lagNote }));
      dTraf.appendChild(h('p', { class: 't-note', text: 'Korelasi r mendekati +1 menandakan kenaikan belanja iklan Akuisisi (Meta) diikuti kenaikan trafik ke Marketplace.' }));

      minisFill(r.minis, [
        ['Biaya Acq / 1.000 Trafik', totTraf > 0 ? rpShort((totAkB / totTraf) * 1000) : '–'],
        ['Omzet ' + mpName + ' / Trafik', totTraf > 0 ? rpFull(totMpO / totTraf) : '–'],
        ['Porsi Omzet ' + mpName, totO > 0 ? pct(totMpO / totO) : '–'],
        ['Cakupan Data Trafik', covCount + ' / ' + periods.length + (isDaily ? ' hari' : ' bln')]
      ]);

      var xLabels = isDaily ? null : periods.map(function (p) { return p.xLabel; });
      var maxTraf = Math.max.apply(null, periods.map(function (p) { return p.hasTrafik ? p.trafik : 0; }).concat([10]));

      var shareTxt = function (v, tot) { return tot > 0 ? ' (' + pct(v / tot) + ')' : ''; };
      var maxBiaya = Math.max.apply(null, periods.map(function (p) { return p.akBiaya + p.mpBiaya + p.crmBiaya; }).concat([10000]));
      var bBars = [
        { key: 'ak', color: 'var(--c-ak)', label: 'Biaya Akuisisi' },
        { key: 'mp', color: 'var(--c-mp)', label: 'Biaya ' + mpName },
        { key: 'crm', color: 'var(--c-crm)', label: 'Biaya CRM' }
      ];
      r.sBiaya.textContent = 'Batang bertumpuk: belanja Akuisisi (Meta), ' + mpName + ', dan CRM (sumbu kiri Rp) + garis ' + trafName + ' (sumbu kanan).';
      legend(r.lgBiaya, bBars.concat([{ color: 'var(--c-cac)', label: trafName }]));
      var drawBiaya = function () {
        comboChart(r.chBiaya, {
          n: periods.length, maxLeft: maxBiaya, maxRight: maxTraf, height: 270, stacked: true,
          fmtLeft: tickShort, fmtRight: fmtTrafTick, xLabels: xLabels,
          aria: 'Stacked column biaya kanal dan line chart trafik',
          bars: bBars,
          barVal: function (d, bi) {
            var p = periods[d - 1]; if (!p) return 0;
            return bi === 0 ? p.akBiaya : (bi === 1 ? p.mpBiaya : p.crmBiaya);
          },
          line: { color: 'var(--c-cac)', label: trafName },
          lineVal: function (d) { var p = periods[d - 1]; return p ? p.trafik : 0; },
          hasLine: function (d) { var p = periods[d - 1]; return !!(p && p.hasTrafik); },
          has: function (d) { return !!periods[d - 1]; },
          tip: function (d) {
            var p = periods[d - 1];
            var tb = p.akBiaya + p.mpBiaya + p.crmBiaya;
            var foot = [
              { label: 'Total biaya', value: rpFull(tb) },
              { label: 'Biaya Acq / 1.000 Trafik', value: p.hasTrafik && p.trafik > 0 ? rpFull((p.akBiaya / p.trafik) * 1000) : '–' }
            ];
            if (!isDaily) {
              var note = p.cmpNote ? ' (' + p.cmpNote + ')' : '';
              foot.push({ label: 'Growth Biaya vs bln lalu' + note, value: growthText(p.gBiaya) });
              foot.push({ label: 'Growth Trafik vs bln lalu' + note, value: growthText(p.gTrafik) });
            }
            return {
              title: p.title,
              rows: [
                { color: 'var(--c-ak)', label: 'Biaya Akuisisi', value: rpFull(p.akBiaya) + shareTxt(p.akBiaya, tb) },
                { color: 'var(--c-mp)', label: 'Biaya ' + mpName, value: rpFull(p.mpBiaya) + shareTxt(p.mpBiaya, tb) },
                { color: 'var(--c-crm)', label: 'Biaya CRM', value: rpFull(p.crmBiaya) + shareTxt(p.crmBiaya, tb) },
                { color: 'var(--c-cac)', label: trafName, value: p.hasTrafik ? f0(p.trafik) : 'Belum ada data' }
              ],
              foot: foot
            };
          }
        });
      };

      var maxOmz = Math.max.apply(null, periods.map(function (p) { return p.akOmz + p.mpOmz + p.crmOmz; }).concat([10000]));
      var oBars = [
        { key: 'ak', color: 'var(--c-ak)', label: 'Omzet Akuisisi' },
        { key: 'mp', color: 'var(--c-mp)', label: 'Omzet ' + mpName },
        { key: 'crm', color: 'var(--c-crm)', label: 'Omzet CRM' }
      ];
      r.sOmzet.textContent = 'Batang bertumpuk: omzet Akuisisi, ' + mpName + ', dan CRM (sumbu kiri Rp) + garis ' + trafName + ' (sumbu kanan).';
      legend(r.lgOmzet, oBars.concat([{ color: 'var(--c-cac)', label: trafName }]));
      var drawOmzet = function () {
        comboChart(r.chOmzet, {
          n: periods.length, maxLeft: maxOmz, maxRight: maxTraf, height: 270, stacked: true,
          fmtLeft: tickShort, fmtRight: fmtTrafTick, xLabels: xLabels,
          aria: 'Stacked column omzet kanal dan line chart trafik',
          bars: oBars,
          barVal: function (d, bi) {
            var p = periods[d - 1]; if (!p) return 0;
            return bi === 0 ? p.akOmz : (bi === 1 ? p.mpOmz : p.crmOmz);
          },
          line: { color: 'var(--c-cac)', label: trafName },
          lineVal: function (d) { var p = periods[d - 1]; return p ? p.trafik : 0; },
          hasLine: function (d) { var p = periods[d - 1]; return !!(p && p.hasTrafik); },
          has: function (d) { return !!periods[d - 1]; },
          tip: function (d) {
            var p = periods[d - 1];
            var to = p.akOmz + p.mpOmz + p.crmOmz;
            var foot = [
              { label: 'Total omzet', value: rpFull(to) },
              { label: 'Omzet ' + mpName + ' / Trafik', value: p.hasTrafik && p.trafik > 0 ? rpFull(p.mpOmz / p.trafik) : '–' }
            ];
            if (!isDaily) {
              var note = p.cmpNote ? ' (' + p.cmpNote + ')' : '';
              foot.push({ label: 'Growth Omzet vs bln lalu' + note, value: growthText(p.gOmz) });
              foot.push({ label: 'Growth Trafik vs bln lalu' + note, value: growthText(p.gTrafik) });
            }
            return {
              title: p.title,
              rows: [
                { color: 'var(--c-ak)', label: 'Omzet Akuisisi', value: rpFull(p.akOmz) + shareTxt(p.akOmz, to) },
                { color: 'var(--c-mp)', label: 'Omzet ' + mpName, value: rpFull(p.mpOmz) + shareTxt(p.mpOmz, to) },
                { color: 'var(--c-crm)', label: 'Omzet CRM', value: rpFull(p.crmOmz) + shareTxt(p.crmOmz, to) },
                { color: 'var(--c-cac)', label: trafName, value: p.hasTrafik ? f0(p.trafik) : 'Belum ada data' }
              ],
              foot: foot
            };
          }
        });
      };

      pg.redraws = [drawBiaya, drawOmzet];
      if (!r.content.hidden && !pg.el.hidden) pg.draw();

      /* tabel rincian */
      r.sTable.textContent = (isDaily ? mCur.label + ' — data harian' : 'Ringkasan antar bulan (growth membandingkan rentang tanggal yang sama bila bulan belum penuh)') + ' dalam Rupiah penuh. Klik urutan di filter atas untuk ganti harian/bulanan.';
      var rp = function (v) { return (v < 0 ? '−' : '') + f0(Math.abs(Math.round(v))); };
      var shareTd = function (v, tot) {
        return h('td', null, rp(v), tot > 0 ? h('small', { text: pct(v / tot) }) : null);
      };
      var tbRows = periods.slice().reverse();
      var heads = [
        isDaily ? 'Tgl' : 'Bulan',
        'Biaya Acq', 'Biaya ' + mpName, 'Biaya CRM', 'Total Biaya',
        'Omzet Acq', 'Omzet ' + mpName, 'Omzet CRM', 'Total Omzet',
        trafName, 'Omzet ' + mpName + '/Trafik'
      ];
      if (!isDaily) heads.push('Growth Biaya', 'Growth Omzet', 'Growth Trafik');
      var thead = h('thead', null, h('tr', null, heads.map(function (t) { return h('th', { text: t }); })));
      var tbody = h('tbody', null, tbRows.map(function (p) {
        var bSum = p.akBiaya + p.mpBiaya + p.crmBiaya;
        var oSum = p.akOmz + p.mpOmz + p.crmOmz;
        var rpv = p.hasTrafik && p.trafik > 0 ? p.mpOmz / p.trafik : null;
        var rowCells = [
          h('td', { text: isDaily ? p.xLabel : p.title }),
          shareTd(p.akBiaya, bSum),
          shareTd(p.mpBiaya, bSum),
          shareTd(p.crmBiaya, bSum),
          h('td', { text: rp(bSum) }),
          shareTd(p.akOmz, oSum),
          shareTd(p.mpOmz, oSum),
          shareTd(p.crmOmz, oSum),
          h('td', { text: rp(oSum) }),
          h('td', { text: p.hasTrafik ? f0(p.trafik) : '–', class: p.hasTrafik ? null : 'muted' }),
          h('td', { text: rpv != null ? rpFull(rpv) : '–', class: rpv != null ? null : 'muted' })
        ];
        if (!isDaily) {
          rowCells.push(
            growthTd(p.gBiaya, false, p.cmpNote),
            growthTd(p.gOmz, true, p.cmpNote),
            growthTd(p.gTrafik, true, p.cmpNote)
          );
        }
        return h('tr', null, rowCells);
      }));
      var footCells = [
        h('td', { text: 'Total' }),
        shareTd(totAkB, totB),
        shareTd(totMpB, totB),
        shareTd(totCrB, totB),
        h('td', { text: rp(totB) }),
        shareTd(totAkO, totO),
        shareTd(totMpO, totO),
        shareTd(totCrO, totO),
        h('td', { text: rp(totO) }),
        h('td', { text: covCount > 0 ? f0(totTraf) : '–' }),
        h('td', { text: totTraf > 0 ? rpFull(totMpO / totTraf) : '–' })
      ];
      if (!isDaily) footCells.push(h('td', { text: '–' }), h('td', { text: '–' }), h('td', { text: '–' }));
      var tfoot = h('tfoot', null, h('tr', null, footCells));
      clear(r.tTable).appendChild(h('table', { class: 'wide' }, thead, tbody, tfoot));
    };

    return pg;
  })();
  pages.kontribusi = kontribusiPage;
})(window.ZymunoApp);
