/* Pencapaian Zymuno — Engine Grafik SVG (Stacked, Line, Combo) */
(function (Z) {
  'use strict';
  var h = Z.h, s = Z.s, clear = Z.clear, niceTicks = Z.niceTicks;

  function frame(host, cfg) {
    clear(host);
    var W = Math.max(Math.round(host.clientWidth), 240), H = cfg.height || 250;
    var m = { l: 48, r: 8, t: 12, b: 26 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var root = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': cfg.aria, tabindex: '0' });
    host.appendChild(root);
    var sc = niceTicks(cfg.max, 4);
    var y = function (v) { return m.t + ih - (v / sc.top) * ih; };
    var band = iw / cfg.n;
    sc.ticks.forEach(function (t) {
      s('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: t === 0 ? 'ax-base' : 'ax-grid' }, root);
      s('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'ax-t' }, root).textContent = cfg.fmtTick(t);
    });
    var every = band >= 22 ? 1 : (band >= 11 ? 2 : 5);
    for (var d = 1; d <= cfg.n; d++) {
      var show = every === 1 || (every === 2 ? (d - 1) % 2 === 0 : (d === 1 || d % every === 0));
      if (!show) continue;
      var tx = s('text', { x: m.l + (d - 0.5) * band, y: H - 8, 'text-anchor': 'middle', class: 'ax-t' + (d > cfg.last ? ' dim' : '') }, root);
      tx.textContent = d;
    }
    return { root: root, m: m, iw: iw, ih: ih, y: y, band: band, sc: sc, W: W, H: H };
  }

  function interact(host, f, cfg, paint) {
    var tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
    host.appendChild(tip);
    var active = null;

    function show(d) {
      active = d; paint(d);
      var c = cfg.tip(d);
      clear(tip);
      tip.appendChild(h('div', { class: 'tip-title', text: c.title }));
      c.rows.forEach(function (r) {
        var key = h('i', { class: 'key' }); key.style.background = r.color;
        tip.appendChild(h('div', { class: 'tip-row' }, key, h('b', { text: r.value, class: r.cls || null }), h('span', { class: 'lab', text: r.label })));
      });
      (c.foot || []).forEach(function (r) {
        tip.appendChild(h('div', { class: 'tip-foot' }, h('span', { text: r.label }), h('b', { text: r.value })));
      });
      if (c.note) tip.appendChild(h('p', { class: 'tip-note', text: c.note }));
      tip.hidden = false;
      var cx = f.m.l + (d - 0.5) * f.band, tw = tip.offsetWidth;
      var left = cx + 16;
      if (left + tw > f.W - 2) left = cx - tw - 16;
      tip.style.left = Math.max(2, left) + 'px';
      tip.style.top = (f.m.t + 4) + 'px';
    }
    function hide() { active = null; tip.hidden = true; paint(null); }
    function at(e) {
      var r = f.root.getBoundingClientRect();
      var x = (e.clientX - r.left) * (f.W / r.width);
      var d = Math.floor((x - f.m.l) / f.band) + 1;
      if (d < 1 || d > cfg.n || !cfg.has(d)) return null;
      return d;
    }
    f.root.addEventListener('pointermove', function (e) { var d = at(e); if (d == null) hide(); else if (d !== active) show(d); });
    f.root.addEventListener('pointerdown', function (e) { var d = at(e); if (d == null) hide(); else show(d); });
    f.root.addEventListener('pointerleave', hide);
    f.root.addEventListener('blur', hide);
    f.root.addEventListener('focus', function () { if (active == null && cfg.last > 0) { var d = cfg.last; while (d > 1 && !cfg.has(d)) d--; if (cfg.has(d)) show(d); } });
    f.root.addEventListener('keydown', function (e) {
      if (active == null) return;
      var dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'Home') { dir = -99; } else if (e.key === 'End') { dir = 99; }
      if (!dir) return;
      e.preventDefault();
      var d = active;
      if (dir === -99) { d = 1; while (d <= cfg.n && !cfg.has(d)) d++; }
      else if (dir === 99) { d = cfg.n; while (d >= 1 && !cfg.has(d)) d--; }
      else { do { d += dir; } while (d >= 1 && d <= cfg.n && !cfg.has(d)); }
      if (d >= 1 && d <= cfg.n && cfg.has(d)) show(d);
    });
  }

  function roundedTop(x, y, w, hgt, r) {
    r = Math.max(0, Math.min(r, hgt, w / 2));
    return 'M' + x + ',' + (y + hgt) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + hgt) + 'Z';
  }

  /* batang bertumpuk: seg = [{key, color, label}] , vals(d) -> array nilai per seg */
  function stackedChart(host, cfg) {
    var f = frame(host, cfg);
    var wash = s('rect', { class: 'wash', y: f.m.t, width: f.band, height: f.ih, display: 'none' }, f.root);
    var barW = Math.min(24, Math.max(3, f.band * 0.68));
    Object.keys(cfg.byDay).forEach(function (k) {
      var d = +k, vals = cfg.byDay[k];
      var x = f.m.l + (d - 1) * f.band + (f.band - barW) / 2;
      var yBase = f.m.t + f.ih, drawn = [];
      vals.forEach(function (v, i) {
        if (!(v > 0)) return;
        var hgt = (v / f.sc.top) * f.ih;
        drawn.push({ i: i, top: yBase - hgt, bottom: yBase, h: hgt });
        yBase -= hgt;
      });
      drawn.forEach(function (sg, idx) {
        var gap = idx > 0 ? 2 : 0;           // jarak 2px warna permukaan antar segmen
        var hh = sg.h - gap;
        if (hh < 0.75) return;
        var isTop = idx === drawn.length - 1;
        var el = s(isTop ? 'path' : 'rect', isTop
          ? { d: roundedTop(x, sg.top, barW, hh, 4) }
          : { x: x, y: sg.top, width: barW, height: hh }, f.root);
        el.style.fill = cfg.series[sg.i].color;
      });
    });
    interact(host, f, cfg, function (d) {
      if (d == null) { wash.setAttribute('display', 'none'); return; }
      wash.setAttribute('x', f.m.l + (d - 1) * f.band); wash.removeAttribute('display');
    });
  }

  /* garis: cfg.lines = [{color, value(d)}], cfg.refs = [{v, label, side}] (garis acuan mendatar) */
  function lineChart(host, cfg) {
    var f = frame(host, cfg);
    var X = function (dd) { return f.m.l + (dd - 0.5) * f.band; };
    (cfg.refs || []).forEach(function (r) {
      var ry = f.y(r.v);
      s('line', { class: 'ref', x1: f.m.l, x2: f.W - f.m.r, y1: ry, y2: ry }, f.root);
    });
    var cross = s('line', { class: 'cross', y1: f.m.t, y2: f.m.t + f.ih, display: 'none' }, f.root);
    cfg.lines.forEach(function (L) {
      var path = '', pen = false, end = null;
      for (var d = 1; d <= cfg.n; d++) {
        var v = cfg.has(d) ? L.value(d) : null;
        if (v == null) { pen = false; continue; }
        path += (pen ? 'L' : 'M') + X(d).toFixed(1) + ',' + f.y(v).toFixed(1); pen = true; end = { d: d, v: v };
      }
      var ln = s('path', { d: path, class: 'ln' }, f.root); ln.style.stroke = L.color;
      if (end) {
        var dot = s('circle', { cx: X(end.d), cy: f.y(end.v), r: 4, 'stroke-width': 2 }, f.root);
        dot.style.fill = L.color; dot.style.stroke = 'var(--panel)';
      }
    });
    (cfg.refs || []).forEach(function (r) {      // label digambar setelah garis supaya halo-nya menutup garis di belakang teks
      if (!r.label) return;
      var ry = f.y(r.v), left = r.side === 'left';
      var t = s('text', { class: 'ref-t', x: left ? f.m.l + 6 : f.W - f.m.r, y: left ? ry + 15 : ry - 6, 'text-anchor': left ? 'start' : 'end' }, f.root);
      t.textContent = r.label;
    });
    var hovs = cfg.lines.map(function (L) {
      var c = s('circle', { r: 4.5, 'stroke-width': 2, display: 'none' }, f.root);
      c.style.fill = L.color; c.style.stroke = 'var(--panel)';
      return c;
    });
    interact(host, f, cfg, function (dd) {
      if (dd == null) {
        cross.setAttribute('display', 'none');
        hovs.forEach(function (c) { c.setAttribute('display', 'none'); });
        return;
      }
      cross.setAttribute('x1', X(dd)); cross.setAttribute('x2', X(dd)); cross.removeAttribute('display');
      cfg.lines.forEach(function (L, i) {
        var v = L.value(dd);
        if (v != null) { hovs[i].setAttribute('cx', X(dd)); hovs[i].setAttribute('cy', f.y(v)); hovs[i].removeAttribute('display'); }
        else hovs[i].setAttribute('display', 'none');
      });
    });
  }

  /* gabungan clustered column (sumbu kiri Rp) + line chart (sumbu kanan trafik) */
  function comboChart(host, cfg) {
    clear(host);
    var W = Math.max(Math.round(host.clientWidth), 260), H = cfg.height || 260;
    var m = { l: 50, r: 54, t: 16, b: 28 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var root = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': cfg.aria, tabindex: '0' });
    host.appendChild(root);

    var scL = niceTicks(cfg.maxLeft || 1, 4);
    var scR = niceTicks(cfg.maxRight || 1, 4);
    var yL = function (v) { return m.t + ih - (Math.max(v || 0, 0) / scL.top) * ih; };
    var yR = function (v) { return m.t + ih - (Math.max(v || 0, 0) / scR.top) * ih; };
    var band = iw / Math.max(cfg.n, 1);
    var f = { root: root, m: m, iw: iw, ih: ih, band: band, W: W, H: H };

    scL.ticks.forEach(function (t) {
      s('line', { x1: m.l, x2: W - m.r, y1: yL(t), y2: yL(t), class: t === 0 ? 'ax-base' : 'ax-grid' }, root);
      s('text', { x: m.l - 7, y: yL(t) + 4, 'text-anchor': 'end', class: 'ax-t' }, root).textContent = cfg.fmtLeft(t);
    });
    scR.ticks.forEach(function (t) {
      var rt = s('text', { x: W - m.r + 7, y: yR(t) + 4, 'text-anchor': 'start', class: 'ax-t' }, root);
      rt.style.fill = cfg.line.color;
      rt.textContent = cfg.fmtRight(t);
    });
    for (var d = 1; d <= cfg.n; d++) {
      var lbl = cfg.xLabels ? cfg.xLabels[d - 1] : String(d);
      var show = cfg.xLabels ? (band >= 32 || d === 1 || d === cfg.n || (d - 1) % 2 === 0) : (band >= 22 || (band >= 11 ? (d - 1) % 2 === 0 : (d === 1 || d % 5 === 0)));
      if (!show) continue;
      var tx = s('text', { x: m.l + (d - 0.5) * band, y: H - 8, 'text-anchor': 'middle', class: 'ax-t' }, root);
      tx.textContent = lbl;
    }

    var wash = s('rect', { class: 'wash', y: m.t, width: band, height: ih, display: 'none' }, root);
    var B = cfg.bars.length;
    if (cfg.stacked) {
      var barW = Math.min(28, Math.max(3, band * 0.68));
      for (var d = 1; d <= cfg.n; d++) {
        var x = m.l + (d - 1) * band + (band - barW) / 2;
        var yBase = m.t + ih, drawn = [];
        for (var bi = 0; bi < B; bi++) {
          var v = Math.max(cfg.barVal(d, bi) || 0, 0);
          if (!(v > 0)) continue;
          var hgt = (v / scL.top) * ih;
          drawn.push({ color: cfg.bars[bi].color, top: yBase - hgt, h: hgt });
          yBase -= hgt;
        }
        drawn.forEach(function (sg, idx) {
          var gap = idx > 0 ? 2 : 0;
          var hh = sg.h - gap;
          if (hh < 0.75) return;
          var isTop = idx === drawn.length - 1;
          var el = s(isTop ? 'path' : 'rect', isTop
            ? { d: roundedTop(x, sg.top, barW, hh, Math.min(4, barW / 2)) }
            : { x: x, y: sg.top, width: barW, height: hh }, root);
          el.style.fill = sg.color;
        });
      }
    } else {
      var slotW = Math.min(band * 0.84, 54);
      var gap = slotW > 18 ? 2 : 1;
      var bw = Math.max(2, (slotW - gap * (B - 1)) / B);
      var groupW = bw * B + gap * (B - 1);

      for (var d = 1; d <= cfg.n; d++) {
        var startX = m.l + (d - 1) * band + (band - groupW) / 2;
        for (var bi = 0; bi < B; bi++) {
          var val = Math.max(cfg.barVal(d, bi) || 0, 0);
          if (!(val > 0)) continue;
          var bh = (val / scL.top) * ih;
          if (bh < 0.75) continue;
          var bx = startX + bi * (bw + gap);
          var by = m.t + ih - bh;
          var col = s('path', { d: roundedTop(bx, by, bw, bh, Math.min(3, bw / 2)) }, root);
          col.style.fill = cfg.bars[bi].color;
        }
      }
    }

    var X = function (dd) { return m.l + (dd - 0.5) * band; };
    var cross = s('line', { class: 'cross', y1: m.t, y2: m.t + ih, display: 'none' }, root);
    var path = '', pen = false, pts = [];
    for (var d = 1; d <= cfg.n; d++) {
      if (!cfg.hasLine(d)) { pen = false; continue; }
      var lv = Math.max(cfg.lineVal(d) || 0, 0);
      var cx = X(d), cy = yR(lv);
      path += (pen ? 'L' : 'M') + cx.toFixed(1) + ',' + cy.toFixed(1);
      pen = true;
      pts.push({ cx: cx, cy: cy });
    }
    if (path) {
      var ln = s('path', { d: path, class: 'ln' }, root);
      ln.style.stroke = cfg.line.color;
    }
    pts.forEach(function (pt) {
      var dot = s('circle', { cx: pt.cx, cy: pt.cy, r: cfg.n <= 14 ? 3.5 : 2.5, 'stroke-width': 1.5 }, root);
      dot.style.fill = cfg.line.color;
      dot.style.stroke = 'var(--panel)';
    });

    var hov = s('circle', { r: 5, 'stroke-width': 2, display: 'none' }, root);
    hov.style.fill = cfg.line.color; hov.style.stroke = 'var(--panel)';
    interact(host, f, cfg, function (dd) {
      if (dd == null) {
        wash.setAttribute('display', 'none');
        cross.setAttribute('display', 'none');
        hov.setAttribute('display', 'none');
        return;
      }
      wash.setAttribute('x', m.l + (dd - 1) * band); wash.removeAttribute('display');
      cross.setAttribute('x1', X(dd)); cross.setAttribute('x2', X(dd)); cross.removeAttribute('display');
      if (cfg.hasLine(dd)) {
        hov.setAttribute('cx', X(dd));
        hov.setAttribute('cy', yR(cfg.lineVal(dd)));
        hov.removeAttribute('display');
      } else {
        hov.setAttribute('display', 'none');
      }
    });
  }

  function legend(ul, items) {
    clear(ul);
    items.forEach(function (it) {
      var sw = h('i'); sw.style.background = it.color;
      ul.appendChild(h('li', null, sw, h('span', { text: it.label })));
    });
  }

  var exports = { frame: frame, interact: interact, roundedTop: roundedTop, stackedChart: stackedChart, lineChart: lineChart, comboChart: comboChart, legend: legend };
  Object.keys(exports).forEach(function (k) { Z[k] = exports[k]; });
})(window.ZymunoApp);
