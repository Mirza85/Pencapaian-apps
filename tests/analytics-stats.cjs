const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

function loadAnalytics() {
  const window = { ZymunoApp: {} };
  vm.runInNewContext(fs.readFileSync('frontend/pages/analytics-stats.js', 'utf8'), { window });
  return window.ZymunoApp.analytics;
}

test('pearson, spearman with ties, Fisher 95% CI, and sample-size guards', () => {
  const A = loadAnalytics();
  const monoPairs = Array.from({ length: 30 }, (_, i) => [i + 1, Math.pow(i + 1, 3)]);
  const p = A.pearsonStats(monoPairs);
  const s = A.spearmanStats(monoPairs);
  assert.equal(p.n, 30);
  assert.equal(p.reliable, true);
  assert.ok(p.r > 0.9 && p.r < 1);
  assert.ok(p.ciLow < p.r && p.ciHigh > p.r);
  assert.equal(s.r, 1);

  // Ties in Spearman and small sample guard
  const tied = A.spearmanStats([[1, 10], [2, 10], [3, 20], [4, 20], [5, 30], [6, 30], [7, 40], [8, 40], [9, 50], [10, 50]]);
  assert.equal(tied.n, 10);
  assert.equal(tied.reliable, false);
  assert.ok(tied.r > 0.97);

  const tooSmall = A.pearsonStats([[1, 2], [2, 4], [3, 6]]);
  assert.equal(tooSmall.r, null);
  const constant = A.pearsonStats(Array.from({ length: 15 }, (_, i) => [i, 100]));
  assert.equal(constant.r, null);
});

test('calendar alignment across missing date and lag H+0..H+30', () => {
  const A = loadAnalytics();
  const mapX = {}, mapY = {};
  for (let d = 0; d < 65; d++) {
    const dt = A.shiftIso('2026-10-01', d);
    if (dt === '2026-10-15') continue; // missing calendar day must NOT shift
    mapX[dt] = (d + 1) * 10;
    const lag2 = A.shiftIso(dt, 2);
    mapY[lag2] = (d + 1) * 5;
  }
  const prof = A.lagProfile(mapX, mapY, { maxLag: 30, today: '2026-12-10' });
  assert.equal(prof.length, 31);
  assert.equal(prof[0].lag, 0);
  assert.equal(prof[30].lag, 30);
  assert.equal(prof[2].pearson, 1);
  assert.equal(prof[2].spearman, 1);

  const roll = A.rollingCorrelation(mapX, mapY, { lag: 2, windowDays: 14, minPairs: 10, today: '2026-12-10' });
  assert.ok(roll.length > 30);
  assert.equal(roll[0].pearson, 1);
});

test('DoD, WoW with incomplete-week warning, same-weekday, and before/after exclusion', () => {
  const A = loadAnalytics();
  const mp = {};
  for (let d = 0; d < 35; d++) {
    const dt = A.shiftIso('2026-11-16', d); // up to 2026-12-20
    if (dt === '2026-12-15') continue; // missing day in current week
    mp[dt] = dt >= '2026-12-14' ? 200 : 100;
  }
  const ch = A.dailyAndWeeklyChanges([{ key: 'mp', label: 'MP', map: mp }], '2026-12-20');
  assert.equal(ch[0].dodPct, 0);
  assert.equal(ch[0].curWeekDays, 6);
  assert.equal(ch[0].prevWeekDays, 7);
  assert.equal(ch[0].incompleteWeek, true);
  assert.equal(ch[0].wowPct, 1); // avg 200 vs 100 = +100%

  const eq = A.equivalentWeekdayCompare(mp, '2026-12-20', 35);
  assert.equal(eq.length, 7);
  assert.equal(eq[6].date, '2026-12-20');
  assert.equal(eq[6].vsLastWeekPct, 1);

  const ba = A.beforeAfterActivity(
    [{ key: 'mp', label: 'MP', map: mp, isMoney: true }],
    { id: 'ACT-1', startDate: '2026-12-14', endDate: '2026-12-15', activityType: 'Promo' },
    { preDays: 7, postDays: 5, today: '2026-12-21', allActivities: [] }
  );
  assert.deepEqual([...ba.preRange], ['2026-12-07', '2026-12-13']);
  assert.deepEqual([...ba.eventRange], ['2026-12-14', '2026-12-15']);
  assert.deepEqual([...ba.postRange], ['2026-12-16', '2026-12-20']);
  assert.equal(ba.metrics[0].preAvg, 100);
  assert.equal(ba.metrics[0].postAvg, 200);
  assert.equal(ba.metrics[0].deltaPct, 1);
});
