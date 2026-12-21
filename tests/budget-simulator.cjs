const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

function loadSimulator() {
  const window = { ZymunoApp: {} };
  vm.runInNewContext(fs.readFileSync('frontend/pages/budget-simulator.js', 'utf8'), { window });
  return window.ZymunoApp.simulator;
}

const SAMPLE_BASELINE = {
  acqCost: 100000000,
  acqLead: 2000,
  acqNet: 150000000,
  trafVis: 100000,
  mpNet: 400000000,
  mpCost: 80000000,
  mpAdsCost: 30000000,
  crmNet: 250000000,
  crmCost: 20000000
};

const VALID_MODELS = [
  { id: 'acq_lead', outcomeLabel: 'Lead CS', validated: true, significant: true, elasticity: 0.80, ciLow: 0.65, ciHigh: 0.95 },
  { id: 'acq_traf', outcomeLabel: 'Pengunjung Marketplace', validated: true, significant: true, elasticity: 0.30, ciLow: 0.15, ciHigh: 0.45 },
  { id: 'acq_net', outcomeLabel: 'Est. Omset Real Akuisisi', validated: true, significant: true, elasticity: 0.70, ciLow: 0.50, ciHigh: 0.90 },
  { id: 'acq_mp_net', outcomeLabel: 'Omzet Bersih Marketplace', validated: true, significant: true, elasticity: 0.25, ciLow: 0.10, ciHigh: 0.40 },
  { id: 'acq_crm', outcomeLabel: 'Omzet CRM Dilaporkan', validated: true, significant: false, elasticity: 0.15, ciLow: -0.05, ciHigh: 0.35 },
  { id: 'mpads_mp_net', outcomeLabel: 'Omzet Bersih Marketplace', validated: true, significant: true, elasticity: 0.35, ciLow: 0.20, ciHigh: 0.50 }
];

test('simulates -30% and +20% log-log scenarios with ordered 95% CI, MER, and cost savings', () => {
  const S = loadSimulator();
  const simNeg = S.simulateAcqScenario({
    pctChange: -30,
    baseline: SAMPLE_BASELINE,
    models: VALID_MODELS,
    trafficStores: ['shopee/Zymuno.id']
  });

  assert.equal(simNeg.budget.projectedCost, 70000000);
  assert.equal(simNeg.budget.costSavings, 30000000);
  assert.equal(simNeg.outcomes.lead.available, true);
  // 0.7^0.8 = 0.75175 -> ~150350? Wait: 2000 * 0.7^0.8 = 1504
  assert.ok(simNeg.outcomes.lead.projectedLow < simNeg.outcomes.lead.projected);
  assert.ok(simNeg.outcomes.lead.projected < simNeg.outcomes.lead.projectedHigh);
  assert.ok(simNeg.outcomes.trafik.scopeWarning.includes('Zymuno.id'));
  assert.equal(simNeg.outcomes.crmNet.significant, false);
  assert.ok(simNeg.outcomes.crmNet.pctLow < 0 && simNeg.outcomes.crmNet.pctHigh > 0);
  assert.equal(simNeg.brandRevenue.available, true);
  assert.equal(simNeg.mer.available, true);
  assert.ok(simNeg.mer.merLowPct <= simNeg.mer.projectedMerPct && simNeg.mer.projectedMerPct <= simNeg.mer.merHighPct);

  const simZero = S.simulateAcqScenario({ pctChange: 0, baseline: SAMPLE_BASELINE, models: VALID_MODELS });
  assert.equal(simZero.budget.costSavings, 0);
  assert.equal(simZero.outcomes.mpNet.projected, SAMPLE_BASELINE.mpNet);
  assert.equal(simZero.brandRevenue.delta, 0);

  const matrix = S.buildScenarioMatrix({ baseline: SAMPLE_BASELINE, models: VALID_MODELS });
  assert.equal(matrix.length, 9);
  assert.equal(matrix[0].pctChange, -50);
  assert.equal(matrix[8].pctChange, 50);
});

test('locks unvalidated outcomes and prevents fabricated total Brand Revenue & MER', () => {
  const S = loadSimulator();
  const partialModels = [
    { id: 'acq_lead', outcomeLabel: 'Lead CS', validated: true, significant: true, elasticity: 0.80, ciLow: 0.60, ciHigh: 1.00 },
    { id: 'acq_traf', outcomeLabel: 'Pengunjung Marketplace', validated: false, reason: 'Adj R² <= 0' },
    { id: 'acq_net', outcomeLabel: 'Est. Omset Real Akuisisi', validated: true, significant: true, elasticity: 0.70, ciLow: 0.50, ciHigh: 0.90 },
    { id: 'acq_mp_net', outcomeLabel: 'Omzet Bersih Marketplace', validated: false, reason: 'Sampel < 28 hari' },
    { id: 'acq_crm', outcomeLabel: 'Omzet CRM Dilaporkan', validated: true, significant: true, elasticity: 0.20, ciLow: 0.05, ciHigh: 0.35 }
  ];

  const sim = S.simulateAcqScenario({ pctChange: -10, baseline: SAMPLE_BASELINE, models: partialModels });
  assert.equal(sim.outcomes.trafik.available, false);
  assert.equal(sim.outcomes.trafik.reason, 'Adj R² <= 0');
  assert.equal(sim.outcomes.mpNet.available, false);
  assert.equal(sim.brandRevenue.available, false);
  assert.equal(sim.mer.available, false);
  assert.ok(sim.partialRevenue);
  assert.equal(sim.partialRevenue.includedLabels.length, 2);
  assert.equal(sim.partialRevenue.excludedLabels.length, 1);

  const simVar = S.simulateAcqScenario({ pctChange: -10, baseline: SAMPLE_BASELINE, models: VALID_MODELS, variantScoped: true });
  assert.equal(simVar.outcomes.mpNet.available, false);
  assert.equal(simVar.brandRevenue.available, false);
  assert.equal(simVar.mer.available, false);
});
