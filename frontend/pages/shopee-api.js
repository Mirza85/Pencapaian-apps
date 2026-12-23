/* Pencapaian Zymuno — Halaman API Shopee */
(function (Z) {
  'use strict';
  var $ = Z.$, h = Z.h, s = Z.s, clear = Z.clear, f0 = Z.f0, f1 = Z.f1, f2 = Z.f2, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, summary = Z.summary, pageShell = Z.pageShell, setStatus = Z.setStatus, th = Z.th, tileEl = Z.tileEl, setTile = Z.setTile, stackBlock = Z.stackBlock, stackedChart = Z.stackedChart, legend = Z.legend, pages = Z.pages;

  /* ================= halaman API Shopee ================= */
  var shopeeApiPage = (function () {
    var pg = { id: 'shopee-api', nav: 'shopee-api', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'shopee-api', hidden: true });
    var state = { fn: 'performance', retCat: 'all', shopId: 'all', month: '', syncDays: 30, forceOrders: false, demo: false, loading: false, seq: 0, syncing: false, lastData: null, cfg: null, shops: null, msg: '', msgErr: false, upStatus: '', upErr: false };
    var SP_MONTH_NAMES = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    function fmtMonthYm(ym) {
      if (!ym || ym === 'all') return 'Semua Bulan';
      var y = ym.slice(0, 4), mn = Number(ym.slice(5, 7));
      return (SP_MONTH_NAMES[mn - 1] || ym) + ' ' + y;
    }

    pageShell(pg, 'API Shopee', {
      month: false, basis: false,
      extra: function (bar) {
        var r = pg.r;
        r.fnSel = h('select', { class: 'sel', 'aria-label': 'Fungsi API Shopee' },
          h('option', { value: 'performance', text: 'Ringkasan Performa' }),
          h('option', { value: 'reviews', text: 'Penilaian' }),
          h('option', { value: 'returns', text: 'Data Return & Refund' }),
          h('option', { value: 'orders', text: 'Data Pesanan (Gudang vs FBS)' }),
          h('option', { value: 'ads', text: 'Data Iklan' }),
          h('option', { value: 'livestream', text: 'Live Streaming' }),
          h('option', { value: 'video', text: 'Shopee Video' }),
          h('option', { value: 'auto', text: 'Jadwal & Riwayat Sync' }),
          h('option', { value: 'connect', text: 'Koneksi Toko & Key' })
        );
        r.fnSel.addEventListener('change', function (e) {
          if (state.syncing) { r.fnSel.value = state.fn; return; }
          state.lastData = null;
          state.fn = e.target.value;
          state.msg = ''; state.upStatus = '';
          loadShopee(false);
        });
        r.retSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter Return atau Refund' },
          h('button', { type: 'button', class: 'btn', 'data-cat': 'all', 'aria-pressed': 'true', text: 'Semua' }),
          h('button', { type: 'button', class: 'btn', 'data-cat': 'return', 'aria-pressed': 'false', text: 'Return' }),
          h('button', { type: 'button', class: 'btn', 'data-cat': 'refund', 'aria-pressed': 'false', text: 'Refund' })
        );
        r.retSeg.addEventListener('click', function (e) {
          var b = e.target.closest('button[data-cat]');
          if (!b) return;
          state.retCat = b.getAttribute('data-cat') || 'all';
          r.retSeg.querySelectorAll('button[data-cat]').forEach(function (x) {
            x.setAttribute('aria-pressed', x.getAttribute('data-cat') === state.retCat ? 'true' : 'false');
          });
          if (state.lastData) renderDataView(state.lastData);
        });
        r.shopSel = h('select', { class: 'sel', 'aria-label': 'Toko Shopee' }, h('option', { value: 'all', text: 'Semua Toko Shopee' }));
        r.shopSel.addEventListener('change', function (e) {
          state.shopId = e.target.value;
          if (state.fn === 'performance') { refreshCoverage(); return report.filter(state.shopId); }
          loadShopee(false);
        });
        r.monthSel = h('select', { class: 'sel', 'aria-label': 'Filter Bulan Shopee' },
          h('option', { value: 'all', text: 'Semua Bulan' })
        );
        r.monthSel.addEventListener('change', function (e) {
          state.month = e.target.value;
          loadShopee(false);
        });
        r.syncDaysSel = h('select', { class: 'sel', 'aria-label': 'Rentang sync API Shopee' },
          h('option', { value: '15', text: 'Sync 15 Hari' }),
          h('option', { value: '30', text: 'Sync 30 Hari', selected: true }),
          h('option', { value: '60', text: 'Backfill 60 Hari' }),
          h('option', { value: '90', text: 'Backfill 90 Hari' })
        );
        r.syncDaysSel.addEventListener('change', function (e) {
          state.syncDays = Number(e.target.value) || 30;
        });
        r.syncBtn = h('button', {
          type: 'button', class: 'btn sp-btn-pri',
          onclick: function () { runSyncShopee(); }
        }, 'Sync Shopee');
        r.demoBtn = h('button', { type: 'button', class: 'btn', onclick: function () { state.demo = !state.demo; loadShopee(false); } }, 'Preview Demo');
        r.modeBadge = h('span', { class: 'sp-badge demo', text: 'Sandbox Demo' });
        bar.appendChild(r.fnSel);
        bar.appendChild(r.retSeg);
        bar.appendChild(r.shopSel);
        bar.appendChild(r.monthSel);
        bar.appendChild(r.syncDaysSel);
        bar.appendChild(r.syncBtn);
        bar.appendChild(r.demoBtn);
        bar.appendChild(r.modeBadge);
        r.ai=h('button',{type:'button',class:'ai-launch',text:'✦ AI Center'});
        r.ai.onclick=function(){Z.openAI('chat',state.shopId,state.month,state.fn==='performance'?report.range():null);};
        bar.appendChild(r.ai);
      }
    });

    // Override tombol Muat ulang di pageShell supaya hanya memuat ulang API Shopee
    var reloadBtn = pg.el.querySelector('.filters button.btn:last-child');
    if (reloadBtn) {
      var clone = reloadBtn.cloneNode(true);
      clone.addEventListener('click', function () { loadShopee(true); });
      reloadBtn.parentNode.replaceChild(clone, reloadBtn);
    }

    var r = pg.r;
    r.msgBox = h('div', { class: 'notice', hidden: true });
    r.mediaPanel = h('section', { class: 'panel stack', hidden: true });
    r.eqBox = h('section', { class: 'eq', 'aria-label': 'Ringkasan API Shopee' }, tileEl(pg, 'S1'), tileEl(pg, 'S2', '÷'), tileEl(pg, 'S3', '='));
    r.minis = h('dl', { class: 'minis' });
    r.bkHead = h('h2'); r.bkSub = h('p', { class: 'p-sub' }); r.bkHost = h('div', { class: 'grid2' });
    r.bkPanel = h('section', { class: 'panel', hidden: true }, h('div', { class: 'p-head' }, h('div', null, r.bkHead, r.bkSub)), r.bkHost);
    r.chHead = h('h2'); r.chSub = h('p', { class: 'p-sub' }); r.chLeg = h('ul', { class: 'legend' }); r.chHost = h('div', { class: 'chart' });
    r.chPanel = h('section', { class: 'panel' }, h('div', { class: 'p-head' }, h('div', null, r.chHead, r.chSub), r.chLeg), r.chHost);
    r.tbHead = h('h2'); r.tbSub = h('p', { class: 'p-sub' }); r.tbHost = h('div', { class: 'tscroll' });
    r.tbPanel = h('section', { class: 'panel' }, h('div', { class: 'p-head' }, h('div', null, r.tbHead, r.tbSub)), r.tbHost);
    r.coverage = h('div',{hidden:true});
    function refreshCoverage(){
      const hy=window.ZymunoHybrid;
      r.coverage.hidden=state.demo||hy.isReviewerRole()||state.fn==='connect';
      clear(r.coverage);
      if(!r.coverage.hidden)r.coverage.append(Z.coveragePanel(hy,state.fn,state.fn==='auto'?'all':state.shopId));
    }
    r.performance = h('section', { class:'spm', hidden:true });
    var report = Z.shopeePerformance(r.performance);
    var reviewPeriod = {};
    r.cfgWrap = h('div', { class: 'stack', hidden: true });
    r.content.appendChild(h('div', { class: 'stack' }, r.msgBox, r.coverage, r.performance, r.mediaPanel, r.eqBox, r.minis, r.bkPanel, r.chPanel, r.tbPanel, r.cfgWrap));

    function setBanner(text, isErr) {
      state.msg = text || '';
      state.msgErr = !!isErr;
      if (!state.msg) { r.msgBox.hidden = true; return; }
      clear(r.msgBox);
      r.msgBox.className = isErr ? 'err' : 'notice';
      r.msgBox.appendChild(h('b', { text: isErr ? 'Perhatian' : 'Info API Shopee' }));
      r.msgBox.appendChild(h('span', { text: state.msg }));
      r.msgBox.hidden = false;
    }

    function populateShops(shops) {
      var cur = state.shopId || 'all';
      clear(r.shopSel);
      r.shopSel.appendChild(h('option', { value: 'all', text: 'Semua Toko (' + (shops || []).length + ')' }));
      (shops || []).forEach(function (s) {
        r.shopSel.appendChild(h('option', { value: s.shop_id, text: (s.shop_name || 'Shop #' + s.shop_id) + (s.env === 'sandbox' ? ' [Sandbox]' : ''), selected: String(s.shop_id) === String(cur) }));
      });
    }

    function populateArchiveMonths(months, activeMonth) {
      clear(r.monthSel);
      var list = Array.isArray(months) ? months : [];
      if (!list.length) {
        r.monthSel.appendChild(h('option', { value: '', text: 'Bulan: Belum ada arsip' }));
        return;
      }
      list.forEach(function (ym) {
        r.monthSel.appendChild(h('option', { value: ym, text: fmtMonthYm(ym), selected: ym === activeMonth }));
      });
      r.monthSel.appendChild(h('option', { value: 'all', text: 'Semua Bulan (' + list.length + ')', selected: activeMonth === 'all' }));
    }

    function storeChoicesForUpload() {
      var seen = {}, list = [];
      (state.shops || []).forEach(function (s) {
        var id = String(s.shop_id);
        if (!seen[id]) { seen[id] = true; list.push({ shop_id: id, shop_name: s.shop_name || ('Shop #' + id) }); }
      });
      if (typeof Z.DATA !== 'undefined' && Z.DATA && Z.DATA.iklan && Array.isArray(Z.DATA.iklan.stores)) {
        Z.DATA.iklan.stores.forEach(function (s) {
          if (String(s.kanal || '').toLowerCase() === 'lazada') return;
          var id = String(s.id || s.name);
          if (!seen[id]) { seen[id] = true; list.push({ shop_id: id, shop_name: s.name }); }
        });
      }
      if (!list.length) list.push({ shop_id: 'manual', shop_name: 'Zymuno Official Store' });
      return list;
    }

    function renderMediaUploadPanel(isRev) {
      clear(r.mediaPanel);
      if (state.fn === 'orders' && !isRev && !state.demo) {
        r.mediaPanel.hidden = false;
        var forceChk = h('input', { type: 'checkbox', checked: !!state.forceOrders });
        forceChk.addEventListener('change', function () { state.forceOrders = !!forceChk.checked; });
        r.mediaPanel.appendChild(h('div', { class: 'p-head', style: 'margin-bottom:4px' },
          h('div', null,
            h('h2', { text: 'Sync Bertahap Pesanan Penjual vs Gudang Shopee (FBS)' }),
            h('p', { class: 'p-sub', text: 'Menarik pesanan per toko & per hari secara otomatis (aman dari kuota subrequest Cloudflare & menyimpan rekap harian ke KV + Google Sheet "Shopee API Pesanan"). Tanggal >2 hari lalu yang sudah diarsipkan otomatis dilewati.' })
          )
        ));
        r.mediaPanel.appendChild(h('label', { style: 'display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer' },
          forceChk,
          h('span', { text: 'Tarik ulang paksa tanggal lama (>2 hari lalu) yang sudah ada di arsip' })
        ));
        return;
      }
      if ((state.fn !== 'livestream' && state.fn !== 'video') || isRev || state.demo) {
        r.mediaPanel.hidden = true;
        return;
      }
      r.mediaPanel.hidden = false;
      var hy = window.ZymunoHybrid;
      var isVid = state.fn === 'video';
      var storeOpts = storeChoicesForUpload();
      var stSel = h('select', { class: 'sel' }, storeOpts.map(function (s) {
        return h('option', { value: s.shop_id, text: s.shop_name });
      }));
      var fileInp = h('input', { type: 'file', accept: '.xlsx,.xls,.csv', class: 'inp' });
      var msgEl = h('p', { class: state.upErr ? 'p-note bad' : 'p-note', text: state.upStatus || ('Upload ekspor Excel/CSV ' + (isVid ? 'Shopee Video' : 'Shopee Live') + ' dari Seller Centre. Data otomatis diarsipkan ke Cloudflare KV, Google Sheet, dan Google Drive.') });

      var upBtn = h('button', {
        type: 'button', class: 'btn sp-btn-pri',
        onclick: function () {
          var f = fileInp.files && fileInp.files[0];
          if (!f) { state.upStatus = 'Pilih file Excel/CSV terlebih dahulu.'; state.upErr = true; msgEl.className = 'p-note bad'; msgEl.textContent = state.upStatus; return; }
          var opt = storeOpts.filter(function (x) { return x.shop_id === stSel.value; })[0] || storeOpts[0];
          upBtn.disabled = true;
          msgEl.className = 'p-note';
          msgEl.textContent = 'Membaca & menyimpan file ' + f.name + '...';
          hy.uploadShopeeMediaFile(f, opt, state.fn).then(function (res) {
            upBtn.disabled = false;
            var shNote = res.sheetResult && res.sheetResult.ok
              ? (' • Sheet & Drive OK (' + res.sheetResult.inserted + ' baru, ' + res.sheetResult.updated + ' diperbarui)')
              : (res.sheetResult && res.sheetResult.error ? (' • KV tersimpan (Sheet: ' + res.sheetResult.error + ')') : ' • KV tersimpan');
            state.upStatus = 'Berhasil mengunggah ' + res.uploadedCount + ' baris (' + res.months.join(', ') + ')' + shNote;
            state.upErr = false;
            if (res.months && res.months.length) state.month = res.months[0];
            loadShopee(false);
          }).catch(function (err) {
            upBtn.disabled = false;
            state.upStatus = 'Gagal upload: ' + (err && err.message ? err.message : String(err));
            state.upErr = true;
            msgEl.className = 'p-note bad';
            msgEl.textContent = state.upStatus;
          });
        }
      }, isVid ? 'Upload & Arsipkan Video' : 'Upload & Arsipkan Live');

      var uidInp = h('input', { type: 'text', class: 'inp', placeholder: 'User ID Shopee (opsional, dari OAuth/Creator)', value: ((state.shops || [])[0] && (state.shops || [])[0].user_id) || '' });
      var sidInp = h('input', { type: 'text', class: 'inp', placeholder: isVid ? 'Tidak wajib (otomatis get_video_list)' : 'Session ID Live dipisah koma (contoh: 123456, 123457)' });
      var apiTryBtn = h('button', {
        type: 'button', class: 'btn',
        onclick: function () {
          var sIds = sidInp.value.split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(Boolean);
          apiTryBtn.disabled = true;
          msgEl.className = 'p-note';
          msgEl.textContent = 'Mengambil data dari Shopee API...';
          hy.syncShopeeData({ fn: state.fn, shop_id: state.shopId, month: state.month, days: state.syncDays, user_id: uidInp.value.trim(), session_ids: sIds }).then(function (res) {
            apiTryBtn.disabled = false;
            state.upStatus = 'Sync API selesai: ' + res.syncedCount + ' baris.' + (res.warnings && res.warnings.length ? ' (' + res.warnings[0] + ')' : '');
            state.upErr = false;
            loadShopee(false);
          }).catch(function (err) {
            apiTryBtn.disabled = false;
            state.upStatus = err.message;
            state.upErr = true;
            msgEl.className = 'p-note bad';
            msgEl.textContent = state.upStatus;
          });
        }
      }, isVid ? 'Tarik API Video' : 'Tarik API Session ID');

      r.mediaPanel.appendChild(h('div', { class: 'p-head' },
        h('div', null,
          h('h2', { text: (isVid ? 'Upload & Sync Data Shopee Video' : 'Upload & Sync Data Shopee Live') }),
          h('p', { class: 'p-sub', text: 'Arsip otomatis tersimpan per bulan di Cloudflare KV + tab Google Sheet ("Shopee API ' + (isVid ? 'Video' : 'Live') + '").' })
        )
      ));
      r.mediaPanel.appendChild(h('div', { class: 'sp-grid' },
        h('label', { class: 'ev-field' }, h('span', { text: 'Pilih Toko' }), stSel),
        h('label', { class: 'ev-field' }, h('span', { text: 'File Excel / CSV Seller Centre' }), fileInp)
      ));
      r.mediaPanel.appendChild(h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center' }, upBtn));
      r.mediaPanel.appendChild(h('details', { class: 'p-note' },
        h('summary', { style: 'cursor:pointer;font-weight:600', text: 'Opsi lanjutan: Tarik langsung via Shopee API (butuh User ID' + (isVid ? ')' : ' & Session ID)') }),
        h('div', { class: 'sp-grid', style: 'margin-top:10px' },
          h('label', { class: 'ev-field' }, h('span', { text: 'Shopee User ID' }), uidInp),
          isVid ? h('div') : h('label', { class: 'ev-field' }, h('span', { text: 'Live Session IDs' }), sidInp)
        ),
        h('div', { style: 'margin-top:8px' }, apiTryBtn)
      ));
      r.mediaPanel.appendChild(msgEl);
    }

    function runSyncShopee() {
      var hy = window.ZymunoHybrid;
      if (!hy || hy.isReviewerRole() || state.demo || state.syncing || state.fn === 'performance') return;
      state.syncing = true;
      r.syncBtn.disabled = true;
      r.syncBtn.textContent = 'Menyinkronkan...';

      if (state.fn === 'orders') {
        var orderShops = state.shopId === 'all'
          ? (state.shops || []).slice()
          : (state.shops || []).filter(function (s) { return String(s.shop_id) === String(state.shopId); });
        setStatus(pg, false, 'Menyiapkan sync bertahap pesanan ' + state.syncDays + ' hari...');
        hy.syncShopeeOrdersIncremental({
          shops: orderShops,
          days: state.syncDays,
          forceAll: !!state.forceOrders,
          onProgress: function (p) {
            if (!p) return;
            if (p.text) setStatus(pg, false, p.text);
            if (p.phase === 'checkpoint' && Array.isArray(p.liveItems) && state.fn === 'orders') {
              var scopedItems = state.shopId === 'all'
                ? p.liveItems
                : p.liveItems.filter(function (x) { return String(x.shop_id) === String(state.shopId); });
              var curYm = (state.month && state.month !== 'all') ? state.month : (scopedItems[0] && scopedItems[0].month) || 'all';
              var viewItems = curYm === 'all' ? scopedItems : scopedItems.filter(function (x) { return x.month === curYm; });
              setBanner('', false);
              renderDataView({ items: viewItems, campaigns: [], month: curYm });
            }
          }
        }).then(function (syncInfo) {
          return hy.fetchShopeeData({ fn: 'orders', shop_id: state.shopId, month: state.month, days: state.syncDays, demo: false }).then(function (combined) {
            state.syncing = false;
            r.syncBtn.disabled = false;
            r.syncBtn.textContent = 'Sync Shopee';
            state.lastData = combined;
            if (combined.month) state.month = combined.month;
            populateArchiveMonths(combined.months, combined.month);
            var shMsg = '';
            if (syncInfo.sheetResult && syncInfo.sheetResult.ok) {
              shMsg = ' • Arsip Google Sheet OK (' + syncInfo.sheetResult.inserted + ' baru, ' + syncInfo.sheetResult.updated + ' update)';
            } else if (syncInfo.sheetResult && syncInfo.sheetResult.error) {
              shMsg = ' • KV OK (Sheet belum diperbarui: ' + syncInfo.sheetResult.error + ')';
            }
            var skipTxt = syncInfo.skippedDays ? (' • ' + syncInfo.skippedDays + ' hari arsip lama dilewati') : '';
            var warns = (syncInfo.warnings || []).slice();
            setStatus(pg, warns.length > 0, 'Sync Pesanan selesai (' + f0(syncInfo.totalOrdersProcessed || 0) + ' pesanan valid, ' + syncInfo.syncedDays + ' hari ditarik' + skipTxt + ')' + shMsg);
            setBanner(warns.join(' ') || '', false);
            refreshCoverage();
            renderDataView(combined);
          });
        }).catch(function (err) {
          state.syncing = false;
          r.syncBtn.disabled = false;
          r.syncBtn.textContent = 'Sync Shopee';
          setStatus(pg, true, 'Sync Pesanan gagal: ' + (err && err.message ? err.message : String(err)));
          setBanner(err && err.message ? err.message : String(err), true);
        });
        return;
      }

      var shopsToSync = (state.shopId === 'all' && Array.isArray(state.shops) && state.shops.length > 1)
        ? state.shops.slice()
        : [{ shop_id: state.shopId, shop_name: '' }];

      if (shopsToSync.length === 1) {
        setStatus(pg, false, 'Menarik data terbaru ' + state.syncDays + ' hari dari Shopee API & mengarsipkan per bulan...');
        hy.syncShopeeData({ fn: state.fn, shop_id: shopsToSync[0].shop_id, month: state.month, days: state.syncDays }).then(function (res) {
          state.syncing = false;
          r.syncBtn.disabled = false;
          r.syncBtn.textContent = 'Sync Shopee';
          state.lastData = res;
          if (res.month) state.month = res.month;
          populateArchiveMonths(res.months, res.month);
          var shMsg = '';
          if (res.sheetResult && res.sheetResult.ok) {
            shMsg = ' • Arsip Google Sheet OK (' + res.sheetResult.inserted + ' baru, ' + res.sheetResult.updated + ' update)';
          } else if (res.sheetResult && res.sheetResult.error) {
            shMsg = ' • KV OK (Sheet belum diperbarui: ' + res.sheetResult.error + ')';
          }
          var warns = (res.warnings || []).slice();
          setStatus(pg, warns.length > 0, 'Sync selesai (' + f0(res.syncedCount || 0) + ' record ' + state.syncDays + ' hari)' + shMsg);
          setBanner(warns.join(' ') || '', false);
          refreshCoverage();
          renderDataView(res);
        }).catch(function (err) {
          state.syncing = false;
          r.syncBtn.disabled = false;
          r.syncBtn.textContent = 'Sync Shopee';
          setStatus(pg, true, 'Sync Shopee gagal: ' + (err && err.message ? err.message : String(err)));
          setBanner(err && err.message ? err.message : String(err), true);
        });
        return;
      }

      // Jalankan sync per toko secara berurutan agar masing-masing toko mendapat kuota subrequest penuh
      var totalSynced = 0, insSum = 0, updSum = 0, sheetOk = false, sheetErr = '';
      var allWarns = [];
      var idx = 0;
      function nextShop() {
        if (idx >= shopsToSync.length) {
          return hy.fetchShopeeData({ fn: state.fn, shop_id: 'all', month: state.month, days: state.syncDays, demo: false }).then(function (combined) {
            state.syncing = false;
            r.syncBtn.disabled = false;
            r.syncBtn.textContent = 'Sync Shopee';
            state.lastData = combined;
            if (combined.month) state.month = combined.month;
            populateArchiveMonths(combined.months, combined.month);
            var shMsg = '';
            if (sheetOk) {
              shMsg = ' • Arsip Google Sheet OK (' + insSum + ' baru, ' + updSum + ' update)';
            } else if (sheetErr) {
              shMsg = ' • KV OK (Sheet belum diperbarui: ' + sheetErr + ')';
            }
            setStatus(pg, allWarns.length > 0, 'Sync ' + shopsToSync.length + ' toko selesai (' + f0(totalSynced) + ' record ' + state.syncDays + ' hari)' + shMsg);
            setBanner(allWarns.join(' ') || '', false);
            refreshCoverage();
            renderDataView(combined);
          });
        }
        var curShop = shopsToSync[idx++];
        setStatus(pg, false, 'Menyinkronkan toko ' + idx + '/' + shopsToSync.length + ': ' + (curShop.shop_name || curShop.shop_id) + ' (' + state.syncDays + ' hari)...');
        return hy.syncShopeeData({ fn: state.fn, shop_id: curShop.shop_id, month: state.month, days: state.syncDays }).then(function (res) {
          totalSynced += Number(res.syncedCount || 0);
          if (Array.isArray(res.warnings) && res.warnings.length) allWarns = allWarns.concat(res.warnings);
          if (res.sheetResult && res.sheetResult.ok) {
            sheetOk = true;
            insSum += Number(res.sheetResult.inserted || 0);
            updSum += Number(res.sheetResult.updated || 0);
          } else if (res.sheetResult && res.sheetResult.error && !sheetErr) {
            sheetErr = res.sheetResult.error;
          }
          return nextShop();
        });
      }
      nextShop().catch(function (err) {
        state.syncing = false;
        r.syncBtn.disabled = false;
        r.syncBtn.textContent = 'Sync Shopee';
        setStatus(pg, true, 'Sync Shopee gagal: ' + (err && err.message ? err.message : String(err)));
        setBanner(err && err.message ? err.message : String(err), true);
      });
    }

    function renderConnectView() {
      r.mediaPanel.hidden = true; r.eqBox.hidden = true; r.minis.hidden = true; r.bkPanel.hidden = true; r.chPanel.hidden = true; r.tbPanel.hidden = true;
      r.cfgWrap.hidden = false;
      clear(r.cfgWrap);
      var cfg = state.cfg || { envMode: 'sandbox', partnerId: '1259660', hasPartnerKey: false, partnerKeyMasked: '', callbackUrl: location.origin + '/api/shopee/callback' };
      var hy = window.ZymunoHybrid;
      var isRev = hy && hy.isReviewerRole();

      var envSel = h('select', { class: 'sel' },
        h('option', { value: 'sandbox', text: 'Sandbox (Testing & Reviewer)', selected: cfg.envMode !== 'live' }),
        h('option', { value: 'live', text: 'Live Production (Seller Verified)', selected: cfg.envMode === 'live' })
      );
      var inPid = h('input', { type: 'text', class: 'inp', value: cfg.partnerId || '1259660', placeholder: '1259660' });
      var inKey = h('input', { type: 'password', class: 'inp', placeholder: cfg.hasPartnerKey ? 'Tersimpan (' + cfg.partnerKeyMasked + ') — kosongkan jika tidak diubah' : 'Masukkan API Partner Key Shopee' });
      if (isRev) { envSel.disabled = true; inPid.disabled = true; inKey.disabled = true; }

      var statusEl = h('p', { class: 'p-note', text: cfg.hasPartnerKey ? 'Partner Key tersimpan aman di Cloudflare KV (' + cfg.partnerKeyMasked + ').' : 'Partner Key belum disimpan — isi Test/Live Partner Key Anda lalu klik Simpan.' });

      var saveBtn = h('button', {
        type: 'button', class: 'btn sp-btn-pri',
        disabled: isRev,
        onclick: function () {
          statusEl.textContent = 'Menyimpan konfigurasi Shopee...';
          hy.saveShopeeConfig({ envMode: envSel.value, partnerId: inPid.value.trim(), partnerKey: inKey.value.trim() }).then(function (res) {
            state.cfg = res;
            inKey.value = '';
            statusEl.textContent = 'Tersimpan! Mode: ' + res.envMode.toUpperCase() + ' | Partner ID: ' + res.partnerId;
            loadShopee(true);
          }).catch(function (e) { statusEl.textContent = 'Gagal menyimpan: ' + e.message; });
        }
      }, 'Simpan Pengaturan API');

      var oauthBtn = h('button', {
        type: 'button', class: 'btn',
        disabled: isRev,
        onclick: function () {
          statusEl.textContent = 'Membuat tautan otorisasi OAuth Shopee...';
          hy.getShopeeAuthUrl().then(function (res) {
            window.open(res.authUrl, '_blank', 'noopener');
            statusEl.textContent = 'Tab otorisasi Shopee dibuka (' + res.envMode.toUpperCase() + '). Selesaikan login seller lalu klik Muat ulang.';
          }).catch(function (e) { statusEl.textContent = e.message; });
        }
      }, 'Hubungkan Toko Shopee (OAuth)');

      var p1 = h('section', { class: 'panel stack' },
        h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Konfigurasi Partner Key & OAuth 2.0' }), h('p', { class: 'p-sub', text: isRev ? 'Mode Reviewer aktif: tampilan read-only untuk pengujian UI.' : 'Partner Key disimpan di Cloudflare KV dan tidak pernah dikirim ke browser setelah disimpan.' }))),
        h('div', { class: 'sp-grid' },
          h('label', { class: 'ev-field' }, h('span', { text: 'Lingkungan API' }), envSel),
          h('label', { class: 'ev-field' }, h('span', { text: 'Partner ID Shopee' }), inPid),
          h('label', { class: 'ev-field' }, h('span', { text: 'API Partner Key (Secret)' }), inKey),
          h('label', { class: 'ev-field' }, h('span', { text: 'Callback / Redirect URL Resmi' }), h('input', { type: 'text', class: 'inp', value: cfg.callbackUrl || (location.origin + '/api/shopee/callback'), readonly: true }))
        ),
        statusEl,
        h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' }, saveBtn, oauthBtn)
      );

      var shops = state.shops || [];
      var listBox = h('div', { class: 'stack' });
      if (!shops.length) {
        listBox.appendChild(h('p', { class: 'p-sub', text: 'Belum ada toko Shopee yang terhubung. Pastikan Partner Key sudah disimpan, lalu klik Hubungkan Toko Shopee (OAuth).' }));
      } else {
        shops.forEach(function (sh) {
          var expTxt = sh.expire_at ? new Date(sh.expire_at * 1000).toLocaleString('id-ID') : '–';
          var uidIn = h('input', { type: 'text', class: 'inp', style: 'width:130px', placeholder: 'User ID (opsional)', value: sh.user_id || '', disabled: isRev });
          listBox.appendChild(h('div', { class: 'sp-shop-row' },
            h('div', { class: 'sp-shop-meta' },
              h('b', { text: (sh.shop_name || 'Shop #' + sh.shop_id) + ' (ID: ' + sh.shop_id + ')' }),
              h('small', { text: 'Env: ' + (sh.env || 'sandbox').toUpperCase() + ' • Region: ' + (sh.region || 'ID') + (sh.user_id ? (' • User ID: ' + sh.user_id) : '') + ' • Token s/d ' + expTxt })
            ),
            h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' },
              uidIn,
              h('button', { type: 'button', class: 'btn', disabled: isRev, onclick: function () { hy.saveShopeeUserId(sh.shop_id, uidIn.value.trim()).then(function () { loadShopee(true); }).catch(function (e) { setBanner(e.message, true); }); } }, 'Simpan User ID'),
              h('button', { type: 'button', class: 'btn', disabled: isRev, onclick: function () { hy.refreshShopeeShop(sh.shop_id).then(function () { loadShopee(true); }).catch(function (e) { setBanner(e.message, true); }); } }, 'Refresh Token'),
              h('button', { type: 'button', class: 'btn', disabled: isRev, onclick: function () { hy.disconnectShopeeShop(sh.shop_id).then(function () { loadShopee(true); }).catch(function (e) { setBanner(e.message, true); }); } }, 'Putuskan')
            )
          ));
        });
      }
      var p2 = h('section', { class: 'panel stack' },
        h('div', { class: 'p-head' }, h('div', null, h('h2', { text: 'Daftar Toko Terhubung (' + shops.length + ')' }), h('p', { class: 'p-sub', text: 'Token OAuth otomatis diperbarui oleh Worker sebelum masa berlaku habis.' }))),
        listBox
      );
      r.cfgWrap.appendChild(p1);
      r.cfgWrap.appendChild(p2);
    }

    function renderDataView(res) {
      if (typeof Z.renderShopeeDataView === "function") {
        Z.renderShopeeDataView({ pg: pg, r: r, state: state, fmtMonthYm: fmtMonthYm }, res);
      }
    }

    function loadShopee(force) {
      var hy = window.ZymunoHybrid;
      if (!hy || !hy.getSession()) return;
      var mySeq = ++state.seq;
      var reqFn = state.fn;
      state.loading = true;
      r.sub.textContent = 'Integrasi Shopee Open Platform API v2 + Arsip KV & Google Sheets (Opsi B) — pilih fungsi & filter bulan di bawah.';
      r.content.hidden = false;
      r.error.hidden = true;
      r.empty.hidden = true;
      r.fnSel.value = reqFn;
      r.syncDaysSel.value = String(state.syncDays);
      var isRev = hy.isReviewerRole();
      var isAdmin = hy.isAdminRole && hy.isAdminRole();
      if (isRev) state.demo = true;
      r.ai.hidden=isRev || state.demo;
      r.fnSel.querySelector('[value=auto]').hidden = !isAdmin;
      if (!isAdmin && ['connect','auto'].includes(state.fn)) state.fn = 'returns';
      var connectOpt = r.fnSel.querySelector('option[value="connect"]');
      if (connectOpt) connectOpt.hidden = !isAdmin;
      reqFn = state.fn;
      r.fnSel.value = reqFn;
      r.retSeg.hidden = reqFn !== 'returns';
      var isReport = reqFn === 'performance' || reqFn === 'reviews';
      var showDataCtl = !['connect','auto'].includes(reqFn) && !isReport;
      r.performance.hidden = !isReport;
      r.shopSel.hidden = ['connect','auto'].includes(reqFn);
      r.monthSel.hidden = !showDataCtl;
      r.syncDaysSel.hidden = !showDataCtl || !isAdmin || isRev || state.demo;
      r.syncBtn.hidden = !showDataCtl || !isAdmin || isRev || state.demo;
      r.demoBtn.hidden = isRev;
      r.demoBtn.textContent = state.demo ? 'Kembali ke Live API' : 'Preview Demo';

      refreshCoverage();
      if (reqFn === 'auto') {
        pg.redraws = [];
        report.clear();
        [r.mediaPanel,r.eqBox,r.minis,r.chPanel,r.tbPanel,r.bkPanel,r.demoBtn].forEach(function (box) { box.hidden = true; });
        r.cfgWrap.hidden = false;
        r.modeBadge.textContent = 'Admin';
        r.modeBadge.className = 'sp-badge live';
        r.sub.textContent = 'Jadwal otomatis • Zona waktu Jakarta';
        setBanner('', false);
        clear(r.cfgWrap);
        setStatus(pg,false,'Memuat status…');
        Z.renderShopeeClock(r.cfgWrap,hy,()=>mySeq===state.seq,(text,err)=>{
          state.loading=false;
          setStatus(pg,err,text);
          r.stamp.textContent='Status '+new Date().toLocaleTimeString('id-ID');
        });
        return;
      }
      if(reqFn==='reviews'){
        pg.redraws=[];
        report.clear();
        r.ai.hidden=true;
        [r.mediaPanel,r.cfgWrap,r.eqBox,r.minis,r.chPanel,r.tbPanel,r.bkPanel].forEach(box=>box.hidden=true);
        setBanner('',false);
        clear(r.performance);
        r.sub.textContent='Penilaian produk per toko · Tanggal WIB';
        r.modeBadge.textContent=state.demo?'Demo':'Arsip';
        r.modeBadge.className='sp-badge '+(state.demo?'demo':'live');
        r.stamp.textContent='';
        r.shopSel.disabled=true;
        setStatus(pg,false,'Membaca penilaian…');
        (state.demo?Promise.resolve({shops:Z.reviewDemo()}):hy.shopeeReviews()).then(({shops})=>{
          if(mySeq!==state.seq)return;
          if(!shops.some(s=>s.shop_id===state.shopId))state.shopId='all';
          populateShops(shops);
          Z.showReviews(r.performance,shops,state.shopId,state.demo,reviewPeriod);
          setStatus(pg,false,state.demo?'Simulasi untuk pratinjau.':'Sumber: arsip KV · Muat ulang tidak memanggil Shopee.');
        }).catch(()=>{if(mySeq===state.seq)setStatus(pg,true,'Arsip penilaian gagal dibaca. Coba muat ulang.');})
        .finally(()=>{if(mySeq===state.seq){state.loading=false;r.shopSel.disabled=false;}});
        return;
      }
      if (isReport) {
        pg.redraws = [];
        [r.mediaPanel,r.cfgWrap,r.eqBox,r.minis,r.chPanel,r.tbPanel,r.bkPanel].forEach(function (box) { box.hidden = true; });
        setBanner('', false);
        r.modeBadge.textContent = state.demo ? 'Demo' : 'Arsip';
        r.modeBadge.className = 'sp-badge ' + (state.demo ? 'demo' : 'live');
        r.sub.textContent = 'Ringkasan performa • Data tersimpan di Zymuno KV dan Google Sheets';
        r.shopSel.disabled = true;
        state.lastData = null;
        r.stamp.textContent = '';
        clear(r.performance);
        setStatus(pg, false, 'Membaca arsip toko…');
        report.load(hy, state.demo).then(function (data) {
          if (mySeq !== state.seq) return;
          state.loading = false;
          if (!data.shops.some(function (s) { return s.shop_id === state.shopId; })) state.shopId = 'all';
          populateShops(data.shops);
          r.shopSel.disabled = false;
          report.show(data, state.shopId);
          setStatus(pg, !!data.failures.length, data.failures.length ? 'Arsip tidak terbaca · ' + data.failures.join(', ') : (state.demo ? 'Simulasi untuk pratinjau.' : 'Filter memakai arsip lokal sesi ini. Muat ulang untuk membaca ulang arsip.'));
        }).catch(function (err) {
          if (mySeq !== state.seq) return;
          state.loading = false;
          setStatus(pg, true, 'Gagal membaca arsip. ' + err.message);
        });
        return;
      }
      r.shopSel.disabled = false;
      report.clear();
      Promise.all([hy.getShopeeConfig(), hy.getShopeeShops()]).then(function (meta) {
        if (mySeq !== state.seq) return;
        state.cfg = meta[0];
        state.shops = (meta[1] && meta[1].shops) || [];
        var choices = (isRev || state.demo) ? [{shop_id:'9001001',shop_name:'Zymuno.id'}, {shop_id:'9001002',shop_name:'Zymuno Fit'}] : state.shops;
        if (!choices.some(function (s) { return String(s.shop_id) === state.shopId; })) state.shopId = 'all';
        populateShops(choices);
        var useDemo = isRev || state.demo;
        r.modeBadge.textContent = isRev ? 'Reviewer Sandbox' : (useDemo ? 'Sandbox Demo' : (state.cfg.envMode === 'live' ? 'Live API' : 'Sandbox Live'));
        r.modeBadge.className = 'sp-badge ' + (useDemo ? 'demo' : 'live');
        r.syncDaysSel.hidden = !showDataCtl || !isAdmin || useDemo;
        r.syncBtn.hidden = !showDataCtl || !isAdmin || useDemo;

        if (reqFn === 'connect' && isAdmin) {
          state.loading = false;
          r.stamp.textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
          setStatus(pg, !state.cfg.hasPartnerKey, 'Kelola koneksi OAuth Shopee Seller & Partner Key (' + (state.cfg.envMode || 'sandbox').toUpperCase() + ').');
          setBanner(state.msg, state.msgErr);
          renderConnectView();
          return;
        }
        renderMediaUploadPanel(isRev || !isAdmin);
        return hy.fetchShopeeData({ fn: reqFn, shop_id: state.shopId, month: state.month, days: state.syncDays, demo: useDemo }).then(function (res) {
          if (mySeq !== state.seq) return;
          state.loading = false;
          state.lastData = res;
          if (res.month) state.month = res.month;
          populateArchiveMonths(res.months, res.month);
          var syncStamp = res.lastSync ? new Date(res.lastSync).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
          r.stamp.textContent = (res.lastSync ? 'Arsip ' : 'Diperbarui ') + syncStamp;
          var warns = res.warnings || [];
          setStatus(pg, warns.length > 0 && !itemsLen(res), (res.isDemo ? 'Sandbox Demo • ' : 'Arsip KV + Sheet • ') + (warns[0] || (r.fnSel.options[r.fnSel.selectedIndex].text + ' (' + fmtMonthYm(res.month || 'all') + ')')));
          setBanner(warns.join(' ') || state.msg, false);
          renderDataView(res);
        });
      }).catch(function (err) {
        if (mySeq !== state.seq) return;
        state.loading = false;
        setStatus(pg, true, 'Gagal memuat API Shopee: ' + (err && err.message ? err.message : String(err)));
        setBanner(err && err.message ? err.message : String(err), true);
      });
    }
    function itemsLen(res) { return res && Array.isArray(res.items) ? res.items.length : 0; }

    pg.draw = function () { pg.redraws.forEach(function (fn) { fn(); }); };
    pg.focusReviews=function(){
      if(state.syncing)return;
      reviewPeriod.showAlerts=true;
      state.fn='reviews';state.shopId='all';state.demo=false;state.lastData=null;
    };
    pg.render = function () {
      if (['auto','reviews'].includes(state.fn)) { if (!state.loading) loadShopee(false); return; }
      if (state.fn === 'performance') {
        if (!state.loading && !report.ready(window.ZymunoHybrid)) loadShopee(false);
        return;
      }
      if (!state.lastData && !state.cfg) loadShopee(false);
      else if (state.fn === 'connect') renderConnectView();
      else if (state.lastData) renderDataView(state.lastData);
    };
    window.addEventListener('zymuno:unauthorized', function () {
      state.seq++; state.loading = false; state.lastData = null; state.cfg = null;
      report.clear();clear(r.coverage);
    });
    pg.setNoticeFromRedirect = function (txt, isErr) {
      state.msg = txt; state.msgErr = !!isErr; state.fn = 'connect';
      loadShopee(true);
    };
    return pg;
  })();
  pages['shopee-api'] = shopeeApiPage;
})(window.ZymunoApp);
