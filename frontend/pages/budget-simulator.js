/* Pencapaian Zymuno — Tahap 6: Budget Simulator (Strictly Validated Elasticity Only) */
(function (Z) {
  'use strict';

  var PRESET_PCTS = [-50, -30, -20, -10, 0, 10, 20, 30, 50];

  function roundMoney(v) {
    if (typeof v !== 'number' || !isFinite(v)) return null;
    var r = Math.round(v);
    return r === 0 ? 0 : r;
  }

  function clampPct(pct) {
    var n = Number(pct);
    if (!isFinite(n)) return 0;
    if (n <= -95) return -95;
    if (n > 200) return 200;
    return n;
  }

  function indexModels(models) {
    var out = {};
    (models || []).forEach(function (m) {
      if (m && m.id) out[m.id] = m;
    });
    return out;
  }

  /**
   * Project one outcome using a Tahap 5 Log-Log elasticity model.
   * Never emits a forecast when the underlying model is unvalidated or baseline <= 0.
   */
  function projectOutcome(model, baseVal, pctChange, opts) {
    opts = opts || {};
    var label = opts.label || (model ? model.outcomeLabel : 'Outcome');
    if (opts.blockedReason) {
      return {
        label: label,
        available: false,
        validated: false,
        significant: false,
        reason: opts.blockedReason,
        model: model || null
      };
    }
    if (!model) {
      return {
        label: label,
        available: false,
        validated: false,
        significant: false,
        reason: 'Model elastisitas belum tersedia.',
        model: null
      };
    }
    if (!model.validated || typeof model.elasticity !== 'number' || !isFinite(model.elasticity)) {
      return {
        label: label,
        available: false,
        validated: false,
        significant: false,
        reason: model.reason || 'Model belum lolos validasi statistik (butuh n >= 28, df >= 12, Adj R² > 0).',
        model: model
      };
    }
    if (!(typeof baseVal === 'number' && isFinite(baseVal) && baseVal > 0)) {
      return {
        label: label,
        available: false,
        validated: true,
        significant: !!model.significant,
        reason: 'Baseline periode terpilih bernilai 0 atau tidak tersedia.',
        model: model
      };
    }

    var p = clampPct(pctChange);
    var factor = 1 + p / 100;
    var e = model.elasticity;
    var loE = (typeof model.ciLow === 'number' && isFinite(model.ciLow)) ? model.ciLow : e;
    var hiE = (typeof model.ciHigh === 'number' && isFinite(model.ciHigh)) ? model.ciHigh : e;

    var ratioPoint = p === 0 ? 1 : Math.pow(factor, e);
    var rA = p === 0 ? 1 : Math.pow(factor, loE);
    var rB = p === 0 ? 1 : Math.pow(factor, hiE);
    var ratioLow = Math.min(rA, rB);
    var ratioHigh = Math.max(rA, rB);

    var roundFn = opts.integer ? Math.round : roundMoney;
    var proj = baseVal * ratioPoint;
    var projLo = baseVal * ratioLow;
    var projHi = baseVal * ratioHigh;

    return {
      label: label,
      available: true,
      validated: true,
      significant: !!model.significant,
      baseline: baseVal,
      projected: roundFn(proj),
      projectedLow: roundFn(projLo),
      projectedHigh: roundFn(projHi),
      delta: roundFn(proj - baseVal),
      deltaLow: roundFn(projLo - baseVal),
      deltaHigh: roundFn(projHi - baseVal),
      pctDelta: +((ratioPoint - 1) * 100).toFixed(2),
      pctLow: +((ratioLow - 1) * 100).toFixed(2),
      pctHigh: +((ratioHigh - 1) * 100).toFixed(2),
      elasticity: e,
      ciElasticity: [loE, hiE],
      scopeWarning: opts.scopeWarning || '',
      caveat: !model.significant ? 'Model valid (Adj R² > 0), namun 95% CI masih melewati 0 sehingga rentang ketidakpastian mencakup arah negatif dan positif.' : '',
      model: model
    };
  }

  /**
   * Simulate Akuisisi (Meta Ads) budget change across the full funnel.
   */
  function simulateAcqScenario(params) {
    params = params || {};
    var pct = clampPct(params.pctChange);
    var base = params.baseline || {};
    var mMap = indexModels(params.models);
    var variantScoped = !!params.variantScoped;
    var stores = Array.isArray(params.trafficStores) ? params.trafficStores : [];
    var trafWarn = stores.length === 1
      ? ('Hanya mencakup ' + stores[0] + ' (belum mewakili seluruh 5 toko marketplace).')
      : (stores.length === 0 ? 'Belum ada cakupan toko trafik ADV.' : '');

    var acqCost = Number(base.acqCost || 0);
    var mpCost = Number(base.mpCost || 0);
    var crmCost = Number(base.crmCost || 0);
    var hasAcqCost = isFinite(acqCost) && acqCost > 0;

    var factor = 1 + pct / 100;
    var newAcqCost = roundMoney(acqCost * factor);
    var costDelta = roundMoney(newAcqCost - acqCost);
    var costSavings = roundMoney(-costDelta);

    var outcomes = {
      lead: projectOutcome(mMap.acq_lead, base.acqLead, pct, { label: 'Lead CS Akuisisi', integer: true }),
      trafik: projectOutcome(mMap.acq_traf, base.trafVis, pct, {
        label: 'Pengunjung Produk MP (Trafik)',
        integer: true,
        scopeWarning: trafWarn
      }),
      acqNet: projectOutcome(mMap.acq_net, base.acqNet, pct, { label: 'Est. Omset Real Akuisisi' }),
      mpNet: projectOutcome(mMap.acq_mp_net, base.mpNet, pct, {
        label: 'Omzet Bersih Marketplace',
        blockedReason: variantScoped ? 'Filter varian aktif: Data Entry Marketplace mencakup seluruh varian sehingga tidak dapat disimulasikan per varian.' : ''
      }),
      crmNet: projectOutcome(mMap.acq_crm, base.crmNet, pct, { label: 'Omzet CRM Dilaporkan' })
    };

    var revKeys = ['acqNet', 'mpNet', 'crmNet'];
    var revResults = revKeys.map(function (k) { return outcomes[k]; });
    var allRevAvailable = !variantScoped && revResults.every(function (r) { return r.available; });
    var anyRevAvailable = revResults.some(function (r) { return r.available; });
    var missingRevReasons = revKeys.filter(function (k) { return !outcomes[k].available; }).map(function (k) {
      return outcomes[k].label + ' (' + outcomes[k].reason + ')';
    });

    var brandRevenue;
    var mer;
    var baseBrandCost = roundMoney((variantScoped ? 0 : mpCost) + acqCost + crmCost);
    var newBrandCost = roundMoney((variantScoped ? 0 : mpCost) + newAcqCost + crmCost);

    if (allRevAvailable) {
      var bSum = Number(base.acqNet || 0) + Number(base.mpNet || 0) + Number(base.crmNet || 0);
      var pSum = outcomes.acqNet.projected + outcomes.mpNet.projected + outcomes.crmNet.projected;
      var loSum = outcomes.acqNet.projectedLow + outcomes.mpNet.projectedLow + outcomes.crmNet.projectedLow;
      var hiSum = outcomes.acqNet.projectedHigh + outcomes.mpNet.projectedHigh + outcomes.crmNet.projectedHigh;
      brandRevenue = {
        available: true,
        baseline: roundMoney(bSum),
        projected: roundMoney(pSum),
        projectedLow: roundMoney(loSum),
        projectedHigh: roundMoney(hiSum),
        delta: roundMoney(pSum - bSum),
        deltaLow: roundMoney(loSum - bSum),
        deltaHigh: roundMoney(hiSum - bSum),
        pctDelta: bSum > 0 ? +(((pSum / bSum) - 1) * 100).toFixed(2) : null,
        pctLow: bSum > 0 ? +(((loSum / bSum) - 1) * 100).toFixed(2) : null,
        pctHigh: bSum > 0 ? +(((hiSum / bSum) - 1) * 100).toFixed(2) : null
      };

      var baseMerPct = bSum > 0 ? +((baseBrandCost / bSum) * 100).toFixed(2) : null;
      var projMerPct = pSum > 0 ? +((newBrandCost / pSum) * 100).toFixed(2) : null;
      // Lower revenue produces higher cost/revenue ratio (worse MER %), higher revenue produces lower MER %
      var merBestPct = hiSum > 0 ? +((newBrandCost / hiSum) * 100).toFixed(2) : null;
      var merWorstPct = loSum > 0 ? +((newBrandCost / loSum) * 100).toFixed(2) : null;
      mer = {
        available: true,
        baselineMerPct: baseMerPct,
        projectedMerPct: projMerPct,
        merLowPct: merBestPct,
        merHighPct: merWorstPct,
        baselineRoasX: baseBrandCost > 0 ? +(bSum / baseBrandCost).toFixed(2) : null,
        projectedRoasX: newBrandCost > 0 ? +(pSum / newBrandCost).toFixed(2) : null,
        roasLowX: newBrandCost > 0 ? +(loSum / newBrandCost).toFixed(2) : null,
        roasHighX: newBrandCost > 0 ? +(hiSum / newBrandCost).toFixed(2) : null,
        baselineBrandCost: baseBrandCost,
        projectedBrandCost: newBrandCost
      };
    } else {
      var lockReason = variantScoped
        ? 'Filter varian aktif: Total Omzet Brand & MER gabungan hanya valid pada cakupan Semua Varian.'
        : 'Tidak menampilkan estimasi total penuh karena sebagian model divisi belum lolos validasi: ' + missingRevReasons.join('; ') + '.';
      brandRevenue = {
        available: false,
        reason: lockReason
      };
      mer = {
        available: false,
        reason: lockReason
      };
    }

    var partialRev = null;
    if (!allRevAvailable && anyRevAvailable) {
      var validKeys = revKeys.filter(function (k) { return outcomes[k].available; });
      var pb = 0, pp = 0, pl = 0, ph = 0;
      validKeys.forEach(function (k) {
        pb += outcomes[k].baseline;
        pp += outcomes[k].projected;
        pl += outcomes[k].projectedLow;
        ph += outcomes[k].projectedHigh;
      });
      partialRev = {
        includedLabels: validKeys.map(function (k) { return outcomes[k].label; }),
        excludedLabels: revKeys.filter(function (k) { return !outcomes[k].available; }).map(function (k) { return outcomes[k].label; }),
        baseline: roundMoney(pb),
        projected: roundMoney(pp),
        projectedLow: roundMoney(pl),
        projectedHigh: roundMoney(ph),
        delta: roundMoney(pp - pb),
        pctDelta: pb > 0 ? +(((pp / pb) - 1) * 100).toFixed(2) : null
      };
    }

    return {
      channel: 'acq',
      pctChange: pct,
      hasBaselineCost: hasAcqCost,
      budget: {
        baselineCost: roundMoney(acqCost),
        projectedCost: newAcqCost,
        costDelta: costDelta,
        costSavings: costSavings,
        baselineBrandCost: baseBrandCost,
        projectedBrandCost: newBrandCost
      },
      outcomes: outcomes,
      brandRevenue: brandRevenue,
      partialRevenue: partialRev,
      mer: mer
    };
  }

  /**
   * Optional focused simulator for Marketplace internal Ads spend -> Marketplace net revenue.
   */
  function simulateMpAdsScenario(params) {
    params = params || {};
    var pct = clampPct(params.pctChange);
    var base = params.baseline || {};
    var mMap = indexModels(params.models);
    var mpAdsCost = Number(base.mpAdsCost || 0);
    var factor = 1 + pct / 100;
    var newAds = roundMoney(mpAdsCost * factor);
    var delta = roundMoney(newAds - mpAdsCost);

    var mpNet = projectOutcome(mMap.mpads_mp_net, base.mpNet, pct, { label: 'Omzet Bersih Marketplace' });
    return {
      channel: 'mp_ads',
      pctChange: pct,
      hasBaselineCost: isFinite(mpAdsCost) && mpAdsCost > 0,
      budget: {
        baselineCost: roundMoney(mpAdsCost),
        projectedCost: newAds,
        costDelta: delta,
        costSavings: roundMoney(-delta)
      },
      outcomes: {
        mpNet: mpNet
      }
    };
  }

  function buildScenarioMatrix(params, presetPcts) {
    var list = Array.isArray(presetPcts) && presetPcts.length ? presetPcts : PRESET_PCTS;
    return list.map(function (p) {
      return simulateAcqScenario(Object.assign({}, params, { pctChange: p }));
    });
  }

  Z.simulator = {
    PRESET_PCTS: PRESET_PCTS,
    projectOutcome: projectOutcome,
    simulateAcqScenario: simulateAcqScenario,
    simulateMpAdsScenario: simulateMpAdsScenario,
    buildScenarioMatrix: buildScenarioMatrix
  };
})(window.ZymunoApp);
