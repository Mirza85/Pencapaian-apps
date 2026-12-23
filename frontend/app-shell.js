/* Pencapaian Zymuno — Navigasi, Muat Data, Pengaturan, & Auth Gate */
(function (Z) {
  'use strict';
  var $ = Z.$, h = Z.h, clear = Z.clear, icon = Z.icon, th = Z.th, compact = Z.compact, pages = Z.pages;

  /* ================= navigasi dan muat data ================= */
  var NAV = [
    { id: 'overview', name: 'Overview', icon: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>' },
    { id: 'kontribusi', name: 'Kontribusi', icon: '<rect x="3" y="10" width="4" height="10" rx="1"/><rect x="10" y="6" width="4" height="14" rx="1"/><rect x="17" y="12" width="4" height="8" rx="1"/><path d="M3 7l6-3 6 4 6-5"/>' },
    { id: 'intelligence', name: 'Marketing Intelligence', icon: '<path d="M12 3l2.1 4.6L19 9.7l-4.9 2.1L12 16.5l-2.1-4.7L5 9.7l4.9-2.1z"/><path d="M5 20l1-2.3 2.3-1-2.3-1L5 13.5l-1 2.2-2.3 1 2.3 1z"/>' },
    { id: 'marketplace', name: 'Marketplace', icon: '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>' },
    { id: 'iklan', name: 'Iklan', icon: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>' },
    { id: 'shopee-api', name: 'API Shopee', icon: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>' },
    { id: 'database-sku', name: 'Database SKU', icon: '<path d="M4 7h16M4 12h16M4 17h10"/><circle cx="19" cy="17" r="2"/>' },
    { id: 'tinjauan', name: 'Tinjauan Produk', icon: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>' },
    { id: 'varian', name: 'Data Varian', icon: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>' },
    { id: 'akuisisi', name: 'Akuisisi', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>' },
    { id: 'crm', name: 'CRM', icon: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>' },
    { id: 'estimasi', name: 'Estimasi', icon: '<path d="M3 17l5-5 4 3 8-9"/><path d="M15 6h5v5"/>' },
    { id: 'evaluasi', name: 'Evaluasi', icon: '<path d="M9 5H5v16h14V5h-4"/><path d="M9 3h6v4H9zM8 12h8M8 16h5"/>' },
    { id: 'aktivitas', name: 'Aktivitas Marketing', icon: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M8 14h4M8 18h7"/>' }
  ];
  var currentPage = 'overview';

  function buildNav() {
    var nav = clear($('#nav')), host = $('#pages');
    Z.workspace.build(nav, NAV, go);
    NAV.forEach(function (p) { host.appendChild(pages[p.id].el); });
  }
  function renderCurrent() {
    if ((Z.DATA || currentPage === 'shopee-api' || currentPage === 'database-sku' || currentPage === 'aktivitas' || currentPage === 'intelligence') && pages[currentPage]) pages[currentPage].render();
  }
  function go(id) {
    currentPage = id;
    Z.workspace.active(id);
    if (id === 'shopee-api' || id === 'database-sku' || id === 'aktivitas' || id === 'intelligence') { var f = $('#fatal'); if (f) f.hidden = true; }
    Object.keys(pages).forEach(function (k) { pages[k].el.hidden = k !== id; });
    document.querySelectorAll('#nav button').forEach(function (b) {
      if (b.getAttribute('data-p') === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    try { history.replaceState(null, '', '#' + id); } catch (e) { /* di dalam iframe Apps Script, abaikan */ }
    renderCurrent();
    window.scrollTo(0, 0);
    if (window.ZymunoHybrid && window.ZymunoHybrid.getSession && window.ZymunoHybrid.getSession()) {
      window.ZymunoHybrid.sendHeartbeat(id, false).then(function (hb) {
        var c = $('#hy-online-cnt');
        if (hb && hb.onlineCount != null && c) c.textContent = String(hb.onlineCount);
      }).catch(function () {});
    }
  }

  function load(force, usePublicFallback, silent) {
    if (!silent) document.body.classList.add('busy');
    var ok = function (payload) {
      Z.DATA = payload;
      Z.DATA.errors = Z.DATA.errors || {};
      $('#fatal').hidden = true;
      $('#boot').hidden = true;
      document.body.classList.remove('busy');
      var modeLbl = $('#hy-mode-lbl');
      if (modeLbl) modeLbl.textContent = payload && payload.sourceMode === 'sandbox-demo' ? 'Demo' : (payload && payload.sourceMode === 'sheet-fallback' ? 'Sheet' : 'GAS');
      renderCurrent();
    };
    var fail = function (err) {
      document.body.classList.remove('busy');
      $('#boot').hidden = true;
      if (silent && Z.DATA) return; // cache lokal tetap tampil
      var msg = err && err.message ? err.message : String(err);
      var box = clear($('#fatal'));
      box.className = 'err';
      box.appendChild(h('b', { text: 'Data tidak bisa dimuat' }));
      box.appendChild(h('p', { text: msg }));
      var acts = h('div', { class: 'fatal-actions' });
      acts.appendChild(h('button', { type: 'button', class: 'btn', text: 'Coba lagi', onclick: function () { box.hidden = true; $('#boot').hidden = false; load(true, false); } }));
      if (!usePublicFallback) {
        acts.appendChild(h('button', { type: 'button', class: 'btn', text: 'Muat Sementara via Sheet Publik', onclick: function () { box.hidden = true; $('#boot').hidden = false; load(true, true); } }));
      }
      acts.appendChild(h('button', { type: 'button', class: 'btn', text: 'Pengaturan API', onclick: function () { var b = $('#hy-cfg-btn'); if (b) b.click(); } }));
      box.appendChild(acts);
      box.hidden = false;
    };
    if (window.ZymunoHybrid) {
      window.ZymunoHybrid.getAllData(!!force, !!usePublicFallback).then(ok).catch(fail);
    } else if (window.google && google.script && google.script.run) {
      google.script.run.withSuccessHandler(ok).withFailureHandler(fail).getAllData(!!force);
    } else {
      fail(new Error('Bridge API belum tersedia.'));
    }
  }

  /* ---------- Pengaturan API, Tema, & PWA Install ---------- */
  (function setupHybridControls() {
    var hy = window.ZymunoHybrid;
    if (!hy) return;
    var cfgBtn = $('#hy-cfg-btn'), modal = $('#hy-modal'), closeBtn = $('#hy-m-close');
    var inUrl = $('#hy-in-url'), inKey = $('#hy-in-key'), inSheet = $('#hy-in-sheet');
    var testBtn = $('#hy-m-test'), fbBtn = $('#hy-m-fallback'), saveCfgBtn = $('#hy-m-save'), msgEl = $('#hy-m-msg');
    var installBtn = $('#hy-install-btn'), deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault(); deferredPrompt = e; installBtn.hidden = false;
    });
    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (r) { if (r && r.outcome === 'accepted') installBtn.hidden = true; deferredPrompt = null; });
    });

    Z.workspace.themes(hy);
    cfgBtn.addEventListener('click', function () {
      var c = hy.getConfig();
      inUrl.value = c.appsScriptUrl || '';
      inKey.value = c.appsScriptApiKey || '';
      inSheet.value = c.spreadsheetId || '';
      msgEl.textContent = '';
      modal.hidden = false;
    });
    closeBtn.addEventListener('click', function () { modal.hidden = true; });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.hidden = true; });
    testBtn.addEventListener('click', function () {
      var u = inUrl.value.trim();
      if (!u) { msgEl.textContent = 'Isi URL Web App Apps Script terlebih dahulu.'; return; }
      msgEl.textContent = 'Menguji koneksi Apps Script...';
      hy.pingAppsScript(u, inKey.value.trim()).then(function (r) {
        msgEl.textContent = 'Aktif! Terhubung ke "' + (r.spreadsheetName || 'Spreadsheet') + '": ' + (r.evaluasiCount || 0) + ' Evaluasi, ' + (r.tinjauanCount || 0) + ' baris Tinjauan Produk.';
      }).catch(function (e) {
        msgEl.textContent = e && e.message ? e.message : String(e);
      });
    });
    fbBtn.addEventListener('click', function () {
      hy.setConfig({ appsScriptUrl: inUrl.value.trim(), appsScriptApiKey: inKey.value.trim(), spreadsheetId: inSheet.value.trim() });
      modal.hidden = true;
      load(true, true);
    });
    saveCfgBtn.addEventListener('click', function () {
      hy.setConfig({ appsScriptUrl: inUrl.value.trim(), appsScriptApiKey: inKey.value.trim(), spreadsheetId: inSheet.value.trim() });
      modal.hidden = true;
      load(true, false);
    });
  })();

  var navBuilt = false;
  function init() {
    if (!navBuilt) {
      buildNav();
      navBuilt = true;
    }
    Z.initReviewBadge?.();
    var params = new URLSearchParams(location.search || (location.hash.indexOf('?') >= 0 ? '?' + location.hash.split('?')[1] : ''));
    var spConnected = params.get('shopee_connected');
    var spShop = params.get('shop_id');
    var spErr = params.get('shopee_error');
    var start = (location.hash || '').slice(1).split('?')[0];
    if (spConnected || spErr) start = 'shopee-api';
    go(NAV.some(function (p) { return p.id === start; }) ? start : 'overview');
    if (spConnected && pages['shopee-api'] && pages['shopee-api'].setNoticeFromRedirect) {
      pages['shopee-api'].setNoticeFromRedirect('Toko Shopee #' + (spShop || '') + ' berhasil dihubungkan via OAuth!', false);
      try { history.replaceState(null, '', location.pathname + '#shopee-api'); } catch (e) {}
    } else if (spErr && pages['shopee-api'] && pages['shopee-api'].setNoticeFromRedirect) {
      pages['shopee-api'].setNoticeFromRedirect('OAuth Shopee gagal: ' + spErr, true);
      try { history.replaceState(null, '', location.pathname + '#shopee-api'); } catch (e) {}
    }

    var raf = null, wasCompact = compact();
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(function () {
          if (!Z.DATA || !pages[currentPage]) return;
          if (wasCompact !== compact()) { wasCompact = compact(); renderCurrent(); }
          else if (typeof pages[currentPage].draw === 'function') pages[currentPage].draw();
        });
      }).observe($('#main'));
    }
    var cached = window.ZymunoHybrid && window.ZymunoHybrid.getCachedData();
    if (cached) {
      Z.DATA = cached;
      Z.DATA.errors = Z.DATA.errors || {};
      $('#boot').hidden = true;
      var modeLbl = $('#hy-mode-lbl');
      if (modeLbl) modeLbl.textContent = cached.sourceMode === 'sandbox-demo' ? 'Demo' : (cached.sourceMode === 'sheet-fallback' ? 'Sheet' : 'GAS');
      renderCurrent();
      load(false, false, true);
    } else {
      load(false, false, false);
    }
  }

  (function setupAuthGate() {
    var hy = window.ZymunoHybrid;
    var back = $('#hy-auth-back'), form = $('#hy-auth-form'), errEl = $('#hy-auth-err');
    var inUser = $('#hy-auth-user'), inPass = $('#hy-auth-pass'), subBtn = $('#hy-auth-submit');
    var gWrap = $('#hy-g-btn-wrap'), gNote = $('#hy-g-note');
    var userBox = $('#hy-user-box'), userNm = $('#hy-user-name'), userRl = $('#hy-user-role');
    var logoutBtn = $('#hy-logout-btn'), cfgBtn = $('#hy-cfg-btn');
    var onlineWrap = $('#hy-online-wrap'), onlineBtn = $('#hy-online-btn'), onlineCnt = $('#hy-online-cnt');
    var admModal = $('#hy-admin-modal'), admClose = $('#hy-adm-close'), admBody = $('#hy-adm-body');
    var hbTimer = null, googleInited = false;

    function roleLabel(role) {
      if (role === 'reviewer') return 'Shopee Reviewer (Sandbox)';
      if (role === 'admin') return 'PT Ethos Admin';
      return 'Member Tim (Read-Only)';
    }

    function sendPresencePing(force) {
      if (!hy || !hy.getSession || !hy.getSession()) return;
      hy.sendHeartbeat(currentPage || 'overview', !!force).then(function (res) {
        if (res && res.onlineCount != null && onlineCnt) {
          onlineCnt.textContent = String(res.onlineCount);
        }
      }).catch(function () {});
    }

    function startHeartbeat() {
      if (hbTimer) clearInterval(hbTimer);
      sendPresencePing(true);
      hbTimer = setInterval(function () {
        if (!document.hidden && hy && hy.getSession && hy.getSession()) {
          sendPresencePing(false);
        }
      }, 150000);
    }

    function initGoogleSignIn() {
      if (googleInited || !hy || !hy.getGoogleAuthConfig || !gWrap) return;
      hy.getGoogleAuthConfig().then(function (cfg) {
        if (!cfg || !cfg.clientId) {
          if (gNote) {
            gNote.textContent = 'Login Google siap dipakai setelah Admin mengisi Google Client ID pada menu Admin (pojok kanan atas).';
            gNote.hidden = false;
          }
          return;
        }
        var tries = 0;
        var waitSdk = setInterval(function () {
          tries++;
          if (window.google && google.accounts && google.accounts.id) {
            clearInterval(waitSdk);
            googleInited = true;
            google.accounts.id.initialize({
              client_id: cfg.clientId,
              callback: function (resp) {
                if (!resp || !resp.credential) return;
                if (errEl) errEl.hidden = true;
                hy.loginWithGoogle(resp.credential).then(function (sess) {
                  applySessionUI(sess);
                  init();
                }).catch(function (err) {
                  if (errEl) {
                    errEl.textContent = err && err.message ? err.message : 'Login Google gagal.';
                    errEl.hidden = false;
                  }
                });
              }
            });
            clear(gWrap);
            google.accounts.id.renderButton(gWrap, { theme: 'outline', size: 'large', width: 356, text: 'signin_with', shape: 'pill' });
            if (gNote) gNote.hidden = true;
          } else if (tries > 30) {
            clearInterval(waitSdk);
            if (gNote) { gNote.textContent = 'Script Google Identity gagal dimuat.'; gNote.hidden = false; }
          }
        }, 250);
      }).catch(function () {});
    }

    function openAdminModal(initialMsg) {
      if (!admModal || !admBody || !hy) return;
      admModal.hidden = false;
      clear(admBody).appendChild(h('p', { class: 'p-sub', text: 'Memuat daftar pengguna online & kontrol akses...' }));
      Promise.all([hy.getOnlinePresence(), hy.getAuthUsers()]).then(function (res) {
        var pres = res[0] || {};
        var usrRes = res[1] || {};
        var active = pres.users || [];
        var users = usrRes.users || [];
        var pending = usrRes.pending || [];
        var kvUsers = usrRes.kvUsers || [];
        if (onlineCnt && pres.onlineCount != null) onlineCnt.textContent = String(pres.onlineCount);
        clear(admBody);

        // 1. Pengguna sedang online
        admBody.appendChild(h('section', { class: 'panel', style: 'padding:14px 16px' },
          h('div', { class: 'p-head', style: 'margin-bottom:8px' }, h('h2', { text: 'Pengguna Online Saat Ini (' + active.length + ')' })),
          active.length
            ? h('div', { class: 'tscroll' }, h('table', { class: 'narrow' },
                h('thead', null, h('tr', null, ['Nama / Akun', 'Role', 'Halaman Aktif', 'Aktif Terakhir'].map(function (t) { return h('th', { text: t }); }))),
                h('tbody', null, active.map(function (u) {
                  var tm = u.lastSeen ? new Date(u.lastSeen).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '–';
                  var subTxt = u.email && u.email !== u.username ? (u.username + ' • ' + u.email) : (u.email || u.username || '');
                  return h('tr', null,
                    h('td', null, h('b', { text: u.displayName || u.username }), subTxt ? h('span', { class: 'sp-sku-meta', text: subTxt }) : null),
                    h('td', { text: String(u.role || 'member').toUpperCase() }),
                    h('td', { text: u.page || 'overview' }),
                    h('td', { text: tm })
                  );
                }))
              ))
            : h('p', { class: 'p-sub', text: 'Belum ada sesi aktif terdeteksi.' })
        ));

        // 2. Permintaan Login Google yang Menunggu Persetujuan
        admBody.appendChild(h('section', { class: 'panel', style: 'padding:14px 16px' },
          h('div', { class: 'p-head', style: 'margin-bottom:8px' }, h('h2', { text: 'Permintaan Login Google Menunggu Approval (' + pending.length + ')' })),
          pending.length
            ? h('div', { class: 'stack' }, pending.map(function (p) {
              return h('div', { class: 'sp-shop-row' },
                h('div', { class: 'sp-shop-meta' }, h('b', { text: p.displayName || p.email }), h('small', { text: p.email + ' • Minta akses' })),
                h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' },
                  h('button', { type: 'button', class: 'btn sp-btn-pri', text: 'Terima Member', onclick: function () { hy.saveAuthUser({ email: p.email, displayName: p.displayName, role: 'member' }).then(function (r) { openAdminModal(r && r.sheetSync && r.sheetSync.ok ? 'Member disetujui & sinkron ke Sheet.' : 'Member disetujui.'); }); } }),
                  h('button', { type: 'button', class: 'btn', text: 'Terima Admin', onclick: function () { hy.saveAuthUser({ email: p.email, displayName: p.displayName, role: 'admin' }).then(function (r) { openAdminModal(r && r.sheetSync && r.sheetSync.ok ? 'Admin disetujui & sinkron ke Sheet.' : 'Admin disetujui.'); }); } }),
                  h('button', { type: 'button', class: 'btn', text: 'Tolak', onclick: function () { hy.saveAuthUser({ action: 'dismiss_pending', email: p.email }).then(function () { openAdminModal(); }); } })
                )
              );
            }))
            : h('p', { class: 'p-sub', style: 'margin:0', text: 'Belum ada permintaan login Google yang menunggu persetujuan.' })
        ));

        // 3. CRUD Akun Pengguna (Tambah / Edit / Nonaktif / Hapus) + Sinkron Spreadsheet
        var editingUserId = null;
        var inNewUser = h('input', { type: 'text', class: 'inp', autocomplete: 'off', placeholder: 'Username (mis: budi)' });
        var inNewEmail = h('input', { type: 'email', class: 'inp', autocomplete: 'off', placeholder: 'Email Google (opsional)' });
        var inNewName = h('input', { type: 'text', class: 'inp', autocomplete: 'off', placeholder: 'Nama tampilan (mis: Budi Santoso)' });
        var inNewPass = h('input', { type: 'password', class: 'inp', autocomplete: 'new-password', placeholder: 'Password (wajib jika tanpa Google)' });
        var inNewRole = h('select', { class: 'sel' }, h('option', { value: 'member', text: 'Member (Read-Only Dashboard & SKU)' }), h('option', { value: 'admin', text: 'Admin (Akses Penuh & Koneksi)' }));
        var inNewActive = h('select', { class: 'sel' }, h('option', { value: 'true', text: 'Aktif' }), h('option', { value: 'false', text: 'Nonaktif (Blokir Login)' }));
        var usrMsg = h('span', { class: 'p-sub', text: typeof initialMsg === 'string' ? initialMsg : (usrRes.restoredFromSheet ? 'Akun dipulihkan otomatis dari tab "Manajemen Akun" Spreadsheet.' : '') });
        var cancelEditBtn = h('button', { type: 'button', class: 'btn', text: 'Batal Edit', hidden: true });
        var addUsrBtn = h('button', {
          type: 'button', class: 'btn sp-btn-pri', text: 'Simpan Akun',
          onclick: function () {
            addUsrBtn.disabled = true;
            var payload = {
              username: inNewUser.value,
              email: inNewEmail.value,
              displayName: inNewName.value,
              password: inNewPass.value,
              role: inNewRole.value,
              active: inNewActive.value !== 'false'
            };
            if (editingUserId) payload.id = editingUserId;
            hy.saveAuthUser(payload)
              .then(function (r) {
                addUsrBtn.disabled = false;
                var shNote = r && r.sheetSync && r.sheetSync.ok
                  ? ' & sinkron ke Sheet "Manajemen Akun"'
                  : (r && r.sheetSync && r.sheetSync.error ? ' (Sheet gagal: ' + r.sheetSync.error + ')' : '');
                openAdminModal((editingUserId ? 'Akun diperbarui' : 'Akun ditambahkan') + shNote + '.');
              })
              .catch(function (e) { addUsrBtn.disabled = false; usrMsg.textContent = e.message; });
          }
        });

        function resetForm() {
          editingUserId = null;
          inNewUser.value = '';
          inNewEmail.value = '';
          inNewName.value = '';
          inNewPass.value = '';
          inNewPass.placeholder = 'Password (wajib jika tanpa Google)';
          inNewRole.value = 'member';
          inNewActive.value = 'true';
          addUsrBtn.textContent = 'Simpan Akun';
          cancelEditBtn.hidden = true;
          usrMsg.textContent = '';
        }
        cancelEditBtn.addEventListener('click', resetForm);

        var syncSheetBtn = h('button', {
          type: 'button', class: 'btn', text: 'Sync ke Sheet',
          onclick: function () {
            if (!hy.syncAuthUsersToSheet) return;
            syncSheetBtn.disabled = true;
            hy.syncAuthUsersToSheet(kvUsers).then(function (r) {
              syncSheetBtn.disabled = false;
              usrMsg.textContent = r && r.ok
                ? ('Berhasil sync ' + r.synced + ' akun ke tab "' + (r.sheetName || 'Manajemen Akun') + '".')
                : 'URL Apps Script belum diisi di pengaturan API.';
            }).catch(function (e) { syncSheetBtn.disabled = false; usrMsg.textContent = e.message; });
          }
        });

        var restoreSheetBtn = h('button', {
          type: 'button', class: 'btn', text: 'Pulihkan dari Sheet',
          onclick: function () {
            if (!hy.restoreAuthUsersFromSheet) return;
            restoreSheetBtn.disabled = true;
            hy.restoreAuthUsersFromSheet(false).then(function (r) {
              restoreSheetBtn.disabled = false;
              openAdminModal('Dipulihkan ' + (r.imported || 0) + ' akun dari tab "Manajemen Akun".');
            }).catch(function (e) { restoreSheetBtn.disabled = false; usrMsg.textContent = e.message; });
          }
        });

        var inGcid = h('input', { type: 'text', class: 'inp', value: usrRes.googleClientId || '', placeholder: '1234567890-xxxx.apps.googleusercontent.com' });
        var gcidMsg = h('span', { class: 'p-sub' });
        var saveGcidBtn = h('button', {
          type: 'button', class: 'btn', text: 'Simpan Client ID Google',
          onclick: function () {
            hy.saveGoogleAuthConfig(inGcid.value).then(function () { gcidMsg.textContent = 'Client ID tersimpan.'; }).catch(function (e) { gcidMsg.textContent = e.message; });
          }
        });

        admBody.appendChild(h('section', { class: 'panel', style: 'padding:14px 16px' },
          h('div', { class: 'p-head', style: 'margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap' },
            h('div', null,
              h('h2', { text: 'Manajemen Akun Pengguna (' + users.length + ')' }),
              h('p', { class: 'p-sub', text: 'CRUD akun tersimpan di Cloudflare KV & otomatis tersinkron ke tab Google Sheet "Manajemen Akun" (password tersimpan sebagai hash SHA-256).' })
            ),
            h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, syncSheetBtn, restoreSheetBtn)
          ),
          h('div', { class: 'hy-usr-grid', style: 'margin-bottom:10px' },
            h('label', { class: 'ev-field', style: 'margin:0' }, h('span', { text: 'Username' }), inNewUser),
            h('label', { class: 'ev-field', style: 'margin:0' }, h('span', { text: 'Email Google' }), inNewEmail),
            h('label', { class: 'ev-field', style: 'margin:0' }, h('span', { text: 'Nama Tampilan' }), inNewName),
            h('label', { class: 'ev-field', style: 'margin:0' }, h('span', { text: 'Password' }), inNewPass),
            h('label', { class: 'ev-field', style: 'margin:0' }, h('span', { text: 'Peran / Role' }), inNewRole),
            h('label', { class: 'ev-field', style: 'margin:0' }, h('span', { text: 'Status Akun' }), inNewActive),
            h('div', { style: 'grid-column:1/-1;display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, addUsrBtn, cancelEditBtn, usrMsg)
          ),
          h('div', { class: 'stack' }, users.map(function (u) {
            var isOff = u.active === false;
            var metaParts = [
              u.username || '-',
              u.email || null,
              u.builtin ? 'Bawaan Sistem' : (u.hasPassword ? 'Password aktif' : 'Login Google'),
              isOff ? 'Nonaktif' : null
            ].filter(Boolean);
            return h('div', { class: 'sp-shop-row' },
              h('div', { class: 'sp-shop-meta' },
                h('b', { text: (u.displayName || u.username) + ' [' + String(u.role || 'member').toUpperCase() + ']' + (isOff ? ' • NONAKTIF' : '') }),
                h('small', { text: metaParts.join(' • ') })
              ),
              u.builtin ? null : h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' },
                h('button', {
                  type: 'button', class: 'btn', text: 'Edit',
                  onclick: function () {
                    editingUserId = u.id;
                    inNewUser.value = u.username || '';
                    inNewEmail.value = u.email || '';
                    inNewName.value = u.displayName || '';
                    inNewPass.value = '';
                    inNewPass.placeholder = 'Kosongkan jika tidak ganti password';
                    inNewRole.value = u.role === 'admin' ? 'admin' : 'member';
                    inNewActive.value = u.active === false ? 'false' : 'true';
                    addUsrBtn.textContent = 'Update Akun';
                    cancelEditBtn.hidden = false;
                    usrMsg.textContent = 'Mengedit akun: ' + (u.displayName || u.username);
                    inNewName.focus();
                  }
                }),
                h('button', {
                  type: 'button', class: 'btn', text: isOff ? 'Aktifkan' : 'Nonaktifkan',
                  onclick: function () {
                    hy.saveAuthUser({
                      id: u.id,
                      username: u.username,
                      email: u.email || '',
                      displayName: u.displayName || u.username,
                      role: u.role === 'admin' ? 'admin' : 'member',
                      active: isOff
                    }).then(function () {
                      openAdminModal('Akun ' + (u.username || u.email) + (isOff ? ' diaktifkan.' : ' dinonaktifkan.'));
                    }).catch(function (e) { usrMsg.textContent = e.message; });
                  }
                }),
                h('button', {
                  type: 'button', class: 'btn', text: 'Hapus',
                  onclick: function () {
                    hy.deleteAuthUser(u.id).then(function (r) {
                      var shNote = r && r.sheetSync && r.sheetSync.ok ? ' & dihapus dari Sheet' : '';
                      openAdminModal('Akun ' + (u.username || u.email) + ' dihapus' + shNote + '.');
                    }).catch(function (e) { usrMsg.textContent = e.message; });
                  }
                })
              )
            );
          }))
        ));

        admBody.appendChild(h('section', { class: 'panel', style: 'padding:14px 16px' },
          h('div', { class: 'p-head', style: 'margin-bottom:8px' }, h('h2', { text: 'Pengaturan Login dengan Google (OAuth Client ID)' })),
          h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center' }, inGcid, saveGcidBtn, gcidMsg)
        ));
      }).catch(function (err) {
        clear(admBody).appendChild(h('p', { class: 'err', text: err && err.message ? err.message : 'Gagal memuat data admin.' }));
      });
    }

    function applySessionUI(sess, pending) {
      if (!pending) Z.releases?.session(sess);
      var u = sess && sess.user;
      if (!u) {
        Z.workspace.close();
        Z.closeAI();
        if (back) back.hidden = false;
        if (userBox) userBox.hidden = true;
        if (logoutBtn) logoutBtn.hidden = true;
        if (onlineWrap) onlineWrap.hidden = true;
        var fabOff = $('#ai-fab'); if (fabOff) fabOff.hidden = true;
        if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
        initGoogleSignIn();
        return;
      }
      if (back) back.hidden = true;
      if (userBox) userBox.hidden = false;
      if (logoutBtn) logoutBtn.hidden = false;
      if (userNm) userNm.textContent = u.displayName || u.username;
      $('#z-avatar').textContent = userNm.textContent.trim().split(/\s+/).slice(0,2).map(function (s) { return s[0]; }).join('').toUpperCase();
      if (userRl) userRl.textContent = roleLabel(u.role);
      $('#ai-settings').hidden = u.role === 'reviewer';
      var fabOn = $('#ai-fab'); if (fabOn) fabOn.hidden = u.role === 'reviewer';
      if (cfgBtn) cfgBtn.hidden = u.role !== 'admin';
      if (onlineWrap) onlineWrap.hidden = u.role !== 'admin';
      startHeartbeat();
    }

    if (onlineBtn) onlineBtn.addEventListener('click', openAdminModal);
    if (admClose && admModal) admClose.addEventListener('click', function () { admModal.hidden = true; });
    if (admModal) admModal.addEventListener('click', function (e) { if (e.target === admModal) admModal.hidden = true; });

    if (!hy || !hy.getSession) { applySessionUI({ user: { displayName: 'GAS User', role: 'admin' } }); init(); return; }

    var existing = hy.getSession();
    if (existing) {
      applySessionUI(existing, true);
      init();
      hy.verifySession().then(function (v) {
        if (!v) { applySessionUI(null); }
        else { applySessionUI(v); }
      });
    } else {
      applySessionUI(null);
      if (inUser) inUser.focus();
    }

    window.addEventListener('zymuno:unauthorized', function () {
      Z.DATA = null;
      applySessionUI(null);
    });

    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        hy.logout();
        Z.DATA = null;
        try { history.replaceState(null, '', '#overview'); } catch (e) {}
        location.reload();
      });
    }

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (errEl) errEl.hidden = true;
        subBtn.disabled = true;
        subBtn.textContent = 'Memeriksa akun...';
        hy.login(inUser.value, inPass.value).then(function (sess) {
          subBtn.disabled = false;
          subBtn.textContent = 'Masuk ke Dashboard';
          inPass.value = '';
          applySessionUI(sess);
          init();
        }).catch(function (err) {
          subBtn.disabled = false;
          subBtn.textContent = 'Masuk ke Dashboard';
          if (errEl) {
            errEl.textContent = err && err.message ? err.message : 'Login gagal.';
            errEl.hidden = false;
          }
        });
      });
    }
  })();


  Z.NAV = NAV;
  Z.buildNav = buildNav;
  Z.renderCurrent = renderCurrent;
  Z.go = go;
  Z.load = load;
  Z.init = init;
})(window.ZymunoApp);
