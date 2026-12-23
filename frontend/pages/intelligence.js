/* Pencapaian Zymuno — Tahap 3: Marketing Intelligence Workspace */
(function (Z) {
  'use strict';
  var $ = Z.$, h = Z.h, clear = Z.clear, f0 = Z.f0, f2 = Z.f2, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, pageShell = Z.pageShell, setStatus = Z.setStatus, tileEl = Z.tileEl, setTile = Z.setTile, stackedChart = Z.stackedChart, legend = Z.legend, pages = Z.pages;

  var SUBMENUS = [
    ['summary', 'Executive Summary'],
    ['funnel', 'Marketing Funnel'],
    ['cross', 'Cross-Channel Analysis'],
    ['lag', 'Correlation & Lag'],
    ['elasticity', 'Elasticity Model'],
    ['sim', 'Budget Simulation'],
    ['mmm', 'Marketing Mix (MMM)'],
    ['activity', 'Marketing Activity'],
    ['ai', 'AI Center']
  ];

  var MGMT_QUESTIONS = [
    'Jika budget iklan Meta diturunkan 10%, apa indikasi perubahan trafik marketplace berdasarkan histori saat ini dan apa keterbatasan datanya?',
    'Jika budget Akuisisi diturunkan 30%, apa risiko terhadap omzet Marketplace dan CRM serta metrik mana yang paling sensitif?',
    'Berapa lama jeda (lag H+0 s/d H+14) pengaruh biaya iklan Akuisisi terhadap pengunjung produk marketplace?',
    'Seberapa besar indikasi ketergantungan marketplace terhadap aktivitas Akuisisi pada periode ini?',
    'Apakah efisiensi biaya pada divisi Akuisisi diikuti perubahan omzet brand secara keseluruhan?',
    'Apakah perubahan omzet marketplace lebih banyak dipicu oleh trafik, conversion rate, AOV, iklan, atau promo?',
    'Apa indikasi dampak sebelum vs sesudah penonaktifan atau aktivasi Promo XTRA berdasarkan catatan Aktivitas?',
    'Bagaimana evaluasi alokasi biaya marketing antar divisi (Akuisisi, Marketplace, CRM) berdasarkan CAC internal saat ini?',
    'Bagaimana kontribusi tidak langsung aktivitas Akuisisi terhadap CRM dan Marketplace serta batasan pembuktiannya?',
    'Bagaimana performa masing-masing varian (Essential, For Men, For Femme) di Akuisisi & CRM pada periode ini?'
  ];

  function wibToday() {
    return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  }
  function shiftIso(iso, days) {
    return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
  }
  function sumCol(cols, rows, name) {
    var idx = cols.indexOf(name);
    if (idx < 0) return null;
    var s = 0, any = false;
    for (var i = 0; i < rows.length; i++) {
      var v = rows[i][idx];
      if (typeof v === 'number' && isFinite(v)) { s += v; any = true; }
    }
    return any ? s : 0;
  }
  function colMap(cols, rows, name) {
    var idx = cols.indexOf(name), out = {};
    if (idx < 0) return out;
    for (var i = 0; i < rows.length; i++) out[rows[i][0]] = rows[i][idx];
    return out;
  }
  function corrStrength(r) {
    if (r == null) return 'Data belum cukup (min. 28 pasang lengkap)';
    var a = Math.abs(r);
    if (a >= 0.7) return 'Kuat (' + (r >= 0 ? 'positif' : 'negatif') + ')';
    if (a >= 0.4) return 'Sedang (' + (r >= 0 ? 'positif' : 'negatif') + ')';
    if (a >= 0.2) return 'Lemah (' + (r >= 0 ? 'positif' : 'negatif') + ')';
    return 'Sangat lemah / tidak linear';
  }

  var intelligencePage = (function () {
    var pg = { id: 'intelligence', nav: 'intelligence', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'intelligence', hidden: true });
    var state = { tab: 'summary', days: 30, variant: 'total', trafficShop: 'all', simPct: -10, simChannel: 'acq', mmmBudgetPct: 0, mmmIncludeMpAds: true, eqMetric: 'mpNet', baActId: '', baWin: 7, corrPair: 'acqCost_traf', rollWin: 14, rollLag: 0, controlMpAds: true, activities: [], actLoaded: false, actErr: '' };

    pageShell(pg, 'Marketing Intelligence', {
      month: false, basis: false,
      extra: function (bar) {
        var r = pg.r;
        r.periodSel = h('select', { class: 'sel', 'aria-label': 'Periode analisis' },
          h('option', { value: '30', text: '30 Hari Terakhir', selected: true }),
          h('option', { value: '60', text: '60 Hari Terakhir' }),
          h('option', { value: '90', text: '90 Hari Terakhir' })
        );
        r.periodSel.addEventListener('change', function (e) { state.days = Number(e.target.value) || 30; renderAll(); });
        r.varSel = h('select', { class: 'sel', 'aria-label': 'Varian Acq & CRM' },
          h('option', { value: 'total', text: 'Semua Varian (Acq & CRM)' }),
          h('option', { value: 'essential', text: 'Zymuno Essential' }),
          h('option', { value: 'men', text: 'Zymuno For Men' }),
          h('option', { value: 'femme', text: 'Zymuno For Femme' })
        );
        r.varSel.addEventListener('change', function (e) { state.variant = e.target.value; renderAll(); });
        r.shopSel = h('select', { class: 'sel', 'aria-label': 'Cakupan toko trafik ADV' },
          h('option', { value: 'all', text: 'Trafik ADV: Semua dengan data' })
        );
        r.shopSel.addEventListener('change', function (e) { state.trafficShop = e.target.value; renderAll(); });
        bar.appendChild(r.periodSel);
        bar.appendChild(r.varSel);
        bar.appendChild(r.shopSel);
        bar.appendChild(h('a',{class:'btn',href:'#estimasi',text:'Estimasi bulan ↗'}));
      }
    });

    var reloadBtn = pg.el.querySelector('.filters button.btn:last-child');
    if (reloadBtn) {
      var clone = reloadBtn.cloneNode(true);
      clone.addEventListener('click', function () { state.actLoaded = false; renderAll(true); });
      reloadBtn.parentNode.replaceChild(clone, reloadBtn);
    }

    var r = pg.r;
    r.tabBar = h('div', { class: 'mi-tabs', role: 'tablist', 'aria-label': 'Submenu Marketing Intelligence' });
    r.notice = h('div', { class: 'notice', hidden: true });
    r.eqBox = h('section', { class: 'eq', 'aria-label': 'Ringkasan Eksekutif' }, tileEl(pg, 'M1'), tileEl(pg, 'M2', '+'), tileEl(pg, 'M3', '='));
    r.body = h('div', { class: 'stack' });
    r.content.appendChild(h('div', { class: 'stack' }, r.tabBar, r.notice, r.eqBox, r.body));

    SUBMENUS.forEach(function (pair) {
      var btn = h('button', {
        type: 'button', class: 'mi-tab', role: 'tab', 'data-tab': pair[0], 'aria-selected': pair[0] === state.tab ? 'true' : 'false',
        text: pair[1],
        onclick: function () {
          state.tab = pair[0];
          r.tabBar.querySelectorAll('.mi-tab').forEach(function (b) {
            b.setAttribute('aria-selected', b.getAttribute('data-tab') === state.tab ? 'true' : 'false');
          });
          renderAll();
        }
      });
      r.tabBar.appendChild(btn);
    });

    function setNotice(text, isErr) {
      if (!text) { r.notice.hidden = true; return; }
      clear(r.notice);
      r.notice.className = isErr ? 'err' : 'notice';
      r.notice.appendChild(h('b', { text: isErr ? 'Perhatian' : 'Catatan Metodologi' }));
      r.notice.appendChild(h('span', { text: text }));
      r.notice.hidden = false;
    }

    function populateTrafficShops() {
      var cur = state.trafficShop || 'all';
      clear(r.shopSel);
      r.shopSel.appendChild(h('option', { value: 'all', text: 'Trafik ADV: Semua dengan data' }));
      if (typeof Z.trafficStores === 'function') {
        Z.trafficStores().forEach(function (pair) {
          r.shopSel.appendChild(h('option', { value: pair[0], text: 'Trafik: ' + pair[1], selected: pair[0] === cur }));
        });
      }
    }

    function ensureActivities() {
      var hy = window.ZymunoHybrid;
      if (state.actLoaded || !hy || !hy.getMarketingActivities) return;
      state.actLoaded = true;
      hy.getMarketingActivities().then(function (res) {
        state.activities = (res && res.items) || [];
        if (Z.DATA && !(res && res.isDemo)) Z.DATA.aktivitas = state.activities;
        renderAll();
      }).catch(function (e) {
        state.actErr = e && e.message ? e.message : '';
      });
    }

    function cardKv(title, badgeText, rows) {
      return h('div', { class: 'mi-card' },
        h('div', { class: 'mi-card-head' },
          h('b', { text: title }),
          badgeText ? h('span', { class: 'mi-pill', text: badgeText }) : null
        ),
        h('div', null, rows.map(function (kv) {
          return h('div', { class: 'mi-kv' }, h('span', { text: kv[0] }), h('b', { text: kv[1] }));
        }))
      );
    }

    function renderAll(forceAct) {
      var hy = window.ZymunoHybrid;
      var isRev = !!(hy && hy.isReviewerRole && hy.isReviewerRole());
      r.content.hidden = false;
      r.error.hidden = true;
      r.empty.hidden = true;
      r.sub.textContent = 'Workspace analitik lintas divisi (Tahap 3–7) — acuan KPI resmi Data Entry, elastisitas, simulator, dan Marketing Mix Modeling.';
      if (forceAct) ensureActivities();
      else if (!state.actLoaded) ensureActivities();
      populateTrafficShops();

      if (isRev || (Z.DATA && Z.DATA.sourceMode === 'sandbox-demo')) {
        r.eqBox.hidden = true;
        clear(r.body);
        setNotice('Mode Sandbox Reviewer hanya menampilkan pratinjau struktur modul tanpa data bisnis produksi.', false);
        r.body.appendChild(h('section', { class: 'panel stack' },
          h('h2', { text: 'Marketing Intelligence (Sandbox Demo)' }),
          h('p', { class: 'p-sub', text: 'Silakan login dengan akun Admin atau Member tim untuk mengakses analitik lintas divisi berbasis Data Entry aktual.' })
        ));
        return;
      }

      if (!Z.DATA || typeof Z.funnelBrief !== 'function') {
        r.eqBox.hidden = true;
        clear(r.body);
        setStatus(pg, false, 'Menunggu Data Entry dimuat dari Apps Script / cache...');
        return;
      }

      var today = wibToday();
      var end = shiftIso(today, -1);
      var start = shiftIso(end, -(state.days - 1));
      var brief;
      try {
        brief = Z.funnelBrief({
          mode: 'full', start: start, end: end, today: today,
          variant: 'total', shop: state.trafficShop, activities: state.activities
        });
      } catch (err) {
        r.eqBox.hidden = true;
        clear(r.body);
        setStatus(pg, true, err && err.message ? err.message : String(err));
        return;
      }

      // Compute variant-scoped Acq & CRM if user picked a specific variant
      var entryBrief = brief;
      if (state.variant !== 'total') {
        try {
          entryBrief = Z.funnelBrief({
            mode: 'entry', start: start, end: end, today: today,
            variant: state.variant, shop: 'all', activities: state.activities
          });
        } catch (e) {}
      }

      var rep = brief.report;
      var de = (entryBrief && entryBrief.report && entryBrief.report.dataEntry) || rep.dataEntry || {};
      var acq = de.Akuisisi || { kolom: [], baris: [], omzet: 0, biaya: 0, hariPenjualan: 0, cacInternalPersen: null };
      var mp = rep.dataEntry.Marketplace || { kolom: [], baris: [], omzetDibayar: 0, returRefund: 0, omzetBersih: 0, biaya: 0, hariPenjualan: 0, cacInternalPersen: null };
      var crm = de.CRM || { kolom: [], baris: [], omzet: 0, biaya: 0, hariPenjualan: 0, cacInternalPersen: null };
      var traf = rep.trafik || { kolom: [], baris: [], pengunjung: 0, halaman: 0, produkMasukKeranjang: 0, halamanPerPengunjung: null, rasioKeranjang: null, conversionRateDibuat: null };
      var acts = (rep.aktivitasMarketing && rep.aktivitasMarketing.baris) ? rep.aktivitasMarketing.baris : [];

      var acqNet = Number(acq.omzet || 0), acqCost = Number(acq.biaya || 0);
      var mpPaid = Number(mp.omzetDibayar || 0), mpRet = Number(mp.returRefund || 0), mpNet = Number(mp.omzetBersih || 0), mpCost = Number(mp.biaya || 0);
      var crmNet = Number(crm.omzet || 0), crmCost = Number(crm.biaya || 0);
      var varScoped = state.variant !== 'total';
      var brandNet = (varScoped ? 0 : mpNet) + acqNet + crmNet;
      var brandCost = (varScoped ? 0 : mpCost) + acqCost + crmCost;
      var brandCac = brandNet > 0 ? brandCost / brandNet : null;

      r.stamp.textContent = start + ' s/d ' + end + ' WIB';
      setStatus(pg, false, 'Periode ' + state.days + ' hari (' + start + ' s/d ' + end + ') • Acuan resmi Data Entry.');
      pg.redraws = [];
      clear(r.body);

      if (state.tab === 'summary') {
        r.eqBox.hidden = false;
        setTile(pg, 'M1', varScoped ? 'Omzet Acq + CRM (' + (Z.VAR_NAME[state.variant] || state.variant) + ')' : 'Total Omzet Bersih Brand', rpShort(brandNet), varScoped ? 'MP selalu total semua varian (tidak dijumlahkan)' : 'MP Bersih + Est. Bersih Acq + CRM Dilaporkan');
        setTile(pg, 'M2', varScoped ? 'Biaya Acq + CRM' : 'Total Biaya Marketing', rpShort(brandCost), 'Sesuai komponen biaya tiap divisi (Data Entry)');
        setTile(pg, 'M3', 'CAC Gabungan / MER Internal', pct(brandCac), 'Total biaya ÷ omzet acuan × 100%');
        setNotice(varScoped
          ? 'Filter varian hanya berlaku untuk Akuisisi & CRM. Marketplace tetap ditampilkan terpisah karena Data Entry MP mencakup seluruh varian.'
          : 'KPI bersumber dari Data Entry. Omzet Bersih MP = Dibayar - Retur Data Entry 1x. Tidak menjumlahkan GMV iklan maupun kolom Omzet Acq+CRM.', false);

        var acqLeads = sumCol(acq.kolom, acq.baris, 'lead');
        var acqClose = sumCol(acq.kolom, acq.baris, 'closing');
        var mpClose = sumCol(mp.kolom, mp.baris, 'gClosing');
        var crmClose = sumCol(crm.kolom, crm.baris, 'closing');
        var crmBotol = sumCol(crm.kolom, crm.baris, 'botol');

        r.body.appendChild(h('div', { class: 'mi-grid3' },
          cardKv('Akuisisi (Top Funnel)', (Z.VAR_NAME[state.variant] || 'Semua'), [
            ['Biaya Iklan (PPN 11%)', rpFull(acqCost)],
            ['Total Lead CS', acqLeads == null ? '–' : f0(acqLeads)],
            ['Closing Akuisisi', acqClose == null ? '–' : f0(acqClose) + (acqLeads > 0 ? ' (' + pct(acqClose / acqLeads, 1) + ')' : '')],
            ['Est. Omset Real (Bersih)', rpFull(acqNet)],
            ['CAC Internal (%)', acq.cacInternalPersen == null ? '–' : f2(acq.cacInternalPersen) + '%']
          ]),
          cardKv('Marketplace (Mid/Bot Funnel)', 'Semua Varian (Shopee + Lazada)', [
            ['Omzet Dibayar MP', rpFull(mpPaid)],
            ['Retur & Refund (Data Entry)', rpFull(mpRet)],
            ['Omzet Bersih MP', rpFull(mpNet)],
            ['Closing Dibayar MP', mpClose == null ? '–' : f0(mpClose)],
            ['Total Biaya & CAC Internal', rpShort(mpCost) + ' (' + (mp.cacInternalPersen == null ? '–' : f2(mp.cacInternalPersen) + '%') + ')']
          ]),
          cardKv('CRM (Bottom Funnel)', (Z.VAR_NAME[state.variant] || 'Semua'), [
            ['Closing CRM', crmClose == null ? '–' : f0(crmClose)],
            ['Botol Terjual CRM', crmBotol == null ? '–' : f0(crmBotol)],
            ['Omzet CRM Dilaporkan', rpFull(crmNet)],
            ['Biaya Marketing CRM', rpFull(crmCost)],
            ['CAC Internal (%)', crm.cacInternalPersen == null ? '–' : f2(crm.cacInternalPersen) + '%']
          ])
        ));

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Cakupan Data & Aktivitas Periode Ini' }), h('p', { class: 'p-sub', text: 'Validasi cakupan toko trafik dan event aktivitas marketing sebelum mengambil keputusan.' }))),
          h('div', { class: 'stack' },
            h('p', { class: 'p-note', text: 'Cakupan Trafik ADV: ' + (traf.baris.length ? (traf.baris.length + ' baris (' + (Z.trafficStores ? Z.trafficStores().map(function (x) { return x[1]; }).join(', ') : '') + ')') : 'Belum ada unggahan ADV pada periode ini') + '.' }),
            h('p', { class: 'p-note', text: 'Aktivitas Marketing overlapping [H-7 s/d akhir periode]: ' + f0(acts.length) + ' catatan.' })
          )
        ));
      } else if (state.tab === 'funnel') {
        r.eqBox.hidden = true;
        setNotice('Corong pemasaran memadukan Data Entry (Akuisisi, MP, CRM) dan Tinjauan Produk ADV. Pastikan cakupan toko trafik diperiksa sebelum membandingkan angka antar kanal.', false);
        var acqLeads2 = sumCol(acq.kolom, acq.baris, 'lead') || 0;
        var acqClose2 = sumCol(acq.kolom, acq.baris, 'closing') || 0;
        var acqGross2 = sumCol(acq.kolom, acq.baris, 'gOmzet') || 0;
        var mpClicks = sumCol(traf.kolom, traf.baris, 'klikPencarian') || 0;
        var mpCartUser = sumCol(traf.kolom, traf.baris, 'pengunjungKeranjang') || 0;
        var mpBuyers = sumCol(traf.kolom, traf.baris, 'pembeliDibuat') || 0;
        var mpReady = sumCol(traf.kolom, traf.baris, 'pembeliSiapDikirim') || 0;
        var crmClose2 = sumCol(crm.kolom, crm.baris, 'closing') || 0;

        r.body.appendChild(h('div', { class: 'mi-grid3' },
          cardKv('1. Top Funnel — Akuisisi', 'Meta Ads -> CS', [
            ['Biaya Iklan (PPN 11%)', rpFull(acqCost)],
            ['Lead CS Dihasilkan', f0(acqLeads2)],
            ['Biaya / Kontak (CPL)', acqLeads2 > 0 ? rpFull(acqCost / acqLeads2) : '–'],
            ['Closing Akuisisi', f0(acqClose2)],
            ['Closing Rate', acqLeads2 > 0 ? pct(acqClose2 / acqLeads2, 2) : '–'],
            ['Omzet Sebelum Retur', rpFull(acqGross2)],
            ['Est. Omset Real (Bersih)', rpFull(acqNet)]
          ]),
          cardKv('2. Middle Funnel — Trafik MP', (traf.baris.length ? traf.baris.length + ' hari-toko' : 'Kosong'), [
            ['Pengunjung Produk (Kunjungan)', f0(traf.pengunjung || 0)],
            ['Halaman Dilihat', f0(traf.halaman || 0) + (traf.halamanPerPengunjung != null ? ' (' + f2(traf.halamanPerPengunjung) + '/kunj)' : '')],
            ['Klik Pencarian', f0(mpClicks)],
            ['Pengunjung Keranjang', f0(mpCartUser) + (traf.rasioKeranjang != null ? ' (' + pct(traf.rasioKeranjang, 2) + ')' : '')],
            ['Produk Masuk Keranjang', traf.produkMasukKeranjang == null ? '–' : f0(traf.produkMasukKeranjang)],
            ['Pembeli Pesanan Dibuat', f0(mpBuyers) + (traf.conversionRateDibuat != null ? ' (CR ' + pct(traf.conversionRateDibuat, 2) + ')' : '')],
            ['Pembeli Siap Dikirim', f0(mpReady)]
          ]),
          cardKv('3. Bottom Funnel — MP & CRM', 'Konversi & Retensi', [
            ['Omzet Dibayar MP', rpFull(mpPaid)],
            ['Retur & Refund MP', rpFull(mpRet) + (mpPaid > 0 ? ' (' + pct(mpRet / mpPaid, 2) + ')' : '')],
            ['Omzet Bersih MP', rpFull(mpNet)],
            ['Closing CRM', f0(crmClose2)],
            ['Omzet CRM Dilaporkan', rpFull(crmNet)],
            ['AOV CRM / Transaksi', crmClose2 > 0 ? rpFull(crmNet / crmClose2) : '–']
          ])
        ));
      } else if (state.tab === 'cross') {
        r.eqBox.hidden = true;
        var A = Z.analytics;
        setNotice('Tahap 4 Cross-Channel Analytics: perhitungan perubahan DoD/WoW, hari setara (weekday), sebelum-sesudah aktivitas (mengeluarkan tanggal event), dan varian menggunakan tanggal kalender persis tanpa geser baris kosong.', false);

        var acqCostMap = colMap(acq.kolom, acq.baris, 'biaya');
        var acqLeadMap = colMap(acq.kolom, acq.baris, 'lead');
        var acqNetMap = colMap(acq.kolom, acq.baris, 'nOmzet');
        var mpPaidMap = colMap(mp.kolom, mp.baris, 'omzetDibayar');
        var mpNetMap = colMap(mp.kolom, mp.baris, 'omzetBersih');
        var crmNetMap = colMap(crm.kolom, crm.baris, 'omzet');
        var trafByDate = {};
        var tVisIdx = traf.kolom.indexOf('pengunjungProduk');
        var trafStoreCount = Z.trafficStores ? Z.trafficStores().length : 0;
        var trafByDateCnt = {};
        traf.baris.forEach(function (row) {
          var dt = row[0], v = row[tVisIdx];
          if (typeof v === 'number' && isFinite(v)) {
            trafByDate[dt] = (trafByDate[dt] || 0) + v;
            trafByDateCnt[dt] = (trafByDateCnt[dt] || 0) + 1;
          }
        });
        if (state.trafficShop === 'all' && trafStoreCount > 1) {
          Object.keys(trafByDate).forEach(function (dt) {
            if (trafByDateCnt[dt] < trafStoreCount) delete trafByDate[dt];
          });
        }

        function deltaEl(v) {
          if (v == null) return h('span', { text: '–' });
          var cls = v > 0 ? 'mi-pos' : (v < 0 ? 'mi-neg' : '');
          return h('span', { class: cls, text: (v > 0 ? '+' : '') + pct(v, 1) });
        }

        var seriesDefs = [
          { key: 'acqCost', label: 'Biaya Iklan Akuisisi', map: acqCostMap, isMoney: true },
          { key: 'acqLead', label: 'Lead CS Akuisisi', map: acqLeadMap, isMoney: false },
          { key: 'acqNet', label: 'Est. Bersih Akuisisi', map: acqNetMap, isMoney: true },
          { key: 'trafVis', label: 'Pengunjung Produk ADV', map: trafByDate, isMoney: false },
          { key: 'mpPaid', label: 'Omzet Dibayar MP', map: mpPaidMap, isMoney: true },
          { key: 'mpNet', label: 'Omzet Bersih MP', map: mpNetMap, isMoney: true },
          { key: 'crmNet', label: 'Omzet CRM Dilaporkan', map: crmNetMap, isMoney: true }
        ];

        // 1. Stacked daily cross-channel revenue chart
        var daysList = [];
        for (var d = 0; d < state.days; d++) daysList.push(shiftIso(start, d));
        var cMap = {}, cByDay = {}, maxOmz = 10000;
        daysList.forEach(function (dt, idx) {
          var aN = Number(acqNetMap[dt] || 0), mN = Number(mpNetMap[dt] || 0), cN = Number(crmNetMap[dt] || 0);
          var tot = aN + mN + cN;
          if (tot > maxOmz) maxOmz = tot;
          cMap[idx + 1] = { date: dt, aN: aN, mN: mN, cN: cN, tot: tot, cost: acqCostMap[dt], lead: acqLeadMap[dt], vis: trafByDate[dt] };
          cByDay[idx + 1] = [aN, mN, cN];
        });
        var chHost = h('div', { class: 'chart' });
        var chLeg = h('ul', { class: 'legend' });
        var series = [
          { color: 'var(--c-iklan)', label: 'Est. Bersih Akuisisi' },
          { color: 'var(--c-mp)', label: 'Omzet Bersih MP' },
          { color: 'var(--c-bersih)', label: 'Omzet CRM' }
        ];
        legend(chLeg, series);
        r.body.appendChild(h('section', { class: 'panel' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Perbandingan Omzet Harian Lintas Divisi' }), h('p', { class: 'p-sub', text: start + ' s/d ' + end + ' (kalender WIB).' })), chLeg),
          chHost
        ));
        pg.redraws = [function () {
          stackedChart(chHost, {
            n: daysList.length, last: daysList.length, max: maxOmz, height: 220, fmtTick: rpShort, aria: 'Omzet harian lintas divisi',
            byDay: cByDay, series: series,
            has: function (idx) { return cMap[idx] && cMap[idx].tot > 0; },
            tip: function (idx) {
              var x = cMap[idx]; if (!x) return null;
              return {
                title: x.date,
                rows: [
                  { color: 'var(--c-iklan)', label: 'Akuisisi Bersih', value: rpFull(x.aN) },
                  { color: 'var(--c-mp)', label: 'Marketplace Bersih', value: rpFull(x.mN) },
                  { color: 'var(--c-bersih)', label: 'CRM', value: rpFull(x.cN) }
                ],
                foot: [
                  { label: 'Total Omzet Bersih', value: rpFull(x.tot) },
                  { label: 'Pengunjung ADV', value: x.vis == null ? '–' : f0(x.vis) }
                ]
              };
            }
          });
        }];
        pg.draw();

        // 2. Perubahan Persentase Harian (DoD) & Mingguan (WoW)
        if (A) {
          var changes = A.dailyAndWeeklyChanges(seriesDefs, end);
          var chRows = changes.map(function (c, i) {
            var fmt = seriesDefs[i].isMoney ? rpShort : f0;
            return h('tr', null,
              h('td', { text: c.label }),
              h('td', { text: c.curVal == null ? '–' : fmt(c.curVal) }),
              h('td', { text: c.prevVal == null ? '–' : fmt(c.prevVal) }),
              h('td', null, deltaEl(c.dodPct)),
              h('td', { text: c.curWeekAvg == null ? '–' : fmt(Math.round(c.curWeekAvg)) + '/hr (' + c.curWeekDays + '/7)' }),
              h('td', { text: c.prevWeekAvg == null ? '–' : fmt(Math.round(c.prevWeekAvg)) + '/hr (' + c.prevWeekDays + '/7)' }),
              h('td', null, deltaEl(c.wowPct), c.incompleteWeek ? h('span', { class: 'mi-warn', text: ' • Parsial' }) : null)
            );
          });
          r.body.appendChild(h('section', { class: 'panel stack' },
            h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Perubahan Harian (DoD) & Mingguan (WoW)' }), h('p', { class: 'p-sub', text: 'Membandingkan ' + end + ' vs ' + shiftIso(end, -1) + ' serta rata-rata 7 hari terakhir vs 7 hari sebelumnya.' }))),
            h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
              h('thead', null, h('tr', null, ['Indikator', end, shiftIso(end, -1), 'DoD %', 'Avg 7H Terakhir', 'Avg 7H Sebelumnya', 'WoW %'].map(function (t) { return h('th', { text: t }); }))),
              h('tbody', null, chRows)
            ))
          ));

          // 3. Perbandingan Hari yang Setara (Weekday-by-Weekday)
          var eqDef = seriesDefs.filter(function (x) { return x.key === state.eqMetric; })[0] || seriesDefs[5];
          var eqFmt = eqDef.isMoney ? rpShort : f0;
          var eqSel = h('select', { class: 'sel', 'aria-label': 'Metrik perbandingan hari setara' },
            seriesDefs.map(function (x) { return h('option', { value: x.key, text: x.label, selected: x.key === eqDef.key }); })
          );
          eqSel.addEventListener('change', function (e) { state.eqMetric = e.target.value; renderAll(); });
          var eqRows = A.equivalentWeekdayCompare(eqDef.map, end, Math.min(state.days, 56));
          r.body.appendChild(h('section', { class: 'panel stack' },
            h('div', { class: 'p-head' },
              h('div', null, h('h2', { text: 'Perbandingan Hari yang Setara (Same-Weekday)' }), h('p', { class: 'p-sub', text: 'Membandingkan 7 hari terakhir terhadap hari yang sama 7 hari lalu dan rata-rata hari tersebut pada baseline ' + Math.min(state.days, 56) + ' hari.' })),
              eqSel
            ),
            h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
              h('thead', null, h('tr', null, ['Hari & Tanggal', eqDef.label, 'Minggu Lalu (H-7)', 'Vs Minggu Lalu', 'Baseline Hari Setara', 'Vs Baseline'].map(function (t) { return h('th', { text: t }); }))),
              h('tbody', null, eqRows.map(function (er) {
                return h('tr', null,
                  h('td', { text: er.weekday + ', ' + er.date }),
                  h('td', { text: er.curVal == null ? '–' : eqFmt(er.curVal) }),
                  h('td', { text: er.prevSameVal == null ? '–' : eqFmt(er.prevSameVal) + ' (' + er.prevSameDate.slice(5) + ')' }),
                  h('td', null, deltaEl(er.vsLastWeekPct)),
                  h('td', { text: er.baselineAvg == null ? '–' : eqFmt(Math.round(er.baselineAvg)) + ' (' + er.baselineN + 'x)' }),
                  h('td', null, deltaEl(er.vsBaselinePct))
                );
              }))
            ))
          ));

          // 4. Perbandingan Sebelum & Sesudah Aktivitas
          var allActs = state.activities || [];
          if (allActs.length) {
            var activeAct = allActs.filter(function (x) { return x.id === state.baActId; })[0] || allActs[0];
            state.baActId = activeAct.id;
            var actSel = h('select', { class: 'sel', 'aria-label': 'Pilih aktivitas untuk analisis sebelum sesudah' },
              allActs.map(function (x) { return h('option', { value: x.id, text: x.startDate + ' • ' + x.activityType + ' (' + (x.store || 'Semua') + ')', selected: x.id === activeAct.id }); })
            );
            actSel.addEventListener('change', function (e) { state.baActId = e.target.value; renderAll(); });
            var winSel = h('select', { class: 'sel', 'aria-label': 'Jendela hari sebelum sesudah' },
              [3, 7, 14].map(function (w) { return h('option', { value: String(w), text: 'Jendela ' + w + ' Hari', selected: w === state.baWin }); })
            );
            winSel.addEventListener('change', function (e) { state.baWin = Number(e.target.value) || 7; renderAll(); });

            // Build full-history maps (up to 90 days) around the selected activity for accurate Before/After
            var baStart = shiftIso(activeAct.startDate, -state.baWin - 2);
            var baEnd = shiftIso(activeAct.endDate || activeAct.startDate, state.baWin + 2);
            if (baEnd >= today) baEnd = shiftIso(today, -1);
            var baMaps = seriesDefs;
            try {
              var baSpan = (Date.parse(baEnd) - Date.parse(baStart)) / 86400000;
              if (baSpan > 0 && baSpan <= 89) {
                var baBrief = Z.funnelBrief({ mode: 'full', start: baStart, end: baEnd, today: today, variant: 'total', shop: state.trafficShop });
                var br = baBrief.report;
                var bAcq = br.dataEntry.Akuisisi || { kolom: [], baris: [] };
                var bMp = br.dataEntry.Marketplace || { kolom: [], baris: [] };
                var bCrm = br.dataEntry.CRM || { kolom: [], baris: [] };
                var bTraf = br.trafik || { kolom: [], baris: [] };
                var bTVis = {}, bTVisIdx = bTraf.kolom.indexOf('pengunjungProduk');
                bTraf.baris.forEach(function (rw) {
                  if (typeof rw[bTVisIdx] === 'number') bTVis[rw[0]] = (bTVis[rw[0]] || 0) + rw[bTVisIdx];
                });
                baMaps = [
                  { key: 'acqCost', label: 'Biaya Iklan Akuisisi', map: colMap(bAcq.kolom, bAcq.baris, 'biaya'), isMoney: true },
                  { key: 'acqLead', label: 'Lead CS Akuisisi', map: colMap(bAcq.kolom, bAcq.baris, 'lead'), isMoney: false },
                  { key: 'acqNet', label: 'Est. Bersih Akuisisi', map: colMap(bAcq.kolom, bAcq.baris, 'nOmzet'), isMoney: true },
                  { key: 'trafVis', label: 'Pengunjung Produk ADV', map: bTVis, isMoney: false },
                  { key: 'mpPaid', label: 'Omzet Dibayar MP', map: colMap(bMp.kolom, bMp.baris, 'omzetDibayar'), isMoney: true },
                  { key: 'mpNet', label: 'Omzet Bersih MP', map: colMap(bMp.kolom, bMp.baris, 'omzetBersih'), isMoney: true },
                  { key: 'crmNet', label: 'Omzet CRM Dilaporkan', map: colMap(bCrm.kolom, bCrm.baris, 'omzet'), isMoney: true }
                ];
              }
            } catch (e) {}

            var ba = A.beforeAfterActivity(baMaps, activeAct, { preDays: state.baWin, postDays: state.baWin, today: today, allActivities: allActs });
            r.body.appendChild(h('section', { class: 'panel stack' },
              h('div', { class: 'p-head' },
                h('div', null,
                  h('h2', { text: 'Perbandingan Sebelum vs Sesudah Aktivitas' }),
                  h('p', { class: 'p-sub', text: 'Sebelum: ' + ba.preRange[0] + ' s/d ' + ba.preRange[1] + ' • Tanggal Perubahan (dikeluarkan): ' + ba.eventRange[0] + (ba.eventRange[1] !== ba.eventRange[0] ? ' s/d ' + ba.eventRange[1] : '') + ' • Sesudah: ' + (ba.postRange ? (ba.postRange[0] + ' s/d ' + ba.postRange[1]) : 'Belum ada hari penuh setelah event') })
                ),
                h('div', { class: 'mi-ctl' }, actSel, winSel)
              ),
              ba.overlaps.length ? h('p', { class: 'mi-warn', text: 'Peringatan pengganggu: terdapat aktivitas lain di jendela pembanding (' + ba.overlaps.slice(0, 3).join(', ') + ').' }) : null,
              h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
                h('thead', null, h('tr', null, ['Indikator', 'Rata2/Hari Sebelum', 'Rata2/Hari Sesudah', 'Perubahan %', 'Kelengkapan Sampel'].map(function (t) { return h('th', { text: t }); }))),
                h('tbody', null, ba.metrics.map(function (m) {
                  var fmt = m.isMoney ? rpFull : f0;
                  var warnLen = m.preDays < ba.expectedPreDays || m.postDays < ba.expectedPostDays;
                  return h('tr', null,
                    h('td', { text: m.label }),
                    h('td', { text: m.preAvg == null ? '–' : fmt(Math.round(m.preAvg)) }),
                    h('td', { text: m.postAvg == null ? '–' : fmt(Math.round(m.postAvg)) }),
                    h('td', null, deltaEl(m.deltaPct)),
                    h('td', null, h('span', { class: warnLen ? 'mi-warn' : '', text: 'Pre ' + m.preDays + '/' + ba.expectedPreDays + ' hr • Post ' + m.postDays + '/' + ba.expectedPostDays + ' hr' }))
                  );
                }))
              ))
            ));
          }

          // 5. Analisis Berdasarkan Varian (Akuisisi & CRM)
          var varRows = ['essential', 'men', 'femme'].map(function (vk) {
            try {
              var vb = Z.funnelBrief({ mode: 'entry', start: start, end: end, today: today, variant: vk, shop: 'all' }).report.dataEntry;
              var vAcq = vb.Akuisisi || { kolom: [], baris: [], omzet: 0, biaya: 0, cacInternalPersen: null };
              var vCrm = vb.CRM || { kolom: [], baris: [], omzet: 0, biaya: 0, cacInternalPersen: null };
              var vAcqMap = colMap(vAcq.kolom, vAcq.baris, 'nOmzet');
              var vCrmMap = colMap(vCrm.kolom, vCrm.baris, 'omzet');
              var vCh = A.dailyAndWeeklyChanges([{ key: 'a', label: 'a', map: vAcqMap }, { key: 'c', label: 'c', map: vCrmMap }], end);
              return h('tr', null,
                h('td', { text: Z.VAR_NAME[vk] || vk }),
                h('td', { text: rpShort(vAcq.biaya || 0) }),
                h('td', { text: f0(sumCol(vAcq.kolom, vAcq.baris, 'lead') || 0) }),
                h('td', { text: rpFull(vAcq.omzet || 0) }),
                h('td', { text: vAcq.cacInternalPersen == null ? '–' : f2(vAcq.cacInternalPersen) + '%' }),
                h('td', null, deltaEl(vCh[0].wowPct)),
                h('td', { text: rpFull(vCrm.omzet || 0) }),
                h('td', { text: vCrm.cacInternalPersen == null ? '–' : f2(vCrm.cacInternalPersen) + '%' }),
                h('td', null, deltaEl(vCh[1].wowPct))
              );
            } catch (e) { return null; }
          }).filter(Boolean);
          if (varRows.length) {
            r.body.appendChild(h('section', { class: 'panel stack' },
              h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Analisis Per Varian Produk (Akuisisi & CRM)' }), h('p', { class: 'p-sub', text: 'Marketplace Data Entry mencakup semua varian tergabung, sehingga breakdown varian dihitung pada Akuisisi & CRM.' }))),
              h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
                h('thead', null, h('tr', null, ['Varian', 'Biaya Acq', 'Lead CS', 'Est. Bersih Acq', 'CAC Acq', 'Acq WoW%', 'Omzet CRM', 'CAC CRM', 'CRM WoW%'].map(function (t) { return h('th', { text: t }); }))),
                h('tbody', null, varRows)
              ))
            ));
          }
        }

        // 6. Tabel Sinkronisasi Kalender Harian
        var tbody = h('tbody', null, daysList.slice().reverse().map(function (dt) {
          var dayActs = acts.filter(function (a) { return a[1] <= dt && a[2] >= dt; }).map(function (a) { return a[7]; });
          return h('tr', null,
            h('td', { text: dt }),
            h('td', { text: acqCostMap[dt] == null ? '–' : rpShort(acqCostMap[dt]) }),
            h('td', { text: acqLeadMap[dt] == null ? '–' : f0(acqLeadMap[dt]) }),
            h('td', { text: trafByDate[dt] == null ? '–' : f0(trafByDate[dt]) }),
            h('td', { text: mpNetMap[dt] == null ? '–' : rpShort(mpNetMap[dt]) }),
            h('td', { text: crmNetMap[dt] == null ? '–' : rpShort(crmNetMap[dt]) }),
            h('td', { text: dayActs.length ? dayActs.join(' • ') : '–' })
          );
        }));
        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Tabel Sinkronisasi Kalender Harian' }), h('p', { class: 'p-sub', text: 'Menampilkan biaya Akuisisi, Lead CS, Pengunjung ADV, Omzet Bersih MP, CRM, dan event Aktivitas Marketing.' }))),
          h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
            h('thead', null, h('tr', null, ['Tanggal', 'Biaya Acq', 'Lead CS', 'Trafik ADV', 'Bersih MP', 'Omzet CRM', 'Aktivitas Marketing'].map(function (t) { return h('th', { text: t }); }))),
            tbody
          ))
        ));
      } else if (state.tab === 'lag') {
        r.eqBox.hidden = true;
        var A4 = Z.analytics;
        var cAcqCost = colMap(acq.kolom, acq.baris, 'biaya');
        var cAcqLead = colMap(acq.kolom, acq.baris, 'lead');
        var cMpNet = colMap(mp.kolom, mp.baris, 'omzetBersih');
        var cCrmNet = colMap(crm.kolom, crm.baris, 'omzet');
        var cTraf = {}, cTrafCnt = {}, cTIdx = traf.kolom.indexOf('pengunjungProduk');
        var cStoreTot = Z.trafficStores ? Z.trafficStores().length : 0;
        traf.baris.forEach(function (rw) {
          if (typeof rw[cTIdx] === 'number' && isFinite(rw[cTIdx])) {
            cTraf[rw[0]] = (cTraf[rw[0]] || 0) + rw[cTIdx];
            cTrafCnt[rw[0]] = (cTrafCnt[rw[0]] || 0) + 1;
          }
        });
        if (state.trafficShop === 'all' && cStoreTot > 1) {
          Object.keys(cTraf).forEach(function (dt) { if (cTrafCnt[dt] < cStoreTot) delete cTraf[dt]; });
        }

        var PAIRS = {
          acqCost_traf: { label: 'Biaya Iklan Akuisisi -> Pengunjung Produk ADV', x: cAcqCost, y: cTraf, scope: state.trafficShop === 'all' ? (Z.trafficStores ? Z.trafficStores().map(function (s) { return s[1]; }).join(', ') : 'Trafik ADV') : state.trafficShop },
          acqCost_mpNet: { label: 'Biaya Iklan Akuisisi -> Omzet Bersih MP (Data Entry)', x: cAcqCost, y: cMpNet, scope: 'Semua Marketplace (Shopee + Lazada)' },
          acqCost_crm: { label: 'Biaya Iklan Akuisisi -> Omzet CRM Dilaporkan', x: cAcqCost, y: cCrmNet, scope: 'CRM Semua Varian' },
          traf_mpNet: { label: 'Pengunjung Produk ADV -> Omzet Bersih MP (Data Entry)', x: cTraf, y: cMpNet, scope: state.trafficShop === 'all' ? (Z.trafficStores ? Z.trafficStores().map(function (s) { return s[1]; }).join(', ') : 'Trafik ADV') : state.trafficShop },
          lead_crm: { label: 'Lead CS Akuisisi -> Omzet CRM Dilaporkan', x: cAcqLead, y: cCrmNet, scope: 'Akuisisi & CRM Semua Varian' }
        };
        var activePair = PAIRS[state.corrPair] || PAIRS.acqCost_traf;
        setNotice('Korelasi Pearson (linear) & Spearman (monotonic/rank) pada jeda H+0 s/d H+30 dihitung menurut tanggal kalender persis. Interval 95% memakai transformasi Fisher z. Korelasi BUKAN bukti sebab-akibat maupun % kontribusi.', false);

        var prof = A4 ? A4.lagProfile(activePair.x, activePair.y, { maxLag: 30, today: today }) : [];
        var validP = prof.filter(function (x) { return x.pearson != null; });
        var bestP = validP.slice().sort(function (a, b) { return Math.abs(b.pearson) - Math.abs(a.pearson); })[0];
        var bestS = prof.filter(function (x) { return x.spearman != null; }).slice().sort(function (a, b) { return Math.abs(b.spearman) - Math.abs(a.spearman); })[0];
        var h0 = prof[0] || { n: 0, pearson: null, spearman: null, ciLow: null, ciHigh: null };

        var pairSel = h('select', { class: 'sel', 'aria-label': 'Pilih pasangan variabel korelasi' },
          Object.keys(PAIRS).map(function (k) { return h('option', { value: k, text: PAIRS[k].label, selected: k === state.corrPair }); })
        );
        pairSel.addEventListener('change', function (e) { state.corrPair = e.target.value; renderAll(); });

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' },
            h('div', null, h('h2', { text: 'Pengaturan Pasangan Analisis & Cakupan' }), h('p', { class: 'p-sub', text: 'Cakupan toko/kanal: ' + (activePair.scope || 'Kosong') + ' • Periode sumber: ' + start + ' s/d ' + end })),
            pairSel
          ),
          h('div', { class: 'mi-grid3' },
            cardKv('Korelasi H+0 (Hari Sama)', 'n = ' + f0(h0.n), [
              ['Pearson r', h0.pearson == null ? 'Belum cukup' : String(h0.pearson)],
              ['Spearman rho', h0.spearman == null ? 'Belum cukup' : String(h0.spearman)],
              ['Interval 95% (Pearson)', h0.ciLow == null ? '–' : '[' + h0.ciLow + ' .. ' + h0.ciHigh + ']'],
              ['Kekuatan', h0.strength || '–']
            ]),
            cardKv('Puncak Pearson (H+0..H+30)', bestP ? ('H+' + bestP.lag) : '–', [
              ['Nilai Pearson r', bestP ? String(bestP.pearson) : '–'],
              ['Interval 95%', bestP && bestP.ciLow != null ? '[' + bestP.ciLow + ' .. ' + bestP.ciHigh + ']' : '–'],
              ['Sampel (n)', bestP ? f0(bestP.n) + ' pasang' : '0'],
              ['Peringatan', bestP && !bestP.reliable ? 'n < 28 (sampel kecil)' : (bestP ? 'Sampel >= 28 memadai' : 'Data kurang')]
            ]),
            cardKv('Puncak Spearman (H+0..H+30)', bestS ? ('H+' + bestS.lag) : '–', [
              ['Nilai Spearman rho', bestS ? String(bestS.spearman) : '–'],
              ['Sampel (n)', bestS ? f0(bestS.n) + ' pasang' : '0'],
              ['Cakupan Tanggal', bestS && bestS.startDate ? (bestS.startDate + ' s/d ' + bestS.endDate) : '–'],
              ['Catatan', state.days < 45 ? 'Pilih 60/90 hari agar H+15..H+30 memiliki >=28 sampel' : 'Rentang memadai untuk lag panjang']
            ])
          )
        ));

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Profil Lag H+0 sampai H+30 (Pearson & Spearman)' }), h('p', { class: 'p-sub', text: 'Setiap baris H+k memasangkan nilai X hari H dengan nilai Y tepat k hari kalender setelahnya.' }))),
          h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
            h('thead', null, h('tr', null, ['Lag', 'Sampel (n)', 'Cakupan Tanggal X', 'Pearson r', 'Interval 95%', 'Spearman rho', 'Kekuatan & Status'].map(function (t) { return h('th', { text: t }); }))),
            h('tbody', null, prof.map(function (pRow) {
              var barW = pRow.pearson == null ? 0 : Math.min(100, Math.round(Math.abs(pRow.pearson) * 100));
              return h('tr', null,
                h('td', { text: 'H+' + pRow.lag }),
                h('td', { text: f0(pRow.n) }),
                h('td', { text: pRow.startDate ? (pRow.startDate.slice(5) + ' s/d ' + pRow.endDate.slice(5)) : '–' }),
                h('td', null, h('span', { class: 'mi-bar' }, h('i', { style: 'width:' + barW + '%' })), h('b', { text: pRow.pearson == null ? '–' : String(pRow.pearson) })),
                h('td', { text: pRow.ciLow == null ? '–' : '[' + pRow.ciLow + ', ' + pRow.ciHigh + ']' }),
                h('td', { text: pRow.spearman == null ? '–' : String(pRow.spearman) }),
                h('td', null, h('span', { class: !pRow.reliable ? 'mi-warn' : '', text: pRow.strength }))
              );
            }))
          ))
        ));

        if (A4) {
          var rollSel = h('select', { class: 'sel', 'aria-label': 'Lebar jendela rolling' },
            [14, 21, 30].map(function (w) { return h('option', { value: String(w), text: 'Rolling ' + w + ' Hari', selected: w === state.rollWin }); })
          );
          rollSel.addEventListener('change', function (e) { state.rollWin = Number(e.target.value) || 14; renderAll(); });
          var lagSel = h('select', { class: 'sel', 'aria-label': 'Lag untuk rolling correlation' },
            [0, 1, 3, 7, 14].map(function (l) { return h('option', { value: String(l), text: 'Lag H+' + l, selected: l === state.rollLag }); })
          );
          lagSel.addEventListener('change', function (e) { state.rollLag = Number(e.target.value) || 0; renderAll(); });
          var rollRows = A4.rollingCorrelation(activePair.x, activePair.y, { lag: state.rollLag, windowDays: state.rollWin, minPairs: 10, today: today });
          r.body.appendChild(h('section', { class: 'panel stack' },
            h('div', { class: 'p-head' },
              h('div', null, h('h2', { text: 'Rolling Correlation (Stabilitas Hubungan Antar Waktu)' }), h('p', { class: 'p-sub', text: 'Mengukur apakah hubungan X -> Y (Lag H+' + state.rollLag + ') menguat atau melemah pada jendela kalender ' + state.rollWin + ' hari.' })),
              h('div', { class: 'mi-ctl' }, rollSel, lagSel)
            ),
            rollRows.length
              ? h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
                  h('thead', null, h('tr', null, ['Jendela Kalender', 'n', 'Pearson r', 'Interval 95%', 'Spearman rho'].map(function (t) { return h('th', { text: t }); }))),
                  h('tbody', null, rollRows.slice().reverse().slice(0, 30).map(function (rr) {
                    return h('tr', null,
                      h('td', { text: rr.windowStart + ' s/d ' + rr.date }),
                      h('td', { text: f0(rr.n) }),
                      h('td', { text: rr.pearson == null ? '–' : String(rr.pearson) }),
                      h('td', { text: rr.ciLow == null ? '–' : '[' + rr.ciLow + ', ' + rr.ciHigh + ']' }),
                      h('td', { text: rr.spearman == null ? '–' : String(rr.spearman) })
                    );
                  }))
                ))
              : h('p', { class: 'p-sub', text: 'Belum cukup pasangan tanggal (min. 10 pasangan dalam jendela ' + state.rollWin + ' hari). Coba pilih periode 60/90 hari.' })
          ));
        }
      } else if (state.tab === 'elasticity') {
        r.eqBox.hidden = true;
        var E5 = Z.elasticity;
        setNotice('Tahap 5 Marketing Elasticity (Log-Log Distributed Lag Regression): memisahkan korelasi deskriptif, estimasi elastisitas terkontrol pengganggu, dan dampak kausal (observasional, belum membuktikan kausal murni). Tidak menghasilkan angka persentase pengaruh bila validasi belum lolos.', false);
        var resE5 = E5 ? E5.runAllModels(Z.DATA, { today: today, trafficShop: state.trafficShop, activities: state.activities, controlMpAds: state.controlMpAds }) : null;
        if (!resE5) {
          r.body.appendChild(h('section', { class: 'panel stack' }, h('h2', { text: 'Model Elastisitas Belum Siap' }), h('p', { class: 'p-sub', text: 'Data Entry belum termuat.' })));
          return;
        }
        var models = resE5.models || [];
        var validCount = models.filter(function (m) { return m.validated; }).length;
        var sigCount = models.filter(function (m) { return m.validated && m.significant; }).length;

        var mpAdsChk = h('input', { type: 'checkbox', checked: !!state.controlMpAds });
        mpAdsChk.addEventListener('change', function () { state.controlMpAds = !!mpAdsChk.checked; renderAll(); });

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' },
            h('div', null,
              h('h2', { text: 'Model Elastisitas Lintas Divisi (Tahap 5)' }),
              h('p', { class: 'p-sub', text: 'Dihitung dari seluruh histori kalender Data Entry & Trafik ADV yang tersedia (' + validCount + '/' + models.length + ' model lolos validasi df & Adj R², ' + sigCount + ' signifikan pada taraf 95%).' })
            ),
            h('label', { style: 'display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer' },
              mpAdsChk,
              h('span', { text: 'Kontrol Iklan Internal MP (periode Okt 2026+)' })
            )
          ),
          h('div', { class: 'mi-grid3' },
            cardKv('1. Korelasi (Tahap 4)', 'Asosiasi Mentah', [
              ['Apa yang diukur', 'Arah & keeratan gerak bersama X & Y'],
              ['Kelemahan', 'Belum mengontrol hari, payday, promo, atau tren'],
              ['Aturan', 'Bukan % pengaruh atau elastisitas']
            ]),
            cardKv('2. Elastisitas (Tahap 5)', 'Log-Log Terkontrol', [
              ['Apa yang diukur', '% perubahan Y per +1% biaya X (kumulatif H+0..7)'],
              ['Kontrol aktif', 'Weekday, payday, tgl kembar, promo, harga, tren, iklan MP'],
              ['Syarat tampil', 'n >= 28, df >= 12, Adj R² > 0, & 95% CI']
            ]),
            cardKv('3. Dampak Kausal', 'Eksperimen / Holdout', [
              ['Status saat ini', 'Observasional (belum kausal murni)'],
              ['Pengganggu belum terukur', 'Stok SKU harian historis & aktivitas kompetitor'],
              ['Tindakan lanjutan', 'Uji dengan perubahan budget terisolasi']
            ])
          )
        ));

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Ringkasan Estimasi Elastisitas & Uji Validasi' }), h('p', { class: 'p-sub', text: 'Elastisitas e = +0,25 artinya setiap kenaikan +10% biaya X berasosiasi dengan +2,5% Y. Bila 95% CI melewati nol atau Adj R² <= 0, model ditandai belum konklusif.' }))),
          h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
            h('thead', null, h('tr', null, ['Variabel X -> Y', 'Sampel (n / df)', 'Korelasi H+0', 'Elastisitas (e)', '95% CI', 't-Stat', 'Adj R²', 'Status Validasi'].map(function (t) { return h('th', { text: t }); }))),
            h('tbody', null, models.map(function (m) {
              var stTxt = !m.validated ? ('Belum valid: ' + (m.reason || 'Adj R² <= 0')) : (m.significant ? 'Valid & Signifikan (p<0.05)' : 'Valid • Belum Signifikan (CI lewati 0)');
              var eTxt = m.elasticity == null ? '–' : String(m.elasticity);
              return h('tr', null,
                h('td', null, h('b', { text: m.treatmentLabel + ' -> ' + m.outcomeLabel }), h('span', { class: 'sp-sku-meta', text: m.scopeNote || '' })),
                h('td', { text: m.n ? (f0(m.n) + ' / ' + (m.df != null ? f0(m.df) : '–')) : '0' }),
                h('td', { text: m.correlationH0 == null ? '–' : String(m.correlationH0) }),
                h('td', null, h('b', { class: m.validated && m.significant ? (m.elasticity >= 0 ? 'mi-pos' : 'mi-neg') : '', text: eTxt })),
                h('td', { text: m.ciLow == null ? '–' : '[' + m.ciLow + ', ' + m.ciHigh + ']' }),
                h('td', { text: m.tStat == null ? '–' : String(m.tStat) }),
                h('td', { text: m.adjR2 == null ? '–' : String(m.adjR2) }),
                h('td', null, h('span', { class: m.validated && m.significant ? 'mi-pos' : 'mi-warn', text: stTxt }))
              );
            }))
          ))
        ));

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Detail Faktor Pengganggu & Struktur Lag per Model' }), h('p', { class: 'p-sub', text: 'Menunjukkan komponen lag (H+0, H+1..3, H+4..7), faktor pengganggu yang aktif, dan pengganggu yang belum tersedia.' }))),
          h('div', { class: 'stack' }, models.map(function (m) {
            var lagTxt = m.lagBreakdown
              ? ('H+0: ' + m.lagBreakdown.lag0 + (m.lagBreakdown.lag1_3 != null ? (' • H+1..3: ' + m.lagBreakdown.lag1_3 + ' • H+4..7: ' + m.lagBreakdown.lag4_7) : ''))
              : '–';
            return h('div', { class: 'sp-shop-row', style: 'flex-direction:column;align-items:flex-start;gap:6px' },
              h('div', { style: 'display:flex;justify-content:space-between;width:100%;gap:8px;flex-wrap:wrap' },
                h('b', { text: m.treatmentLabel + ' -> ' + m.outcomeLabel + (m.dateRange ? ' (' + m.dateRange[0] + ' s/d ' + m.dateRange[1] + ')' : '') }),
                h('span', { class: 'mi-pill', text: m.method || 'Log-Log' })
              ),
              h('small', { text: 'Komponen Lag: ' + lagTxt + (m.ridgeLambda ? (' • Ridge λ=' + m.ridgeLambda) : '') }),
              h('small', { text: 'Pengganggu aktif: ' + ((m.activeConfounders && m.activeConfounders.length) ? m.activeConfounders.join(', ') : 'Tidak ada') }),
              (m.skippedConfounders && m.skippedConfounders.length) ? h('small', { style: 'opacity:.78', text: 'Tidak disertakan / keterbatasan: ' + m.skippedConfounders.join('; ') }) : null,
              h('div', { style: 'font-size:13px', text: m.interpretation || m.reason || '' })
            );
          }))
        ));
      } else if (state.tab === 'sim') {
        r.eqBox.hidden = true;
        var E6 = Z.elasticity;
        var S6 = Z.simulator;
        if (!E6 || !S6) {
          setNotice('Modul Elasticity (Tahap 5) atau Budget Simulator (Tahap 6) belum termuat.', true);
          return;
        }

        setNotice('Budget Simulator (Tahap 6): semua estimasi perubahan dihitung hanya dari model Log-Log Distributed Lag (Tahap 5) yang lolos uji validasi (n >= 28, df >= 12, Adj R² > 0). Metrik yang modelnya belum valid otomatis dikunci beserta alasannya dan tidak menampilkan estimasi palsu.', false);
        var resE6 = E6.runAllModels(Z.DATA, { today: today, trafficShop: state.trafficShop, activities: state.activities, controlMpAds: state.controlMpAds });
        var models6 = (resE6 && resE6.models) || [];
        var tStores6 = (resE6 && resE6.maps && resE6.maps.trafficStores) || [];
        var base6 = {
          acqCost: acqCost,
          acqLead: sumCol(acq.kolom, acq.baris, 'lead') || 0,
          acqNet: acqNet,
          trafVis: Number(traf.pengunjung || 0),
          mpNet: mpNet,
          mpCost: mpCost,
          mpAdsCost: sumCol(mp.kolom, mp.baris, 'iklan') || 0,
          crmNet: crmNet,
          crmCost: crmCost
        };

        var simParamsBase = {
          baseline: base6,
          models: models6,
          variantScoped: varScoped,
          trafficStores: tStores6
        };

        var chanSel = h('select', { class: 'sel', 'aria-label': 'Kanal budget yang disimulasikan' },
          h('option', { value: 'acq', text: 'Simulasi Budget Akuisisi / Meta (Full Funnel)', selected: state.simChannel !== 'mp_ads' }),
          h('option', { value: 'mp_ads', text: 'Simulasi Biaya Iklan MP -> Omzet MP (Okt 2026+)', selected: state.simChannel === 'mp_ads' })
        );
        var mpAdsToggle = h('input', { type: 'checkbox', checked: !!state.controlMpAds });
        mpAdsToggle.addEventListener('change', function () { state.controlMpAds = !!mpAdsToggle.checked; renderAll(); });

        var simValLbl = h('b', { text: (state.simPct > 0 ? '+' : '') + state.simPct + '%' });
        var slider = h('input', { type: 'range', class: 'mi-slider', min: '-50', max: '50', step: '1', value: String(state.simPct), 'aria-label': 'Persentase perubahan budget' });
        var presetHost = h('div', { class: 'mi-tabs', style: 'margin-bottom:0' });
        var presetBtns = S6.PRESET_PCTS.map(function (p) {
          var b = h('button', {
            type: 'button', class: 'mi-tab', 'data-pct': String(p),
            'aria-selected': p === state.simPct ? 'true' : 'false',
            text: (p > 0 ? '+' : '') + p + '%'
          });
          b.addEventListener('click', function () {
            state.simPct = p;
            slider.value = String(p);
            refreshSimUI();
          });
          presetHost.appendChild(b);
          return b;
        });

        var simResultHost = h('div', { class: 'stack' });

        function fmtSignedRp(v) {
          if (v == null || !isFinite(v)) return '–';
          return (v > 0 ? '+' : (v < 0 ? '-' : '')) + rpFull(Math.abs(v));
        }
        function fmtSignedNum(v) {
          if (v == null || !isFinite(v)) return '–';
          return (v > 0 ? '+' : (v < 0 ? '-' : '')) + f0(Math.abs(v));
        }
        function fmtSignedPct(v) {
          if (v == null || !isFinite(v)) return '–';
          return (v > 0 ? '+' : '') + f2(v) + '%';
        }
        function outcomeCard(res, isCount) {
          var fmtAbs = isCount ? f0 : rpFull;
          var fmtDelta = isCount ? fmtSignedNum : fmtSignedRp;
          if (!res || !res.available) {
            return cardKv(res ? res.label : 'Metrik', 'Terkunci', [
              ['Status', 'Belum layak disimulasikan'],
              ['Alasan', (res && res.reason) ? res.reason : 'Model belum lolos validasi.']
            ]);
          }
          var badge = res.significant ? ('e=' + res.elasticity + ' • 95% Sig.') : ('e=' + res.elasticity + ' • CI lewati 0');
          var rows = [
            ['Baseline (' + state.days + ' hari)', fmtAbs(res.baseline)],
            ['Estimasi Baru', fmtAbs(res.projected) + ' (' + fmtSignedPct(res.pctDelta) + ')'],
            ['Selisih Proyeksi', fmtDelta(res.delta)],
            ['Rentang 95% CI', fmtAbs(res.projectedLow) + ' s/d ' + fmtAbs(res.projectedHigh)],
            ['Ketidakpastian %', fmtSignedPct(res.pctLow) + ' s/d ' + fmtSignedPct(res.pctHigh)]
          ];
          if (res.scopeWarning) rows.push(['Cakupan Toko', res.scopeWarning]);
          if (res.caveat) rows.push(['Catatan Uji', res.caveat]);
          return cardKv(res.label, badge, rows);
        }

        function refreshSimUI() {
          simValLbl.textContent = (state.simPct > 0 ? '+' : '') + state.simPct + '%';
          presetBtns.forEach(function (b) {
            b.setAttribute('aria-selected', Number(b.getAttribute('data-pct')) === state.simPct ? 'true' : 'false');
          });
          clear(simResultHost);

          if (state.simChannel === 'mp_ads') {
            var mpSim = S6.simulateMpAdsScenario(Object.assign({}, simParamsBase, { pctChange: state.simPct }));
            var bMp = mpSim.budget;
            simResultHost.appendChild(h('div', { class: 'mi-grid3' },
              cardKv('Skenario Biaya Iklan MP', (state.simPct > 0 ? '+' : '') + state.simPct + '%', [
                ['Biaya Iklan MP Aktual', mpSim.hasBaselineCost ? rpFull(bMp.baselineCost) : 'Kosong (Data < Okt 2026)'],
                ['Proyeksi Biaya Iklan', rpFull(bMp.projectedCost || 0)],
                [bMp.costSavings >= 0 ? 'Estimasi Penghematan' : 'Tambahan Biaya', bMp.costSavings >= 0 ? rpFull(bMp.costSavings) : rpFull(Math.abs(bMp.costSavings))]
              ]),
              outcomeCard(mpSim.outcomes.mpNet, false),
              cardKv('Cakupan Skenario MP Ads', 'Okt 2026+', [
                ['Variabel Model', 'Biaya Iklan MP -> Omzet Bersih MP'],
                ['Catatan', 'Model ini tidak mensimulasikan Lead CS, Trafik, atau CRM. Pilih kanal Akuisisi untuk simulasi Full Funnel.']
              ])
            ));
            return;
          }

          var sim = S6.simulateAcqScenario(Object.assign({}, simParamsBase, { pctChange: state.simPct }));
          var bgt = sim.budget;
          var saveLabel = bgt.costSavings >= 0 ? 'Estimasi Penghematan Biaya' : 'Tambahan Kebutuhan Budget';
          var saveVal = bgt.costSavings >= 0 ? rpFull(bgt.costSavings) : ('+' + rpFull(Math.abs(bgt.costSavings)));

          var brandRows;
          if (sim.brandRevenue.available) {
            var br = sim.brandRevenue, mr = sim.mer;
            brandRows = [
              ['Total Omzet Brand Aktual', rpFull(br.baseline)],
              ['Estimasi Omzet Brand Baru', rpFull(br.projected) + ' (' + fmtSignedPct(br.pctDelta) + ')'],
              ['Rentang Ketidakpastian Brand', rpFull(br.projectedLow) + ' s/d ' + rpFull(br.projectedHigh)],
              ['MER Internal Aktual (Biaya÷Omzet)', mr.baselineMerPct != null ? (f2(mr.baselineMerPct) + '% (' + f2(mr.baselineRoasX) + 'x)') : '–'],
              ['Estimasi MER Baru', mr.projectedMerPct != null ? (f2(mr.projectedMerPct) + '% (' + f2(mr.projectedRoasX) + 'x)') : '–'],
              ['Rentang MER (95% CI)', (mr.merLowPct != null ? f2(mr.merLowPct) + '%..' + f2(mr.merHighPct) + '%' : '–')]
            ];
          } else {
            brandRows = [
              ['Status Total Brand & MER', 'Terkunci — mencegah estimasi palsu'],
              ['Alasan', sim.brandRevenue.reason]
            ];
            if (sim.partialRevenue) {
              var pr = sim.partialRevenue;
              brandRows.push(['Subtotal Tervalidasi (' + pr.includedLabels.length + '/3 divisi)', rpFull(pr.baseline) + ' -> ' + rpFull(pr.projected) + ' (' + fmtSignedPct(pr.pctDelta) + ')']);
              brandRows.push(['Divisi Dikecualikan', pr.excludedLabels.join(', ')]);
            }
          }

          simResultHost.appendChild(h('div', { class: 'mi-grid3' },
            cardKv('1. Skenario Budget Akuisisi', (state.simPct > 0 ? '+' : '') + state.simPct + '%', [
              ['Biaya Aktual (' + state.days + ' hari)', rpFull(bgt.baselineCost)],
              ['Proyeksi Biaya Akuisisi Baru', rpFull(bgt.projectedCost)],
              [saveLabel, saveVal],
              ['Total Biaya Brand Baru', rpFull(bgt.projectedBrandCost)]
            ]),
            outcomeCard(sim.outcomes.lead, true),
            outcomeCard(sim.outcomes.trafik, true)
          ));

          simResultHost.appendChild(h('div', { class: 'mi-grid3' },
            outcomeCard(sim.outcomes.acqNet, false),
            outcomeCard(sim.outcomes.mpNet, false),
            outcomeCard(sim.outcomes.crmNet, false)
          ));

          simResultHost.appendChild(h('div', { class: 'mi-grid3' },
            cardKv('7. Total Omzet Brand & MER', sim.brandRevenue.available ? 'Lengkap (3/3 Divisi)' : 'Terkunci / Parsial', brandRows),
            cardKv('8. Ringkasan Kesiapan Model', models6.filter(function (m) { return m.validated; }).length + '/' + models6.length + ' Valid', [
              ['Lead CS', sim.outcomes.lead.available ? (sim.outcomes.lead.significant ? 'Valid & Sig.' : 'Valid (CI lewati 0)') : 'Terkunci'],
              ['Trafik MP', sim.outcomes.trafik.available ? (sim.outcomes.trafik.significant ? 'Valid & Sig.' : 'Valid (CI lewati 0)') : 'Terkunci'],
              ['Omzet Akuisisi', sim.outcomes.acqNet.available ? (sim.outcomes.acqNet.significant ? 'Valid & Sig.' : 'Valid (CI lewati 0)') : 'Terkunci'],
              ['Omzet Marketplace', sim.outcomes.mpNet.available ? (sim.outcomes.mpNet.significant ? 'Valid & Sig.' : 'Valid (CI lewati 0)') : 'Terkunci'],
              ['Omzet CRM', sim.outcomes.crmNet.available ? (sim.outcomes.crmNet.significant ? 'Valid & Sig.' : 'Valid (CI lewati 0)') : 'Terkunci']
            ]),
            h('div', { class: 'mi-card' },
              h('div', { class: 'mi-card-head' }, h('b', { text: '9. Konsultasi AI & Batasan' }), h('span', { class: 'mi-pill', text: 'Custom Gem' })),
              h('p', { class: 'p-sub', style: 'margin:0', text: 'Bawa hasil simulasi tervalidasi beserta ketidakpastian 95% CI dan alasan metrik terkunci ke Custom Gem Gemini pribadi (tanpa klaim palsu).' }),
              h('button', {
                type: 'button', class: 'btn sp-btn-pri',
                onclick: function () {
                  if (typeof Z.openAI !== 'function') return;
                  var parts = ['Simulasi skenario perubahan budget Akuisisi ' + (state.simPct > 0 ? '+' : '') + state.simPct + '% pada periode ' + start + ' s/d ' + end + ' (' + saveLabel + ': ' + saveVal + ').'];
                  [['Lead CS', sim.outcomes.lead], ['Trafik MP', sim.outcomes.trafik], ['Omzet Akuisisi', sim.outcomes.acqNet], ['Omzet MP', sim.outcomes.mpNet], ['Omzet CRM', sim.outcomes.crmNet]].forEach(function (pair) {
                    var o = pair[1];
                    parts.push(o.available
                      ? ('- ' + pair[0] + ': ' + fmtSignedPct(o.pctDelta) + ' (95% CI: ' + fmtSignedPct(o.pctLow) + ' s/d ' + fmtSignedPct(o.pctHigh) + ', e=' + o.elasticity + ')')
                      : ('- ' + pair[0] + ': TERKUNCI (' + o.reason + ')'));
                  });
                  var qTxt = parts.join('\n') + '\n\nBerdasarkan angka tervalidasi dan keterbatasan di atas, apa risiko dan rekomendasi alokasi budget terbaik?';
                  Z.openAI('chat', state.variant, '', [start, end]).then(function () {
                    var ta = document.querySelector('#ai-desk textarea');
                    if (ta) { ta.value = qTxt; ta.dispatchEvent(new Event('input')); ta.focus(); }
                  });
                }
              }, '✦ Tanya Custom Gem tentang Skenario Ini')
            )
          ));

          // Sensitivity Matrix across all presets (-50% .. +50%)
          var matrix = S6.buildScenarioMatrix(simParamsBase);
          function cellOutcome(o, isCount) {
            if (!o || !o.available) return 'Terkunci';
            var main = isCount ? fmtSignedNum(o.delta) : fmtSignedRp(o.delta);
            return main + ' (' + fmtSignedPct(o.pctDelta) + ')';
          }
          simResultHost.appendChild(h('section', { class: 'panel stack' },
            h('div', { class: 'p-head' }, h('div', null,
              h('h2', { text: 'Matriks Sensitivitas Skenario (-50% s/d +50%)' }),
              h('p', { class: 'p-sub', text: 'Klik baris skenario mana saja untuk memindahkan slider ke angka tersebut. Nilai "Terkunci" menandakan model belum lolos validasi Tahap 5.' })
            )),
            h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
              h('thead', null, h('tr', null, ['Skenario', 'Biaya Acq Baru', 'Hemat / Tambah', 'Lead CS', 'Trafik MP', 'Omzet Acq', 'Omzet MP', 'Omzet CRM', 'MER Baru'].map(function (t) { return h('th', { text: t }); }))),
              h('tbody', null, matrix.map(function (row) {
                var isCur = row.pctChange === state.simPct;
                var tr = h('tr', { style: 'cursor:pointer;' + (isCur ? 'background:color-mix(in srgb,var(--z-highlight) 12%,transparent);font-weight:600' : '') },
                  h('td', { text: (row.pctChange > 0 ? '+' : '') + row.pctChange + '%' }),
                  h('td', { text: rpFull(row.budget.projectedCost) }),
                  h('td', { class: row.budget.costSavings >= 0 ? 'mi-pos' : 'mi-neg', text: row.budget.costSavings >= 0 ? ('Hemat ' + rpShort(row.budget.costSavings)) : ('+' + rpShort(Math.abs(row.budget.costSavings))) }),
                  h('td', { text: cellOutcome(row.outcomes.lead, true) }),
                  h('td', { text: cellOutcome(row.outcomes.trafik, true) }),
                  h('td', { text: cellOutcome(row.outcomes.acqNet, false) }),
                  h('td', { text: cellOutcome(row.outcomes.mpNet, false) }),
                  h('td', { text: cellOutcome(row.outcomes.crmNet, false) }),
                  h('td', { text: row.mer.available && row.mer.projectedMerPct != null ? (f2(row.mer.projectedMerPct) + '% (' + f2(row.mer.projectedRoasX) + 'x)') : 'Terkunci' })
                );
                tr.addEventListener('click', function () {
                  state.simPct = row.pctChange;
                  slider.value = String(row.pctChange);
                  refreshSimUI();
                });
                return tr;
              }))
            ))
          ));
        }

        chanSel.addEventListener('change', function (e) {
          state.simChannel = e.target.value || 'acq';
          refreshSimUI();
        });
        slider.addEventListener('input', function () {
          state.simPct = Number(slider.value) || 0;
          refreshSimUI();
        });

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' },
            h('div', null,
              h('h2', { text: 'Simulator Budget Marketing (Tahap 6)' }),
              h('p', { class: 'p-sub', text: 'Baseline periode ' + start + ' s/d ' + end + (varScoped ? ' • Filter varian aktif (' + (Z.VAR_NAME[state.variant] || state.variant) + ')' : ' • Semua varian') + '.' })
            ),
            h('div', { class: 'mi-ctl' },
              chanSel,
              h('label', { style: 'display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer' },
                mpAdsToggle,
                h('span', { text: 'Kontrol Iklan Internal MP' })
              )
            )
          ),
          presetHost,
          h('label', { class: 'ev-field' },
            h('span', null, 'Ubah Budget Skenario: ', simValLbl, ' (-50% s/d +50%)'),
            slider
          )
        ));
        r.body.appendChild(simResultHost);
        refreshSimUI();
      } else if (state.tab === 'mmm') {
        r.eqBox.hidden = true;
        var M7 = Z.mmm;
        if (!M7) {
          setNotice('Modul Marketing Mix Modeling (Tahap 7) belum termuat.', true);
          return;
        }
        setNotice('Marketing Mix Modeling (Tahap 7): memodelkan Adstock (efek bawaan antar hari), Saturasi Hill (Diminishing Returns), Incrementality non-negatif, kontrol Seasonality, Cross-Channel Halo, Time-Series Holdout Validation (tanpa acak), dan Optimasi Budget dalam batas [0,5x..1,8x].', false);

        var mmmRes = M7.runFullMMM(Z.DATA, {
          today: today,
          trafficShop: state.trafficShop,
          activities: state.activities,
          includeMpAds: state.mmmIncludeMpAds,
          budgetMultiplier: 1 + (state.mmmBudgetPct || 0) / 100
        });
        if (!mmmRes) {
          r.body.appendChild(h('section', { class: 'panel stack' }, h('h2', { text: 'MMM Belum Tersedia' }), h('p', { class: 'p-sub', text: 'Data Entry belum termuat.' })));
          return;
        }

        var bMmm = mmmRes.brandMMM || {};
        var mpAdsMmmChk = h('input', { type: 'checkbox', checked: !!state.mmmIncludeMpAds });
        mpAdsMmmChk.addEventListener('change', function () { state.mmmIncludeMpAds = !!mpAdsMmmChk.checked; renderAll(); });

        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' },
            h('div', null,
              h('h2', { text: 'Marketing Mix Modeling & Kelayakan Data (Tahap 7)' }),
              h('p', { class: 'p-sub', text: 'Histori selaras: ' + f0(mmmRes.n) + ' hari kalender (total selaras Acq+MP+CRM: ' + f0(mmmRes.fullAlignedDays) + ' hari, rincian iklan MP: ' + f0(mmmRes.mpAdsCoveredDays) + ' hari).' })
            ),
            h('label', { style: 'display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer' },
              mpAdsMmmChk,
              h('span', { text: 'Sertakan Kanal Iklan MP (3 Kanal, Okt 2026+)' })
            )
          ),
          (!bMmm || !bMmm.n || bMmm.n < 60)
            ? h('p', { class: 'mi-warn', text: (bMmm && bMmm.reason) || 'Histori selaras belum mencapai minimal 60 hari untuk Time-Series Validation MMM.' })
            : h('div', { class: 'mi-grid3' },
              cardKv('1. Time-Series Validation', bMmm.validated ? 'LOLOS OOS' : 'TERKUNCI', [
                ['Split Kronologis', bMmm.trainN + ' train / ' + bMmm.holdoutN + ' holdout'],
                ['Periode Holdout', bMmm.holdoutRange[0] + ' s/d ' + bMmm.holdoutRange[1]],
                ['Train R² / MAPE', (bMmm.metrics.train.r2 != null ? bMmm.metrics.train.r2 : '–') + ' / ' + (bMmm.metrics.train.mape != null ? bMmm.metrics.train.mape + '%' : '–')],
                ['Holdout OOS R²', bMmm.metrics.holdout.r2 == null ? '–' : String(bMmm.metrics.holdout.r2)],
                ['Holdout OOS MAPE', bMmm.metrics.holdout.mape == null ? '–' : bMmm.metrics.holdout.mape + '%'],
                ['Holdout OOS RMSE', bMmm.metrics.holdout.rmse == null ? '–' : rpShort(bMmm.metrics.holdout.rmse)]
              ]),
              cardKv('2. Dekomposisi Incrementality', bMmm.decomposition.paidSharePct + '% Paid', [
                ['Total Omzet Brand (' + bMmm.n + 'h)', rpFull(bMmm.decomposition.totalActual)],
                ['Baseline (Organik & Musiman)', rpFull(bMmm.decomposition.baselineRevenue) + ' (' + bMmm.decomposition.baselineSharePct + '%)'],
                ['Kontribusi Berbayar (MMM)', rpFull(bMmm.decomposition.totalPaidRevenue) + ' (' + bMmm.decomposition.paidSharePct + '%)'],
                ['Rentang Tanggal', bMmm.dateRange[0] + ' s/d ' + bMmm.dateRange[1]]
              ]),
              cardKv('3. Seasonality & Keterbatasan', bMmm.seasonalityControls.length + ' Kontrol', [
                ['Kontrol Musiman Aktif', bMmm.seasonalityControls.join(', ')],
                ['Cakupan Model', bMmm.scopeNote],
                ['Keterbatasan', bMmm.reason || 'Stok harian belum tersedia sebagai seri terpisah; hasil tetap bersifat estimasi model observasional.']
              ])
            )
        ));

        if (bMmm && bMmm.channels && bMmm.channels.length) {
          // Visual Incrementality Share bar
          var dec = bMmm.decomposition;
          var chCols = ['var(--c-ak)', 'var(--c-iklan)', 'var(--c-crm)'];
          r.body.appendChild(h('section', { class: 'panel stack' },
            h('div', { class: 'p-head' }, h('div', null,
              h('h2', { text: 'Adstock, Saturasi & Diminishing Returns per Kanal' }),
              h('p', { class: 'p-sub', text: 'Half-life menunjukkan berapa hari efek iklan bertahan separuhnya; Saturasi menunjukkan seberapa dekat belanja harian terhadap titik jenuh (100%).' })
            )),
            h('div', { style: 'display:flex;height:14px;border-radius:999px;overflow:hidden;border:1px solid var(--line);background:var(--sunk)' },
              [h('div', { style: 'width:' + Math.max(0, dec.baselineSharePct) + '%;background:var(--ink-3)', title: 'Baseline Organik/Musiman: ' + dec.baselineSharePct + '%' })]
                .concat(bMmm.channels.map(function (c, i) {
                  return h('div', { style: 'width:' + Math.max(0, c.incrementalitySharePct) + '%;background:' + chCols[i % chCols.length], title: c.label + ': ' + c.incrementalitySharePct + '%' });
                }))
            ),
            h('div', { class: 'mi-ctl', style: 'font-size:12px' },
              [h('span', { text: '■ Baseline Organik/Musiman (' + dec.baselineSharePct + '%)' })]
                .concat(bMmm.channels.map(function (c, i) {
                  return h('span', { style: 'color:' + chCols[i % chCols.length] + ';font-weight:600', text: '■ ' + c.label + ' (' + c.incrementalitySharePct + '%)' });
                }))
            ),
            h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
              h('thead', null, h('tr', null, ['Kanal', 'Rata² / Hari', 'Total Belanja', 'Adstock (θ / Half-Life)', 'Saturasi Saat Ini', 'Avg ROAS', 'Marginal ROAS', 'Inkremental Omzet'].map(function (t) { return h('th', { text: t }); }))),
              h('tbody', null, bMmm.channels.map(function (c) {
                return h('tr', null,
                  h('td', null, h('b', { text: c.label }), h('span', { class: 'sp-sku-meta', text: 'Hill α=' + c.alpha + ' • K=' + rpShort(c.halfSaturationK) })),
                  h('td', { text: rpFull(c.avgDailySpend) }),
                  h('td', { text: rpShort(c.totalSpend) }),
                  h('td', { text: 'θ=' + c.theta + ' (' + c.halfLifeDays + ' hari)' }),
                  h('td', null, h('span', { class: 'mi-bar' }, h('i', { style: 'width:' + Math.min(100, c.saturationPct) + '%' })), h('b', { text: c.saturationPct + '%' })),
                  h('td', { text: c.avgRoas + 'x' }),
                  h('td', null, h('b', { class: c.marginalRoas >= 1 ? 'mi-pos' : 'mi-warn', text: c.marginalRoas + 'x' })),
                  h('td', { text: rpShort(c.incrementalRevenue) + ' (' + c.incrementalitySharePct + '%)' })
                );
              }))
            ))
          ));

          // Diminishing Returns Curve Table (0.5x .. 1.8x)
          var activeCurves = bMmm.channels.filter(function (c) { return c.beta > 0 && c.curve && c.curve.length; });
          if (activeCurves.length) {
            r.body.appendChild(h('section', { class: 'panel stack' },
              h('div', { class: 'p-head' }, h('div', null,
                h('h2', { text: 'Kurva Diminishing Returns (0,5x s/d 1,8x Belanja Harian)' }),
                h('p', { class: 'p-sub', text: 'Memperlihatkan bagaimana Marginal ROAS (tambahan omzet per Rp1 tambahan) menurun seiring meningkatnya saturasi belanja.' })
              )),
              h('div', { class: 'mi-grid3' }, activeCurves.map(function (c) {
                return h('div', { class: 'mi-card' },
                  h('div', { class: 'mi-card-head' }, h('b', { text: c.label }), h('span', { class: 'mi-pill', text: 'Saturasi 1x: ' + c.saturationPct + '%' })),
                  h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
                    h('thead', null, h('tr', null, ['Skala', 'Belanja/Hari', 'Saturasi', 'mROAS'].map(function (t) { return h('th', { text: t }); }))),
                    h('tbody', null, c.curve.map(function (pt) {
                      return h('tr', { style: pt.mult === 1 ? 'font-weight:700;background:color-mix(in srgb,var(--z-highlight) 10%,transparent)' : '' },
                        h('td', { text: pt.mult + 'x' }),
                        h('td', { text: rpShort(pt.dailySpend) }),
                        h('td', { text: pt.saturationPct + '%' }),
                        h('td', { text: pt.marginalRoas + 'x' })
                      );
                    }))
                  ))
                );
              }))
            ));
          }

          // Cross-Channel Halo Effects
          var haloList = [mmmRes.mpHaloMMM, mmmRes.crmHaloMMM].filter(Boolean);
          r.body.appendChild(h('section', { class: 'panel stack' },
            h('div', { class: 'p-head' }, h('div', null,
              h('h2', { text: 'Cross-Channel Effects (Efek Silang Lintas Divisi)' }),
              h('p', { class: 'p-sub', text: 'Estimasi MMM terpisah pada Omzet Bersih Marketplace dan Omzet CRM untuk mengukur efek halo Akuisisi (terkontrol seasonality & ads internal MP).' })
            )),
            h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
              h('thead', null, h('tr', null, ['Outcome Divisi', 'OOS R²', 'OOS MAPE', 'Baseline Organik/Musiman', 'Efek Kanal Berbayar', 'Status'].map(function (t) { return h('th', { text: t }); }))),
              h('tbody', null, haloList.map(function (hm) {
                var paidTxt = (hm.channels || []).map(function (c) {
                  return c.label + ': ' + rpShort(c.incrementalRevenue) + ' (' + c.incrementalitySharePct + '%, θ=' + c.theta + ')';
                }).join(' • ') || '–';
                return h('tr', null,
                  h('td', null, h('b', { text: hm.outcomeLabel }), h('span', { class: 'sp-sku-meta', text: hm.scopeNote || '' })),
                  h('td', { text: (hm.metrics && hm.metrics.holdout.r2 != null) ? String(hm.metrics.holdout.r2) : '–' }),
                  h('td', { text: (hm.metrics && hm.metrics.holdout.mape != null) ? hm.metrics.holdout.mape + '%' : '–' }),
                  h('td', { text: hm.decomposition ? (rpShort(hm.decomposition.baselineRevenue) + ' (' + hm.decomposition.baselineSharePct + '%)') : '–' }),
                  h('td', { text: paidTxt }),
                  h('td', null, h('span', { class: hm.validated ? 'mi-pos' : 'mi-warn', text: hm.validated ? 'Lolos OOS' : ('Terkunci: ' + (hm.reason || 'OOS R² <= 0')) }))
                );
              }))
            ))
          ));

          // Budget Optimization Panel
          var optSlider = h('input', { type: 'range', class: 'mi-slider', min: '-30', max: '30', step: '5', value: String(state.mmmBudgetPct || 0), 'aria-label': 'Total budget pengubah MMM' });
          var optPctLbl = h('b', { text: (state.mmmBudgetPct > 0 ? '+' : '') + (state.mmmBudgetPct || 0) + '%' });
          var optHost = h('div', { class: 'stack' });

          function renderOptHost() {
            optPctLbl.textContent = (state.mmmBudgetPct > 0 ? '+' : '') + (state.mmmBudgetPct || 0) + '%';
            clear(optHost);
            var opt = M7.optimizeBudget(bMmm, 1 + (state.mmmBudgetPct || 0) / 100);
            if (!opt.available) {
              optHost.appendChild(h('p', { class: 'mi-warn', text: 'Optimasi Budget dikunci: ' + opt.reason }));
              return;
            }
            optHost.appendChild(h('div', { class: 'mi-grid3' },
              cardKv('Target Total Budget (' + bMmm.n + ' hari)', (state.mmmBudgetPct > 0 ? '+' : '') + state.mmmBudgetPct + '%', [
                ['Total Budget Historis', rpFull(opt.currentPeriodBudget)],
                ['Target Total Budget Baru', rpFull(opt.targetPeriodBudget)]
              ]),
              cardKv('Estimasi Dampak Omzet Brand', (opt.revenueUpliftPct >= 0 ? '+' : '') + f2(opt.revenueUpliftPct) + '%', [
                ['Omzet Model Saat Ini', rpFull(opt.currentPredictedRevenue)],
                ['Omzet Setelah Realokasi', rpFull(opt.optimizedPredictedRevenue)],
                ['Selisih Omzet (Uplift)', (opt.revenueUpliftRp >= 0 ? '+' : '-') + rpFull(Math.abs(opt.revenueUpliftRp))]
              ]),
              h('div', { class: 'mi-card' },
                h('div', { class: 'mi-card-head' }, h('b', { text: 'Aturan Keamanan Optimasi' }), h('span', { class: 'mi-pill', text: '[0,5x .. 1,8x]' })),
                h('p', { class: 'p-sub', style: 'margin:0', text: opt.boundsNote }),
                h('button', {
                  type: 'button', class: 'btn sp-btn-pri',
                  onclick: function () {
                    if (typeof Z.openAI !== 'function') return;
                    var lines = [
                      'Hasil Marketing Mix Modeling (Tahap 7) pada ' + bMmm.dateRange[0] + ' s/d ' + bMmm.dateRange[1] + ' (n=' + bMmm.n + ', OOS R²=' + bMmm.metrics.holdout.r2 + ', OOS MAPE=' + bMmm.metrics.holdout.mape + '%):',
                      '- Baseline Organik/Musiman: ' + bMmm.decomposition.baselineSharePct + '% | Paid MMM: ' + bMmm.decomposition.paidSharePct + '%',
                      '- Optimasi Budget (' + (state.mmmBudgetPct > 0 ? '+' : '') + state.mmmBudgetPct + '%): proyeksi uplift ' + (opt.revenueUpliftPct >= 0 ? '+' : '') + f2(opt.revenueUpliftPct) + '% (' + rpFull(opt.revenueUpliftRp) + ').'
                    ].concat(opt.channels.map(function (ch) {
                      return '- ' + ch.label + ': dari ' + rpShort(ch.currentPeriodSpend) + ' (' + ch.currentSharePct + '%, mROAS ' + ch.currentMarginalRoas + 'x) -> rekomendasi ' + rpShort(ch.recommendedPeriodSpend) + ' (' + ch.recommendedSharePct + '%, mROAS ' + ch.recommendedMarginalRoas + 'x, ubah ' + (ch.changePct >= 0 ? '+' : '') + ch.changePct + '%).';
                    }));
                    Z.openAI('chat', 'all', '', bMmm.dateRange).then(function () {
                      var ta = document.querySelector('#ai-desk textarea');
                      if (ta) { ta.value = lines.join('\n') + '\n\nEvaluasi rekomendasi realokasi ini bersama risiko operasional dan batasannya.'; ta.dispatchEvent(new Event('input')); ta.focus(); }
                    });
                  }
                }, '✦ Konsultasi Hasil MMM ke Custom Gem')
              )
            ));
            optHost.appendChild(h('div', { class: 'tscroll' }, h('table', { class: 'wide' },
              h('thead', null, h('tr', null, ['Kanal', 'Belanja Saat Ini (Porsi)', 'Rekomendasi Optimal (Porsi)', 'Perubahan', 'mROAS Awal -> Optimal', 'Saturasi Awal -> Optimal', 'Delta Omzet'].map(function (t) { return h('th', { text: t }); }))),
              h('tbody', null, opt.channels.map(function (c) {
                return h('tr', null,
                  h('td', { text: c.label }),
                  h('td', { text: rpShort(c.currentPeriodSpend) + ' (' + c.currentSharePct + '%)' }),
                  h('td', null, h('b', { text: rpShort(c.recommendedPeriodSpend) + ' (' + c.recommendedSharePct + '%)' })),
                  h('td', null, h('span', { class: c.changePct >= 0 ? 'mi-pos' : 'mi-neg', text: (c.changePct >= 0 ? '+' : '') + c.changePct + '%' })),
                  h('td', { text: c.currentMarginalRoas + 'x -> ' + c.recommendedMarginalRoas + 'x' }),
                  h('td', { text: c.currentSaturationPct + '% -> ' + c.recommendedSaturationPct + '%' }),
                  h('td', { text: (c.expectedIncrementalRevDelta >= 0 ? '+' : '-') + rpShort(Math.abs(c.expectedIncrementalRevDelta)) })
                );
              }))
            )));
          }

          optSlider.addEventListener('input', function () {
            state.mmmBudgetPct = Number(optSlider.value) || 0;
            renderOptHost();
          });

          r.body.appendChild(h('section', { class: 'panel stack' },
            h('div', { class: 'p-head' }, h('div', null,
              h('h2', { text: 'Optimasi Alokasi Budget Berbasis Marginal ROAS' }),
              h('p', { class: 'p-sub', text: 'Menyeimbangkan kembali alokasi ke kanal dengan mROAS lebih tinggi dan saturasi lebih rendah, dibatasi pada rentang [0,5x .. 1,8x].' })
            )),
            h('label', { class: 'ev-field' },
              h('span', null, 'Uji Total Budget Gabungan: ', optPctLbl, ' (-30% s/d +30% dari historis)'),
              optSlider
            ),
            optHost
          ));
          renderOptHost();
        }
      } else if (state.tab === 'activity') {
        r.eqBox.hidden = true;
        setNotice('Riwayat Aktivitas Marketing terhubung ke KV, sheet "Aktivitas Marketing", dan tab "Aktivitas" pada Zymuno AI Knowledge.', false);
        var openActBtn = h('button', {
          type: 'button', class: 'btn sp-btn-pri',
          onclick: function () {
            var btn = document.querySelector('#nav button[data-p="aktivitas"]');
            if (btn) btn.click();
          }
        }, '+ Catat / Kelola Aktivitas & Activity Log →');
        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' },
            h('div', null, h('h2', { text: 'Aktivitas Marketing Tercatat (' + f0(state.activities.length) + ')' }), h('p', { class: 'p-sub', text: 'Menampilkan catatan terbaru. Gunakan editor penuh untuk menambah, mengubah, menghapus, atau melihat Activity Log.' })),
            openActBtn
          ),
          state.activities.length
            ? h('div', { class: 'stack' }, state.activities.slice(0, 10).map(function (a) {
              return h('div', { class: 'sp-shop-row' },
                h('div', { class: 'sp-shop-meta' },
                  h('b', { text: a.activityType + ' (' + a.startDate + (a.endDate && a.endDate !== a.startDate ? ' s/d ' + a.endDate : '') + ')' }),
                  h('small', { text: [a.division, a.marketplace, a.store, a.beforeState ? ('Sebelum: ' + a.beforeState) : '', a.afterState ? ('Sesudah: ' + a.afterState) : ''].filter(Boolean).join(' • ') })
                ),
                h('button', {
                  type: 'button', class: 'btn',
                  onclick: function () {
                    if (typeof Z.openAI === 'function') Z.openAI('chat', 'all', '', [shiftIso(a.startDate, -7), shiftIso(a.endDate || a.startDate, 7) > today ? today : shiftIso(a.endDate || a.startDate, 7)]);
                  }
                }, '✦ Analisis di AI Center')
              );
            }))
            : h('p', { class: 'p-sub', text: 'Belum ada aktivitas marketing tercatat. Klik tombol di kanan atas untuk mencatat aktivitas pertama.' })
        ));
      } else {
        // AI Center submenu
        r.eqBox.hidden = true;
        setNotice('Gunakan AI Center (atau ikon chat melayang di pojok kanan bawah) untuk menyusun prompt berbasis angka Data Entry + Aktivitas, lalu analisis di Custom Gem Gemini pribadi.', false);
        r.body.appendChild(h('section', { class: 'panel stack' },
          h('div', { class: 'p-head' },
            h('div', null, h('h2', { text: 'AI Center — 10 Pertanyaan Manajemen Zymuno' }), h('p', { class: 'p-sub', text: 'Klik salah satu pertanyaan di bawah untuk langsung membuka AI Center pada rentang ' + start + ' s/d ' + end + '.' })),
            h('button', { type: 'button', class: 'btn sp-btn-pri', onclick: function () { if (typeof Z.openAI === 'function') Z.openAI('chat', 'all', '', [start, end]); } }, '✦ Buka AI Center')
          ),
          h('div', { class: 'mi-qgrid' }, MGMT_QUESTIONS.map(function (qText, idx) {
            return h('button', {
              type: 'button', class: 'mi-qbtn',
              text: (idx + 1) + '. ' + qText,
              onclick: function () {
                if (typeof Z.openAI !== 'function') return;
                Z.openAI('chat', 'all', '', [start, end]).then(function () {
                  var ta = document.querySelector('#ai-desk textarea');
                  if (ta) { ta.value = qText; ta.dispatchEvent(new Event('input')); ta.focus(); }
                });
              }
            });
          }))
        ));
      }
    }

    pg.draw = function () { pg.redraws.forEach(function (fn) { fn(); }); };
    pg.render = function () { renderAll(false); };
    return pg;
  })();
  pages['intelligence'] = intelligencePage;
})(window.ZymunoApp);
