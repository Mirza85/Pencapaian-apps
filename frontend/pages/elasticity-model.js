/* Pencapaian Zymuno — Tahap 5: Marketing Elasticity (Log-Log Distributed Lag + Confounder Controls) */
(function (Z) {
  'use strict';
  var DAY_MS = 86400000;

  function shiftIso(iso, deltaDays) {
    return new Date(Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z') + deltaDays * DAY_MS).toISOString().slice(0, 10);
  }

  function invertMatrix(M) {
    var n = M.length, i, j, k;
    var A = M.map(function (row, idx) {
      var ext = row.slice();
      for (var c = 0; c < n; c++) ext.push(c === idx ? 1 : 0);
      return ext;
    });
    for (i = 0; i < n; i++) {
      var maxRow = i, maxVal = Math.abs(A[i][i]);
      for (k = i + 1; k < n; k++) {
        if (Math.abs(A[k][i]) > maxVal) { maxVal = Math.abs(A[k][i]); maxRow = k; }
      }
      if (maxVal < 1e-10) return null;
      if (maxRow !== i) { var tmp = A[i]; A[i] = A[maxRow]; A[maxRow] = tmp; }
      var pivot = A[i][i];
      for (j = 0; j < 2 * n; j++) A[i][j] /= pivot;
      for (k = 0; k < n; k++) {
        if (k === i) continue;
        var factor = A[k][i];
        if (factor === 0) continue;
        for (j = 0; j < 2 * n; j++) A[k][j] -= factor * A[i][j];
      }
    }
    return A.map(function (row) { return row.slice(n); });
  }

  function fitLinearRegression(X, y, contrastIdx) {
    var n = X.length, p = n ? X[0].length : 0;
    if (n <= p + 2 || p < 2) return { ok: false, reason: 'Observasi tidak mencukupi (n=' + n + ', parameter=' + p + ').' };

    var XtX = Array.from({ length: p }, function () { return new Array(p).fill(0); });
    var Xty = new Array(p).fill(0);
    for (var i = 0; i < n; i++) {
      var row = X[i], yi = y[i];
      for (var j = 0; j < p; j++) {
        Xty[j] += row[j] * yi;
        for (var k = 0; k < p; k++) XtX[j][k] += row[j] * row[k];
      }
    }

    var lambdas = [0, 1e-4, 1e-2, 0.05];
    var inv = null, usedLambda = 0;
    for (var li = 0; li < lambdas.length; li++) {
      var lam = lambdas[li];
      var mat = XtX.map(function (r, rIdx) {
        return r.map(function (v, cIdx) { return (rIdx === cIdx && rIdx > 0) ? v + lam : v; });
      });
      inv = invertMatrix(mat);
      if (inv) { usedLambda = lam; break; }
    }
    if (!inv) return { ok: false, reason: 'Matriks kolinear/singular antar prediktor.' };

    var beta = new Array(p).fill(0);
    for (var a = 0; a < p; a++) {
      var s = 0;
      for (var b = 0; b < p; b++) s += inv[a][b] * Xty[b];
      beta[a] = s;
    }

    var yMean = y.reduce(function (t, v) { return t + v; }, 0) / n;
    var rss = 0, tss = 0;
    for (var r = 0; r < n; r++) {
      var pred = 0;
      for (var c = 0; c < p; c++) pred += X[r][c] * beta[c];
      var err = y[r] - pred;
      rss += err * err;
      var dy = y[r] - yMean;
      tss += dy * dy;
    }
    var df = n - p;
    var sigma2 = df > 0 ? rss / df : 0;
    var r2 = tss > 0 ? Math.max(0, 1 - rss / tss) : 0;
    var adjR2 = (df > 0 && tss > 0) ? (1 - (1 - r2) * (n - 1) / df) : null;

    // Sandwich variance under Ridge: Cov = (XtX + R)^-1 * (XtX) * (XtX + R)^-1 * sigma2
    var cov = Array.from({ length: p }, function () { return new Array(p).fill(0); });
    if (usedLambda === 0) {
      for (var u = 0; u < p; u++) for (var v = 0; v < p; v++) cov[u][v] = inv[u][v] * sigma2;
    } else {
      var mid = Array.from({ length: p }, function () { return new Array(p).fill(0); });
      for (var m1 = 0; m1 < p; m1++) {
        for (var m2 = 0; m2 < p; m2++) {
          var sm = 0;
          for (var m3 = 0; m3 < p; m3++) sm += inv[m1][m3] * XtX[m3][m2];
          mid[m1][m2] = sm;
        }
      }
      for (var c1 = 0; c1 < p; c1++) {
        for (var c2 = 0; c2 < p; c2++) {
          var sc = 0;
          for (var c3 = 0; c3 < p; c3++) sc += mid[c1][c3] * inv[c3][c2];
          cov[c1][c2] = sc * sigma2;
        }
      }
    }

    var cVec = new Array(p).fill(0);
    (contrastIdx || [1]).forEach(function (idx) { if (idx >= 0 && idx < p) cVec[idx] = 1; });
    var est = 0, varEst = 0;
    for (var q1 = 0; q1 < p; q1++) {
      est += cVec[q1] * beta[q1];
      for (var q2 = 0; q2 < p; q2++) varEst += cVec[q1] * cov[q1][q2] * cVec[q2];
    }
    var se = varEst > 0 ? Math.sqrt(varEst) : null;
    var tStat = (se && se > 0) ? est / se : 0;
    var ciLow = se != null ? +(est - 1.96 * se).toFixed(3) : null;
    var ciHigh = se != null ? +(est + 1.96 * se).toFixed(3) : null;

    return {
      ok: true,
      n: n,
      p: p,
      df: df,
      ridgeLambda: usedLambda,
      beta: beta,
      cov: cov,
      elasticity: +est.toFixed(3),
      se: se != null ? +se.toFixed(3) : null,
      tStat: +tStat.toFixed(2),
      ciLow: ciLow,
      ciHigh: ciHigh,
      r2: +r2.toFixed(3),
      adjR2: adjR2 != null ? +adjR2.toFixed(3) : null,
      significant: Math.abs(tStat) >= 1.96
    };
  }

  function isRamadanOrLebaran(iso) {
    return (iso >= '2026-02-18' && iso <= '2026-03-27') || (iso >= '2027-02-08' && iso <= '2027-03-17');
  }
  function isPayday(iso) {
    var d = Number(iso.slice(8, 10));
    return d >= 25 || d <= 3;
  }
  function isDoubleDate(iso) {
    return Number(iso.slice(5, 7)) === Number(iso.slice(8, 10));
  }
  function weekdayNum(iso) {
    return new Date(Date.parse(iso + 'T00:00:00Z')).getUTCDay();
  }

  function activityDateSets(activities) {
    var promo = {}, price = {}, dbl = {}, stock = {};
    (activities || []).forEach(function (a) {
      if (!a || !a.startDate) return;
      var s = String(a.startDate).slice(0, 10), e = String(a.endDate || s).slice(0, 10);
      var typ = String(a.activityType || '').toLowerCase();
      var target = null;
      if (/promo|voucher|campaign|payday/.test(typ) && !/kembar/.test(typ)) target = promo;
      if (/kembar/.test(typ)) dbl = dbl;
      if (/harga/.test(typ)) target = price;
      if (/stok/.test(typ)) target = stock;
      for (var dt = s; dt <= e && dt <= '2099-12-31'; dt = shiftIso(dt, 1)) {
        if (/kembar/.test(typ)) dbl[dt] = 1;
        if (target) target[dt] = 1;
      }
    });
    return { promo: promo, price: price, dbl: dbl, stock: stock };
  }

  function simplePearson(pairs) {
    var n = pairs.length;
    if (n < 10) return null;
    var sx = 0, sy = 0;
    for (var i = 0; i < n; i++) { sx += pairs[i][0]; sy += pairs[i][1]; }
    var mx = sx / n, my = sy / n, xy = 0, xx = 0, yy = 0;
    for (var j = 0; j < n; j++) {
      var dx = pairs[j][0] - mx, dy = pairs[j][1] - my;
      xy += dx * dy; xx += dx * dx; yy += dy * dy;
    }
    return (xx > 0 && yy > 0) ? +(xy / Math.sqrt(xx * yy)).toFixed(3) : null;
  }

  function avgRange(map, endDt, fromBack, toBack) {
    var sum = 0, cnt = 0;
    for (var k = fromBack; k <= toBack; k++) {
      var v = map[shiftIso(endDt, -k)];
      if (typeof v === 'number' && isFinite(v) && v > 0) { sum += v; cnt++; }
    }
    return cnt > 0 ? sum / cnt : null;
  }

  function estimateElasticityModel(spec) {
    var mapX = spec.mapX || {}, mapY = spec.mapY || {}, mpAdsMap = spec.mpAdsMap || null;
    var today = spec.today || '9999-12-31';
    var distributed = spec.distributed !== false;
    var actSets = activityDateSets(spec.activities || []);

    var allDates = Object.keys(mapY).filter(function (dt) {
      return dt < today && typeof mapY[dt] === 'number' && isFinite(mapY[dt]) && mapY[dt] > 0;
    }).sort();

    var obs = [];
    for (var i = 0; i < allDates.length; i++) {
      var dt = allDates[i];
      var x0 = mapX[dt];
      if (!(typeof x0 === 'number' && isFinite(x0) && x0 > 0)) continue;
      var mpAdVal = mpAdsMap ? mpAdsMap[dt] : null;
      if (spec.requireMpAdsControl && !(typeof mpAdVal === 'number' && isFinite(mpAdVal) && mpAdVal > 0)) continue;
      if (distributed) {
        var x13 = avgRange(mapX, dt, 1, 3);
        var x47 = avgRange(mapX, dt, 4, 7);
        if (!(x13 > 0 && x47 > 0)) continue;
        obs.push({ dt: dt, y: Math.log(mapY[dt]), l0: Math.log(x0), l13: Math.log(x13), l47: Math.log(x47), mpAd: mpAdVal });
      } else {
        obs.push({ dt: dt, y: Math.log(mapY[dt]), l0: Math.log(x0), mpAd: mpAdVal });
      }
    }

    var n = obs.length;
    if (n < 28) {
      return {
        id: spec.id,
        treatmentLabel: spec.treatmentLabel,
        outcomeLabel: spec.outcomeLabel,
        scopeNote: spec.scopeNote || '',
        n: n,
        validated: false,
        significant: false,
        elasticity: null,
        ciLow: null,
        ciHigh: null,
        reason: 'Sampel tanggal lengkap kurang dari 28 hari (tersedia: ' + n + ' hari).',
        activeConfounders: [],
        skippedConfounders: ['Seluruh pengganggu (sampel < 28 hari)']
      };
    }

    // Check predictor variation
    var meanL0 = obs.reduce(function (s, o) { return s + o.l0; }, 0) / n;
    var stdL0 = Math.sqrt(obs.reduce(function (s, o) { return s + Math.pow(o.l0 - meanL0, 2); }, 0) / n);
    if (stdL0 < 0.02) {
      return {
        id: spec.id, treatmentLabel: spec.treatmentLabel, outcomeLabel: spec.outcomeLabel,
        scopeNote: spec.scopeNote || '', n: n, validated: false, significant: false, elasticity: null,
        reason: 'Variasi biaya prediktor terlalu datar (std log < 0.02).',
        activeConfounders: [], skippedConfounders: []
      };
    }

    var activeConfounders = [];
    var skippedConfounders = [];

    // Check optional MP Ads control coverage (only use if >=85% of observations have positive MP ads)
    var useMpAds = false;
    if (spec.includeMpAdsControl && mpAdsMap) {
      var mpValid = obs.filter(function (o) { return typeof o.mpAd === 'number' && isFinite(o.mpAd) && o.mpAd > 0; }).length;
      if (mpValid === n) {
        useMpAds = true;
        activeConfounders.push('Iklan internal MP (log)');
      } else if (mpValid >= 28 && mpValid < n) {
        skippedConfounders.push('Iklan internal MP (hanya ' + mpValid + '/' + n + ' hari memiliki rincian iklan)');
      } else {
        skippedConfounders.push('Iklan internal MP (tidak tersedia pada rentang ini)');
      }
    }

    // Trend
    var meanT = (n - 1) / 2;
    var stdT = Math.sqrt(obs.reduce(function (s, _, idx) { return s + Math.pow(idx - meanT, 2); }, 0) / n) || 1;
    activeConfounders.push('Tren waktu');

    // Dynamic dummy helper (include only when >= 2 positive AND >= 2 negative cases exist)
    var cols = [];
    function tryAddBinary(label, fn) {
      var vec = obs.map(fn);
      var ones = vec.reduce(function (s, v) { return s + v; }, 0);
      if (ones >= 2 && (n - ones) >= 2) {
        cols.push(vec);
        activeConfounders.push(label);
        return true;
      }
      skippedConfounders.push(label + ' (0 atau <2 kejadian di sampel)');
      return false;
    }

    // Day of week: 6 dummies when n >= 75, else Weekend dummy
    var dowCols = [];
    if (n >= 75) {
      for (var w = 1; w <= 6; w++) {
        (function (wd) {
          dowCols.push(obs.map(function (o) { return weekdayNum(o.dt) === wd ? 1 : 0; }));
        })(w);
      }
      activeConfounders.push('Day of week (6 dummy hari)');
    } else {
      tryAddBinary('Day of week (Akhir pekan)', function (o) { var d = weekdayNum(o.dt); return (d === 0 || d === 6) ? 1 : 0; });
    }
    tryAddBinary('Payday (tgl 25-3)', function (o) { return isPayday(o.dt) ? 1 : 0; });
    tryAddBinary('Tanggal kembar', function (o) { return (isDoubleDate(o.dt) || actSets.dbl[o.dt]) ? 1 : 0; });
    tryAddBinary('Ramadan & Lebaran', function (o) { return isRamadanOrLebaran(o.dt) ? 1 : 0; });
    tryAddBinary('Promo marketplace (Aktivitas)', function (o) { return actSets.promo[o.dt] ? 1 : 0; });
    tryAddBinary('Perubahan harga (Aktivitas)', function (o) { return actSets.price[o.dt] ? 1 : 0; });
    tryAddBinary('Gangguan stok (Aktivitas)', function (o) { return actSets.stock[o.dt] ? 1 : 0; });

    if (spec.stockCaveat) skippedConfounders.push(spec.stockCaveat);

    var X = [], y = [], contrastIdx = distributed ? [1, 2, 3] : [1];
    for (var rowIdx = 0; rowIdx < n; rowIdx++) {
      var o = obs[rowIdx];
      var xRow = [1, o.l0];
      if (distributed) { xRow.push(o.l13, o.l47); }
      xRow.push((rowIdx - meanT) / stdT);
      if (useMpAds) xRow.push(Math.log(o.mpAd));
      for (var dIdx = 0; dIdx < dowCols.length; dIdx++) xRow.push(dowCols[dIdx][rowIdx]);
      for (var cIdx = 0; cIdx < cols.length; cIdx++) xRow.push(cols[cIdx][rowIdx]);
      X.push(xRow);
      y.push(o.y);
    }

    var fit = fitLinearRegression(X, y, contrastIdx);
    if (!fit.ok) {
      return {
        id: spec.id, treatmentLabel: spec.treatmentLabel, outcomeLabel: spec.outcomeLabel,
        scopeNote: spec.scopeNote || '', n: n, validated: false, significant: false, elasticity: null,
        reason: fit.reason, activeConfounders: activeConfounders, skippedConfounders: skippedConfounders
      };
    }

    var corrH0 = simplePearson(obs.map(function (o) { return [Math.exp(o.l0), Math.exp(o.y)]; }));
    var validated = fit.n >= 28 && fit.df >= 12 && fit.se != null && fit.adjR2 != null && fit.adjR2 > 0;
    var lagBreakdown = distributed
      ? { lag0: +fit.beta[1].toFixed(3), lag1_3: +fit.beta[2].toFixed(3), lag4_7: +fit.beta[3].toFixed(3) }
      : { lag0: +fit.beta[1].toFixed(3) };

    var sim10 = +(fit.elasticity * 10).toFixed(2);
    var ci10Lo = fit.ciLow != null ? +(fit.ciLow * 10).toFixed(2) : null;
    var ci10Hi = fit.ciHigh != null ? +(fit.ciHigh * 10).toFixed(2) : null;
    var interp = !validated
      ? 'Belum lolos ambang validasi model (Adj R² <= 0 atau df terlalu kecil), sehingga belum layak dijadikan dasar proyeksi simulator.'
      : (fit.significant
        ? 'Perubahan +10% pada ' + spec.treatmentLabel + ' berasosiasi dengan perubahan ' + spec.outcomeLabel + ' sekitar ' + (sim10 >= 0 ? '+' : '') + sim10 + '% (95% CI: ' + ci10Lo + '% s/d ' + ci10Hi + '%), terkontrol faktor pengganggu.'
        : 'Elastisitas terestimasi ' + fit.elasticity + ', namun interval 95% masih melewati nol (t=' + fit.tStat + '), sehingga efek statistik belum konklusif.');

    return {
      id: spec.id,
      treatmentLabel: spec.treatmentLabel,
      outcomeLabel: spec.outcomeLabel,
      method: distributed ? 'Log-Log Distributed Lag (H+0, H+1..3, H+4..7)' : 'Log-Log Regression (H+0)',
      scopeNote: spec.scopeNote || '',
      n: fit.n,
      df: fit.df,
      dateRange: [obs[0].dt, obs[obs.length - 1].dt],
      elasticity: fit.elasticity,
      se: fit.se,
      tStat: fit.tStat,
      ciLow: fit.ciLow,
      ciHigh: fit.ciHigh,
      r2: fit.r2,
      adjR2: fit.adjR2,
      ridgeLambda: fit.ridgeLambda,
      correlationH0: corrH0,
      lagBreakdown: lagBreakdown,
      activeConfounders: activeConfounders,
      skippedConfounders: skippedConfounders,
      validated: validated,
      significant: fit.significant,
      interpretation: interp
    };
  }

  function collectFullDailyMaps(data, trafficShop, today) {
    if (!data || data.sourceMode === 'sandbox-demo') return null;
    var acqCost = {}, acqLead = {}, acqNet = {};
    var mpPaid = {}, mpNet = {}, mpClose = {}, mpAds = {};
    var crmNet = {}, trafVis = {}, trafSearch = {};

    function fillChannel(id, cb) {
      var list = typeof Z.monthsOf === 'function' ? (Z.monthsOf(id) || []) : [];
      list.forEach(function (m) {
        var rows = typeof Z.rowsOf === 'function' ? (Z.rowsOf(id, m, 'total') || []) : [];
        rows.forEach(function (x) {
          var dt = m.key + '-' + String(x.d).padStart(2, '0');
          if (today && dt >= today) return;
          cb(m, x, dt);
        });
      });
    }

    fillChannel('ak', function (m, x, dt) {
      if (x.d > m.lastDay) return;
      if (Number.isFinite(x.biaya) && x.biaya > 0) acqCost[dt] = x.biaya;
      if (Number.isFinite(x.lead) && x.lead > 0) acqLead[dt] = x.lead;
      if (Number.isFinite(x.nOmzet) && x.nOmzet > 0) acqNet[dt] = x.nOmzet;
    });
    fillChannel('mp', function (m, x, dt) {
      if (x.d > m.lastDay) return;
      if (Number.isFinite(x.gOmzet) && x.gOmzet > 0) mpPaid[dt] = x.gOmzet;
      if (Number.isFinite(x.gOmzet) && Number.isFinite(x.rValue)) {
        var net = x.gOmzet - x.rValue;
        if (net > 0) mpNet[dt] = net;
      }
      if (Number.isFinite(x.gClosing) && x.gClosing > 0) mpClose[dt] = x.gClosing;
      if (m.breakdown && Number.isFinite(x.iklan) && x.iklan > 0) mpAds[dt] = x.iklan;
    });
    fillChannel('crm', function (m, x, dt) {
      if (x.d > m.lastDay) return;
      if (Number.isFinite(x.omzet) && x.omzet > 0) crmNet[dt] = x.omzet;
    });

    var tpRows = (data.tinjauanProduk && data.tinjauanProduk.length)
      ? data.tinjauanProduk
      : (window.ZymunoHybrid && window.ZymunoHybrid.getTinjauanLocal ? window.ZymunoHybrid.getTinjauanLocal() : []);
    var seenTraf = new Map(), storeSet = new Set();
    (tpRows || []).forEach(function (x) {
      var dt = String(x.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || (today && dt >= today)) return;
      var sk = [x.kanal, x.storeId || x.storeName].join('/');
      if (trafficShop && trafficShop !== 'all' && sk !== trafficShop) return;
      storeSet.add(sk);
      seenTraf.set(sk + '|' + dt, { dt: dt, sk: sk, vis: x.pengunjungProduk, src: x.klikPencarian });
    });
    var byDt = {};
    seenTraf.forEach(function (v) {
      if (!byDt[v.dt]) byDt[v.dt] = { cnt: 0, vis: 0, src: 0, srcOk: true };
      byDt[v.dt].cnt += 1;
      if (Number.isFinite(v.vis)) byDt[v.dt].vis += v.vis;
      if (Number.isFinite(v.src)) byDt[v.dt].src += v.src; else byDt[v.dt].srcOk = false;
    });
    Object.keys(byDt).forEach(function (dt) {
      if (byDt[dt].cnt === storeSet.size && byDt[dt].vis > 0) {
        trafVis[dt] = byDt[dt].vis;
        if (byDt[dt].srcOk && byDt[dt].src > 0) trafSearch[dt] = byDt[dt].src;
      }
    });

    return {
      acqCost: acqCost, acqLead: acqLead, acqNet: acqNet,
      mpPaid: mpPaid, mpNet: mpNet, mpClose: mpClose, mpAds: mpAds,
      crmNet: crmNet, trafVis: trafVis, trafSearch: trafSearch,
      trafficStores: Array.from(storeSet)
    };
  }

  function runAllModels(data, opts) {
    opts = opts || {};
    var today = opts.today || new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    var maps = opts.maps || collectFullDailyMaps(data, opts.trafficShop || 'all', today);
    if (!maps) return null;
    var trafLabel = maps.trafficStores.length
      ? maps.trafficStores.join(', ') + (maps.trafficStores.length < 2 ? ' (baru 1 toko — belum mewakili seluruh 5 toko)' : '')
      : 'Belum ada unggahan ADV';
    var baseOpts = { today: today, activities: opts.activities || [], stockCaveat: 'Stok SKU harian historis (belum tersedia sebagai seri harian)' };

    var reqMpAds = !!opts.controlMpAds && Object.keys(maps.mpAds || {}).length >= 45;
    var specs = [
      { id: 'acq_lead', treatmentLabel: 'Biaya Akuisisi', outcomeLabel: 'Lead CS', mapX: maps.acqCost, mapY: maps.acqLead, distributed: false, scopeNote: 'Top funnel semua varian (Data Entry)' },
      { id: 'acq_net', treatmentLabel: 'Biaya Akuisisi', outcomeLabel: 'Est. Omset Real Akuisisi', mapX: maps.acqCost, mapY: maps.acqNet, distributed: false, scopeNote: 'Top funnel semua varian (Data Entry)' },
      { id: 'acq_traf', treatmentLabel: 'Biaya Akuisisi', outcomeLabel: 'Pengunjung Marketplace', mapX: maps.acqCost, mapY: maps.trafVis, mpAdsMap: maps.mpAds, includeMpAdsControl: true, requireMpAdsControl: reqMpAds, distributed: true, scopeNote: 'Trafik ADV: ' + trafLabel },
      { id: 'acq_search', treatmentLabel: 'Biaya Akuisisi', outcomeLabel: 'Klik Pencarian MP', mapX: maps.acqCost, mapY: maps.trafSearch, mpAdsMap: maps.mpAds, includeMpAdsControl: true, requireMpAdsControl: reqMpAds, distributed: true, scopeNote: 'Trafik ADV: ' + trafLabel },
      { id: 'acq_mp_close', treatmentLabel: 'Biaya Akuisisi', outcomeLabel: 'Closing Marketplace', mapX: maps.acqCost, mapY: maps.mpClose, mpAdsMap: maps.mpAds, includeMpAdsControl: true, requireMpAdsControl: reqMpAds, distributed: true, scopeNote: 'Seluruh Marketplace (Shopee + Lazada Data Entry)' },
      { id: 'acq_mp_net', treatmentLabel: 'Biaya Akuisisi', outcomeLabel: 'Omzet Bersih Marketplace', mapX: maps.acqCost, mapY: maps.mpNet, mpAdsMap: maps.mpAds, includeMpAdsControl: true, requireMpAdsControl: reqMpAds, distributed: true, scopeNote: 'Seluruh Marketplace (Shopee + Lazada Data Entry)' },
      { id: 'acq_crm', treatmentLabel: 'Biaya Akuisisi', outcomeLabel: 'Omzet CRM Dilaporkan', mapX: maps.acqCost, mapY: maps.crmNet, distributed: true, scopeNote: 'CRM seluruh varian (Data Entry)' },
      { id: 'mpads_mp_net', treatmentLabel: 'Biaya Iklan Marketplace', outcomeLabel: 'Omzet Bersih Marketplace', mapX: maps.mpAds, mapY: maps.mpNet, distributed: false, scopeNote: 'Hanya bulan dengan rincian biaya iklan MP (Okt 2026+)' }
    ];

    var models = specs.map(function (s) {
      return estimateElasticityModel(Object.assign({}, baseOpts, s));
    });
    return { maps: maps, models: models, today: today };
  }

  Z.elasticity = {
    fitLinearRegression: fitLinearRegression,
    estimateElasticityModel: estimateElasticityModel,
    collectFullDailyMaps: collectFullDailyMaps,
    runAllModels: runAllModels
  };
})(window.ZymunoApp);
