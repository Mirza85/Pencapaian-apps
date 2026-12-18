/* Pencapaian Zymuno — Halaman Database SKU */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, f0 = Z.f0, rpFull = Z.rpFull, pageShell = Z.pageShell, setStatus = Z.setStatus, th = Z.th, tileEl = Z.tileEl, setTile = Z.setTile, pages = Z.pages;

  /* ================= halaman Database SKU ================= */
  var skuPage = (function () {
    var pg = { id: 'database-sku', nav: 'database-sku', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'database-sku', hidden: true });
    var state = { shopId: 'all', status: 'all', q: '', demo: false, loading: false, syncing: false, seq: 0, lastData: null, shops: [] };

    pageShell(pg, 'Database SKU', {
      month: false, basis: false,
      extra: function (bar) {
        var r = pg.r;
        r.shopSel = h('select', { class: 'sel', 'aria-label': 'Filter Toko SKU' }, h('option', { value: 'all', text: 'Semua Toko' }));
        r.shopSel.addEventListener('change', function (e) { state.shopId = e.target.value; loadSku(false); });
        r.stSel = h('select', { class: 'sel', 'aria-label': 'Status Produk' },
          h('option', { value: 'all', text: 'Semua Status' }),
          h('option', { value: 'NORMAL', text: 'Aktif (NORMAL)' }),
          h('option', { value: 'UNLIST', text: 'Diarsipkan (UNLIST)' })
        );
        r.stSel.addEventListener('change', function (e) { state.status = e.target.value; if (state.lastData) renderSkuView(state.lastData); });
        r.qIn = h('input', { type: 'search', class: 'inp', style: 'max-width:220px', placeholder: 'Cari SKU / Produk / Item ID...' });
        r.qIn.addEventListener('input', function (e) { state.q = e.target.value.trim().toLowerCase(); if (state.lastData) renderSkuView(state.lastData); });
        r.syncBtn = h('button', { type: 'button', class: 'btn sp-btn-pri', text: 'Sync SKU API', onclick: function () { runSyncSku(); } });
        r.demoBtn = h('button', { type: 'button', class: 'btn', text: 'Preview Demo', onclick: function () { state.demo = !state.demo; loadSku(false); } });
        r.modeBadge = h('span', { class: 'sp-badge demo', text: 'Sandbox Demo' });
        bar.appendChild(r.shopSel);
        bar.appendChild(r.stSel);
        bar.appendChild(r.qIn);
        bar.appendChild(r.syncBtn);
        bar.appendChild(r.demoBtn);
        bar.appendChild(r.modeBadge);
      }
    });

    var reloadBtn = pg.el.querySelector('.filters button.btn:last-child');
    if (reloadBtn) {
      var clone = reloadBtn.cloneNode(true);
      clone.addEventListener('click', function () { loadSku(true); });
      reloadBtn.parentNode.replaceChild(clone, reloadBtn);
    }

    var r = pg.r;
    r.msgBox = h('div', { class: 'notice', hidden: true });
    r.eqBox = h('section', { class: 'eq', 'aria-label': 'Ringkasan Database SKU' }, tileEl(pg, 'K1'), tileEl(pg, 'K2', '•'), tileEl(pg, 'K3', '='));
    r.minis = h('dl', { class: 'minis' });
    r.tbHead = h('h2'); r.tbSub = h('p', { class: 'p-sub' }); r.tbHost = h('div', { class: 'tscroll' });
    r.tbPanel = h('section', { class: 'panel' }, h('div', { class: 'p-head' }, h('div', null, r.tbHead, r.tbSub)), r.tbHost);
    r.content.appendChild(h('div', { class: 'stack' }, r.msgBox, r.eqBox, r.minis, r.tbPanel));

    function setBanner(txt, isErr) {
      if (!txt) { r.msgBox.hidden = true; return; }
      clear(r.msgBox);
      r.msgBox.className = isErr ? 'err' : 'notice';
      r.msgBox.appendChild(h('b', { text: isErr ? 'Perhatian' : 'Info Database SKU' }));
      r.msgBox.appendChild(h('span', { text: txt }));
      r.msgBox.hidden = false;
    }

    function populateShops(shops) {
      var cur = state.shopId || 'all';
      clear(r.shopSel);
      r.shopSel.appendChild(h('option', { value: 'all', text: 'Semua Toko (' + (shops || []).length + ')' }));
      (shops || []).forEach(function (s) {
        r.shopSel.appendChild(h('option', { value: s.shop_id, text: (s.shop_name || 'Shop #' + s.shop_id), selected: String(s.shop_id) === String(cur) }));
      });
    }

    function renderSkuView(res) {
      var allItems = Array.isArray(res.items) ? res.items : [];
      var filtered = allItems.filter(function (it) {
        if (state.status !== 'all' && String(it.status || '').toUpperCase() !== state.status) return false;
        if (state.q) {
          var hay = [it.product_name, it.variant_name, it.sku_code, it.item_sku, it.item_id, it.shop_name].join(' ').toLowerCase();
          if (hay.indexOf(state.q) < 0) return false;
        }
        return true;
      });
      var uniqueProd = {}, shopMap = {}, totStock = 0, sumPrice = 0, retTot = 0, refTot = 0;
      filtered.forEach(function (it) {
        uniqueProd[String(it.shop_id) + '|' + String(it.item_id)] = true;
        shopMap[String(it.shop_id)] = true;
        totStock += Number(it.stock || 0);
        sumPrice += Number(it.price || 0);
        retTot += Number(it.return_count || 0);
        refTot += Number(it.refund_count || 0);
      });
      var uCount = Object.keys(uniqueProd).length;
      var sCount = Object.keys(shopMap).length;
      var avgPrice = filtered.length ? sumPrice / filtered.length : 0;

      setTile(pg, 'K1', 'Total SKU / Varian', f0(filtered.length) + ' SKU', 'Produk unik: ' + f0(uCount) + ' item');
      setTile(pg, 'K2', 'Total Stok Tersedia', f0(totStock) + ' unit', 'Rata-rata harga: ' + rpFull(avgPrice));
      setTile(pg, 'K3', 'Cakupan Toko & Retur', f0(sCount) + ' toko', 'Return: ' + f0(retTot) + ' • Refund: ' + f0(refTot));
      clear(r.minis);
      [
        ['Total Produk Unik', f0(uCount) + ' item'],
        ['SKU Aktif (NORMAL)', f0(filtered.filter(function (x) { return x.status === 'NORMAL'; }).length)],
        ['Total Return (2 bln terakhir)', f0(retTot) + ' kasus'],
        ['Total Refund (2 bln terakhir)', f0(refTot) + ' kasus']
      ].forEach(function (m) { r.minis.appendChild(h('div', null, h('dt', { text: m[0] }), h('dd', { text: m[1] }))); });

      r.tbHead.textContent = 'Katalog Database SKU Shopee';
      r.tbSub.textContent = 'Menampilkan ' + f0(filtered.length) + ' varian SKU dari ' + f0(sCount) + ' toko • Arsip otomatis KV + Google Sheet ("Shopee API SKU").';
      if (!filtered.length) {
        clear(r.tbHost).appendChild(h('p', { class: 'p-sub', style: 'padding:14px 4px', text: 'Belum ada data SKU cocok dengan filter saat ini. Admin dapat menekan "Sync SKU API" untuk menarik katalog terbaru dari Shopee.' }));
        return;
      }
      var tbody = h('tbody', null, filtered.map(function (it) {
        var url = it.product_url || (it.item_id && it.shop_id ? ('https://shopee.co.id/product/' + encodeURIComponent(it.shop_id) + '/' + encodeURIComponent(it.item_id) + '/') : '');
        var prodEl = url
          ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'sp-link', text: (it.product_name || '-').slice(0, 46) })
          : h('span', { text: (it.product_name || '-').slice(0, 46) });
        var stBadge = h('span', { class: 'sp-cat-tag ' + (it.status === 'NORMAL' ? '' : 'sp-cat-ret'), text: it.status || 'NORMAL' });
        return h('tr', null,
          h('td', { text: it.shop_name || ('Shop #' + it.shop_id) }),
          h('td', { text: it.item_id || '–' }),
          h('td', null, h('code', { text: it.sku_code || it.item_sku || '–' })),
          h('td', null, prodEl, url ? h('span', { class: 'sp-sku-meta', text: 'Buka produk di Shopee ↗' }) : null),
          h('td', { text: it.variant_name || '-' }),
          h('td', { text: rpFull(it.price || 0) }),
          h('td', { text: f0(it.stock || 0) }),
          h('td', { text: f0(it.return_count || 0) }),
          h('td', { text: f0(it.refund_count || 0) }),
          h('td', null, stBadge)
        );
      }));
      clear(r.tbHost).appendChild(h('table', { class: 'wide' },
        h('thead', null, h('tr', null, ['Toko', 'Item ID', 'Kode SKU', 'Nama Produk (Link Shopee)', 'Varian', 'Harga', 'Stok', 'Ret', 'Ref', 'Status'].map(function (t) { return h('th', { text: t }); }))),
        tbody
      ));
    }

    function runSyncSku() {
      var hy = window.ZymunoHybrid;
      if (!hy || !hy.isAdminRole || !hy.isAdminRole() || state.demo || state.syncing) return;
      state.syncing = true;
      r.syncBtn.disabled = true;
      r.syncBtn.textContent = 'Menyinkronkan SKU...';
      setStatus(pg, false, 'Menarik katalog SKU & varian dari Shopee Product API v2...');
      hy.syncShopeeData({ fn: 'sku', shop_id: state.shopId }).then(function (res) {
        state.syncing = false;
        r.syncBtn.disabled = false;
        r.syncBtn.textContent = 'Sync SKU API';
        state.lastData = res;
        if (hy.setCachedSkuData) {
          hy.setCachedSkuData({ shop_id: state.shopId, demo: false }, res, state.shops);
        }
        var shMsg = res.sheetResult && res.sheetResult.ok
          ? (' • Sheet "Shopee API SKU" OK (' + res.sheetResult.inserted + ' baru, ' + res.sheetResult.updated + ' update)')
          : '';
        setStatus(pg, (res.warnings || []).length > 0 && !res.syncedCount, 'Sync SKU selesai: ' + f0(res.syncedCount || 0) + ' SKU' + shMsg);
        setBanner((res.warnings || []).join(' '), false);
        renderSkuView(res);
      }).catch(function (err) {
        state.syncing = false;
        r.syncBtn.disabled = false;
        r.syncBtn.textContent = 'Sync SKU API';
        setStatus(pg, true, 'Sync SKU gagal: ' + (err && err.message ? err.message : String(err)));
        setBanner(err && err.message ? err.message : String(err), true);
      });
    }

    function applyLoadedSku(shops, res, isRev, isAdmin, fromCache, cachedAt) {
      state.shops = Array.isArray(shops) ? shops : [];
      var list = state.shops.length ? state.shops : [
        { shop_id: '9001001', shop_name: 'Zymuno.id' },
        { shop_id: '9001002', shop_name: 'Zymuno Fit' }
      ];
      populateShops(list);
      var useDemo = isRev || state.demo || state.shops.length === 0;
      r.modeBadge.textContent = isRev ? 'Reviewer Sandbox' : (useDemo ? 'Sandbox Demo' : 'Live API SKU');
      r.modeBadge.className = 'sp-badge ' + (useDemo ? 'demo' : 'live');
      r.syncBtn.hidden = !isAdmin || useDemo;
      r.demoBtn.hidden = isRev;
      r.demoBtn.textContent = state.demo ? 'Kembali ke Live SKU' : 'Preview Demo';

      state.loading = false;
      state.lastData = res;
      var srcLabel = fromCache
        ? (res.isDemo ? 'Sandbox Demo (Cache) • ' : 'Cache browser • ')
        : (res.isDemo ? 'Sandbox Demo • ' : 'Arsip KV + Sheet • ');
      setStatus(pg, false, srcLabel + f0((res.items || []).length) + ' varian SKU tersimpan');
      var stampMs = fromCache ? (cachedAt || Date.now()) : (res.lastSync || Date.now());
      var syncStamp = new Date(stampMs).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      r.stamp.textContent = (fromCache ? 'Cache ' : (res.lastSync ? 'Arsip ' : 'Diperbarui ')) + syncStamp;
      setBanner((res.warnings || []).join(' '), false);
      renderSkuView(res);
    }

    function loadSku(force) {
      var hy = window.ZymunoHybrid;
      if (!hy || !hy.getSession()) return;
      var mySeq = ++state.seq;
      state.loading = true;
      r.sub.textContent = 'Katalog SKU produk & varian Shopee per toko — terhubung cache browser, arsip KV, & Google Sheet ("Shopee API SKU").';
      r.content.hidden = false; r.error.hidden = true; r.empty.hidden = true;
      var isRev = hy.isReviewerRole();
      var isAdmin = hy.isAdminRole && hy.isAdminRole();
      if (isRev) state.demo = true;

      var cacheOpts = { shop_id: state.shopId, demo: isRev || state.demo };
      var cached = !force && hy.getCachedSkuData ? hy.getCachedSkuData(cacheOpts) : null;
      if (cached && cached.data) {
        applyLoadedSku(cached.shops, cached.data, isRev, isAdmin, true, cached.cachedAt);
        return;
      }

      hy.getShopeeShops().then(function (meta) {
        if (mySeq !== state.seq) return;
        var shops = (meta && meta.shops) || [];
        var useDemo = isRev || state.demo || shops.length === 0;
        return hy.fetchShopeeData({ fn: 'sku', shop_id: state.shopId, demo: useDemo }).then(function (res) {
          if (mySeq !== state.seq) return;
          if (hy.setCachedSkuData) {
            hy.setCachedSkuData(cacheOpts, res, shops);
          }
          applyLoadedSku(shops, res, isRev, isAdmin, false);
        });
      }).catch(function (err) {
        if (mySeq !== state.seq) return;
        state.loading = false;
        setStatus(pg, true, 'Gagal memuat Database SKU: ' + (err && err.message ? err.message : String(err)));
        setBanner(err && err.message ? err.message : String(err), true);
      });
    }

    pg.draw = function () {};
    pg.render = function () {
      if (!state.lastData) loadSku(false);
      else renderSkuView(state.lastData);
    };
    return pg;
  })();
  pages['database-sku'] = skuPage;
})(window.ZymunoApp);
