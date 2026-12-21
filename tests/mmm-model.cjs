const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

function loadMMM() {
  const window = { ZymunoApp: {} };
  vm.runInNewContext(fs.readFileSync('frontend/pages/mmm-model.js', 'utf8'), { window });
  return window.ZymunoApp.mmm;
}

function shiftIso(iso, d) {
  return new Date(Date.parse(iso + 'T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
}

test('adstock, hill saturation, and diminishing marginal returns behave mathematically', () => {
  const M = loadMMM();
  const ads = M.geometricAdstock([100, 0, 0, 0], 0.5);
  assert.equal(ads[0], 100);
  assert.equal(ads[1], 50);
  assert.equal(ads[2], 25);
  assert.equal(M.adstockHalfLife(0.5), 1);

  const dLow = M.hillMarginalDerivative(50, 100, 1.0);
  const dMid = M.hillMarginalDerivative(100, 100, 1.0);
  const dHigh = M.hillMarginalDerivative(200, 100, 1.0);
  assert.ok(dLow > dMid && dMid > dHigh);
});

test('fits MMM with time-series holdout validation and optimizes budget toward higher mROAS channel', () => {
  const M = loadMMM();
  const dates = [];
  const spendA = [], spendB = [];
  for (let i = 0; i < 100; i++) {
    const dt = shiftIso('2026-08-01', i);
    dates.push(dt);
    // Channel A is heavily varied and under-saturated; Channel B is varied but higher spend near saturation
    spendA.push(15000000 * (1 + 0.45 * Math.sin(i * 0.31) + 0.2 * Math.cos(i * 0.13)));
    spendB.push(35000000 * (1 + 0.40 * Math.cos(i * 0.27) + 0.15 * Math.sin(i * 0.19)));
  }
  const adA = M.geometricAdstock(spendA, 0.5);
  const adB = M.geometricAdstock(spendB, 0.25);
  const y = dates.map((dt, i) => {
    const day = Number(dt.slice(8, 10));
    const payday = (day >= 25 || day <= 3) ? 1 : 0;
    const hA = M.hillResponse(adA[i], 18000000, 1.0);
    const hB = M.hillResponse(adB[i], 14000000, 1.0);
    const noise = 1500000 * Math.sin(i * 1.7);
    return 120000000 + 18000000 * payday + 140000000 * hA + 55000000 * hB + noise;
  });

  const fit = M.fitChannelMMM({
    id: 'test_mmm',
    outcomeLabel: 'Total Omzet Brand',
    dates,
    y,
    channels: [
      { key: 'acq', label: 'Biaya Akuisisi', spend: spendA },
      { key: 'crm', label: 'Biaya CRM', spend: spendB }
    ]
  });

  assert.equal(fit.validated, true);
  assert.equal(fit.n, 100);
  assert.equal(fit.trainN, 75);
  assert.equal(fit.holdoutN, 25);
  assert.ok(fit.metrics.holdout.r2 > 0.7, `Expected OOS R² > 0.7, got ${fit.metrics.holdout.r2}`);
  assert.ok(fit.channels.every((c) => c.beta >= 0));
  assert.ok(fit.decomposition.baselineRevenue > 0 && fit.decomposition.totalPaidRevenue > 0);

  const opt = M.optimizeBudget(fit, 1.0);
  assert.equal(opt.available, true);
  assert.equal(opt.channels.length, 2);
  assert.ok(opt.revenueUpliftRp >= 0);
  // Optimizer shifts spend into less-saturated / higher-return Channel A (acq)
  const chAcq = opt.channels.find((c) => c.key === 'acq');
  const chCrm = opt.channels.find((c) => c.key === 'crm');
  assert.ok(chAcq.recommendedDailySpend > chAcq.currentDailySpend);
  assert.ok(chCrm.recommendedDailySpend < chCrm.currentDailySpend);
});

test('suppresses MMM and locks optimization when history < 60d or out-of-sample R² fails', () => {
  const M = loadMMM();
  const shortFit = M.fitChannelMMM({
    id: 'short',
    outcomeLabel: 'Brand',
    dates: Array.from({ length: 40 }, (_, i) => shiftIso('2026-10-01', i)),
    y: Array.from({ length: 40 }, (_, i) => 10000000 + i * 100000),
    channels: [{ key: 'acq', label: 'Acq', spend: Array.from({ length: 40 }, (_, i) => 2000000 + (i % 5) * 300000) }]
  });
  assert.equal(shortFit.validated, false);
  assert.equal(M.optimizeBudget(shortFit, 1.0).available, false);

  // Regime shift where train trend fails completely on holdout => OOS R² <= 0
  const dates = Array.from({ length: 70 }, (_, i) => shiftIso('2026-09-01', i));
  const spend1 = dates.map((_, i) => 5000000 + 2000000 * Math.sin(i * 0.5));
  const spend2 = dates.map((_, i) => 4000000 + 1500000 * Math.cos(i * 0.4));
  const yShift = dates.map((_, i) => i < 52 ? (50000000 + i * 2000000) : (250000000 - (i - 52) * 8000000));
  const shiftFit = M.fitChannelMMM({
    id: 'shift',
    outcomeLabel: 'Brand',
    dates,
    y: yShift,
    channels: [
      { key: 'acq', label: 'Acq', spend: spend1 },
      { key: 'crm', label: 'CRM', spend: spend2 }
    ]
  });
  assert.equal(shiftFit.validated, false);
  assert.equal(M.optimizeBudget(shiftFit, 1.0).available, false);
});
