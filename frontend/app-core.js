/* Pencapaian Zymuno — Core Helpers, Data Layer & Komponen UI Bersama */
(function () {
  'use strict';
  var Z = window.ZymunoApp = window.ZymunoApp || {};

  var $ = function (s, r) { return (r || document).querySelector(s); };

  function h(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) append(e, arguments[i]);
    return e;
  }
  function append(e, k) {
    if (k == null || k === false) return;
    if (Array.isArray(k)) { k.forEach(function (x) { append(e, x); }); return; }
    e.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
  }
  function s(tag, attrs, parent) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }

  var nfs = {};
  function nf(min, max) {
    var k = min + '_' + max;
    return nfs[k] || (nfs[k] = new Intl.NumberFormat('id-ID', { minimumFractionDigits: min, maximumFractionDigits: max }));
  }
  function f0(n) { return nf(0, 0).format(n); }
  function f1(n) { return nf(1, 1).format(n); }
  function f2(n) { return nf(2, 2).format(n); }
  function rpFull(n) { return n == null ? '–' : (n < 0 ? '−' : '') + 'Rp' + f0(Math.abs(Math.round(n))); }
  function rpShort(n) {
    if (n == null) return '–';
    var a = Math.abs(n), sg = n < 0 ? '−' : '';
    if (a >= 1e12) return sg + 'Rp' + f2(a / 1e12) + ' T';
    if (a >= 1e9) return sg + 'Rp' + f2(a / 1e9) + ' M';
    if (a >= 1e6) return sg + 'Rp' + f1(a / 1e6) + ' jt';
    if (a >= 1e3) return sg + 'Rp' + f0(a / 1e3) + ' rb';
    return sg + 'Rp' + f0(a);
  }
  function tickShort(n) {
    if (n === 0) return '0';
    var a = Math.abs(n);
    if (a >= 1e9) return nf(0, 2).format(n / 1e9) + ' M';
    if (a >= 1e6) return nf(0, 1).format(n / 1e6) + ' jt';
    if (a >= 1e3) return nf(0, 0).format(n / 1e3) + ' rb';
    return f0(n);
  }
  function pct(x, d) { return x == null ? '–' : nf(d == null ? 1 : d, d == null ? 1 : d).format(x * 100) + '%'; }

  function niceTicks(max, count) {
    if (!(max > 0)) return { top: 1, ticks: [0, 1] };
    var raw = max / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), norm = raw / mag;
    var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
    var top = Math.ceil(max / step - 1e-9) * step, ticks = [];
    for (var v = 0; v <= top + step * 1e-6; v += step) ticks.push(v);
    return { top: top, ticks: ticks };
  }

  /* ================= data ================= */
  Z.DATA = null;
    Z.pages = {};
  var state = { basis: 'bersih', ui: {} };
  function ui(id) {
    return state.ui[id] || (state.ui[id] = { month: null, seg: 'total', sortKey: 'd', sortDir: -1 });
  }

  var SRC_NAME = { mp: 'Marketplace', ak: 'Akuisisi', crm: 'CRM', ik: 'Iklan', vr: 'Data Varian' };
  var SRC_KEY = { mp: 'marketplace', ak: 'akuisisi', crm: 'crm', ik: 'iklan', vr: 'varian' };
  var SRC_COLOR = { mp: 'var(--c-mp)', ak: 'var(--c-ak)', crm: 'var(--c-crm)' };
  var VAR_NAME = { essential: 'Essential', men: 'For Men', femme: 'For Femme' };
  var VAR_ORDER = ['essential', 'men', 'femme'];
  var VAR_COLOR = { essential: 'var(--v-essential)', men: 'var(--v-men)', femme: 'var(--v-femme)' };
  var MP_CH = { total: 'Shopee dan Lazada', shopee: 'Shopee', lazada: 'Lazada' };

  function srcData(id) { return Z.DATA[SRC_KEY[id]]; }
  function monthsOf(id) { var d = srcData(id); return d ? d.months : []; }
  function monthByKey(id, key) { return monthsOf(id).filter(function (m) { return m.key === key; })[0] || null; }
  function midx(m) { return m.year * 12 + m.month - 1; }
  /* bulan sebelumnya hanya dihitung kalau benar-benar bulan kalender sebelumnya */
  function prevOf(id, m) {
    var l = monthsOf(id), p = l[l.indexOf(m) + 1];
    return p && midx(p) === midx(m) - 1 ? p : null;
  }
  function lastAnyOf(m) {
    if (m.lastAnyDay != null) return m.lastAnyDay;
    return m.days && m.days.length ? m.days[m.days.length - 1][0] : 0;
  }
  function shortMonth(m) { return m.label.split(' ')[0].slice(0, 3); }
  function monthName(m) { return m.label.split(' ')[0]; }
  function varsIn(m) { return VAR_ORDER.filter(function (k) { return m.variants && m.variants[k]; }); }

  /* Angka yang dijumlahkan saat baris harian digabung jadi total. */
  var ADD = {
    mp: ['gClosing', 'gBotol', 'gOmzet', 'nClosing', 'nBotol', 'nOmzet', 'iklan', 'platform', 'nonIklan', 'biaya', 'rPaket', 'rBotol', 'rValue'],
    ak: ['biaya', 'iklan', 'nonIklan', 'gOmzet', 'nOmzet', 'lead', 'closing', 'botol', 'rPaket', 'rBotol'],
    crm: ['closing', 'botol', 'omzet', 'biaya', 'acqOmz', 'acqBiaya']
  };

  /* Angka turunan yang dipakai di seluruh halaman: omz (omzet sesuai pilihan bersih/kotor), clo, bot, retur, cac. */
  function derive(id, o) {
    var b = state.basis === 'bersih';
    if (id === 'mp') {
      o.omz = b ? o.nOmzet : o.gOmzet;
      o.clo = b ? o.nClosing : o.gClosing;
      o.bot = b ? o.nBotol : o.gBotol;
      o.retur = o.rValue;
    } else if (id === 'ak') {
      o.omz = b ? o.nOmzet : o.gOmzet;
      o.clo = o.closing; o.bot = o.botol;
      o.retur = Math.max(o.gOmzet - o.nOmzet, 0);
      o.closingRate = o.lead > 0 ? o.closing / o.lead : null;
      o.upsell = o.closing > 0 ? o.botol / o.closing : null;
      o.perLead = o.lead > 0 ? o.biaya / o.lead : null;
    } else {
      o.omz = o.omzet; o.gOmzet = o.nOmzet = o.omzet;
      o.clo = o.closing; o.bot = o.botol; o.retur = 0;
      o.gabOmz = o.omzet + (o.acqOmz || 0);
      o.gabBiaya = o.biaya + (o.acqBiaya || 0);
      o.gabCac = o.gabOmz > 0 ? o.gabBiaya / o.gabOmz : null;
      o.kontrib = o.gabOmz > 0 ? o.omzet / o.gabOmz : null;
    }
    o.cac = (o.omz > 0 && o.biaya != null) ? o.biaya / o.omz : null;
    o.returPct = o.gOmzet > 0 ? o.retur / o.gOmzet : null;
    return o;
  }

  function attachAcq(m, seg, rows) {
    var am = monthByKey('ak', m.key), by = {};
    if (am) rowsOf('ak', am, seg).forEach(function (r) { by[r.d] = r; });
    rows.forEach(function (o) {
      var a = by[o.d];
      o.acqOmz = a ? a.omz : 0;
      o.acqBiaya = a ? a.biaya : 0;
    });
  }

  /* Baris harian satu bulan untuk satu segmen (channel Marketplace atau varian). Segmen 'total' = jumlah semuanya. */
  function rowsOf(id, m, seg) {
    var rows;
    if (id === 'mp') {
      var ci = Z.DATA.marketplace.channels.indexOf(seg) + 1, F = Z.DATA.marketplace.fields;
      rows = m.days.map(function (r) {
        var o = { d: r[0] };
        F.forEach(function (f, i) { o[f] = r[ci][i]; });
        return o;
      });
    } else {
      var F2 = srcData(id).fields;
      var keys = seg === 'total' ? Object.keys(m.variants) : (m.variants[seg] ? [seg] : []);
      var by = {};
      keys.forEach(function (k) {
        m.variants[k].forEach(function (r) {
          var o = by[r[0]];
          if (!o) { o = by[r[0]] = { d: r[0] }; F2.forEach(function (f) { o[f] = 0; }); }
          F2.forEach(function (f, i) { o[f] += r[i + 1] || 0; });
        });
      });
      rows = Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return by[d]; });
      if (id === 'crm') attachAcq(m, seg, rows);
    }
    return rows.map(function (o) { return derive(id, o); });
  }

  function sumRows(id, rows, m) {
    var t = {};
    ADD[id].forEach(function (f) { t[f] = 0; });
    rows.forEach(function (r) { ADD[id].forEach(function (f) { t[f] += r[f] || 0; }); });
    if (id === 'mp' && m && !m.breakdown) { t.iklan = t.platform = t.nonIklan = null; }
    return derive(id, t);
  }
  function summary(id, m, seg) { return sumRows(id, rowsOf(id, m, seg), m); }
  function dayOf(rows, d) { return rows.filter(function (r) { return r.d === d; })[0]; }
  function labelOmzet(id) {
    if (id === 'crm') return 'Omzet CRM';
    return state.basis === 'bersih' ? 'Omzet bersih' : 'Omzet kotor';
  }

  /* ---------- growth ---------- */
  function growthOf(cur, prev) { return (prev != null && prev > 0 && cur != null) ? cur / prev - 1 : null; }
  function growthText(v) {
    if (v == null) return '–';
    var a = Math.abs(v) * 100;
    if (a < 0.05) return '0,0%';
    return (v > 0 ? '+' : '−') + nf(1, 1).format(a) + '%';
  }
  /* Bulan terpilih dibanding bulan sebelumnya. Bulan yang belum penuh dibandingkan pada rentang tanggal
     yang sama (tgl 1 sampai tanggal terakhir yang terisi); bulan penuh dibandingkan dengan bulan penuh. */
  function compareMonth(id, mm, seg) {
    var pm = prevOf(id, mm);
    if (!pm || mm.lastDay === 0) return null;
    var complete = mm.lastDay >= mm.daysInMonth;
    var limitCur = complete ? mm.daysInMonth : mm.lastDay;
    var limitPrev = complete ? pm.daysInMonth : Math.min(mm.lastDay, pm.daysInMonth);
    var cur = sumRows(id, rowsOf(id, mm, seg).filter(function (r) { return r.d <= limitCur; }), mm);
    var prv = sumRows(id, rowsOf(id, pm, seg).filter(function (r) { return r.d <= limitPrev; }), pm);
    return {
      pm: pm, cur: cur, prv: prv, partial: !complete,
      label: complete ? monthName(pm) : monthName(pm) + ' tgl 1–' + limitPrev,
      omz: growthOf(cur.omz, prv.omz),
      biaya: growthOf(cur.biaya, prv.biaya),
      cac: (cur.cac != null && prv.cac != null) ? (cur.cac - prv.cac) * 100 : null   // selisih dalam poin persen
    };
  }
  /* Growth harian: omzet hari ini dibanding hari sebelumnya (tgl 1 dibanding hari terakhir bulan sebelumnya). */
  function attachGrowth(id, m, rows, seg) {
    var pm = prevOf(id, m), carry = null;
    if (pm) {
      var pr = dayOf(rowsOf(id, pm, seg), pm.daysInMonth);
      if (pr) carry = pr.omz;
    }
    rows.forEach(function (r) {
      var before = r.d > 1 ? (dayOf(rows, r.d - 1) || {}).omz : carry;
      r.growth = (r.d <= m.lastDay && r.omz > 0 && before != null && before > 0) ? r.omz / before - 1 : null;
    });
  }

  /* ---------- target CAC Marketplace: 25% ---------- */
  /* Dinilai dari angka yang tampil (satu desimal): di bawah 25,5 hijau, 25,5 sampai 25,9 kuning, 26,0 ke atas merah. */
  var TARGET_CAC = 0.25;
  function cacLevel(v) {
    if (v == null) return null;
    var r = Math.round(v * 1000) / 10;
    return r < 25.5 ? 'ok' : (r < 26 ? 'warn' : 'bad');
  }
  var LV_WORD = { ok: 'hijau, sesuai target', warn: 'kuning, mendekati batas', bad: 'merah, di atas target' };
  function cacClass(v) { var l = cacLevel(v); return l ? 'lv-' + l : null; }

  /* ================= komponen bersama ================= */
  var NS = 'http://www.w3.org/2000/svg';
  function icon(markup) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = markup;
    return svg;
  }

  function segControl(label, options, onPick) {
    var el = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    var btns = options.map(function (o) {
      var b = h('button', { type: 'button', 'data-v': o.key, 'aria-pressed': 'false', text: o.label, onclick: function () { onPick(o.key); } });
      el.appendChild(b);
      return b;
    });
    el.set = function (key) {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === key ? 'true' : 'false'); });
    };
    return el;
  }

  var basisSegs = [];
  function basisControl() {
    var el = segControl('Jenis omzet', [{ key: 'bersih', label: 'Omzet bersih' }, { key: 'kotor', label: 'Omzet kotor' }], function (v) {
      state.basis = v; syncBasis(); Z.renderCurrent();
    });
    el.set(state.basis);
    basisSegs.push(el);
    return el;
  }
  function syncBasis() { basisSegs.forEach(function (e) { e.set(state.basis); }); }

  /* Kerangka halaman: judul, baris filter, pemberitahuan, kotak galat, dan wadah isi. */
  function pageShell(pg, title, o) {
    var r = pg.r;
    r.sub = h('p', { class: 'sub' });
    r.status = h('p', { class: 'status' });
    var bar = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter' });
    if (o.month) {
      r.month = h('select', { class: 'sel', 'aria-label': 'Bulan' });
      r.month.addEventListener('change', function (e) { ui(pg.id).month = e.target.value; pg.render(); });
      bar.appendChild(r.month);
    }
    if (o.extra) o.extra(bar, pg);
    if (o.segs) {
      r.seg = segControl(o.segLabel, o.segs, function (v) { ui(pg.id).seg = v; pg.render(); });
      bar.appendChild(r.seg);
    }
    if (o.basis !== false) bar.appendChild(basisControl());
    r.stamp = h('span', { class: 'stamp' });
    bar.appendChild(h('span', { class: 'spacer' }));
    bar.appendChild(r.stamp);
    bar.appendChild(h('button', { type: 'button', class: 'btn', onclick: function () { Z.load(true); } },
      icon('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'), 'Muat ulang'));
    r.notices = h('div', { class: 'notices', role: 'status' });
    r.error = h('div', { hidden: true });
    r.empty = h('div', { class: 'empty', hidden: true });
    r.content = h('div', { hidden: true });
    pg.el.appendChild(h('header', { class: 'head' }, h('h1', { text: title }), r.sub, r.status));
    pg.el.appendChild(bar);
    pg.el.appendChild(r.notices);
    pg.el.appendChild(r.error);
    pg.el.appendChild(r.empty);
    pg.el.appendChild(r.content);
  }

  function fillMonths(sel, months, current) {
    clear(sel);
    months.forEach(function (m) { sel.appendChild(h('option', { value: m.key, text: m.label, selected: m.key === current })); });
  }
  function setStatus(pg, warn, msg) {
    var st = clear(pg.r.status);
    st.appendChild(h('span', { class: 'dot' + (warn ? ' warn' : '') }));
    st.appendChild(h('span', { text: msg }));
    pg.r.stamp.textContent = 'Diperbarui ' + new Date((Z.DATA && Z.DATA.generatedAt) || Date.now()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  function setNotices(pg, list) {
    var box = clear(pg.r.notices);
    list.forEach(function (w) { box.appendChild(h('div', { class: 'notice' }, h('b', { text: 'Periksa data' }), h('span', { text: w }))); });
  }
  /* true kalau halaman bisa digambar; kalau tidak, menampilkan kotak galat atau keterangan kosong. */
  function guard(pg, id, titleText) {
    var r = pg.r;
    var ids = Array.isArray(id) ? id : [id];
    var bad = ids.filter(function (x) { return !srcData(x); });
    r.error.hidden = true;
    if (r.empty) r.empty.hidden = true;
    if (!bad.length) { r.content.hidden = false; return true; }
    r.content.hidden = true;
    var box = clear(r.error);
    box.className = 'err';
    var msgs = bad.map(function (x) {
      var why = Z.DATA.errors[SRC_KEY[x]] || (Z.DATA[SRC_KEY[x]] === undefined ? 'Code.gs belum versi terbaru, jadi data ini belum dikirim. Salin Code.gs terbaru lalu deploy sebagai versi baru.' : 'data kosong');
      return SRC_NAME[x] + ': ' + why;
    });
    box.appendChild(h('b', { text: 'Data ' + titleText + ' tidak bisa dimuat' }));
    msgs.forEach(function (t) { box.appendChild(h('p', { text: t })); });
    box.appendChild(h('button', { type: 'button', class: 'btn', text: 'Coba lagi', onclick: function () { Z.load(true); } }));
    r.error.hidden = false;
    r.sub.textContent = '';
    clear(r.status); clear(r.notices);
    return false;
  }

  /* ---------- teks status bulan ---------- */
  function statusMsg(m, what) {
    what = what || 'Penjualan';
    var last = m.lastDay, dim = m.daysInMonth, any = lastAnyOf(m);
    if (last === 0) return { warn: true, msg: 'Belum ada ' + what.toLowerCase() + ' yang terisi untuk ' + m.label + '.' };
    if (last >= dim) return { warn: false, msg: 'Data terisi sebulan penuh.' };
    var txt = what + ' terisi sampai tgl ' + last + ' ' + monthName(m) + '.';
    var next = last + 1;
    if (any > last) {
      txt += ' Tgl ' + next + ' baru ada sebagian biaya.';
      if (next < dim) txt += ' Tgl ' + (next + 1) + (next + 1 < dim ? ' sampai ' + dim : '') + ' belum terisi.';
    } else {
      txt += ' Tgl ' + next + (next < dim ? ' sampai ' + dim : '') + ' belum terisi.';
    }
    return { warn: true, msg: txt };
  }

  /* ---------- tabel ---------- */
  function th(text, extra) { return h('th', extra, text); }
  function compact() { return window.innerWidth < 640; }
  function money(v) { return compact() ? rpShort(v) : rpFull(v); }
  function growthTd(v, goodUp, note) {
    var cls = (goodUp && v != null && Math.abs(v) >= 0.0005) ? (v > 0 ? 'good' : 'bad') : null;
    return h('td', { class: cls }, growthText(v), note ? h('small', { text: note }) : null);
  }
  /* CAC dalam sel tabel; kalau colored, warnanya mengikuti target (hijau, kuning, merah) dan ada teks tersembunyi untuk pembaca layar. */
  function cacTd(v, colored) {
    var lv = colored ? cacLevel(v) : null;
    return h('td', { class: lv ? 'lv-' + lv : null, title: lv ? 'CAC ' + LV_WORD[lv] : null },
      pct(v), lv ? h('span', { class: 'sr-only', text: ' (' + LV_WORD[lv] + ')' }) : null);
  }
  /* sel tabel: elemen jadi apa adanya, selain itu dianggap teks */
  function cell(v) { return v && v.nodeType ? v : h('td', { text: v }); }
  function dayTitle(m, d) { return 'Tgl ' + d + ' ' + shortMonth(m); }
  function maxBy(rows, fn) {
    var best = null;
    rows.forEach(function (r) { if (best == null || fn(r) > fn(best)) best = r; });
    return best;
  }

  /* Tabel data harian yang bisa diurutkan. cols: [{k, t, f, sales, tip, cls}] */
  function dailyTable(pg, host, cols, rows, S, m) {
    var u = ui(pg.id);
    if (!cols.some(function (c) { return c.k === u.sortKey; })) { u.sortKey = 'd'; u.sortDir = -1; }
    var sorted = rows.slice().sort(function (a, b) {
      var va = a[u.sortKey], vb = b[u.sortKey];
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va - vb) * u.sortDir;
    });
    var head = h('tr', null, cols.map(function (c) {
      var btn = h('button', { type: 'button', onclick: function () {
        if (u.sortKey === c.k) u.sortDir *= -1; else { u.sortKey = c.k; u.sortDir = -1; }
        dailyTable(pg, host, cols, rows, S, m);
      } }, c.t, u.sortKey === c.k ? (u.sortDir < 0 ? ' ▼' : ' ▲') : '');
      return h('th', { title: c.tip || null, 'aria-sort': u.sortKey === c.k ? (u.sortDir < 0 ? 'descending' : 'ascending') : null }, btn);
    }));
    var body = h('tbody', null, sorted.map(function (r) {
      return h('tr', null, cols.map(function (c) {
        var v = r[c.k];
        if (c.k === 'growth') {
          var gc = v == null ? 'muted' : (Math.abs(v) < 0.0005 ? null : (v > 0 ? 'good' : 'bad'));
          return h('td', { text: growthText(v), class: gc });
        }
        var pending = c.sales && r.d > m.lastDay;          // hari berjalan: biaya sudah ada, penjualan belum masuk
        if (c.k === 'd') return h('td', { text: String(v) });
        if (pending || v == null) return h('td', { text: '–', class: 'muted' });
        var cl = c.cls ? c.cls(v) : null;
        return h('td', { text: c.f(v), class: cl, title: cl && c.lv ? 'CAC ' + LV_WORD[cl.slice(3)] : null });
      }));
    }));
    var foot = h('tfoot', null, h('tr', null, cols.map(function (c, i) {
      if (i === 0) return h('td', { text: 'Total' });
      var v = S[c.k];
      if (v == null || c.k === 'growth') return h('td', { text: '–' });
      var cl = c.cls ? c.cls(v) : null;
      return h('td', { text: c.f(v), class: cl });
    })));
    clear(host).appendChild(h('table', null, h('thead', null, head), body, foot));
  }

  /* ---------- blok tile ---------- */
  function tileEl(pg, key, op, big) {
    var r = pg.r;
    r['l' + key] = h('h2', { class: 't-label' });
    r['v' + key] = h('p', { class: 't-value' });
    r['x' + key] = h('p', { class: 't-full' });
    r['g' + key] = h('p', { class: 't-grow', hidden: true });
    r['d' + key] = h('div', { class: 't-detail' });
    return h('article', { class: 'tile' + (big ? ' big' : '') },
      op ? h('span', { class: 'op', 'aria-hidden': 'true', text: op }) : null,
      r['l' + key], r['v' + key], r['x' + key], r['g' + key], r['d' + key]);
  }
  function setTile(pg, key, label, value, full, cls) {
    var r = pg.r;
    r['l' + key].textContent = label;
    r['v' + key].textContent = value;
    r['v' + key].className = 't-value' + (cls ? ' ' + cls : '');
    r['x' + key].textContent = full == null ? '' : full;
  }
  function bridgeRow(name, val, sub, color, ring, on) {
    var sw = h('i', { class: 'sw' + (ring ? ' ring' : '') });
    if (color && !ring) sw.style.background = color;
    return h('li', { class: (on ? 'on' : '') + (!color && !ring ? ' plain' : '') || null }, (!color && !ring) ? null : sw, h('span', { class: 'nm', text: name }), h('span', { class: 'vl', text: val }), h('span', { class: 'sb', text: sub || '' }));
  }
  /* Batang 100% + daftar nilai dan porsinya. parts: [{name, value, text, sub, color, on, ring}] */
  function stackBlock(title, parts) {
    var frag = document.createDocumentFragment();
    if (title) frag.appendChild(h('p', { class: 'contrib-title', text: title }));
    var bar = h('div', { class: 'stackbar', role: 'img', 'aria-label': title || 'Komposisi' });
    parts.forEach(function (p) {
      if (p.ring) return;
      var i = h('i'); i.style.background = p.color; i.style.flex = Math.max(p.value, 0) + ' 1 0';
      bar.appendChild(i);
    });
    var list = h('ul', { class: 'rows' });
    parts.forEach(function (p) { list.appendChild(bridgeRow(p.name, p.text, p.sub, p.color, p.ring, p.on)); });
    frag.appendChild(bar); frag.appendChild(list);
    return frag;
  }
  function growthLine(el, cmp, kind) {
    clear(el);
    var v = cmp ? cmp[kind] : null;
    if (v == null) { el.hidden = true; return; }
    el.hidden = false;
    var isPoin = kind === 'cac';
    var mag = Math.abs(isPoin ? v : v * 100);
    var same = mag < 0.05;
    var cls = '';
    if (!same && kind === 'omz') cls = v > 0 ? 'good' : 'bad';      // omzet naik = baik
    if (!same && kind === 'cac') cls = v < 0 ? 'good' : 'bad';      // CAC turun = baik
    var base = kind === 'cac' ? pct(cmp.prv.cac) : rpShort(kind === 'omz' ? cmp.prv.omz : cmp.prv.biaya);
    var head = same ? 'Sama' : (v > 0 ? '▲ Naik ' : '▼ Turun ') + f1(mag) + (isPoin ? ' poin' : '%');
    el.appendChild(h('b', { class: cls, text: head }));
    el.appendChild(document.createTextNode(' ' + (same ? 'dengan ' : 'dari ') + cmp.label + ' (' + base + ')'));
  }
  function minisFill(el, items) {
    clear(el);
    items.forEach(function (it) { el.appendChild(h('div', null, h('dt', { text: it[0] }), h('dd', { text: it[1] }))); });
  }

  /* ---------- panel grafik ---------- */
  function panelEl(pg, key, title, note) {
    var r = pg.r;
    r['s' + key] = h('p', { class: 'p-sub' });
    r['lg' + key] = h('ul', { class: 'legend' });
    r['ch' + key] = h('div', { class: 'chart' });
    r['n' + key] = h('p', { class: 'p-note', hidden: true });
    return h('section', { class: 'panel' },
      h('div', { class: 'p-head' }, h('div', null, h('h2', { text: title }), r['s' + key]), r['lg' + key]),
      r['ch' + key], note ? h('p', { class: 'p-note', text: note }) : null, r['n' + key]);
  }
  function tablePanel(pg, key, title) {
    var r = pg.r;
    r['s' + key] = h('p', { class: 'p-sub' });
    r['t' + key] = h('div', { class: 'tscroll' });
    return h('section', { class: 'panel' }, h('div', { class: 'p-head' }, h('div', null, h('h2', { text: title }), r['s' + key])), r['t' + key]);
  }

  /* Batang bertumpuk dari baris harian. series: [{color, label, val(row)}] */
  function stackConfig(m, rows, series, o) {
    var byDay = {}, max = 0;
    rows.forEach(function (r) {
      if (o.filter && !o.filter(r)) return;
      var vals = series.map(function (sr) { return Math.max(sr.val(r) || 0, 0); });
      byDay[r.d] = vals;
      max = Math.max(max, vals.reduce(function (a, b) { return a + b; }, 0), o.minMax ? o.minMax(r) : 0);
    });
    return {
      n: m.daysInMonth, last: o.last, max: max, height: o.height || 250, fmtTick: tickShort, aria: o.aria,
      series: series, byDay: byDay,
      has: function (d) { return !!byDay[d]; },
      tip: function (d) {
        var r = dayOf(rows, d);
        return {
          title: dayTitle(m, d),
          rows: series.map(function (sr) { return { color: sr.color, value: rpFull(sr.val(r) || 0), label: sr.label }; }),
          foot: o.foot ? o.foot(r) : null,
          note: o.note ? o.note(d, r) : null
        };
      }
    };
  }


  var VAR_SEGS = [{ key: 'total', label: 'Semua varian' }, { key: 'essential', label: 'Essential' }, { key: 'men', label: 'For Men' }, { key: 'femme', label: 'For Femme' }];
  function varSub(m, seg) { return m.label + ', ' + (seg === 'total' ? 'semua varian' : 'Zymuno ' + VAR_NAME[seg]); }
  var rpNoPrefix = function (v) { return (v < 0 ? '−' : '') + f0(Math.abs(Math.round(v))); };   // tanpa "Rp", judul tabel sudah menyebut rupiah

  var CH_IDS = ['mp', 'ak', 'crm'];

  function chAvailable() { return CH_IDS.filter(function (id) { return !!srcData(id); }); }

  var exports = {
    $: $,
    h: h,
    append: append,
    s: s,
    clear: clear,
    nf: nf,
    f0: f0,
    f1: f1,
    f2: f2,
    rpFull: rpFull,
    rpShort: rpShort,
    tickShort: tickShort,
    pct: pct,
    niceTicks: niceTicks,
    state: state,
    ui: ui,
    SRC_NAME: SRC_NAME,
    SRC_KEY: SRC_KEY,
    SRC_COLOR: SRC_COLOR,
    VAR_NAME: VAR_NAME,
    VAR_ORDER: VAR_ORDER,
    VAR_COLOR: VAR_COLOR,
    MP_CH: MP_CH,
    srcData: srcData,
    monthsOf: monthsOf,
    monthByKey: monthByKey,
    midx: midx,
    prevOf: prevOf,
    lastAnyOf: lastAnyOf,
    shortMonth: shortMonth,
    monthName: monthName,
    varsIn: varsIn,
    ADD: ADD,
    derive: derive,
    attachAcq: attachAcq,
    rowsOf: rowsOf,
    sumRows: sumRows,
    summary: summary,
    dayOf: dayOf,
    labelOmzet: labelOmzet,
    growthOf: growthOf,
    growthText: growthText,
    compareMonth: compareMonth,
    attachGrowth: attachGrowth,
    TARGET_CAC: TARGET_CAC,
    cacLevel: cacLevel,
    LV_WORD: LV_WORD,
    cacClass: cacClass,
    NS: NS,
    icon: icon,
    segControl: segControl,
    basisSegs: basisSegs,
    basisControl: basisControl,
    syncBasis: syncBasis,
    pageShell: pageShell,
    fillMonths: fillMonths,
    setStatus: setStatus,
    setNotices: setNotices,
    guard: guard,
    statusMsg: statusMsg,
    th: th,
    compact: compact,
    money: money,
    growthTd: growthTd,
    cacTd: cacTd,
    cell: cell,
    dayTitle: dayTitle,
    maxBy: maxBy,
    dailyTable: dailyTable,
    tileEl: tileEl,
    setTile: setTile,
    bridgeRow: bridgeRow,
    stackBlock: stackBlock,
    growthLine: growthLine,
    minisFill: minisFill,
    panelEl: panelEl,
    tablePanel: tablePanel,
    stackConfig: stackConfig,
    VAR_SEGS: VAR_SEGS,
    varSub: varSub,
    rpNoPrefix: rpNoPrefix,
    CH_IDS: CH_IDS,
    chAvailable: chAvailable
  };
  Object.keys(exports).forEach(function (k) { Z[k] = exports[k]; });
})();
