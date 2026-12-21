/* Pencapaian Zymuno — Tahap 7: Marketing Mix Modeling (Adstock, Saturation, Diminishing Returns, Optimization, Time-Series Validation) */
(function (Z) {
  'use strict';
  var DAY_MS = 86400000;

  function shiftIso(iso, deltaDays) {
    return new Date(Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z') + deltaDays * DAY_MS).toISOString().slice(0, 10);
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
  function median(arr) {
    var v = (arr || []).filter(function (x) { return typeof x === 'number' && isFinite(x) && x > 0; }).sort(function (a, b) { return a - b; });
    if (!v.length) return 0;
    var mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }
  function coeffVar(arr) {
    var v = (arr || []).filter(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0; });
    if (v.length < 2) return 0;
    var m = v.reduce(function (s, x) { return s + x; }, 0) / v.length;
    if (m <= 0) return 0;
    var sd = Math.sqrt(v.reduce(function (s, x) { return s + Math.pow(x - m, 2); }, 0) / v.length);
    return sd / m;
  }

  /**
   * Normalized geometric adstock with warm start: keeps daily Rp scale and steady-state gain = 1.
   */
  function geometricAdstock(series, theta) {
    var t = Math.max(0, Math.min(0.85, Number(theta) || 0));
    var out = new Array(series.length);
    if (!series.length) return out;
    var prev = Number(series[0]) || 0;
    out[0] = prev;
    for (var i = 1; i < series.length; i++) {
      var x = Number(series[i]) || 0;
      prev = (1 - t) * x + t * prev;
      out[i] = prev;
    }
    return out;
  }

  function adstockHalfLife(theta) {
    if (!theta || theta <= 0) return 0;
    if (theta >= 0.999) return Infinity;
    return +(-Math.LN2 / Math.log(theta)).toFixed(2);
  }

  /**
   * Hill saturation curve H(a) = a^alpha / (a^alpha + K^alpha) in [0, 1).
   */
  function hillResponse(a, K, alpha) {
    if (!(a > 0) || !(K > 0)) return 0;
    var al = alpha || 1;
    var aa = Math.pow(a, al);
    var kk = Math.pow(K, al);
    return aa / (aa + kk);
  }

  function hillMarginalDerivative(a, K, alpha) {
    if (!(a > 0) || !(K > 0)) return 0;
    var al = alpha || 1;
    var aa = Math.pow(a, al);
    var kk = Math.pow(K, al);
    var denom = (aa + kk) * (aa + kk);
    if (!(denom > 0)) return 0;
    return (al * kk * Math.pow(a, al - 1)) / denom;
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

  function solveRidgeOLS(X, y, ridgePenalty) {
    var n = X.length, p = n ? X[0].length : 0;
    if (!n || n <= p) return null;
    var XtX = Array.from({ length: p }, function () { return new Array(p).fill(0); });
    var Xty = new Array(p).fill(0);
    for (var i = 0; i < n; i++) {
      var row = X[i], yi = y[i];
      for (var j = 0; j < p; j++) {
        Xty[j] += row[j] * yi;
        for (var k = 0; k < p; k++) XtX[j][k] += row[j] * row[k];
      }
    }
    var lam = ridgePenalty == null ? 0.05 : ridgePenalty;
    var lambdas = [lam, lam * 10, 1.0, 5.0];
    var inv = null;
    for (var li = 0; li < lambdas.length; li++) {
      var L = lambdas[li];
      var mat = XtX.map(function (r, rIdx) {
        return r.map(function (v, cIdx) { return (rIdx === cIdx && rIdx > 0) ? v + L : v; });
      });
      inv = invertMatrix(mat);
      if (inv) break;
    }
    if (!inv) return null;
    var beta = new Array(p).fill(0);
    for (var a = 0; a < p; a++) {
      var s = 0;
      for (var b = 0; b < p; b++) s += inv[a][b] * Xty[b];
      beta[a] = s;
    }
    return beta;
  }

  /**
   * Non-negative active-set refit on channel indices [1..channelCount]:
   * ensures marketing channels only carry >= 0 incremental contribution.
   */
  function fitNonNegChannels(X, y, channelCount, ridgePenalty) {
    var n = X.length, p = n ? X[0].length : 0;
    var active = new Array(channelCount).fill(true);
    for (var iter = 0; iter <= channelCount; iter++) {
      var keepCols = [0];
      var activeMap = {};
      for (var c = 0; c < channelCount; c++) {
        if (active[c]) { activeMap[keepCols.length] = c; keepCols.push(1 + c); }
      }
      for (var j = 1 + channelCount; j < p; j++) keepCols.push(j);

      var subX = X.map(function (row) { return keepCols.map(function (idx) { return row[idx]; }); });
      var subBeta = solveRidgeOLS(subX, y, ridgePenalty);
      if (!subBeta) return null;

      var worstCol = -1, worstVal = 0;
      Object.keys(activeMap).forEach(function (subIdxStr) {
        var subIdx = Number(subIdxStr);
        if (subBeta[subIdx] < worstVal) { worstVal = subBeta[subIdx]; worstCol = activeMap[subIdx]; }
      });

      if (worstCol === -1) {
        var fullBeta = new Array(p).fill(0);
        for (var k = 0; k < keepCols.length; k++) fullBeta[keepCols[k]] = subBeta[k];
        return fullBeta;
      }
      active[worstCol] = false;
    }
    return null;
  }

  function evalMetrics(yTrue, yPred) {
    var n = yTrue.length;
    if (!n) return { r2: null, rmse: null, mape: null };
    var mean = yTrue.reduce(function (s, v) { return s + v; }, 0) / n;
    var sse = 0, tss = 0, apeSum = 0, apeCnt = 0;
    for (var i = 0; i < n; i++) {
      var err = yTrue[i] - yPred[i];
      sse += err * err;
      var dy = yTrue[i] - mean;
      tss += dy * dy;
      if (yTrue[i] > 0) { apeSum += Math.abs(err) / yTrue[i]; apeCnt++; }
    }
    var r2 = tss > 0 ? +(1 - sse / tss).toFixed(3) : null;
    var rmse = Math.round(Math.sqrt(sse / n));
    var mape = apeCnt > 0 ? +((apeSum / apeCnt) * 100).toFixed(2) : null;
    return { r2: r2, rmse: rmse, mape: mape };
  }

  function predictMatrix(X, beta) {
    return X.map(function (row) {
      var s = 0;
      for (var j = 0; j < row.length; j++) s += row[j] * beta[j];
      return s;
    });
  }

  function activitySets(activities) {
    var promo = {}, dbl = {}, price = {}, stock = {};
    (activities || []).forEach(function (a) {
      if (!a || !a.startDate) return;
      var s = String(a.startDate).slice(0, 10), e = String(a.endDate || s).slice(0, 10);
      var typ = String(a.activityType || '').toLowerCase();
      for (var dt = s; dt <= e && dt <= '2099-12-31'; dt = shiftIso(dt, 1)) {
        if (/kembar/.test(typ)) dbl[dt] = 1;
        if (/promo|voucher|campaign|payday/.test(typ) && !/kembar/.test(typ)) promo[dt] = 1;
        if (/harga/.test(typ)) price[dt] = 1;
        if (/stok/.test(typ)) stock[dt] = 1;
      }
    });
    return { promo: promo, dbl: dbl, price: price, stock: stock };
  }

  /**
   * Fit Marketing Mix Model on aligned chronological daily data.
   * spec: { id, outcomeLabel, dates, y, channels: [{ key, label, spend }], activities }
   */
  function fitChannelMMM(spec) {
    var dates = spec.dates || [];
    var y = spec.y || [];
    var channels = (spec.channels || []).filter(function (c) {
      return c && Array.isArray(c.spend) && c.spend.length === dates.length && coeffVar(c.spend) >= 0.05;
    });
    var n = dates.length;
    if (n < 60 || !channels.length) {
      return {
        id: spec.id,
        outcomeLabel: spec.outcomeLabel,
        n: n,
        validated: false,
        reason: n < 60
          ? ('Histori harian selaras baru ' + n + ' hari (minimal 60 hari untuk split train & time-series validation).')
          : 'Tidak ada kanal marketing dengan variasi belanja yang memadai (CV >= 5%).'
      };
    }

    var acts = activitySets(spec.activities || []);
    // Build seasonality & confounder columns
    var seasonCols = [];
    var seasonNames = [];
    var meanT = (n - 1) / 2;
    var stdT = Math.sqrt(dates.reduce(function (s, _, idx) { return s + Math.pow(idx - meanT, 2); }, 0) / n) || 1;
    seasonCols.push(dates.map(function (_, idx) { return (idx - meanT) / stdT; }));
    seasonNames.push('Tren waktu');

    for (var w = 1; w <= 6; w++) {
      (function (wd) {
        seasonCols.push(dates.map(function (dt) { return weekdayNum(dt) === wd ? 1 : 0; }));
      })(w);
    }
    seasonNames.push('Day of week (Senin-Sabtu vs Minggu)');

    function addBinary(label, fn) {
      var vec = dates.map(fn);
      var ones = vec.reduce(function (s, v) { return s + v; }, 0);
      if (ones >= 2 && (n - ones) >= 2) {
        seasonCols.push(vec);
        seasonNames.push(label);
      }
    }
    addBinary('Payday (tgl 25-3)', isPayday);
    addBinary('Tanggal kembar', function (dt) { return (isDoubleDate(dt) || acts.dbl[dt]) ? 1 : 0; });
    addBinary('Ramadan & Lebaran', isRamadanOrLebaran);
    addBinary('Promo marketplace', function (dt) { return acts.promo[dt] ? 1 : 0; });
    addBinary('Perubahan harga', function (dt) { return acts.price[dt] ? 1 : 0; });
    addBinary('Gangguan stok', function (dt) { return acts.stock[dt] ? 1 : 0; });

    // Time-series chronological split: train ~75%, holdout >= 14 days
    var holdoutN = Math.max(14, Math.min(35, Math.floor(n * 0.25)));
    var trainN = n - holdoutN;

    // Candidate parameter sets per channel
    var thetas = [0.0, 0.25, 0.5, 0.7];
    var alphas = [1.0, 1.5];
    var candByChan = channels.map(function (ch) {
      var med = median(ch.spend) || 1;
      var kList = [med * 0.65, med * 1.0, med * 1.5];
      var cands = [];
      thetas.forEach(function (th) {
        var ads = geometricAdstock(ch.spend, th);
        alphas.forEach(function (al) {
          kList.forEach(function (kVal) {
            cands.push({
              theta: th,
              alpha: al,
              K: Math.round(kVal),
              adstocked: ads,
              hill: ads.map(function (a) { return hillResponse(a, kVal, al); })
            });
          });
        });
      });
      return cands;
    });

    function buildDesign(chosenCands, startIdx, endIdx) {
      var X = [];
      for (var i = startIdx; i < endIdx; i++) {
        var row = [1];
        for (var c = 0; c < chosenCands.length; c++) row.push(chosenCands[c].hill[i]);
        for (var s = 0; s < seasonCols.length; s++) row.push(seasonCols[s][i]);
        X.push(row);
      }
      return X;
    }

    // Default initial params: theta=0.25, alpha=1.0, K=median (index where theta=0.25, alpha=1.0, K=1.0*med)
    var bestIdx = channels.map(function (_, c) {
      var found = 0;
      for (var q = 0; q < candByChan[c].length; q++) {
        if (candByChan[c][q].theta === 0.25 && candByChan[c][q].alpha === 1.0) { found = q + 1; break; }
      }
      return Math.min(found, candByChan[c].length - 1);
    });

    var yTrain = y.slice(0, trainN);
    var yHold = y.slice(trainN);

    function scoreTrain(idxVec) {
      var chosen = idxVec.map(function (ci, chIdx) { return candByChan[chIdx][ci]; });
      var Xtr = buildDesign(chosen, 0, trainN);
      var beta = fitNonNegChannels(Xtr, yTrain, channels.length, 0.05);
      if (!beta) return Infinity;
      var pred = predictMatrix(Xtr, beta);
      var sse = 0;
      for (var i = 0; i < trainN; i++) { var e = yTrain[i] - pred[i]; sse += e * e; }
      return sse;
    }

    // Coordinate descent sweeps strictly on training window
    var curScore = scoreTrain(bestIdx);
    for (var sweep = 0; sweep < 2; sweep++) {
      for (var chIdx = 0; chIdx < channels.length; chIdx++) {
        var bestForChan = bestIdx[chIdx];
        for (var candIdx = 0; candIdx < candByChan[chIdx].length; candIdx++) {
          var trial = bestIdx.slice();
          trial[chIdx] = candIdx;
          var sc = scoreTrain(trial);
          if (sc < curScore) { curScore = sc; bestForChan = candIdx; }
        }
        bestIdx[chIdx] = bestForChan;
      }
    }

    var finalCands = bestIdx.map(function (ci, chIdx) { return candByChan[chIdx][ci]; });
    var XTrain = buildDesign(finalCands, 0, trainN);
    var XHold = buildDesign(finalCands, trainN, n);
    var trainBeta = fitNonNegChannels(XTrain, yTrain, channels.length, 0.05);
    if (!trainBeta) {
      return {
        id: spec.id,
        outcomeLabel: spec.outcomeLabel,
        n: n,
        validated: false,
        reason: 'Matriks regresi kolinear pada window training.'
      };
    }
    var trainMetrics = evalMetrics(yTrain, predictMatrix(XTrain, trainBeta));
    var holdMetrics = evalMetrics(yHold, predictMatrix(XHold, trainBeta));

    // Refit on full sample using hyperparameters selected purely on training set
    var XFull = buildDesign(finalCands, 0, n);
    var fullBeta = fitNonNegChannels(XFull, y, channels.length, 0.05) || trainBeta;
    var fullPred = predictMatrix(XFull, fullBeta);
    var fullMetrics = evalMetrics(y, fullPred);

    var totalActual = y.reduce(function (s, v) { return s + v; }, 0);
    var chanResults = [];
    var totalPaidRev = 0;

    for (var c = 0; c < channels.length; c++) {
      var ch = channels[c];
      var p = finalCands[c];
      var bVal = Math.max(0, fullBeta[1 + c] || 0);
      var spendSum = ch.spend.reduce(function (s, v) { return s + v; }, 0);
      var avgDailySpend = spendSum / n;
      var incRevSum = 0;
      for (var t = 0; t < n; t++) incRevSum += bVal * p.hill[t];
      totalPaidRev += incRevSum;

      var satNow = hillResponse(avgDailySpend, p.K, p.alpha);
      var mRoasNow = bVal * hillMarginalDerivative(avgDailySpend, p.K, p.alpha);
      var avgRoas = spendSum > 0 ? incRevSum / spendSum : 0;

      // Diminishing returns curve at [0.5x, 0.75x, 1.0x, 1.25x, 1.5x, 1.8x] of current daily spend
      var curve = [0.5, 0.75, 1.0, 1.25, 1.5, 1.8].map(function (mult) {
        var sLvl = avgDailySpend * mult;
        var resp = bVal * hillResponse(sLvl, p.K, p.alpha);
        var mr = bVal * hillMarginalDerivative(sLvl, p.K, p.alpha);
        return {
          mult: mult,
          dailySpend: Math.round(sLvl),
          periodSpend: Math.round(sLvl * n),
          dailyIncrementalRev: Math.round(resp),
          saturationPct: +(hillResponse(sLvl, p.K, p.alpha) * 100).toFixed(1),
          marginalRoas: +mr.toFixed(2)
        };
      });

      chanResults.push({
        key: ch.key,
        label: ch.label,
        beta: Math.round(bVal),
        theta: p.theta,
        halfLifeDays: adstockHalfLife(p.theta),
        alpha: p.alpha,
        halfSaturationK: p.K,
        avgDailySpend: Math.round(avgDailySpend),
        totalSpend: Math.round(spendSum),
        incrementalRevenue: Math.round(incRevSum),
        incrementalitySharePct: totalActual > 0 ? +((incRevSum / totalActual) * 100).toFixed(1) : 0,
        avgRoas: +avgRoas.toFixed(2),
        marginalRoas: +mRoasNow.toFixed(2),
        saturationPct: +(satNow * 100).toFixed(1),
        curve: curve
      });
    }

    var baselineRev = Math.max(0, totalActual - totalPaidRev);
    var baselineSharePct = totalActual > 0 ? +((baselineRev / totalActual) * 100).toFixed(1) : 100;
    var hasPaidSignal = chanResults.some(function (cr) { return cr.beta > 0 && cr.marginalRoas > 0; });
    var oosPass = holdMetrics.r2 != null && holdMetrics.r2 > 0;
    var validated = n >= 60 && holdoutN >= 14 && oosPass && hasPaidSignal;

    var valReason = '';
    if (!oosPass) valReason = 'Validasi Time-Series Holdout gagal (OOS R² = ' + holdMetrics.r2 + ' <= 0): pola historis belum stabil untuk optimasi budget.';
    else if (!hasPaidSignal) valReason = 'Kontribusi marjinal seluruh kanal berbayar bernilai 0 setelah mengontrol seasonality & tren.';

    return {
      id: spec.id,
      outcomeLabel: spec.outcomeLabel,
      scopeNote: spec.scopeNote || '',
      n: n,
      trainN: trainN,
      holdoutN: holdoutN,
      dateRange: [dates[0], dates[n - 1]],
      holdoutRange: [dates[trainN], dates[n - 1]],
      validated: validated,
      reason: valReason,
      seasonalityControls: seasonNames,
      metrics: {
        train: trainMetrics,
        holdout: holdMetrics,
        full: fullMetrics
      },
      decomposition: {
        totalActual: Math.round(totalActual),
        baselineRevenue: Math.round(baselineRev),
        baselineSharePct: baselineSharePct,
        totalPaidRevenue: Math.round(totalPaidRev),
        paidSharePct: totalActual > 0 ? +((totalPaidRev / totalActual) * 100).toFixed(1) : 0
      },
      channels: chanResults
    };
  }

  /**
   * Constrained budget optimizer within [0.5x, 1.8x] observed daily spend per active channel.
   */
  function optimizeBudget(mmmResult, totalBudgetMultiplier) {
    if (!mmmResult || !mmmResult.validated) {
      return {
        available: false,
        reason: (mmmResult && mmmResult.reason) || 'Model MMM belum lolos validasi out-of-sample (OOS R² > 0).'
      };
    }
    var active = (mmmResult.channels || []).filter(function (c) { return c.beta > 0 && c.avgDailySpend > 0; });
    if (active.length < 2) {
      return {
        available: false,
        reason: 'Butuh minimal 2 kanal aktif berkontribusi positif untuk melakukan realokasi budget antar kanal.'
      };
    }

    var n = mmmResult.n || 1;
    var mult = Math.max(0.5, Math.min(1.8, Number(totalBudgetMultiplier) || 1));
    var curDailyTotal = active.reduce(function (s, c) { return s + c.avgDailySpend; }, 0);
    var targetDailyTotal = curDailyTotal * mult;

    var minBounds = active.map(function (c) { return c.avgDailySpend * 0.5; });
    var maxBounds = active.map(function (c) { return c.avgDailySpend * 1.8; });
    var alloc = minBounds.slice();
    var remaining = Math.max(0, targetDailyTotal - alloc.reduce(function (s, v) { return s + v; }, 0));

    var STEPS = 200;
    var stepSize = remaining / STEPS;
    if (stepSize > 0) {
      for (var st = 0; st < STEPS; st++) {
        var bestC = -1, bestGain = -1;
        for (var c = 0; c < active.length; c++) {
          if (alloc[c] >= maxBounds[c] - 1e-6) continue;
          var add = Math.min(stepSize, maxBounds[c] - alloc[c]);
          var ch = active[c];
          var curH = hillResponse(alloc[c], ch.halfSaturationK, ch.alpha);
          var nextH = hillResponse(alloc[c] + add, ch.halfSaturationK, ch.alpha);
          var gainPerRp = add > 0 ? (ch.beta * (nextH - curH)) / add : 0;
          if (gainPerRp > bestGain) { bestGain = gainPerRp; bestC = c; }
        }
        if (bestC === -1) break;
        alloc[bestC] = Math.min(maxBounds[bestC], alloc[bestC] + stepSize);
      }
    }

    var curDailyPaidRev = 0, optDailyPaidRev = 0;
    var items = active.map(function (ch, idx) {
      var optSpend = alloc[idx];
      var curRev = ch.beta * hillResponse(ch.avgDailySpend, ch.halfSaturationK, ch.alpha);
      var optRev = ch.beta * hillResponse(optSpend, ch.halfSaturationK, ch.alpha);
      curDailyPaidRev += curRev;
      optDailyPaidRev += optRev;
      var curShare = curDailyTotal > 0 ? (ch.avgDailySpend / curDailyTotal) * 100 : 0;
      var optShare = targetDailyTotal > 0 ? (optSpend / targetDailyTotal) * 100 : 0;
      return {
        key: ch.key,
        label: ch.label,
        currentDailySpend: Math.round(ch.avgDailySpend),
        currentPeriodSpend: Math.round(ch.avgDailySpend * n),
        recommendedDailySpend: Math.round(optSpend),
        recommendedPeriodSpend: Math.round(optSpend * n),
        changePct: ch.avgDailySpend > 0 ? +(((optSpend / ch.avgDailySpend) - 1) * 100).toFixed(1) : 0,
        currentSharePct: +curShare.toFixed(1),
        recommendedSharePct: +optShare.toFixed(1),
        currentMarginalRoas: +(ch.beta * hillMarginalDerivative(ch.avgDailySpend, ch.halfSaturationK, ch.alpha)).toFixed(2),
        recommendedMarginalRoas: +(ch.beta * hillMarginalDerivative(optSpend, ch.halfSaturationK, ch.alpha)).toFixed(2),
        currentSaturationPct: +(hillResponse(ch.avgDailySpend, ch.halfSaturationK, ch.alpha) * 100).toFixed(1),
        recommendedSaturationPct: +(hillResponse(optSpend, ch.halfSaturationK, ch.alpha) * 100).toFixed(1),
        expectedIncrementalRevDelta: Math.round((optRev - curRev) * n)
      };
    });

    var dailyBase = mmmResult.decomposition.baselineRevenue / n;
    var curTotalRev = Math.round((dailyBase + curDailyPaidRev) * n);
    var optTotalRev = Math.round((dailyBase + optDailyPaidRev) * n);

    return {
      available: true,
      budgetMultiplier: mult,
      currentPeriodBudget: Math.round(curDailyTotal * n),
      targetPeriodBudget: Math.round(targetDailyTotal * n),
      currentPredictedRevenue: curTotalRev,
      optimizedPredictedRevenue: optTotalRev,
      revenueUpliftRp: optTotalRev - curTotalRev,
      revenueUpliftPct: curTotalRev > 0 ? +(((optTotalRev / curTotalRev) - 1) * 100).toFixed(2) : 0,
      boundsNote: 'Realokasi dibatasi pada rentang [0,5x s/d 1,8x] belanja historis harian per kanal untuk menghindari ekstrapolasi ekstrem.',
      channels: items
    };
  }

  /**
   * Orchestrate full MMM + Cross-Channel Halo + Readiness assessment from Z.DATA.
   */
  function runFullMMM(data, opts) {
    opts = opts || {};
    if (!data || data.sourceMode === 'sandbox-demo' || !Z.elasticity || !Z.elasticity.collectFullDailyMaps) return null;
    var today = opts.today || new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    var maps = Z.elasticity.collectFullDailyMaps(data, opts.trafficShop || 'all', today);
    if (!maps) return null;

    // Also pull CRM marketing cost daily map
    var crmCostMap = {};
    if (typeof Z.monthsOf === 'function' && typeof Z.rowsOf === 'function') {
      (Z.monthsOf('crm') || []).forEach(function (m) {
        (Z.rowsOf('crm', m, 'total') || []).forEach(function (x) {
          if (x.d > m.lastDay) return;
          var dt = m.key + '-' + String(x.d).padStart(2, '0');
          if (today && dt >= today) return;
          if (Number.isFinite(x.biaya) && x.biaya >= 0) crmCostMap[dt] = x.biaya;
        });
      });
    }

    // Aligned dates across Acq + MP + CRM
    var dates = Object.keys(maps.acqCost).filter(function (dt) {
      return dt < today
        && typeof maps.acqNet[dt] === 'number'
        && typeof maps.mpNet[dt] === 'number'
        && typeof maps.crmNet[dt] === 'number'
        && typeof crmCostMap[dt] === 'number';
    }).sort();

    if (!dates.length) {
      return { ready: false, n: 0, reason: 'Belum ada tanggal kalender yang memiliki data lengkap Akuisisi + Marketplace + CRM.' };
    }

    var mpAdsCovered = dates.filter(function (dt) { return typeof maps.mpAds[dt] === 'number' && maps.mpAds[dt] > 0; }).length;
    var includeMpAds = opts.includeMpAds !== false && mpAdsCovered >= Math.max(60, Math.floor(dates.length * 0.5));
    var useDates = includeMpAds
      ? dates.filter(function (dt) { return typeof maps.mpAds[dt] === 'number' && maps.mpAds[dt] > 0; })
      : dates;

    var yBrand = useDates.map(function (dt) { return (maps.acqNet[dt] || 0) + (maps.mpNet[dt] || 0) + (maps.crmNet[dt] || 0); });
    var yMp = useDates.map(function (dt) { return maps.mpNet[dt] || 0; });
    var yCrm = useDates.map(function (dt) { return maps.crmNet[dt] || 0; });

    var chAcq = { key: 'acq', label: 'Biaya Akuisisi (Meta)', spend: useDates.map(function (dt) { return maps.acqCost[dt] || 0; }) };
    var chCrm = { key: 'crm', label: 'Biaya Marketing CRM', spend: useDates.map(function (dt) { return crmCostMap[dt] || 0; }) };
    var chMpAds = { key: 'mp_ads', label: 'Biaya Iklan Marketplace', spend: useDates.map(function (dt) { return maps.mpAds[dt] || 0; }) };

    var brandChannels = includeMpAds ? [chAcq, chMpAds, chCrm] : [chAcq, chCrm];
    var mpChannels = includeMpAds ? [chAcq, chMpAds] : [chAcq];
    var crmChannels = [chAcq, chCrm];

    var acts = opts.activities || [];
    var brandMMM = fitChannelMMM({
      id: 'mmm_brand',
      outcomeLabel: 'Total Omzet Bersih Brand',
      scopeNote: includeMpAds
        ? '3 kanal (Akuisisi + Iklan MP + CRM) pada periode dengan rincian iklan MP'
        : '2 kanal utama (Akuisisi + CRM) pada seluruh histori selaras',
      dates: useDates,
      y: yBrand,
      channels: brandChannels,
      activities: acts
    });

    var mpHaloMMM = fitChannelMMM({
      id: 'mmm_mp_halo',
      outcomeLabel: 'Omzet Bersih Marketplace (Cross-Channel)',
      scopeNote: 'Mengukur efek silang Akuisisi (+ Iklan MP) terhadap Marketplace',
      dates: useDates,
      y: yMp,
      channels: mpChannels,
      activities: acts
    });

    var crmHaloMMM = fitChannelMMM({
      id: 'mmm_crm_halo',
      outcomeLabel: 'Omzet CRM (Cross-Channel)',
      scopeNote: 'Mengukur efek silang Akuisisi & Biaya CRM terhadap CRM',
      dates: useDates,
      y: yCrm,
      channels: crmChannels,
      activities: acts
    });

    var optimization = optimizeBudget(brandMMM, opts.budgetMultiplier || 1.0);

    return {
      ready: useDates.length >= 60,
      n: useDates.length,
      fullAlignedDays: dates.length,
      mpAdsCoveredDays: mpAdsCovered,
      includeMpAds: includeMpAds,
      trafficStores: maps.trafficStores,
      brandMMM: brandMMM,
      mpHaloMMM: mpHaloMMM,
      crmHaloMMM: crmHaloMMM,
      optimization: optimization
    };
  }

  Z.mmm = {
    geometricAdstock: geometricAdstock,
    adstockHalfLife: adstockHalfLife,
    hillResponse: hillResponse,
    hillMarginalDerivative: hillMarginalDerivative,
    fitChannelMMM: fitChannelMMM,
    optimizeBudget: optimizeBudget,
    runFullMMM: runFullMMM
  };
})(window.ZymunoApp);
