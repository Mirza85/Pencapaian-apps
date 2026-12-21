const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

function loadElasticity() {
  const window = { ZymunoApp: {} };
  vm.runInNewContext(fs.readFileSync('frontend/pages/elasticity-model.js', 'utf8'), { window });
  return window.ZymunoApp.elasticity;
}

function shiftIso(iso, d) {
  return new Date(Date.parse(iso + 'T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
}

test('recovers true log-log elasticity under payday & trend confounders', () => {
  const E = loadElasticity();
  const mapX = {}, mapY = {}, mpAds = {};
  for (let i = 0; i < 90; i++) {
    const dt = shiftIso('2026-09-01', i);
    const day = Number(dt.slice(8, 10));
    const payday = (day >= 25 || day <= 3) ? 1 : 0;
    // Oscillating spend with deterministic multi-frequency variation
    const x = 50000000 * Math.exp(0.25 * Math.sin(i * 0.4) + 0.15 * Math.cos(i * 0.17) + (i % 5) * 0.04);
    const mpAd = 5000000 * Math.exp(0.2 * Math.cos(i * 0.3));
    mapX[dt] = x;
    mpAds[dt] = mpAd;
  }
  // Y = exp(2.0 + 0.30*ln(x_0) + 0.15*ln(x_1..3) + 0.05*ln(x_4..7) + 0.25*payday + 0.002*t) => total elasticity = 0.50
  for (let i = 7; i < 90; i++) {
    const dt = shiftIso('2026-09-01', i);
    const day = Number(dt.slice(8, 10));
    const payday = (day >= 25 || day <= 3) ? 1 : 0;
    const x0 = mapX[dt];
    const x13 = (mapX[shiftIso(dt, -1)] + mapX[shiftIso(dt, -2)] + mapX[shiftIso(dt, -3)]) / 3;
    const x47 = (mapX[shiftIso(dt, -4)] + mapX[shiftIso(dt, -5)] + mapX[shiftIso(dt, -6)] + mapX[shiftIso(dt, -7)]) / 4;
    const noise = 0.005 * Math.sin(i * 1.3);
    mapY[dt] = Math.exp(2.0 + 0.30 * Math.log(x0) + 0.15 * Math.log(x13) + 0.05 * Math.log(x47) + 0.25 * payday + 0.002 * i + noise);
  }
  const res = E.estimateElasticityModel({
    id: 'test_acq_mp',
    treatmentLabel: 'Biaya Akuisisi',
    outcomeLabel: 'Omzet Bersih MP',
    mapX,
    mapY,
    mpAdsMap: mpAds,
    includeMpAdsControl: true,
    requireMpAdsControl: true,
    distributed: true,
    today: '2026-12-05',
    activities: [{ startDate: '2026-10-10', endDate: '2026-10-10', activityType: 'Campaign tanggal kembar' }]
  });
  assert.equal(res.validated, true);
  assert.equal(res.significant, true);
  assert.ok(Math.abs(res.elasticity - 0.5) < 0.08, `Expected elasticity ~0.50, got ${res.elasticity}`);
  assert.ok(res.ciLow <= res.elasticity && res.ciHigh >= res.elasticity);
  assert.ok(res.adjR2 > 0.85);
  assert.ok(res.activeConfounders.some((c) => c.includes('Payday')));
  assert.ok(res.activeConfounders.some((c) => c.includes('Iklan internal MP')));
});

test('suppresses model when sample < 28 or predictor variance is flat', () => {
  const E = loadElasticity();
  const smallX = {}, smallY = {};
  for (let i = 0; i < 20; i++) {
    const dt = shiftIso('2026-11-01', i);
    smallX[dt] = 1000000 + i * 50000;
    smallY[dt] = 5000000 + i * 100000;
  }
  const rSmall = E.estimateElasticityModel({ id: 'small', treatmentLabel: 'X', outcomeLabel: 'Y', mapX: smallX, mapY: smallY, distributed: false, today: '2026-12-01' });
  assert.equal(rSmall.validated, false);
  assert.equal(rSmall.elasticity, null);

  const flatX = {}, flatY = {};
  for (let i = 0; i < 40; i++) {
    const dt = shiftIso('2026-10-01', i);
    flatX[dt] = 1000000;
    flatY[dt] = 2000000 + i * 10000;
  }
  const rFlat = E.estimateElasticityModel({ id: 'flat', treatmentLabel: 'X', outcomeLabel: 'Y', mapX: flatX, mapY: flatY, distributed: false, today: '2026-12-01' });
  assert.equal(rFlat.validated, false);
  assert.equal(rFlat.elasticity, null);
});
