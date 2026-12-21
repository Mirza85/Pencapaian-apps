/* Pencapaian Zymuno — Halaman Aktivitas Marketing Timeline */
(function (Z) {
  'use strict';
  var h = Z.h, clear = Z.clear, f0 = Z.f0, pageShell = Z.pageShell, setStatus = Z.setStatus, tileEl = Z.tileEl, setTile = Z.setTile, pages = Z.pages;

  var ACTIVITY_TYPES = [
    'Scale up budget Meta',
    'Scale down budget Meta',
    'Aktivasi Promo XTRA',
    'Nonaktifkan Promo XTRA',
    'Perubahan harga',
    'Perubahan voucher',
    'Perubahan campaign',
    'Perubahan strategi iklan',
    'Campaign tanggal kembar',
    'Payday',
    'Perubahan biaya platform',
    'Aktivitas kompetitor',
    'Gangguan stok',
    'Lainnya'
  ];
  var DIVISIONS = ['Semua Divisi', 'Akuisisi', 'Marketplace', 'CRM'];
  var MARKETPLACES = ['Semua', 'Shopee', 'Lazada', 'Meta Ads', 'Internal / WhatsApp'];
  var VARIANTS = ['Semua Varian', 'Zymuno Essential', 'Zymuno For Men', 'Zymuno For Femme'];
  var DEFAULT_STORES = ['Semua Toko', 'Zymuno.id', 'Zymuno Fit', 'Zymuno Nusantara', 'Zymuno Mall', 'Distributor Resmi Zymuno'];

  function wibToday() {
    return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  }
  function shiftIso(iso, days) {
    return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
  }
  function fmtWibTs(iso) {
    if (!iso) return '–';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta'
      }) + ' WIB';
    } catch (e) { return String(iso); }
  }
  function storeChoices() {
    var seen = {}, list = ['Semua Toko'];
    DEFAULT_STORES.forEach(function (n) { if (!seen[n]) { seen[n] = true; list.push(n); } });
    var stores = Z.DATA && Z.DATA.iklan && Array.isArray(Z.DATA.iklan.stores) ? Z.DATA.iklan.stores : [];
    stores.forEach(function (s) {
      var n = String(s.name || s.shop_name || '').trim();
      if (n && !seen[n]) { seen[n] = true; list.push(n); }
    });
    return list;
  }

  var aktivitasPage = (function () {
    var pg = { id: 'aktivitas', nav: 'aktivitas', r: {}, redraws: [] };
    pg.el = h('section', { class: 'page', 'data-page': 'aktivitas', hidden: true });
    var state = { items: [], logs: [], updatedAt: '', isDemo: false, loading: false, saving: false, editId: '', month: 'all', division: 'all', store: 'all', query: '' };

    pageShell(pg, 'Aktivitas Marketing', {
      month: false, basis: false,
      extra: function (bar) {
        var r = pg.r;
        r.monthSel = h('select', { class: 'sel', 'aria-label': 'Filter bulan aktivitas' }, h('option', { value: 'all', text: 'Semua Bulan' }));
        r.monthSel.addEventListener('change', function (e) { state.month = e.target.value; renderList(); });
        r.divSel = h('select', { class: 'sel', 'aria-label': 'Filter divisi' },
          h('option', { value: 'all', text: 'Semua Divisi' }),
          h('option', { value: 'Akuisisi', text: 'Akuisisi' }),
          h('option', { value: 'Marketplace', text: 'Marketplace' }),
          h('option', { value: 'CRM', text: 'CRM' })
        );
        r.divSel.addEventListener('change', function (e) { state.division = e.target.value; renderList(); });
        r.storeSel = h('select', { class: 'sel', 'aria-label': 'Filter toko' }, h('option', { value: 'all', text: 'Semua Toko' }));
        r.storeSel.addEventListener('change', function (e) { state.store = e.target.value; renderList(); });
        r.searchInp = h('input', { type: 'search', class: 'inp', style: 'min-width:170px', placeholder: 'Cari jenis / catatan...' });
        r.searchInp.addEventListener('input', function (e) { state.query = String(e.target.value || '').toLowerCase().trim(); renderList(); });
        r.sheetSyncBtn = h('button', { type: 'button', class: 'btn', onclick: function () { runSyncSheet(); } }, 'Sinkron ke Sheet');
        bar.appendChild(r.monthSel);
        bar.appendChild(r.divSel);
        bar.appendChild(r.storeSel);
        bar.appendChild(r.searchInp);
        bar.appendChild(r.sheetSyncBtn);
      }
    });

    var reloadBtn = pg.el.querySelector('.filters button.btn:last-child');
    if (reloadBtn) {
      var clone = reloadBtn.cloneNode(true);
      clone.addEventListener('click', function () { loadActivities(true); });
      reloadBtn.parentNode.replaceChild(clone, reloadBtn);
    }

    var r = pg.r;
    r.msgBox = h('div', { class: 'notice', hidden: true });
    r.eqBox = h('section', { class: 'eq', 'aria-label': 'Ringkasan Aktivitas' }, tileEl(pg, 'A1'), tileEl(pg, 'A2', '•'), tileEl(pg, 'A3', '→'));
    r.formPanel = h('section', { class: 'panel stack', hidden: true });
    r.listPanel = h('section', { class: 'panel stack' });
    r.logPanel = h('section', { class: 'panel stack' });
    r.content.appendChild(h('div', { class: 'stack' }, r.msgBox, r.eqBox, r.formPanel, r.listPanel, r.logPanel));

    function setBanner(text, isErr) {
      if (!text) { r.msgBox.hidden = true; return; }
      clear(r.msgBox);
      r.msgBox.className = isErr ? 'err' : 'notice';
      r.msgBox.appendChild(h('b', { text: isErr ? 'Perhatian' : 'Aktivitas Marketing' }));
      r.msgBox.appendChild(h('span', { text: text }));
      r.msgBox.hidden = false;
    }

    function populateFilters() {
      var months = {}, stores = {}, curM = state.month, curS = state.store;
      state.items.forEach(function (it) {
        if (it.startDate) months[it.startDate.slice(0, 7)] = true;
        if (it.store) stores[it.store] = true;
      });
      clear(r.monthSel);
      r.monthSel.appendChild(h('option', { value: 'all', text: 'Semua Bulan (' + state.items.length + ')' }));
      Object.keys(months).sort().reverse().forEach(function (ym) {
        r.monthSel.appendChild(h('option', { value: ym, text: ym, selected: ym === curM }));
      });
      clear(r.storeSel);
      r.storeSel.appendChild(h('option', { value: 'all', text: 'Semua Toko' }));
      Object.keys(stores).sort().forEach(function (st) {
        r.storeSel.appendChild(h('option', { value: st, text: st, selected: st === curS }));
      });
    }

    function filteredItems() {
      return state.items.filter(function (it) {
        if (state.month !== 'all' && String(it.startDate || '').slice(0, 7) !== state.month) return false;
        if (state.division !== 'all' && String(it.division || '') !== state.division) return false;
        if (state.store !== 'all' && String(it.store || '') !== state.store) return false;
        if (state.query) {
          var hay = [it.id, it.activityType, it.division, it.marketplace, it.store, it.variant, it.beforeState, it.afterState, it.goal, it.notes, it.createdBy].join(' ').toLowerCase();
          if (hay.indexOf(state.query) < 0) return false;
        }
        return true;
      });
    }

    var formRefs = null;
    function renderForm(isAdmin, isRev) {
      clear(r.formPanel);
      if (!isAdmin || isRev) {
        r.formPanel.hidden = true;
        return;
      }
      r.formPanel.hidden = false;
      var today = wibToday();
      var editing = state.editId ? state.items.filter(function (x) { return x.id === state.editId; })[0] : null;
      var typeIn = h('select', { class: 'sel' }, ACTIVITY_TYPES.map(function (t) { return h('option', { value: t, text: t }); }));
      var customTypeIn = h('input', { type: 'text', class: 'inp', placeholder: 'Tulis jenis aktivitas khusus...', hidden: true });
      var startIn = h('input', { type: 'date', class: 'inp', value: (editing && editing.startDate) || today });
      var endIn = h('input', { type: 'date', class: 'inp', value: (editing && editing.endDate) || today });
      var divIn = h('select', { class: 'sel' }, DIVISIONS.map(function (d) { return h('option', { value: d, text: d }); }));
      var mpIn = h('select', { class: 'sel' }, MARKETPLACES.map(function (m) { return h('option', { value: m, text: m }); }));
      var storeIn = h('select', { class: 'sel' }, storeChoices().map(function (s) { return h('option', { value: s, text: s }); }));
      var varIn = h('select', { class: 'sel' }, VARIANTS.map(function (v) { return h('option', { value: v, text: v }); }));
      var beforeIn = h('textarea', { class: 'inp', rows: 2, placeholder: 'Misal: Budget Meta Rp65 jt/hari, Promo XTRA aktif 4%...' });
      var afterIn = h('textarea', { class: 'inp', rows: 2, placeholder: 'Misal: Budget Meta Rp85 jt/hari (+30%), Promo XTRA nonaktif...' });
      var goalIn = h('input', { type: 'text', class: 'inp', placeholder: 'Misal: Uji dampak scale up Meta terhadap trafik & omzet Marketplace' });
      var notesIn = h('textarea', { class: 'inp', rows: 2, placeholder: 'Catatan tambahan, link/ID promo, kondisi kompetitor, atau tanggal kembar...' });

      if (editing) {
        if (ACTIVITY_TYPES.indexOf(editing.activityType) >= 0) {
          typeIn.value = editing.activityType;
        } else {
          typeIn.value = 'Lainnya';
          customTypeIn.hidden = false;
          customTypeIn.value = editing.activityType || '';
        }
        divIn.value = DIVISIONS.indexOf(editing.division) >= 0 ? editing.division : 'Semua Divisi';
        mpIn.value = MARKETPLACES.indexOf(editing.marketplace) >= 0 ? editing.marketplace : 'Semua';
        if (!Array.prototype.some.call(storeIn.options, function (o) { return o.value === editing.store; }) && editing.store) {
          storeIn.appendChild(h('option', { value: editing.store, text: editing.store }));
        }
        storeIn.value = editing.store || 'Semua Toko';
        varIn.value = VARIANTS.indexOf(editing.variant) >= 0 ? editing.variant : 'Semua Varian';
        beforeIn.value = editing.beforeState || '';
        afterIn.value = editing.afterState || '';
        goalIn.value = editing.goal || '';
        notesIn.value = editing.notes || '';
      }

      typeIn.addEventListener('change', function () {
        customTypeIn.hidden = typeIn.value !== 'Lainnya';
        if (!customTypeIn.hidden) customTypeIn.focus();
      });
      startIn.addEventListener('change', function () {
        if (!endIn.value || endIn.value < startIn.value) endIn.value = startIn.value;
      });

      var formMsg = h('p', { class: 'p-note', role: 'status', text: 'Tersimpan ke Cloudflare KV + tab "Aktivitas Marketing" (Google Sheet) dan otomatis terbaca di Zymuno AI Knowledge & AI Center.' });
      var submitBtn = h('button', {
        type: 'button', class: 'btn sp-btn-pri',
        onclick: function () {
          var actType = typeIn.value === 'Lainnya' ? customTypeIn.value.trim() : typeIn.value;
          if (!actType) { formMsg.textContent = 'Isi jenis aktivitas terlebih dahulu.'; return; }
          if (!startIn.value) { formMsg.textContent = 'Isi tanggal mulai.'; return; }
          var endVal = endIn.value || startIn.value;
          if (endVal < startIn.value) { formMsg.textContent = 'Tanggal selesai tidak boleh sebelum tanggal mulai.'; return; }
          var hy = window.ZymunoHybrid;
          if (!hy) return;
          submitBtn.disabled = true;
          submitBtn.textContent = 'Menyimpan...';
          hy.saveMarketingActivity({
            id: editing ? editing.id : '',
            startDate: startIn.value,
            endDate: endVal,
            division: divIn.value,
            marketplace: mpIn.value,
            store: storeIn.value,
            variant: varIn.value,
            activityType: actType,
            beforeState: beforeIn.value.trim(),
            afterState: afterIn.value.trim(),
            goal: goalIn.value.trim(),
            notes: notesIn.value.trim()
          }).then(function (res) {
            state.editId = '';
            state.items = res.items || state.items;
            state.logs = res.logs || state.logs;
            state.updatedAt = res.updatedAt || new Date().toISOString();
            if (Z.DATA) Z.DATA.aktivitas = state.items;
            var shNote = res.sheetSync && res.sheetSync.ok
              ? ' • Sinkron ke Google Sheet ("' + (res.sheetSync.sheetName || 'Aktivitas Marketing') + '") OK'
              : (res.sheetSync && res.sheetSync.error ? ' • KV OK (Sheet: ' + res.sheetSync.error + ')' : ' • Tersimpan di KV');
            setStatus(pg, false, 'Aktivitas "' + actType + '" tersimpan' + shNote);
            populateFilters();
            renderForm(true, false);
            renderList();
          }).catch(function (err) {
            submitBtn.disabled = false;
            submitBtn.textContent = editing ? 'Simpan Perubahan' : 'Simpan Aktivitas';
            formMsg.textContent = 'Gagal menyimpan: ' + (err && err.message ? err.message : String(err));
          });
        }
      }, editing ? 'Simpan Perubahan' : 'Simpan Aktivitas');

      var cancelBtn = editing ? h('button', {
        type: 'button', class: 'btn',
        onclick: function () { state.editId = ''; renderForm(true, false); }
      }, 'Batal Edit') : null;

      var quickOneDay = h('button', { type: 'button', class: 'btn', onclick: function () { endIn.value = startIn.value || today; } }, '1 Hari');
      var quickSevenDay = h('button', { type: 'button', class: 'btn', onclick: function () { endIn.value = shiftIso(startIn.value || today, 6); } }, '7 Hari');

      r.formPanel.appendChild(h('div', { class: 'p-head' },
        h('div', null,
          h('h2', { text: editing ? ('Edit Aktivitas: ' + editing.id) : 'Catat Aktivitas Marketing Baru' }),
          h('p', { class: 'p-sub', text: 'Catat perubahan budget, promo, harga, campaign, atau gangguan stok sebagai konteks analisis Gemini & evaluasi sebelum-sesudah.' })
        )
      ));
      r.formPanel.appendChild(h('div', { class: 'ev-grid' },
        h('label', { class: 'ev-field' }, h('span', { text: 'Jenis Aktivitas' }), typeIn, customTypeIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Divisi' }), divIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Tanggal Mulai (WIB)' }), startIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Tanggal Selesai (WIB)' }), h('div', { style: 'display:flex;gap:6px;align-items:center' }, endIn, quickOneDay, quickSevenDay)),
        h('label', { class: 'ev-field' }, h('span', { text: 'Marketplace / Kanal' }), mpIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Toko' }), storeIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Varian Produk' }), varIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Tujuan Aktivitas' }), goalIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Kondisi Sebelum' }), beforeIn),
        h('label', { class: 'ev-field' }, h('span', { text: 'Kondisi Sesudah' }), afterIn)
      ));
      r.formPanel.appendChild(h('label', { class: 'ev-field' }, h('span', { text: 'Catatan / Detail Tambahan' }), notesIn));
      r.formPanel.appendChild(h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center' }, submitBtn, cancelBtn));
      r.formPanel.appendChild(formMsg);
      formRefs = { startIn: startIn };
    }

    function renderList() {
      var list = filteredItems();
      var divCnt = { Akuisisi: 0, Marketplace: 0, CRM: 0, 'Semua Divisi': 0 };
      list.forEach(function (it) { divCnt[it.division] = (divCnt[it.division] || 0) + 1; });
      var topDiv = Object.keys(divCnt).sort(function (a, b) { return divCnt[b] - divCnt[a]; })[0] || '–';
      var latest = list[0];

      setTile(pg, 'A1', 'Aktivitas Ditampilkan', f0(list.length) + ' aktivitas', 'Total arsip: ' + f0(state.items.length) + ' catatan');
      setTile(pg, 'A2', 'Fokus Divisi Dominan', list.length ? topDiv : '–', 'Acq: ' + f0(divCnt.Akuisisi || 0) + ' • MP: ' + f0(divCnt.Marketplace || 0) + ' • CRM: ' + f0(divCnt.CRM || 0));
      setTile(pg, 'A3', 'Aktivitas Terbaru', latest ? latest.activityType : 'Belum ada catatan', latest ? (latest.startDate + ' • ' + (latest.store || 'Semua Toko')) : 'Tambahkan aktivitas pertama di atas');

      clear(r.listPanel);
      r.listPanel.appendChild(h('div', { class: 'p-head' },
        h('div', null,
          h('h2', { text: 'Timeline Aktivitas Marketing (' + f0(list.length) + ')' }),
          h('p', { class: 'p-sub', text: state.isDemo ? 'Menampilkan simulasi Sandbox Demo untuk Reviewer.' : 'Terhubung ke tab Aktivitas pada Zymuno AI Knowledge & konteks AI Center.' })
        )
      ));

      if (!list.length) {
        r.listPanel.appendChild(h('p', { class: 'p-sub', text: 'Belum ada aktivitas marketing yang sesuai filter. Catat perubahan promo, budget, atau harga di panel atas.' }));
        return;
      }

      var hy = window.ZymunoHybrid;
      var canEdit = !!(hy && hy.isAdminRole && hy.isAdminRole() && !hy.isReviewerRole());
      var canAi = !!(hy && !hy.isReviewerRole() && typeof Z.openAI === 'function');

      var cards = h('div', { class: 'stack' });
      list.forEach(function (it) {
        var dateSpan = it.endDate && it.endDate !== it.startDate ? (it.startDate + ' s/d ' + it.endDate) : it.startDate;
        var badges = h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' },
          h('span', { class: 'sp-cat-tag', text: dateSpan }),
          h('span', { class: 'sp-cat-tag', text: it.division || 'Semua Divisi' }),
          h('span', { class: 'sp-cat-tag', text: it.marketplace || 'Semua' }),
          h('span', { class: 'sp-cat-tag', text: it.store || 'Semua Toko' }),
          it.variant && it.variant !== 'Semua Varian' ? h('span', { class: 'sp-cat-tag', text: it.variant }) : null
        );
        var actBtns = h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' });
        if (canAi) {
          actBtns.appendChild(h('button', {
            type: 'button', class: 'btn',
            onclick: function () {
              var pre = shiftIso(it.startDate, -7);
              var today = wibToday();
              var post = shiftIso(it.endDate || it.startDate, 7);
              if (post > today) post = today;
              Z.openAI('chat', 'all', '', [pre, post]);
            }
          }, '✦ Analisis di AI Center'));
        }
        if (canEdit) {
          actBtns.appendChild(h('button', {
            type: 'button', class: 'btn',
            onclick: function () {
              state.editId = it.id;
              renderForm(true, false);
              r.formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }, 'Edit'));
          actBtns.appendChild(h('button', {
            type: 'button', class: 'btn',
            onclick: function () {
              if (!confirm('Hapus aktivitas "' + it.activityType + '" (' + it.startDate + ')?')) return;
              hy.deleteMarketingActivity(it.id).then(function (res) {
                if (state.editId === it.id) state.editId = '';
                state.items = res.items || [];
                state.logs = res.logs || state.logs;
                state.updatedAt = res.updatedAt || '';
                if (Z.DATA) Z.DATA.aktivitas = state.items;
                setStatus(pg, false, 'Aktivitas dihapus & arsip diperbarui.');
                populateFilters();
                renderForm(true, false);
                renderList();
              }).catch(function (e) { setBanner(e.message, true); });
            }
          }, 'Hapus'));
        }

        cards.appendChild(h('div', { class: 'sp-shop-row', style: 'align-items:flex-start;flex-direction:column;gap:8px;padding:12px 14px' },
          h('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:10px;width:100%;flex-wrap:wrap' },
            h('div', { style: 'display:flex;flex-direction:column;gap:6px' },
              h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' },
                h('b', { text: it.activityType }),
                h('small', { style: 'opacity:.7', text: it.id })
              ),
              badges
            ),
            actBtns
          ),
          (it.beforeState || it.afterState) ? h('div', { style: 'font-size:13px;line-height:1.5' },
            it.beforeState ? h('div', null, h('b', { text: 'Sebelum: ' }), h('span', { text: it.beforeState })) : null,
            it.afterState ? h('div', null, h('b', { text: 'Sesudah: ' }), h('span', { text: it.afterState })) : null
          ) : null,
          it.goal ? h('div', { style: 'font-size:13px' }, h('b', { text: 'Tujuan: ' }), h('span', { text: it.goal })) : null,
          it.notes ? h('div', { style: 'font-size:13px;opacity:.9' }, h('b', { text: 'Catatan: ' }), h('span', { text: it.notes })) : null,
          h('small', { style: 'opacity:.7', text: 'Dibuat oleh: ' + (it.createdBy || 'Admin') + ' • Diperbarui: ' + fmtWibTs(it.timestamp) })
        ));
      });
      r.listPanel.appendChild(cards);
      renderLogPanel();
    }

    function renderLogPanel() {
      clear(r.logPanel);
      var logs = state.logs || [];
      r.logPanel.appendChild(h('div', { class: 'p-head' },
        h('div', null,
          h('h2', { text: 'Activity Log — Riwayat Input & Perubahan (' + f0(logs.length) + ')' }),
          h('p', { class: 'p-sub', text: 'Setiap input, edit, hapus, dan sinkronisasi aktivitas tercatat otomatis ke KV & sheet "Activity Log" di Data Zymuno Apps V2.' })
        )
      ));
      if (!logs.length) {
        r.logPanel.appendChild(h('p', { class: 'p-sub', text: 'Belum ada riwayat perubahan aktivitas tercatat.' }));
        return;
      }
      var tbody = h('tbody', null, logs.slice(0, 50).map(function (lg) {
        return h('tr', null,
          h('td', { text: fmtWibTs(lg.timestamp) }),
          h('td', null, h('span', { class: 'sp-cat-tag', text: lg.action || 'CREATE' })),
          h('td', { text: lg.activityId || '–' }),
          h('td', { text: lg.activityType || '–' }),
          h('td', { text: (lg.startDate || '–') + (lg.endDate && lg.endDate !== lg.startDate ? ' s/d ' + lg.endDate : '') }),
          h('td', { text: (lg.division || 'Semua') + ' • ' + (lg.store || 'Semua') }),
          h('td', { text: lg.actor || 'Admin' }),
          h('td', { text: lg.detail || '–' })
        );
      }));
      r.logPanel.appendChild(h('div', { class: 'tscroll' },
        h('table', { class: 'wide' },
          h('thead', null, h('tr', null, ['Waktu (WIB)', 'Aksi', 'ID Aktivitas', 'Jenis Aktivitas', 'Periode', 'Divisi & Toko', 'Oleh', 'Detail'].map(function (t) { return h('th', { text: t }); }))),
          tbody
        )
      ));
    }

    function runSyncSheet() {
      var hy = window.ZymunoHybrid;
      if (!hy || !hy.isAdminRole || !hy.isAdminRole() || hy.isReviewerRole()) return;
      r.sheetSyncBtn.disabled = true;
      r.sheetSyncBtn.textContent = 'Menyinkronkan...';
      hy.syncMarketingActivitiesToSheet().then(function (res) {
        r.sheetSyncBtn.disabled = false;
        r.sheetSyncBtn.textContent = 'Sinkron ke Sheet';
        var sh = res && res.sheetSync;
        if (sh && sh.ok) {
          if (res.logs) { state.logs = res.logs; renderLogPanel(); }
          setStatus(pg, false, 'Sinkron Google Sheet OK (' + f0(sh.synced || state.items.length) + ' aktivitas, ' + f0(sh.logsSynced || (state.logs || []).length) + ' log).');
          setBanner('', false);
        } else {
          setBanner((sh && sh.error) || 'Web App URL Apps Script belum terhubung atau belum di-deploy ulang.', true);
        }
      }).catch(function (err) {
        r.sheetSyncBtn.disabled = false;
        r.sheetSyncBtn.textContent = 'Sinkron ke Sheet';
        setBanner(err && err.message ? err.message : String(err), true);
      });
    }

    function loadActivities(force) {
      var hy = window.ZymunoHybrid;
      if (!hy || !hy.getSession()) return;
      var isRev = hy.isReviewerRole();
      var isAdmin = !!(hy.isAdminRole && hy.isAdminRole());
      r.sub.textContent = 'Pencatatan perubahan strategi marketing (Meta, Promo XTRA, harga, voucher, campaign, stok) sebagai konteks AI Knowledge & analisis sebelum-sesudah.';
      r.content.hidden = false;
      r.error.hidden = true;
      r.empty.hidden = true;
      r.sheetSyncBtn.hidden = !isAdmin || isRev;
      setStatus(pg, false, 'Memuat riwayat aktivitas marketing...');
      hy.getMarketingActivities(!!force).then(function (res) {
        state.items = (res && res.items) || [];
        state.logs = (res && res.logs) || [];
        state.updatedAt = (res && res.updatedAt) || '';
        state.isDemo = !!(res && res.isDemo);
        if (Z.DATA && !state.isDemo) Z.DATA.aktivitas = state.items;
        r.stamp.textContent = state.updatedAt ? ('Diperbarui ' + fmtWibTs(state.updatedAt)) : 'Siap';
        setStatus(pg, false, state.isDemo ? 'Sandbox Demo Aktivitas Marketing.' : ('Tersimpan ' + f0(state.items.length) + ' aktivitas di KV & siap sinkron ke Sheet.'));
        setBanner('', false);
        populateFilters();
        renderForm(isAdmin, isRev);
        renderList();
      }).catch(function (err) {
        setStatus(pg, true, 'Gagal memuat aktivitas: ' + (err && err.message ? err.message : String(err)));
        setBanner(err && err.message ? err.message : String(err), true);
      });
    }

    pg.draw = function () {};
    pg.render = function () {
      if (!state.items.length && !state.loading) loadActivities(false);
      else {
        var hy = window.ZymunoHybrid;
        renderForm(!!(hy && hy.isAdminRole && hy.isAdminRole()), !!(hy && hy.isReviewerRole && hy.isReviewerRole()));
        renderList();
      }
    };
    return pg;
  })();
  pages['aktivitas'] = aktivitasPage;
})(window.ZymunoApp);
