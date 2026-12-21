/* Pencapaian Zymuno — Tahap 4: Cross-Channel Statistical Analytics */
(function (Z) {
  'use strict';
  var DAY_MS = 86400000;

  function shiftIso(iso, deltaDays) {
    return new Date(Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z') + deltaDays * DAY_MS).toISOString().slice(0, 10);
  }

  function strengthLabel(r, n) {
    if (n < 10) return 'Sampel terlalu sedikit (n < 10)';
    if (r == null) return 'Varians nol (seri konstan)';
    var a = Math.abs(r), dir = r >= 0 ? 'positif' : 'negatif';
    var cat = a >= 0.7 ? 'Kuat' : (a >= 0.4 ? 'Sedang' : (a >= 0.2 ? 'Lemah' : 'Sangat lemah'));
    return cat + ' (' + dir + ')' + (n < 28 ? ' • n<28' : '');
  }

  function pearsonStats(pairs) {
    var clean = [];
    for (var i = 0; i < (pairs || []).length; i++) {
      var x = pairs[i][0], y = pairs[i][1];
      if (typeof x === 'number' && isFinite(x) && typeof y === 'number' && isFinite(y)) clean.push([x, y]);
    }
    var n = clean.length;
    if (n < 10) {
      return { n: n, r: null, ciLow: null, ciHigh: null, reliable: false, strength: strengthLabel(null, n) };
    }
    var sx = 0, sy = 0;
    for (var j = 0; j < n; j++) { sx += clean[j][0]; sy += clean[j][1]; }
    var mx = sx / n, my = sy / n, xy = 0, xx = 0, yy = 0;
    for (var k = 0; k < n; k++) {
      var dx = clean[k][0] - mx, dy = clean[k][1] - my;
      xy += dx * dy; xx += dx * dx; yy += dy * dy;
    }
    if (xx <= 0 || yy <= 0) {
      return { n: n, r: null, ciLow: null, ciHigh: null, reliable: false, strength: strengthLabel(null, n) };
    }
    var rawR = Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));
    var r = +rawR.toFixed(3);
    var ciLow = r, ciHigh = r;
    if (Math.abs(rawR) < 0.9999) {
      var z = 0.5 * Math.log((1 + rawR) / (1 - rawR));
      var se = 1 / Math.sqrt(n - 3);
      ciLow = +Math.tanh(z - 1.96 * se).toFixed(3);
      ciHigh = +Math.tanh(z + 1.96 * se).toFixed(3);
    }
    return {
      n: n,
      r: r,
      ciLow: ciLow,
      ciHigh: ciHigh,
      reliable: n >= 28,
      strength: strengthLabel(r, n)
    };
  }

  function averageRanks(vals) {
    var idx = vals.map(function (v, i) { return { v: v, i: i }; }).sort(function (a, b) { return a.v - b.v; });
    var out = new Array(vals.length), i = 0;
    while (i < idx.length) {
      var j = i;
      while (j + 1 < idx.length && idx[j + 1].v === idx[i].v) j++;
      var avgRank = (i + j + 2) / 2;
      for (var k = i; k <= j; k++) out[idx[k].i] = avgRank;
      i = j + 1;
    }
    return out;
  }

  function spearmanStats(pairs) {
    var clean = [];
    for (var i = 0; i < (pairs || []).length; i++) {
      var x = pairs[i][0], y = pairs[i][1];
      if (typeof x === 'number' && isFinite(x) && typeof y === 'number' && isFinite(y)) clean.push([x, y]);
    }
    if (clean.length < 10) return pearsonStats(clean);
    var rx = averageRanks(clean.map(function (p) { return p[0]; }));
    var ry = averageRanks(clean.map(function (p) { return p[1]; }));
    var ranked = rx.map(function (v, idx) { return [v, ry[idx]]; });
    return pearsonStats(ranked);
  }

  function buildAlignedPairs(mapX, mapY, lag, today) {
    var dates = Object.keys(mapX || {}).sort();
    var rows = [];
    for (var i = 0; i < dates.length; i++) {
      var dt = dates[i];
      if (today && dt >= today) continue;
      var target = shiftIso(dt, lag || 0);
      if (today && target >= today) continue;
      var xv = mapX[dt], yv = mapY ? mapY[target] : undefined;
      if (typeof xv === 'number' && isFinite(xv) && typeof yv === 'number' && isFinite(yv)) {
        rows.push({ date: dt, targetDate: target, x: xv, y: yv });
      }
    }
    return rows;
  }

  function lagProfile(mapX, mapY, opts) {
    opts = opts || {};
    var maxLag = opts.maxLag == null ? 30 : Math.max(0, Math.min(30, Number(opts.maxLag)));
    var today = opts.today || '';
    var out = [];
    for (var lag = 0; lag <= maxLag; lag++) {
      var aligned = buildAlignedPairs(mapX, mapY, lag, today);
      var pairs = aligned.map(function (a) { return [a.x, a.y]; });
      var p = pearsonStats(pairs);
      var s = spearmanStats(pairs);
      out.push({
        lag: lag,
        n: p.n,
        pearson: p.r,
        spearman: s.r,
        ciLow: p.ciLow,
        ciHigh: p.ciHigh,
        reliable: p.reliable,
        strength: p.strength,
        startDate: aligned.length ? aligned[0].date : null,
        endDate: aligned.length ? aligned[aligned.length - 1].date : null
      });
    }
    return out;
  }

  function rollingCorrelation(mapX, mapY, opts) {
    opts = opts || {};
    var lag = Number(opts.lag || 0);
    var win = Math.max(7, Number(opts.windowDays || 14));
    var minPairs = Math.max(7, Number(opts.minPairs || 10));
    var today = opts.today || '';
    var aligned = buildAlignedPairs(mapX, mapY, lag, today);
    if (!aligned.length) return [];
    var out = [];
    for (var i = 0; i < aligned.length; i++) {
      var endDt = aligned[i].date;
      var winStart = shiftIso(endDt, -(win - 1));
      var sub = [];
      for (var j = 0; j <= i; j++) {
        if (aligned[j].date >= winStart && aligned[j].date <= endDt) sub.push([aligned[j].x, aligned[j].y]);
      }
      if (sub.length < minPairs) continue;
      var p = pearsonStats(sub);
      var s = spearmanStats(sub);
      out.push({
        date: endDt,
        targetDate: aligned[i].targetDate,
        windowStart: winStart,
        n: p.n,
        pearson: p.r,
        spearman: s.r,
        ciLow: p.ciLow,
        ciHigh: p.ciHigh
      });
    }
    return out;
  }

  function rangeSum(map, startIso, endIso) {
    var sum = 0, n = 0, dates = Object.keys(map || {}).sort();
    for (var i = 0; i < dates.length; i++) {
      var dt = dates[i];
      if (dt < startIso || dt > endIso) continue;
      var v = map[dt];
      if (typeof v === 'number' && isFinite(v)) { sum += v; n++; }
    }
    return { sum: n ? sum : null, avg: n ? sum / n : null, n: n };
  }

  function pctChange(cur, prev) {
    if (cur == null || prev == null || prev === 0) return null;
    return +((cur - prev) / Math.abs(prev)).toFixed(4);
  }

  function dailyAndWeeklyChanges(seriesDefs, endIso) {
    var prevDay = shiftIso(endIso, -1);
    var curWStart = shiftIso(endIso, -6);
    var prevWStart = shiftIso(endIso, -13), prevWEnd = shiftIso(endIso, -7);
    return (seriesDefs || []).map(function (def) {
      var m = def.map || {};
      var curD = typeof m[endIso] === 'number' && isFinite(m[endIso]) ? m[endIso] : null;
      var prvD = typeof m[prevDay] === 'number' && isFinite(m[prevDay]) ? m[prevDay] : null;
      var curW = rangeSum(m, curWStart, endIso);
      var prvW = rangeSum(m, prevWStart, prevWEnd);
      var wowMetric = curW.avg != null && prvW.avg != null ? pctChange(curW.avg, prvW.avg) : null;
      return {
        key: def.key,
        label: def.label,
        curDate: endIso,
        prevDate: prevDay,
        curVal: curD,
        prevVal: prvD,
        dodPct: pctChange(curD, prvD),
        curWeekSum: curW.sum,
        prevWeekSum: prvW.sum,
        curWeekAvg: curW.avg,
        prevWeekAvg: prvW.avg,
        curWeekDays: curW.n,
        prevWeekDays: prvW.n,
        wowPct: wowMetric,
        incompleteWeek: curW.n < 7 || prvW.n < 7
      };
    });
  }

  var WEEKDAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  function isoWeekday(iso) {
    return new Date(Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z')).getUTCDay();
  }

  function equivalentWeekdayCompare(map, endIso, lookbackDays) {
    var lb = Math.max(14, Number(lookbackDays || 35));
    var rows = [];
    for (var offset = 6; offset >= 0; offset--) {
      var dt = shiftIso(endIso, -offset);
      var prevSame = shiftIso(dt, -7);
      var wd = isoWeekday(dt);
      var curV = typeof map[dt] === 'number' && isFinite(map[dt]) ? map[dt] : null;
      var prevV = typeof map[prevSame] === 'number' && isFinite(map[prevSame]) ? map[prevSame] : null;
      var baseSum = 0, baseN = 0;
      for (var step = 7; step <= lb; step += 7) {
        var bDt = shiftIso(dt, -step);
        var bv = map[bDt];
        if (typeof bv === 'number' && isFinite(bv)) { baseSum += bv; baseN++; }
      }
      var baseAvg = baseN ? baseSum / baseN : null;
      rows.push({
        date: dt,
        prevSameDate: prevSame,
        weekday: WEEKDAY_NAMES[wd],
        curVal: curV,
        prevSameVal: prevV,
        vsLastWeekPct: pctChange(curV, prevV),
        baselineAvg: baseAvg,
        baselineN: baseN,
        vsBaselinePct: pctChange(curV, baseAvg)
      });
    }
    return rows;
  }

  function beforeAfterActivity(seriesDefs, activity, opts) {
    opts = opts || {};
    var preDays = Math.max(1, Number(opts.preDays || 7));
    var postDays = Math.max(1, Number(opts.postDays || 7));
    var today = opts.today || '9999-12-31';
    var start = String(activity.startDate || '').slice(0, 10);
    var end = String(activity.endDate || start).slice(0, 10);
    var preStart = shiftIso(start, -preDays);
    var preEnd = shiftIso(start, -1);
    var postStart = shiftIso(end, 1);
    var rawPostEnd = shiftIso(end, postDays);
    var maxComplete = shiftIso(today, -1);
    var postEnd = rawPostEnd > maxComplete ? maxComplete : rawPostEnd;
    var postWindowValid = postStart <= postEnd;

    var allActs = Array.isArray(opts.allActivities) ? opts.allActivities : [];
    var overlaps = allActs.filter(function (a) {
      if (!a || a.id === activity.id) return false;
      var as = String(a.startDate || '').slice(0, 10), ae = String(a.endDate || as).slice(0, 10);
      return (ae >= preStart && as <= preEnd) || (postWindowValid && ae >= postStart && as <= postEnd);
    }).map(function (a) { return a.activityType + ' (' + a.startDate + ')'; });

    var metrics = (seriesDefs || []).map(function (def) {
      var pre = rangeSum(def.map, preStart, preEnd);
      var post = postWindowValid ? rangeSum(def.map, postStart, postEnd) : { sum: null, avg: null, n: 0 };
      return {
        key: def.key,
        label: def.label,
        isMoney: !!def.isMoney,
        preAvg: pre.avg,
        preDays: pre.n,
        postAvg: post.avg,
        postDays: post.n,
        deltaPct: pctChange(post.avg, pre.avg)
      };
    });

    return {
      activity: activity,
      preRange: [preStart, preEnd],
      eventRange: [start, end],
      postRange: postWindowValid ? [postStart, postEnd] : null,
      expectedPreDays: preDays,
      expectedPostDays: postDays,
      overlaps: overlaps,
      metrics: metrics
    };
  }

  Z.analytics = {
    shiftIso: shiftIso,
    pearsonStats: pearsonStats,
    spearmanStats: spearmanStats,
    buildAlignedPairs: buildAlignedPairs,
    lagProfile: lagProfile,
    rollingCorrelation: rollingCorrelation,
    dailyAndWeeklyChanges: dailyAndWeeklyChanges,
    equivalentWeekdayCompare: equivalentWeekdayCompare,
    beforeAfterActivity: beforeAfterActivity
  };
})(window.ZymunoApp);
