/* Pencapaian Zymuno — Halaman Tinjauan Produk */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, f0 = Z.f0, f1 = Z.f1, f2 = Z.f2, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, ui = Z.ui, midx = Z.midx, icon = Z.icon, pageShell = Z.pageShell, fillMonths = Z.fillMonths, setStatus = Z.setStatus, setNotices = Z.setNotices, th = Z.th, money = Z.money, dayTitle = Z.dayTitle, dailyTable = Z.dailyTable, tileEl = Z.tileEl, setTile = Z.setTile, bridgeRow = Z.bridgeRow, stackBlock = Z.stackBlock, minisFill = Z.minisFill, panelEl = Z.panelEl, tablePanel = Z.tablePanel, stackConfig = Z.stackConfig, rpNoPrefix = Z.rpNoPrefix, stackedChart = Z.stackedChart, lineChart = Z.lineChart, legend = Z.legend, pages = Z.pages, kanalName = Z.kanalName, pickStores = Z.pickStores, validStoreKey = Z.validStoreKey, fillStoreSelect = Z.fillStoreSelect, fillChip = Z.fillChip, storeSummary = Z.storeSummary, storeLabelTd = Z.storeLabelTd;

  /* ================= Tinjauan Produk (Hybrid Upload + Trafik / Pesanan) ================= */
  var tpPage = (function () {
    var pg = { id: 'tp', nav: 'tinjauan', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'tinjauan', hidden: true });
    var DEFAULT_TP_STORES = [
      { id: 'zymunoid', name: 'Zymuno.id', kanal: 'shopee', status: 'Mall' },
      { id: 'zymunofit', name: 'Zymuno Fit', kanal: 'shopee', status: 'Non Mall' },
      { id: 'zymunonusantara', name: 'Zymuno Nusantara', kanal: 'shopee', status: 'Non Mall' },
      { id: 'zymunomall', name: 'Zymuno Mall', kanal: 'lazada', status: 'Mall' },
      { id: 'distributorresmizymuno', name: 'Distributor Resmi Zymuno', kanal: 'lazada', status: 'Non Mall' }
    ];
    function tpStoreSource() {
      var stores = (Z.DATA && ((Z.DATA.varian && Z.DATA.varian.stores) || (Z.DATA.iklan && Z.DATA.iklan.stores))) || [];
      return { stores: stores.length ? stores : DEFAULT_TP_STORES };
    }
    Z.createTinjauanUpload = function (pg, u0) {
      var upBox = h('section', { class: 'panel', hidden: true });
      var upStoreSel = h('select', { class: 'sel', 'aria-label': 'Toko data tinjauan produk' });
      var upDate = h('input', { type: 'date', class: 'sel' });
      var busy = false;
      var upInput = h('input', { type: 'file', accept: '.xlsx,.xls,.csv', hidden: true });
      var upDrop = h('div', { class: 'tp-drop', tabindex: '0', role: 'button' },
        h('b', { text: 'Pilih atau seret file Tinjauan Produk (.xlsx / .csv)' }),
        h('span', { text: 'Gunakan ekspor Tinjauan Produk dari Seller Centre. Pertahankan nama file asli agar tanggal terbaca.' }));
      var upStatus = h('div', { class: 'tp-status', hidden: true });
      upBox.appendChild(h('div', { class: 'p-head' },
        h('div', null, h('h2', { text: 'Upload File Tinjauan Produk' }),
          h('p', { class: 'p-sub', text: 'Pilih toko dan unggah laporan harian atau bulanan (custom). Upload ulang akan mengganti data toko pada tanggal yang sama.' }))));
      var upGrid = h('div', { class: 'ev-grid' },
        h('label', { class: 'ev-field' }, h('span', { text: 'Data ini untuk toko apa?' }), upStoreSel),
        h('label', { class: 'ev-field' }, h('span', { text: 'Tanggal harian (jika tidak terdeteksi)' }), upDate),
        h('div', { class: 'ev-field' }, h('span', { text: 'File Tinjauan Produk' }), upDrop, upInput));
      upBox.appendChild(upGrid);
      upBox.appendChild(upStatus);

      function refreshUpStores() {
        var cur = u0.store && u0.store.startsWith('s:') ? u0.store.slice(2) : upStoreSel.value;
        clear(upStoreSel);
        var list = tpStoreSource().stores;
        upStoreSel.appendChild(h('option', { value: '', text: 'Pilih toko' }));
        list.forEach(function (s) {
          upStoreSel.appendChild(h('option', { value: s.id, text: s.name + ' · ' + kanalName(s.kanal) + (s.status ? ' (' + s.status + ')' : ''), selected: s.id === cur }));
        });
      }
      function doUploadFile(file) {
        if (busy || !file || !window.ZymunoHybrid) return;
        var stores = tpStoreSource().stores;
        var st = stores.filter(function (s) { return s.id === upStoreSel.value; })[0];
        upStatus.hidden = false;
        if (!st) { upStatus.textContent = 'Pilih toko sebelum upload.'; upInput.value = ''; return; }
        busy = upStoreSel.disabled = upDate.disabled = true;
        clear(upStatus).appendChild(h('span', { text: 'Memproses "' + file.name + '" untuk ' + st.name + '...' }));
        window.ZymunoHybrid.uploadTinjauanFile(file, st, upDate.value).then(function (res) {
          Z.DATA.tinjauanProduk = res.records;
          if (res.detectedMonths && res.detectedMonths.length) {
            var firstM = res.detectedMonths[res.detectedMonths.length - 1];
            u0.month = firstM;
            u0.store = 's:' + st.id;
            upDate.value = '';
          }
          clear(upStatus);
          var note = res.sheetSynced
            ? 'Berhasil upload ' + res.uploadedCount + ' hari (' + st.name + '). Tersimpan ke Google Drive & sheet Tinjauan Produk (' + res.inserted + ' baru, ' + res.updated + ' diperbarui).'
            : 'Berhasil baca ' + res.uploadedCount + ' hari (' + st.name + '). Tersimpan di browser.' + (res.syncError ? ' Gagal kirim ke Apps Script: ' + res.syncError : ' Atur Web App URL di Hybrid API agar otomatis tersimpan ke Google Drive & Sheet.');
          upStatus.appendChild(h('span', { text: note }));
          if (res.driveFileUrl) upStatus.appendChild(h('a', { href: res.driveFileUrl, target: '_blank', rel: 'noreferrer', text: 'Buka file di Google Drive ↗' }));
          if (res.uploadedDate) upStatus.appendChild(h('span', { text: 'Tanggal data ' + res.uploadedDate + (res.hourly ? ' (penjumlahan per jam, pengunjung bisa terhitung berulang).' : '.') }));
          pg.render();
        }).catch(function (err) {
          clear(upStatus).appendChild(h('span', { class: 'bad', text: 'Gagal membaca file: ' + (err && err.message ? err.message : String(err)) }));
        }).finally(function () { busy = upStoreSel.disabled = upDate.disabled = false; upInput.value = ''; });
      }
      upDrop.addEventListener('click', function () { upInput.click(); });
      upDrop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); upInput.click(); } });
      upDrop.addEventListener('dragover', function (e) { e.preventDefault(); upDrop.classList.add('drag'); });
      upDrop.addEventListener('dragleave', function () { upDrop.classList.remove('drag'); });
      upDrop.addEventListener('drop', function (e) { e.preventDefault(); upDrop.classList.remove('drag'); if (e.dataTransfer.files[0]) doUploadFile(e.dataTransfer.files[0]); });
      upInput.addEventListener('change', function () { if (upInput.files[0]) doUploadFile(upInput.files[0]); });

      var r = pg.r;
      r.upBtn = h('button', { type: 'button', class: 'btn', onclick: function () {
        refreshUpStores();
        u0.upOpen = upBox.hidden;
        upBox.hidden = !u0.upOpen;
      } }, icon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'), pg.id === 'tp' ? 'Upload file' : 'Upload tinjauan');
      r.upBtn.hidden = !!window.ZymunoHybrid?.isReviewerRole?.();
      return { box: upBox, refresh: refreshUpStores };
    };
    var u0 = ui('tp');
    if (u0.seg !== 'trafik' && u0.seg !== 'pesanan') u0.seg = 'trafik';
    u0.store = u0.store || 'all';
    u0.upOpen = null;

    var upload = Z.createTinjauanUpload(pg, u0);
    var upBox = upload.box;
    pageShell(pg, 'Tinjauan Produk', {
      month: true, basis: false,
      segs: [{ key: 'trafik', label: 'Trafik' }, { key: 'pesanan', label: 'Pesanan' }],
      segLabel: 'Kategori indikator',
      extra: function (bar) {
        var r = pg.r;
        r.store = h('select', { class: 'sel', 'aria-label': 'Toko' });
        r.store.addEventListener('change', function (e) { ui('tp').store = e.target.value; pg.render(); });
        r.chip = h('span', { class: 'chip' });
        bar.appendChild(r.store);
        bar.appendChild(r.chip);
        bar.appendChild(r.upBtn);
      }
    });
    var r = pg.r;
    r.notices.parentNode.insertBefore(upBox, r.notices.nextSibling);
    r.minis = h('dl', { class: 'minis' });
    r.pStore = tablePanel(pg, 'Store', 'Per toko');
    r.content.appendChild(h('div', { class: 'stack' },
      h('section', { class: 'eq', 'aria-label': 'Ringkasan tinjauan produk' }, tileEl(pg, 'Biaya'), tileEl(pg, 'Omzet', '·'), tileEl(pg, 'Cac', '=')),
      r.minis,
      panelEl(pg, 'Main', 'Tren harian'),
      h('div', { class: 'grid2' }, panelEl(pg, 'Left', 'Grafik pendukung'), panelEl(pg, 'Right', 'Tingkat konversi harian')),
      r.pStore,
      tablePanel(pg, 'Months', 'Antar bulan'),
      tablePanel(pg, 'Daily', 'Data harian')));

    function tpRecords() {
      var list = (Z.DATA && Z.DATA.tinjauanProduk) || [];
      if (!list.length && window.ZymunoHybrid) list = window.ZymunoHybrid.getTinjauanLocal();
      return list;
    }
    var MONTH_NAMES_TP = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    function tpMonths(recs) {
      var seen = {};
      recs.forEach(function (x) {
        var m = String(x.month || x.date || '').slice(0, 7);
        if (!m || seen[m]) return;
        var y = +m.slice(0, 4), mn = +m.slice(5, 7);
        if (!y || !mn) return;
        seen[m] = { key: m, year: y, month: mn, label: (MONTH_NAMES_TP[mn - 1] || m) + ' ' + y, daysInMonth: new Date(y, mn, 0).getDate() };
      });
      return Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return midx(b) - midx(a); });
    }
    function tpRowsFor(recs, mKey, selIds, upTo) {
      var targetMonth = String(mKey || '').slice(0, 7);
      var byDay = {};
      recs.forEach(function (x) {
        if (String(x.month || x.date || '').slice(0, 7) !== targetMonth) return;
        if (selIds && selIds.indexOf(x.storeId) < 0) return;
        var d = +String(x.date || '').slice(8, 10);
        if (!(d >= 1 && d <= 31) || (upTo != null && d > upTo)) return;
        var o = byDay[d] || (byDay[d] = {
          d: d, n: 0,
          pengunjungProduk: 0, halamanDilihat: 0, produkDikunjungi: 0, melihatTanpaMembeli: 0,
          klikPencarian: 0, suka: 0, pengunjungKeranjang: 0, produkKeranjang: 0,
          pembeliDibuat: 0, produkDibuat: 0, skuDipesan: 0, penjualanDibuat: 0,
          pembeliSiapDikirim: 0, produkSiapDikirim: 0, skuSiapDikirim: 0, penjualanSiapDikirim: 0
        });
        o.n++;
        o.pengunjungProduk += x.pengunjungProduk || 0;
        o.halamanDilihat += x.halamanDilihat || 0;
        o.produkDikunjungi += x.produkDikunjungi || 0;
        o.melihatTanpaMembeli += x.melihatTanpaMembeli || 0;
        o.klikPencarian += x.klikPencarian || 0;
        o.suka += x.suka || 0;
        o.pengunjungKeranjang += x.pengunjungKeranjang || 0;
        o.produkKeranjang += x.produkKeranjang || 0;
        o.pembeliDibuat += x.pembeliDibuat || 0;
        o.produkDibuat += x.produkDibuat || 0;
        o.skuDipesan += x.skuDipesan || 0;
        o.penjualanDibuat += x.penjualanDibuat || 0;
        o.pembeliSiapDikirim += x.pembeliSiapDikirim || 0;
        o.produkSiapDikirim += x.produkSiapDikirim || 0;
        o.skuSiapDikirim += x.skuSiapDikirim || 0;
        o.penjualanSiapDikirim += x.penjualanSiapDikirim || 0;
      });
      return Object.keys(byDay).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return tpDerive(byDay[d]); });
    }
    function tpDerive(o) {
      o.avgProdDikunjungi = o.n > 0 ? o.produkDikunjungi / o.n : 0;
      o.avgSkuDipesan = o.n > 0 ? o.skuDipesan / o.n : 0;
      o.avgSkuSiap = o.n > 0 ? o.skuSiapDikirim / o.n : 0;
      o.tingkatTanpaMembeli = o.pengunjungProduk > 0 ? o.melihatTanpaMembeli / o.pengunjungProduk : null;
      o.tingkatKeranjang = o.pengunjungProduk > 0 ? o.pengunjungKeranjang / o.pengunjungProduk : null;
      o.viewsPerVisitor = o.pengunjungProduk > 0 ? o.halamanDilihat / o.pengunjungProduk : null;
      o.konversiDibuat = o.pengunjungProduk > 0 ? o.pembeliDibuat / o.pengunjungProduk : null;
      o.konversiSiapDikirim = o.pengunjungProduk > 0 ? o.pembeliSiapDikirim / o.pengunjungProduk : null;
      o.rasioSiapVsDibuat = o.pembeliDibuat > 0 ? o.pembeliSiapDikirim / o.pembeliDibuat : null;
      o.aovSiap = o.pembeliSiapDikirim > 0 ? o.penjualanSiapDikirim / o.pembeliSiapDikirim : null;
      o.lainnyaPengunjung = Math.max(0, o.pengunjungProduk - o.pengunjungKeranjang - o.melihatTanpaMembeli);
      return o;
    }
    function tpSum(rows) {
      var S = {
        n: rows.length, pengunjungProduk: 0, halamanDilihat: 0, produkDikunjungi: 0, melihatTanpaMembeli: 0,
        klikPencarian: 0, suka: 0, pengunjungKeranjang: 0, produkKeranjang: 0,
        pembeliDibuat: 0, produkDibuat: 0, skuDipesan: 0, penjualanDibuat: 0,
        pembeliSiapDikirim: 0, produkSiapDikirim: 0, skuSiapDikirim: 0, penjualanSiapDikirim: 0
      };
      var nRec = 0;
      rows.forEach(function (r) {
        nRec += r.n || 1;
        S.pengunjungProduk += r.pengunjungProduk; S.halamanDilihat += r.halamanDilihat;
        S.produkDikunjungi += r.produkDikunjungi; S.melihatTanpaMembeli += r.melihatTanpaMembeli;
        S.klikPencarian += r.klikPencarian; S.suka += r.suka;
        S.pengunjungKeranjang += r.pengunjungKeranjang; S.produkKeranjang += r.produkKeranjang;
        S.pembeliDibuat += r.pembeliDibuat; S.produkDibuat += r.produkDibuat;
        S.skuDipesan += r.skuDipesan; S.penjualanDibuat += r.penjualanDibuat;
        S.pembeliSiapDikirim += r.pembeliSiapDikirim; S.produkSiapDikirim += r.produkSiapDikirim;
        S.skuSiapDikirim += r.skuSiapDikirim; S.penjualanSiapDikirim += r.penjualanSiapDikirim;
      });
      S.n = nRec || rows.length;
      return tpDerive(S);
    }
    function tpPrevMonth(months, m) {
      var ix = months.indexOf(m);
      var p = ix >= 0 ? months[ix + 1] : null;
      return p && midx(p) === midx(m) - 1 ? p : null;
    }
    function tpGrowRow(el, text, cls) {
      clear(el);
      if (!text) { el.hidden = true; return; }
      el.hidden = false;
      el.appendChild(h('b', { class: cls || null, text: text.head }));
      el.appendChild(document.createTextNode(' ' + text.tail));
    }

    pg.draw = function () { pg.redraws.forEach(function (fn) { fn(); }); };
    pg.render = function () {
      upload.refresh();
      var recs = tpRecords();
      if (u0.upOpen === null) upBox.hidden = r.upBtn.hidden || recs.length > 0;
      else upBox.hidden = !u0.upOpen;

      var src = tpStoreSource();
      var u = ui('tp');
      u.store = validStoreKey(src, u.store);
      fillStoreSelect(r.store, src, u.store);
      fillChip(r.chip, src, u.store);
      r.seg.set(u.seg);
      var sel = pickStores(src, u.store);
      var selIds = sel.map(function (s) { return s.id; });
      var months = tpMonths(recs);

      r.error.hidden = true;
      setNotices(pg, []);
      if (!months.length) {
        clear(r.month);
        r.month.appendChild(h('option', { value: '', text: 'Belum ada data' }));
        r.sub.textContent = 'Belum ada file Tinjauan Produk yang diunggah.';
        setStatus(pg, true, 'Unggah file Excel/CSV Tinjauan Produk terlebih dahulu di panel atas.');
        r.content.hidden = true; r.empty.hidden = false;
        r.empty.textContent = 'Belum ada data Tinjauan Produk. Pilih toko dan upload file .xlsx / .csv di atas.';
        pg.redraws = [];
        return;
      }
      if (!months.some(function (m) { return m.key === u.month; })) u.month = months[0].key;
      fillMonths(r.month, months, u.month);
      var m = months.filter(function (x) { return x.key === u.month; })[0];
      var rows = tpRowsFor(recs, m.key, selIds);
      var lastDay = rows.length ? rows[rows.length - 1].d : 0;
      m.lastDay = lastDay;
      r.sub.textContent = m.label + ', ' + storeSummary(src, u.store) + ', indikator ' + (u.seg === 'trafik' ? 'Trafik' : 'Pesanan');
      setStatus(pg, lastDay < m.daysInMonth, lastDay >= m.daysInMonth ? 'Data terisi sebulan penuh.' : (lastDay > 0 ? 'Data terisi sampai tgl ' + lastDay + ' ' + m.label.split(' ')[0] + '.' : 'Belum ada data untuk filter toko ini.'));
      if (!rows.length) {
        r.content.hidden = true; r.empty.hidden = false;
        r.empty.textContent = 'Belum ada data Tinjauan Produk untuk ' + storeSummary(src, u.store) + ' di ' + m.label + '.';
        pg.redraws = [];
        return;
      }
      r.empty.hidden = true; r.content.hidden = false;

      var S = tpSum(rows);
      var pm = tpPrevMonth(months, m);
      var complete = lastDay >= m.daysInMonth;
      var limitPrev = pm ? (complete ? pm.daysInMonth : Math.min(lastDay, pm.daysInMonth)) : 0;
      var pRows = pm ? tpRowsFor(recs, pm.key, selIds, limitPrev) : [];
      var PS = pRows.length ? tpSum(pRows) : null;
      var prevLbl = pm ? (complete ? pm.label.split(' ')[0] : pm.label.split(' ')[0] + ' tgl 1–' + limitPrev) : '';

      var fmtCmp = function (cur, prv, baseTxt, goodUp, isPoin) {
        if (prv == null || (!isPoin && !(prv > 0)) || cur == null) return null;
        var d = isPoin ? (cur - prv) * 100 : (cur / prv - 1);
        var mag = Math.abs(isPoin ? d : d * 100);
        var same = mag < 0.05;
        return {
          head: same ? 'Sama' : (d > 0 ? '▲ Naik ' : '▼ Turun ') + f1(mag) + (isPoin ? ' poin' : '%'),
          tail: (same ? 'dengan ' : 'dari ') + prevLbl + ' (' + baseTxt + ')',
          cls: same ? '' : ((goodUp ? d > 0 : d < 0) ? 'good' : 'bad')
        };
      };

      var isTrafik = u.seg === 'trafik';
      var dayMap = {}; rows.forEach(function (x) { dayMap[x.d] = x; });

      if (isTrafik) {
        setTile(pg, 'Biaya', 'Pengunjung produk', f0(S.pengunjungProduk), 'Rata-rata ' + f1(S.avgProdDikunjungi) + ' produk dikunjungi/hari');
        var d1 = clear(r.dBiaya);
        d1.appendChild(stackBlock('Sebaran pengunjung', [
          { name: 'Masuk keranjang', value: S.pengunjungKeranjang, text: f0(S.pengunjungKeranjang), sub: S.pengunjungProduk > 0 ? pct(S.pengunjungKeranjang / S.pengunjungProduk) : '–', color: 'var(--c-platform)' },
          { name: 'Tanpa membeli', value: S.melihatTanpaMembeli, text: f0(S.melihatTanpaMembeli), sub: pct(S.tingkatTanpaMembeli), color: 'var(--c-iklan)' },
          { name: 'Lainnya / bertransaksi', value: S.lainnyaPengunjung, text: f0(S.lainnyaPengunjung), sub: S.pengunjungProduk > 0 ? pct(S.lainnyaPengunjung / S.pengunjungProduk) : '–', color: 'var(--c-bersih)' }
        ]));
        setTile(pg, 'Omzet', 'Halaman dilihat', f0(S.halamanDilihat), S.viewsPerVisitor != null ? f2(S.viewsPerVisitor) + ' halaman / pengunjung' : '–');
        var d2 = clear(r.dOmzet);
        d2.appendChild(h('ul', { class: 'rows' },
          bridgeRow('Klik pencarian', f0(S.klikPencarian), '', 'var(--c-bersih)'),
          bridgeRow('Suka (Likes)', f0(S.suka), '', 'var(--c-nonik)')));
        setTile(pg, 'Cac', 'Konversi keranjang', pct(S.tingkatKeranjang, 2), 'Pembeli keranjang ÷ pengunjung produk');
        var d3 = clear(r.dCac);
        d3.appendChild(h('p', { class: 'cac-line', text: S.tingkatKeranjang != null ? 'Dari tiap 100 pengunjung, ' + f1(S.tingkatKeranjang * 100) + ' orang menambahkan produk ke keranjang.' : 'Belum ada data pengunjung.' }));

        var c1 = PS ? fmtCmp(S.pengunjungProduk, PS.pengunjungProduk, f0(PS.pengunjungProduk), true, false) : null;
        var c2 = PS ? fmtCmp(S.halamanDilihat, PS.halamanDilihat, f0(PS.halamanDilihat), true, false) : null;
        var c3 = PS ? fmtCmp(S.tingkatKeranjang, PS.tingkatKeranjang, pct(PS.tingkatKeranjang, 2), true, true) : null;
        tpGrowRow(r.gBiaya, c1, c1 && c1.cls); tpGrowRow(r.gOmzet, c2, c2 && c2.cls); tpGrowRow(r.gCac, c3, c3 && c3.cls);

        minisFill(r.minis, [
          ['Pembeli ke keranjang', f0(S.pengunjungKeranjang)],
          ['Produk ke keranjang', f0(S.produkKeranjang)],
          ['Tanpa membeli', f0(S.melihatTanpaMembeli)],
          ['Tingkat tanpa membeli', pct(S.tingkatTanpaMembeli, 2)]
        ]);

        var cfgMain = stackConfig(m, rows, [
          { color: 'var(--c-platform)', label: 'Masuk keranjang', val: function (x) { return x.pengunjungKeranjang; } },
          { color: 'var(--c-iklan)', label: 'Tanpa membeli', val: function (x) { return x.melihatTanpaMembeli; } },
          { color: 'var(--c-bersih)', label: 'Lainnya', val: function (x) { return x.lainnyaPengunjung; } }
        ], { last: lastDay, height: 260, aria: 'Pengunjung produk harian', foot: function (x) { return [{ label: 'Total pengunjung', value: f0(x.pengunjungProduk) }]; } });
        cfgMain.fmtTick = function (v) { return f0(v); };
        var origTip = cfgMain.tip;
        cfgMain.tip = function (d) {
          var t = origTip(d);
          t.rows.forEach(function (rw, ix) { rw.value = f0([dayMap[d].pengunjungKeranjang, dayMap[d].melihatTanpaMembeli, dayMap[d].lainnyaPengunjung][ix]); });
          return t;
        };
        legend(r.lgMain, [{ color: 'var(--c-platform)', label: 'Masuk keranjang' }, { color: 'var(--c-iklan)', label: 'Tanpa membeli' }, { color: 'var(--c-bersih)', label: 'Lainnya' }]);
        r.sMain.textContent = 'Tinggi batang adalah jumlah pengunjung produk harian.';

        var maxDl = Math.max.apply(null, rows.map(function (x) { return x.halamanDilihat; }).concat([1]));
        var cfgLeft = {
          n: m.daysInMonth, last: lastDay, max: maxDl, height: 240, fmtTick: function (v) { return f0(v); }, aria: 'Halaman dilihat harian',
          lines: [{ color: 'var(--c-bersih)', value: function (d) { return dayMap[d] ? dayMap[d].halamanDilihat : null; } }],
          has: function (d) { return !!dayMap[d]; },
          tip: function (d) { var x = dayMap[d]; return { title: dayTitle(m, d), rows: [{ color: 'var(--c-bersih)', label: 'Halaman dilihat', value: f0(x.halamanDilihat) }], foot: [{ label: 'Klik pencarian', value: f0(x.klikPencarian) }, { label: 'Suka', value: f0(x.suka) }] }; }
        };
        r.sLeft.textContent = 'Jumlah halaman produk dilihat per hari.'; clear(r.lgLeft);

        var maxCr = Math.max.apply(null, rows.map(function (x) { return x.tingkatKeranjang || 0; }).concat([0.1]));
        var cfgRight = {
          n: m.daysInMonth, last: lastDay, max: maxCr, height: 240, fmtTick: function (v) { return pct(v, 0); }, aria: 'Konversi keranjang harian',
          lines: [{ color: 'var(--c-platform)', value: function (d) { return dayMap[d] ? dayMap[d].tingkatKeranjang : null; } }],
          refs: S.tingkatKeranjang != null ? [{ v: S.tingkatKeranjang, label: 'Rata-rata ' + pct(S.tingkatKeranjang, 1), side: 'right' }] : [],
          has: function (d) { return !!(dayMap[d] && dayMap[d].tingkatKeranjang != null); },
          tip: function (d) { var x = dayMap[d]; return { title: dayTitle(m, d), rows: [{ color: 'var(--c-platform)', label: 'CR keranjang', value: pct(x.tingkatKeranjang, 2) }, { color: 'var(--c-iklan)', label: 'Tanpa membeli', value: pct(x.tingkatTanpaMembeli, 2) }] }; }
        };
        r.sRight.textContent = 'Persentase pengunjung yang memasukkan produk ke keranjang.'; clear(r.lgRight);

        pg.redraws = [function () { stackedChart(r.chMain, cfgMain); }, function () { lineChart(r.chLeft, cfgLeft); }, function () { lineChart(r.chRight, cfgRight); }];
      } else {
        setTile(pg, 'Biaya', 'Penjualan (dibuat)', rpShort(S.penjualanDibuat), rpFull(S.penjualanDibuat));
        clear(r.dBiaya).appendChild(h('ul', { class: 'rows' },
          bridgeRow('Total pembeli (dibuat)', f0(S.pembeliDibuat), '', 'var(--c-bersih)'),
          bridgeRow('Produk (pesanan dibuat)', f0(S.produkDibuat), '', 'var(--c-iklan)'),
          bridgeRow('Rata-rata SKU dipesan', f1(S.avgSkuDipesan), 'produk/hari', null)));

        setTile(pg, 'Omzet', 'Penjualan (siap dikirim)', rpShort(S.penjualanSiapDikirim), rpFull(S.penjualanSiapDikirim));
        clear(r.dOmzet).appendChild(h('ul', { class: 'rows' },
          bridgeRow('Pembeli (siap dikirim)', f0(S.pembeliSiapDikirim), '', 'var(--c-platform)'),
          bridgeRow('Produk (siap dikirim)', f0(S.produkSiapDikirim), '', 'var(--c-cac)'),
          bridgeRow('AOV siap dikirim', S.aovSiap != null ? rpShort(S.aovSiap) : '–', '', null)));

        setTile(pg, 'Cac', 'Konversi siap dikirim', pct(S.konversiSiapDikirim, 2), 'Pembeli siap dikirim ÷ pengunjung produk');
        clear(r.dCac).appendChild(h('ul', { class: 'rows' },
          bridgeRow('Konversi dibuat', pct(S.konversiDibuat, 2), '', 'var(--c-bersih)'),
          bridgeRow('Siap dikirim ÷ dibuat', pct(S.rasioSiapVsDibuat, 2), '', 'var(--c-platform)')));

        var o1 = PS ? fmtCmp(S.penjualanDibuat, PS.penjualanDibuat, rpShort(PS.penjualanDibuat), true, false) : null;
        var o2 = PS ? fmtCmp(S.penjualanSiapDikirim, PS.penjualanSiapDikirim, rpShort(PS.penjualanSiapDikirim), true, false) : null;
        var o3 = PS ? fmtCmp(S.konversiSiapDikirim, PS.konversiSiapDikirim, pct(PS.konversiSiapDikirim, 2), true, true) : null;
        tpGrowRow(r.gBiaya, o1, o1 && o1.cls); tpGrowRow(r.gOmzet, o2, o2 && o2.cls); tpGrowRow(r.gCac, o3, o3 && o3.cls);

        minisFill(r.minis, [
          ['Pembeli dibuat', f0(S.pembeliDibuat)],
          ['Pembeli siap dikirim', f0(S.pembeliSiapDikirim)],
          ['AOV siap dikirim', S.aovSiap != null ? rpShort(S.aovSiap) : '–'],
          ['Siap dikirim ÷ dibuat', pct(S.rasioSiapVsDibuat, 2)]
        ]);

        var cfgPMain = stackConfig(m, rows, [
          { color: 'var(--c-platform)', label: 'Penjualan siap dikirim', val: function (x) { return x.penjualanSiapDikirim; } },
          { color: 'var(--c-retur)', label: 'Selisih belum siap / batal', val: function (x) { return Math.max(0, x.penjualanDibuat - x.penjualanSiapDikirim); } }
        ], { last: lastDay, height: 260, aria: 'Penjualan pesanan harian', foot: function (x) { return [{ label: 'Penjualan dibuat', value: rpFull(x.penjualanDibuat) }, { label: 'Siap dikirim', value: rpFull(x.penjualanSiapDikirim) }]; } });
        legend(r.lgMain, [{ color: 'var(--c-platform)', label: 'Siap dikirim' }, { color: 'var(--c-retur)', label: 'Selisih dr dibuat' }]);
        r.sMain.textContent = 'Total tinggi batang adalah penjualan pesanan dibuat.';

        var maxPb = Math.max.apply(null, rows.map(function (x) { return Math.max(x.pembeliDibuat, x.pembeliSiapDikirim); }).concat([1]));
        var cfgPLeft = {
          n: m.daysInMonth, last: lastDay, max: maxPb, height: 240, fmtTick: function (v) { return f0(v); }, aria: 'Pembeli pesanan harian',
          lines: [
            { color: 'var(--c-bersih)', value: function (d) { return dayMap[d] ? dayMap[d].pembeliDibuat : null; } },
            { color: 'var(--c-platform)', value: function (d) { return dayMap[d] ? dayMap[d].pembeliSiapDikirim : null; } }
          ],
          has: function (d) { return !!dayMap[d]; },
          tip: function (d) { var x = dayMap[d]; return { title: dayTitle(m, d), rows: [{ color: 'var(--c-bersih)', label: 'Pembeli dibuat', value: f0(x.pembeliDibuat) }, { color: 'var(--c-platform)', label: 'Siap dikirim', value: f0(x.pembeliSiapDikirim) }] }; }
        };
        legend(r.lgLeft, [{ color: 'var(--c-bersih)', label: 'Dibuat' }, { color: 'var(--c-platform)', label: 'Siap dikirim' }]);
        r.sLeft.textContent = 'Jumlah pembeli pesanan dibuat vs siap dikirim.';

        var maxCvr = Math.max.apply(null, rows.map(function (x) { return Math.max(x.konversiDibuat || 0, x.konversiSiapDikirim || 0); }).concat([0.1]));
        var cfgPRight = {
          n: m.daysInMonth, last: lastDay, max: maxCvr, height: 240, fmtTick: function (v) { return pct(v, 0); }, aria: 'Konversi pesanan harian',
          lines: [
            { color: 'var(--c-bersih)', value: function (d) { return dayMap[d] ? dayMap[d].konversiDibuat : null; } },
            { color: 'var(--c-cac)', value: function (d) { return dayMap[d] ? dayMap[d].konversiSiapDikirim : null; } }
          ],
          refs: S.konversiSiapDikirim != null ? [{ v: S.konversiSiapDikirim, label: 'Rata-rata siap kirim ' + pct(S.konversiSiapDikirim, 1), side: 'right' }] : [],
          has: function (d) { return !!(dayMap[d] && dayMap[d].konversiSiapDikirim != null); },
          tip: function (d) { var x = dayMap[d]; return { title: dayTitle(m, d), rows: [{ color: 'var(--c-bersih)', label: 'Konv. dibuat', value: pct(x.konversiDibuat, 2) }, { color: 'var(--c-cac)', label: 'Konv. siap dikirim', value: pct(x.konversiSiapDikirim, 2) }], foot: [{ label: 'Siap ÷ dibuat', value: pct(x.rasioSiapVsDibuat, 2) }] }; }
        };
        legend(r.lgRight, [{ color: 'var(--c-bersih)', label: 'Konv. dibuat' }, { color: 'var(--c-cac)', label: 'Siap dikirim' }]);
        r.sRight.textContent = 'Tingkat konversi pesanan dari pengunjung produk.';

        pg.redraws = [function () { stackedChart(r.chMain, cfgPMain); }, function () { lineChart(r.chLeft, cfgPLeft); }, function () { lineChart(r.chRight, cfgPRight); }];
      }
      if (!r.content.hidden && !pg.el.hidden) pg.draw();

      var activeStores = sel.map(function (s) {
        var sr = tpRowsFor(recs, m.key, [s.id]);
        return { s: s, rows: sr, X: tpSum(sr) };
      }).filter(function (x) { return x.rows.length > 0; });
      r.pStore.hidden = activeStores.length < 2;
      if (activeStores.length >= 2) {
        r.sStore.textContent = m.label + ' — perbandingan indikator ' + (isTrafik ? 'Trafik' : 'Pesanan') + ' per toko.';
        var shHeads = isTrafik
          ? ['Toko', 'Hari', 'Pengunjung', 'Dilihat', 'Masuk keranjang', 'CR keranjang', 'Tanpa membeli', 'Klik cari', 'Suka']
          : ['Toko', 'Hari', 'Pembeli dibuat', 'Penjualan dibuat', 'CR dibuat', 'Pembeli siap', 'Penjualan siap', 'CR siap', 'Siap ÷ dibuat'];
        var shBody = h('tbody', null, activeStores.map(function (x) {
          var X = x.X;
          return h('tr', null, storeLabelTd(x.s), h('td', { text: f0(x.rows.length) }),
            isTrafik
              ? [h('td', { text: f0(X.pengunjungProduk) }), h('td', { text: f0(X.halamanDilihat) }), h('td', { text: f0(X.pengunjungKeranjang) }), h('td', { text: pct(X.tingkatKeranjang, 2) }), h('td', { text: pct(X.tingkatTanpaMembeli, 2) }), h('td', { text: f0(X.klikPencarian) }), h('td', { text: f0(X.suka) })]
              : [h('td', { text: f0(X.pembeliDibuat) }), h('td', { text: money(X.penjualanDibuat) }), h('td', { text: pct(X.konversiDibuat, 2) }), h('td', { text: f0(X.pembeliSiapDikirim) }), h('td', { text: money(X.penjualanSiapDikirim) }), h('td', { text: pct(X.konversiSiapDikirim, 2) }), h('td', { text: pct(X.rasioSiapVsDibuat, 2) })]);
        }));
        clear(r.tStore).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, shHeads.map(function (t) { return th(t); }))), shBody));
      }

      r.sMonths.textContent = storeSummary(src, u.store) + '. Bulan berjalan dibandingkan pada rentang tanggal yang sama.';
      var mHeads = isTrafik
        ? ['Bulan', 'Pengunjung', 'Halaman dilihat', 'Masuk keranjang', 'CR keranjang', 'Tanpa membeli']
        : ['Bulan', 'Pembeli dibuat', 'Penjualan dibuat', 'Pembeli siap', 'Penjualan siap', 'CR siap', 'Siap ÷ dibuat'];
      var mBody = h('tbody', null, months.map(function (mm) {
        var mr = tpRowsFor(recs, mm.key, selIds);
        var M = tpSum(mr);
        var ld = mr.length ? mr[mr.length - 1].d : 0;
        return h('tr', { class: mm.key === m.key ? 'cur' : null },
          h('td', null, mm.label, ld > 0 && ld < mm.daysInMonth ? h('small', { text: 'sampai tgl ' + ld }) : null),
          !mr.length ? mHeads.slice(1).map(function () { return h('td', { text: '–', class: 'muted' }); })
            : isTrafik
              ? [h('td', { text: f0(M.pengunjungProduk) }), h('td', { text: f0(M.halamanDilihat) }), h('td', { text: f0(M.pengunjungKeranjang) }), h('td', { text: pct(M.tingkatKeranjang, 2) }), h('td', { text: pct(M.tingkatTanpaMembeli, 2) })]
              : [h('td', { text: f0(M.pembeliDibuat) }), h('td', { text: money(M.penjualanDibuat) }), h('td', { text: f0(M.pembeliSiapDikirim) }), h('td', { text: money(M.penjualanSiapDikirim) }), h('td', { text: pct(M.konversiSiapDikirim, 2) }), h('td', { text: pct(M.rasioSiapVsDibuat, 2) })]);
      }));
      clear(r.tMonths).appendChild(h('table', { class: 'narrow wide' }, h('thead', null, h('tr', null, mHeads.map(function (t) { return th(t); }))), mBody));

      r.sDaily.textContent = (isTrafik ? 'Indikator trafik harian' : 'Indikator pesanan harian') + ', sampai tgl ' + lastDay + '. Klik judul kolom untuk mengurutkan.';
      var dCols = isTrafik
        ? [
            { k: 'd', t: 'Tgl' },
            { k: 'pengunjungProduk', t: 'Pengunjung', f: f0 },
            { k: 'halamanDilihat', t: 'Dilihat', f: f0 },
            { k: 'avgProdDikunjungi', t: 'Prod. dikunjungi', f: function (v) { return f1(v); } },
            { k: 'melihatTanpaMembeli', t: 'Tanpa beli', f: f0 },
            { k: 'tingkatTanpaMembeli', t: '% Tanpa beli', f: function (v) { return pct(v, 2); } },
            { k: 'klikPencarian', t: 'Klik cari', f: f0 },
            { k: 'suka', t: 'Suka', f: f0 },
            { k: 'pengunjungKeranjang', t: 'Pembeli keranjang', f: f0 },
            { k: 'produkKeranjang', t: 'Prod. keranjang', f: f0 },
            { k: 'tingkatKeranjang', t: '% Keranjang', f: function (v) { return pct(v, 2); } }
          ]
        : [
            { k: 'd', t: 'Tgl' },
            { k: 'pembeliDibuat', t: 'Pembeli dibuat', f: f0 },
            { k: 'produkDibuat', t: 'Produk dibuat', f: f0 },
            { k: 'avgSkuDipesan', t: 'SKU dipesan', f: function (v) { return f1(v); } },
            { k: 'penjualanDibuat', t: 'Penjualan dibuat', f: rpNoPrefix },
            { k: 'konversiDibuat', t: '% Konv. dibuat', f: function (v) { return pct(v, 2); } },
            { k: 'pembeliSiapDikirim', t: 'Pembeli siap', f: f0 },
            { k: 'produkSiapDikirim', t: 'Produk siap', f: f0 },
            { k: 'avgSkuSiap', t: 'SKU siap', f: function (v) { return f1(v); } },
            { k: 'penjualanSiapDikirim', t: 'Penjualan siap', f: rpNoPrefix },
            { k: 'konversiSiapDikirim', t: '% Konv. siap', f: function (v) { return pct(v, 2); } },
            { k: 'rasioSiapVsDibuat', t: 'Siap ÷ dibuat', f: function (v) { return pct(v, 2); } }
          ];
      dailyTable(pg, r.tDaily, dCols, rows, S, m);
    };
    return pg;
  })();
  pages.tinjauan = tpPage;
})(window.ZymunoApp);
