/* ==========================================================================
   메디케어랩 · 계산 엔진 (MediCare Kit engine)
   - 브라우저: <script src=".../js/calc-engine.js"> → window.MCK
   - 테스트: CommonJS require (scripts/test_calculators.py 에서 quickjs로 실행)
   기준: 2026년 12월 · 국민건강보험법 시행령 별표2 · 금융위/금감원 실손 표준약관
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MCK = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var AS_OF = '2026년 12월';
  var WON = 1;

  /* ------------------------------------------------------------------
     공통 유틸
     ------------------------------------------------------------------ */
  function toNum(value) {
    if (typeof value === 'number') {
      return isFinite(value) ? value : 0;
    }
    if (value === null || value === undefined) { return 0; }
    var cleaned = String(value).replace(/[,\s원]/g, '');
    var n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  }

  function clampMin(n, min) {
    return n < min ? min : n;
  }

  function floorTo(n, unit) {
    if (!unit || unit <= 1) { return Math.floor(n); }
    return Math.floor(n / unit) * unit;
  }

  function won(n) {
    var v = Math.round(toNum(n));
    var sign = v < 0 ? '-' : '';
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return sign + s + '원';
  }

  function manwon(n) {
    var v = Math.round(toNum(n) / 10000);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '만 원';
  }

  function pct(n, digits) {
    var d = digits === undefined ? 1 : digits;
    var v = toNum(n) * 100;
    var scaled = Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    return scaled.toFixed(d) + '%';
  }

  /* ------------------------------------------------------------------
     1. 실손의료보험 (1~4세대) 자기부담금 · 예상 환급금
     ------------------------------------------------------------------ */

  var TIERS = ['clinic', 'hospital', 'general', 'tertiary'];
  var TIER_LABEL = {
    clinic: '의원·보건소',
    hospital: '병원',
    general: '종합병원',
    tertiary: '상급종합병원'
  };

  var THREE_LABEL = {
    manual: '도수·체외충격파·증식치료',
    injection: '비급여 주사제',
    mri: '비급여 MRI·MRA'
  };

  var GENERATIONS = {
    '1': {
      id: '1',
      name: '1세대 실손',
      period: '2009년 9월 이전 가입',
      covered: { inpatient: 0, outpatient: 0 },
      uncovered: { inpatient: 0, outpatient: 0 },
      flat: { inpatient: 0, clinic: 5000, hospital: 5000, general: 5000, tertiary: 5000 },
      three: null,
      option: 'insurer',
      summary: '자기부담률이 없거나 낮고 통원 공제도 5,000원 수준이지만, 보험료가 가장 비싸고 갱신 때마다 크게 오릅니다.'
    },
    '2': {
      id: '2',
      name: '2세대 실손',
      period: '2009년 10월 ~ 2017년 3월 가입',
      covered: { inpatient: 0.1, outpatient: 0.1 },
      uncovered: { inpatient: 0.2, outpatient: 0.2 },
      flat: { inpatient: 0, clinic: 10000, hospital: 15000, general: 20000, tertiary: 20000 },
      three: null,
      coveredInpatientSelfCap: 2000000,
      option: null,
      summary: '급여 10%·비급여 20%에 병원 규모별 정액 공제. 비급여 보장이 넓어 3대 비급여 부담이 큰 사람에게 유리합니다.'
    },
    '3': {
      id: '3',
      name: '3세대 실손',
      period: '2017년 4월 ~ 2021년 6월 가입',
      covered: { inpatient: 0.2, outpatient: 0.2 },
      uncovered: { inpatient: 0.2, outpatient: 0.2 },
      flat: { inpatient: 0, clinic: 10000, hospital: 15000, general: 20000, tertiary: 20000 },
      three: { rate: 0.3, flat: 20000, limits: { manual: 3500000, injection: 2500000, mri: 3000000 }, maxCount: 50 },
      option: 'plan3',
      summary: '비급여 3종을 특약으로 분리(자기부담 30%). 선택형은 급여 10%로 낮출 수 있지만 비급여는 20% 그대로입니다.'
    },
    '4': {
      id: '4',
      name: '4세대 실손',
      period: '2021년 7월 ~ 2026년 5월 5일 가입',
      covered: { inpatient: 0.2, outpatient: 0.2 },
      uncovered: { inpatient: 0.3, outpatient: 0.3 },
      flat: { inpatient: 0, clinic: 10000, hospital: 10000, general: 20000, tertiary: 20000 },
      uncoveredFlat: { clinic: 30000, hospital: 30000, general: 30000, tertiary: 30000 },
      three: { rate: 0.3, flat: 30000, limits: { manual: 3500000, injection: 2500000, mri: 3000000 }, maxCount: 50 },
      coveredInpatientSelfCap: 2000000,
      nonpayVisitCap: 200000,
      option: null,
      summary: '급여 20%·비급여 30%. 급여 입원 자기부담은 연 200만 원, 비급여 통원 보상은 회당 20만 원까지입니다.'
    }
  };

  var GEN_NOTES = {
    '1': '1세대는 보험사·가입 시점별 약관 차이가 큽니다. 손해보험사 0%, 생명보험사 20%가 일반적이며 통원 공제도 상품별로 다릅니다.',
    '2': '2세대는 표준화 실손으로, 2015년 9월 이후 가입자는 비급여가 특약으로 분리되어 자기부담률이 다를 수 있습니다.',
    '3': '3세대 선택형은 급여 10%·비급여 20%, 표준형은 급여 20%·비급여 20%입니다. 3대 비급여 특약은 별도 30%입니다.',
    '4': '4세대는 급여(주계약)와 비급여(특약)가 분리되어 있습니다. 비급여 특약에 가입하지 않았다면 비급여 보상은 없습니다.'
  };

  function genConfig(gen, opt) {
    var base = GENERATIONS[String(gen)];
    if (!base) { return null; }
    var cfg = {
      id: base.id,
      name: base.name,
      period: base.period,
      summary: base.summary,
      covered: { inpatient: base.covered.inpatient, outpatient: base.covered.outpatient },
      uncovered: { inpatient: base.uncovered.inpatient, outpatient: base.uncovered.outpatient },
      flat: base.flat,
      uncoveredFlat: base.uncoveredFlat || null,
      three: base.three,
      option: base.option,
      coveredInpatientSelfCap: base.coveredInpatientSelfCap || 0,
      nonpayVisitCap: base.nonpayVisitCap || 0
    };
    if (base.option === 'insurer' && opt && opt.gen1Rate !== undefined) {
      var r = toNum(opt.gen1Rate);
      cfg.covered.inpatient = r;
      cfg.covered.outpatient = r;
      cfg.uncovered.inpatient = r;
      cfg.uncovered.outpatient = r;
    }
    if (base.option === 'plan3' && opt && opt.plan3 === 'basic10') {
      cfg.covered.inpatient = 0.1;
      cfg.covered.outpatient = 0.1;
    }
    return cfg;
  }

  function flatFor(cfg, kind, tier, type) {
    if (kind !== 'outpatient') { return 0; }
    if (type === 'uncovered' && cfg.uncoveredFlat) {
      return toNum(cfg.uncoveredFlat[tier] !== undefined ? cfg.uncoveredFlat[tier] : cfg.uncoveredFlat.clinic);
    }
    if (type === 'uncovered' && cfg.id === '4') {
      return 30000;
    }
    return toNum(cfg.flat[tier] !== undefined ? cfg.flat[tier] : cfg.flat.clinic);
  }

  /**
   * @param {Object} input
   *  gen: '1'|'2'|'3'|'4'
   *  kind: 'outpatient'|'inpatient'
   *  tier: 'clinic'|'hospital'|'general'|'tertiary'
   *  covered: 급여 본인부담금(원)
   *  uncovered: 비급여 금액(원, 3대 제외)
   *  three: { manual:{amount,count}, injection:{...}, mri:{...} }
   *  plan3: 'basic10'|'standard' (3세대만)
   *  gen1Rate: 0|0.2 (1세대만)
   */
  function calcIndemnity(input) {
    var opts = input || {};
    var gen = String(opts.gen || '4');
    var kind = opts.kind === 'inpatient' ? 'inpatient' : 'outpatient';
    var tier = TIERS.indexOf(opts.tier) >= 0 ? opts.tier : 'clinic';
    var cfg = genConfig(gen, opts);
    var warnings = [];

    if (!cfg) {
      return { ok: false, error: '지원하지 않는 세대입니다.', warnings: warnings };
    }

    var coveredBase = clampMin(toNum(opts.covered), 0);
    var uncoveredBase = clampMin(toNum(opts.uncovered), 0);
    var threeInput = opts.three || {};
    var rows = [];
    var mergedNote = '';

    /* 1세대 통원은 급여·비급여를 합쳐 1회 공제금을 한 번만 적용한다. */
    var gen1Self = null;
    if (cfg.id === '1' && kind === 'outpatient') {
      var gen1Base = coveredBase + uncoveredBase;
      if (gen1Base > 0) {
        gen1Self = Math.min(Math.max(gen1Base * cfg.covered.outpatient, 5000), gen1Base);
      }
    }

    /* 1·2세대는 3대 비급여를 따로 구분하지 않으므로 비급여로 합산한다. */
    if (!cfg.three) {
      var mergeKeys = ['manual', 'injection', 'mri'];
      var merged = 0;
      for (var m = 0; m < mergeKeys.length; m += 1) {
        merged += clampMin(toNum((threeInput[mergeKeys[m]] || {}).amount), 0);
      }
      if (merged > 0) {
        uncoveredBase += merged;
        mergedNote = '1·2세대는 도수치료·주사·MRI를 따로 구분하지 않고 비급여로 합산해 계산했습니다.';
        threeInput = {};
      }
    }

    /* 급여 */
    var coveredRate = kind === 'inpatient' ? cfg.covered.inpatient : cfg.covered.outpatient;
    var coveredSelf = coveredBase * coveredRate;
    var coveredFlat = flatFor(cfg, kind, tier, 'covered');
    if (gen1Self !== null) {
      coveredFlat = 0;
      coveredSelf = 0;
    } else {
      if (coveredFlat > coveredSelf) { coveredSelf = coveredFlat; }
      if (coveredSelf > coveredBase) { coveredSelf = coveredBase; }
    }
    if (kind === 'inpatient' && cfg.coveredInpatientSelfCap > 0 && coveredSelf > cfg.coveredInpatientSelfCap) {
      coveredSelf = cfg.coveredInpatientSelfCap;
      warnings.push(cfg.name + ' 급여 입원은 연간 자기부담 상한 200만 원이 적용되어 계산에 반영했습니다.');
    }
    if (gen1Self !== null && uncoveredBase === 0) {
      coveredSelf = Math.min(gen1Self, coveredBase);
    }
    var coveredPayout = coveredBase - coveredSelf;
    if (coveredBase > 0) {
      rows.push({
        key: 'covered',
        label: '급여 본인부담금',
        base: coveredBase,
        deductible: coveredSelf,
        payout: coveredPayout,
        detail: '자기부담 ' + pct(coveredRate) + (coveredFlat > 0 ? ' · 통원 공제 ' + won(coveredFlat) : '')
      });
    }

    /* 비급여 (3대 제외) */
    var uncoveredSelf = 0;
    var uncoveredPayout = 0;
    if (uncoveredBase > 0) {
      var uncoveredRate = kind === 'inpatient' ? cfg.uncovered.inpatient : cfg.uncovered.outpatient;
      uncoveredSelf = uncoveredBase * uncoveredRate;
      var uncoveredFlat = flatFor(cfg, kind, tier, 'uncovered');
      if (gen1Self !== null) {
        uncoveredSelf = Math.min(gen1Self, uncoveredBase);
        uncoveredFlat = 5000;
      } else {
        if (uncoveredFlat > uncoveredSelf) { uncoveredSelf = uncoveredFlat; }
        if (uncoveredSelf > uncoveredBase) { uncoveredSelf = uncoveredBase; }
      }
      uncoveredPayout = uncoveredBase - uncoveredSelf;
      if (kind === 'outpatient' && cfg.nonpayVisitCap > 0 && uncoveredPayout > cfg.nonpayVisitCap) {
        uncoveredPayout = cfg.nonpayVisitCap;
        uncoveredSelf = uncoveredBase - uncoveredPayout;
        warnings.push('4세대 비급여 통원은 1회 20만 원 한도가 적용되어 보상액을 조정했습니다.');
      }
      rows.push({
        key: 'uncovered',
        label: '비급여',
        base: uncoveredBase,
        deductible: uncoveredSelf,
        payout: uncoveredPayout,
        detail: '자기부담 ' + pct(uncoveredRate) + (uncoveredFlat > 0 ? ' · 통원 공제 ' + won(uncoveredFlat) : '')
      });
    }

    /* 3대 비급여 */
    var threePayout = 0;
    var threeSelf = 0;
    var threeTotal = 0;
    if (cfg.three) {
      var keys = ['manual', 'injection', 'mri'];
      for (var i = 0; i < keys.length; i += 1) {
        var key = keys[i];
        var item = threeInput[key] || {};
        var amount = clampMin(toNum(item.amount), 0);
        if (amount <= 0) { continue; }
        var count = Math.max(1, Math.round(toNum(item.count) || 1));
        var flat = kind === 'outpatient' ? cfg.three.flat * count : 0;
        var self = amount * cfg.three.rate;
        if (flat > self) { self = flat; }
        if (self > amount) { self = amount; }
        var pay = amount - self;
        var limit = cfg.three.limits[key];
        if (pay > limit) {
          pay = limit;
          self = amount - pay;
          warnings.push(THREE_LABEL[key] + ' 연간 보상한도(' + won(limit) + ')를 넘어 한도까지만 계산했습니다.');
        }
        if (count > cfg.three.maxCount) {
          warnings.push(THREE_LABEL[key] + '은 연 50회까지만 보상됩니다. 입력한 ' + count + '회 중 초과분은 보상되지 않을 수 있습니다.');
        }
        threeTotal += amount;
        threeSelf += self;
        threePayout += pay;
        rows.push({
          key: key,
          label: THREE_LABEL[key] + ' (3대 특약)',
          base: amount,
          deductible: self,
          payout: pay,
          detail: '자기부담 30%' + (flat > 0 ? ' · 회당 공제 3만 원 × ' + count + '회' : '') + ' · 연 한도 ' + manwon(limit)
        });
      }
    }
    if (mergedNote) { warnings.push(mergedNote); }

    var totalMedical = coveredBase + uncoveredBase + threeTotal;
    var totalPayout = coveredPayout + uncoveredPayout + threePayout;
    var totalSelf = totalMedical - totalPayout;

    return {
      ok: true,
      asOf: AS_OF,
      gen: cfg.id,
      genName: cfg.name,
      period: cfg.period,
      kind: kind,
      tier: tier,
      tierLabel: TIER_LABEL[tier],
      totalMedical: totalMedical,
      payout: totalPayout,
      selfPay: totalSelf,
      coveredPayout: coveredPayout,
      uncoveredPayout: uncoveredPayout,
      threePayout: threePayout,
      coveredSelf: coveredSelf,
      uncoveredSelf: uncoveredSelf,
      threeSelf: threeSelf,
      rate: totalMedical > 0 ? totalPayout / totalMedical : 0,
      rows: rows,
      warnings: warnings,
      note: GEN_NOTES[cfg.id] || ''
    };
  }

  function quickEstimate(input) {
    var r = calcIndemnity(input);
    if (!r.ok) { return r; }
    return {
      ok: true,
      payout: r.payout,
      selfPay: r.selfPay,
      rate: r.rate,
      genName: r.genName,
      warnings: r.warnings
    };
  }

  /* ------------------------------------------------------------------
     2. 건강보험 본인부담상한제 환급금
     ------------------------------------------------------------------ */

  var CAP_TABLE = {
    2025: {
      normal: [890000, 1100000, 1700000, 3200000, 4370000, 5250000, 8260000],
      longStay: [1410000, 1780000, 2400000, 3960000, 5690000, 6840000, 10740000]
    },
    2026: {
      normal: [900000, 1120000, 1730000, 3260000, 4460000, 5360000, 8430000],
      longStay: [1430000, 1810000, 2450000, 4040000, 5800000, 6980000, 10960000]
    }
  };

  var CAP_BAND_LABEL = [
    '1분위 (보험료 하위 10%)',
    '2~3분위',
    '4~5분위',
    '6~7분위',
    '8분위',
    '9분위',
    '10분위 (상위 10%)'
  ];

  function calcCopayCap(input) {
    var opts = input || {};
    var year = String(opts.year || '2026');
    var table = CAP_TABLE[year];
    if (!table) {
      return { ok: false, error: '지원하지 않는 연도입니다.' };
    }
    var band = parseInt(opts.band, 10);
    if (!(band >= 1 && band <= 7)) { band = 4; }
    var annual = clampMin(toNum(opts.annual), 0);
    var longStay = !!opts.longStay;
    var cap = longStay ? table.longStay[band - 1] : table.normal[band - 1];
    var excess = annual > cap ? annual - cap : 0;
    var refundRate = annual > 0 ? excess / annual : 0;
    var warnings = [];
    if (longStay && band > 5) {
      warnings.push('8분위 이상은 요양병원 120일 초과 상한액이 일반 상한액과 같거나 높게 적용됩니다. 표 값을 확인하세요.');
    }
    if (annual > 0 && excess === 0) {
      warnings.push('연간 본인부담금이 상한액 이하라 사후환급 대상이 아닙니다.');
    }
    return {
      ok: true,
      year: year,
      band: band,
      bandLabel: CAP_BAND_LABEL[band - 1],
      longStay: longStay,
      annual: annual,
      cap: cap,
      excess: excess,
      refundRate: refundRate,
      maxCap: table.longStay[6],
      warnings: warnings,
      note: '본인부담상한제는 비급여·선별급여·전액본인부담·상급병실료 차액 등은 제외한 급여 본인부담금만으로 계산합니다. 실제 환급액은 공단이 진료연도 보험료로 분위를 확정한 뒤 결정됩니다.'
    };
  }

  /* ------------------------------------------------------------------
     3. 병원 종별 건강보험 본인부담률
     ------------------------------------------------------------------ */

  var HOSPITAL_KINDS = {
    clinic: { label: '의원', outpatient: 0.3, rural: 0.3, pregnant: 0.1 },
    hospital: { label: '병원', outpatient: 0.4, rural: 0.35, pregnant: 0.2 },
    general: { label: '종합병원', outpatient: 0.5, rural: 0.45, pregnant: 0.3 },
    tertiary: { label: '상급종합병원', outpatient: 0.6, rural: 0.6, pregnant: 0.4 },
    pharmacy: { label: '약국(처방조제)', outpatient: 0.3, rural: 0.3, pregnant: 0.3 }
  };

  function calcHospitalCopay(input) {
    var opts = input || {};
    var kind = HOSPITAL_KINDS[opts.kind] ? opts.kind : 'clinic';
    var cfg = HOSPITAL_KINDS[kind];
    var area = opts.area === 'rural' ? 'rural' : 'urban';
    var patient = ['general', 'child', 'pregnant', 'senior'].indexOf(opts.patient) >= 0 ? opts.patient : 'general';
    var mode = opts.mode === 'inpatient' ? 'inpatient' : 'outpatient';
    var total = clampMin(toNum(opts.total), 0);
    var consult = clampMin(toNum(opts.consult), 0);
    var meal = clampMin(toNum(opts.meal), 0);
    if (consult > total) { consult = total; }
    if (meal > total) { meal = total; }
    var notes = [];
    var copay = 0;
    var formula = '';
    var rate = 0;

    if (total <= 0) {
      return { ok: true, total: 0, copay: 0, insurer: 0, rate: 0, formula: '진료비를 입력하면 계산됩니다.', notes: notes };
    }

    if (mode === 'inpatient') {
      var base = total - meal;
      copay = base * 0.2 + meal * 0.5;
      formula = '(진료비 ' + won(base) + ' × 20%) + (식대 ' + won(meal) + ' × 50%)';
      rate = copay / total;
      copay = floorTo(copay, 10);
      if (patient === 'child') { notes.push('1~6세 미만 입원은 식대 본인부담이 20%로 낮아지는 등 별도 규정이 있습니다.'); }
      notes.push('입원은 상급종합병원 2·3·4인실 입원료, 16일 이상 장기입원 시 입원료 본인부담률이 별도로 높아집니다.');
    } else if (kind === 'tertiary') {
      if (patient === 'pregnant') {
        copay = total * 0.4;
        formula = '요양급여비용 총액 ' + won(total) + ' × 40% (임신부)';
      } else if (patient === 'child') {
        copay = consult + (total - consult) * 0.6 * 0.7;
        formula = '진찰료 ' + won(consult) + ' 전액 + (총액 ' + won(total) + ' − 진찰료) × 60% × 70% (6세 미만)';
        notes.push('1세 미만 영유아는 진찰료를 포함해 총액의 20%만 부담합니다.');
      } else {
        copay = consult + (total - consult) * 0.6;
        formula = '진찰료 ' + won(consult) + ' 전액 + (총액 ' + won(total) + ' − 진찰료) × 60%';
        if (consult === 0) {
          notes.push('상급종합병원은 진찰료 전액과 나머지 진료비의 60%를 부담합니다. 진찰료를 입력하면 더 정확합니다.');
        }
      }
      rate = copay / total;
      copay = floorTo(copay, 100);
      notes.push('상급종합병원 외래는 진료의뢰서가 없으면 건강보험 적용을 받지 못해 전액 본인부담이 될 수 있습니다.');
    } else if (kind === 'pharmacy') {
      if (patient === 'senior' && total <= 10000) {
        copay = 1000;
        formula = '65세 이상 · 1만 원 이하 → 정액 1,000원';
      } else if (patient === 'senior' && total <= 12000) {
        copay = total * 0.2;
        formula = '65세 이상 · 1만 원 초과 1만 2천 원 이하 → 20%';
      } else {
        copay = total * 0.3;
        formula = '요양급여비용 총액 ' + won(total) + ' × 30%';
      }
      rate = copay / total;
      copay = floorTo(copay, 100);
      notes.push('경증질환으로 상급종합·종합병원 외래 처방을 받으면 약국 본인부담률이 50%·40%로 높아집니다.');
    } else {
      /* 의원·병원·종합병원 외래 */
      var r = area === 'rural' ? cfg.rural : cfg.outpatient;
      if (patient === 'pregnant') {
        r = cfg.pregnant;
      } else if (patient === 'child') {
        r = r * 0.7;
      }
      if (patient === 'senior' && kind === 'clinic') {
        if (total <= 15000) {
          copay = 1500;
          formula = '65세 이상 · 1만 5천 원 이하 → 정액 1,500원';
          rate = copay / total;
          copay = floorTo(copay, 100);
          return { ok: true, total: total, copay: copay, insurer: total - copay, rate: rate, formula: formula, notes: notes, kindLabel: cfg.label, rounded: true };
        } else if (total <= 20000) {
          r = 0.1;
        } else if (total <= 25000) {
          r = 0.2;
        } else {
          r = 0.3;
        }
        notes.push('65세 이상 의원 외래는 진료비 구간별로 1,500원 정액 ~ 30%가 적용됩니다.');
      }
      copay = total * r;
      formula = '요양급여비용 총액 ' + won(total) + ' × ' + pct(r);
      rate = copay / total;
      copay = floorTo(copay, 100);
      if (area === 'rural' && (kind === 'hospital' || kind === 'general')) {
        notes.push('읍·면 지역 병원·종합병원은 동 지역보다 5%p 낮은 본인부담률이 적용됩니다.');
      }
    }

    if (patient === 'child') {
      notes.push('6세 미만 아동은 일반 본인부담률의 70%가 적용됩니다(상급종합병원 진찰료는 전액).');
    }
    if (patient === 'pregnant') {
      notes.push('임신부 외래는 본인부담률이 낮아집니다(의원 10%, 병원 20%, 종합병원 30%, 상급종합 40%).');
    }
    notes.push('비급여·선별급여·상급병실료 차액은 이 계산에 포함되지 않습니다.');

    return {
      ok: true,
      total: total,
      copay: copay,
      insurer: total - copay,
      rate: rate,
      formula: formula,
      kindLabel: cfg.label,
      notes: notes
    };
  }

  /* ------------------------------------------------------------------
     4. 국가 건강검진 대상자 · 무료 검사항목
     ------------------------------------------------------------------ */

  function calcCheckup(input) {
    var opts = input || {};
    var birth = parseInt(opts.birthYear, 10);
    var year = parseInt(opts.year, 10) || 2026;
    var sex = opts.sex === 'female' ? 'female' : 'male';
    var smoker = !!opts.smoker;
    var packYears = clampMin(toNum(opts.packYears), 0);
    var liverRisk = !!opts.liverRisk;
    var items = [];
    var warnings = [];

    if (!(birth >= 1900 && birth <= year)) {
      return { ok: false, error: '출생연도를 확인해 주세요.', items: [], warnings: [] };
    }

    var age = year - birth;
    var parity = (year % 2) === (birth % 2);
    var isFemale = sex === 'female';
    var adult = age >= 20;

    if (!adult) {
      warnings.push('만 20세 미만은 일반건강검진 대상이 아니며, 영유아·학생 건강검진이 별도로 적용됩니다.');
    }

    items.push({
      group: '일반',
      name: '일반건강검진',
      target: adult,
      thisYear: adult && parity,
      cycle: '2년 (비사무직 직장가입자는 매년)',
      method: '진찰·신체계측·혈압·혈액·요검사·흉부X선·구강검진',
      note: adult ? (parity ? '올해가 검진 대상 연도입니다.' : '짝·홀 기준상 올해는 대상이 아닙니다.') : '만 20세 이상부터 대상입니다.'
    });

    items.push({
      group: '암',
      name: '위암',
      target: age >= 40,
      thisYear: age >= 40 && parity,
      cycle: '2년',
      method: '위내시경 또는 위장조영검사',
      note: age >= 40 ? '만 40세 이상 남녀' : '만 40세 이상부터 대상입니다.'
    });

    items.push({
      group: '암',
      name: '대장암',
      target: age >= 50,
      thisYear: age >= 50,
      cycle: '1년 (분변잠혈검사)',
      method: '분변잠혈검사 → 이상 시 대장내시경',
      note: age >= 50 ? '매년 대상이며 올해도 해당됩니다.' : '만 50세 이상부터 대상입니다.'
    });

    items.push({
      group: '암',
      name: '간암',
      target: age >= 40 && liverRisk,
      thisYear: age >= 40 && liverRisk,
      cycle: '6개월',
      method: '복부초음파 + 혈청알파태아단백(AFP)',
      note: liverRisk ? '간경변·B형/C형 간염 등 고위험군으로 6개월마다 검사합니다.' : '간경변, B형간염 항원 양성, C형간염 항체 양성 등 고위험군만 대상입니다.'
    });

    items.push({
      group: '암',
      name: '유방암',
      target: isFemale && age >= 40,
      thisYear: isFemale && age >= 40 && parity,
      cycle: '2년',
      method: '유방촬영술',
      note: isFemale ? (age >= 40 ? '만 40세 이상 여성' : '만 40세 이상 여성부터 대상입니다.') : '여성만 해당됩니다.'
    });

    items.push({
      group: '암',
      name: '자궁경부암',
      target: isFemale && age >= 20,
      thisYear: isFemale && age >= 20 && parity,
      cycle: '2년',
      method: '자궁경부세포검사(Pap)',
      note: isFemale ? (age >= 20 ? '만 20세 이상 여성' : '만 20세 이상 여성부터 대상입니다.') : '여성만 해당됩니다.'
    });

    var lungAge = age >= 54 && age <= 74;
    items.push({
      group: '암',
      name: '폐암',
      target: lungAge && smoker && packYears >= 30,
      thisYear: lungAge && smoker && packYears >= 30 && parity,
      cycle: '2년',
      method: '저선량 흉부 CT',
      note: !lungAge ? '만 54~74세가 대상입니다.' : (!smoker ? '현재 흡연자 중 흡연력 30갑년 이상이 대상입니다.' : (packYears < 30 ? '갑년이 30 미만이면 대상이 아닙니다.' : '30갑년 이상 현재 흡연자로 대상입니다.'))
    });

    /* 성·연령별 검사 */
    var lipidTarget = (sex === 'male' && age >= 24) || (isFemale && age >= 40);
    var lipidCycle = sex === 'male' ? 4 : 4;
    var lipidThis = lipidTarget && (((sex === 'male' && age >= 24 && (age - 24) % 4 === 0)) || (isFemale && age >= 40 && (age - 40) % 4 === 0));
    items.push({
      group: '일반',
      name: '이상지질혈증 검사',
      target: lipidTarget,
      thisYear: lipidThis,
      cycle: '4년',
      method: '총콜레스테롤·HDL·LDL·중성지방',
      note: sex === 'male' ? '남성 만 24세 이상(24·28·32세…) 4년 주기' : '여성 만 40세 이상(40·44·48세…) 4년 주기'
    });

    items.push({
      group: '일반',
      name: 'B형간염 검사',
      target: age === 40,
      thisYear: age === 40,
      cycle: '1회 (만 40세)',
      method: 'B형간염 표면항원·표면항체',
      note: age === 40 ? '올해 만 40세로 1회 대상입니다(보균자·면역자는 제외).' : '만 40세에 1회 실시합니다.'
    });

    items.push({
      group: '일반',
      name: 'C형간염 검사',
      target: age === 56,
      thisYear: age === 56,
      cycle: '1회 (만 56세)',
      method: 'C형간염 항체검사',
      note: age === 56 ? '올해 만 56세로 1회 대상입니다.' : '만 56세에 1회 실시합니다.'
    });

    items.push({
      group: '일반',
      name: '폐기능 검사',
      target: age === 56 || age === 66,
      thisYear: age === 56 || age === 66,
      cycle: '56세·66세',
      method: '폐활량 검사',
      note: '만 56세, 66세에 실시합니다.'
    });

    if (isFemale) {
      items.push({
        group: '일반',
        name: '골밀도 검사',
        target: age === 54 || age === 60 || age === 66,
        thisYear: age === 54 || age === 60 || age === 66,
        cycle: '54·60·66세',
        method: '골밀도 측정',
        note: '여성은 만 54·60·66세에 실시합니다.'
      });
    }

    items.push({
      group: '일반',
      name: '인지기능장애 검사',
      target: age >= 66,
      thisYear: age >= 66 && age % 2 === 0,
      cycle: '2년 (66세 이상)',
      method: 'KDSQ-C 설문',
      note: age >= 66 ? '66세 이상 2년 주기' : '만 66세 이상부터 대상입니다.'
    });

    var depressionTarget = (age >= 20 && age <= 34) || (age >= 35 && age <= 79);
    var depressionThis = (age >= 20 && age <= 34 && age % 2 === 0) || (age >= 35 && age <= 39) || (age >= 40 && age <= 79 && age % 10 === 0);
    items.push({
      group: '일반',
      name: '정신건강검사(우울증)',
      target: depressionTarget,
      thisYear: depressionThis,
      cycle: '20~34세 2년 · 35세 이상 연령대별 1회',
      method: 'PHQ-9 설문',
      note: '우울증 선별검사로, 결과에 따라 확진검사와 상담을 지원합니다.'
    });

    items.push({
      group: '일반',
      name: '정신건강검사(조기정신증)',
      target: age >= 20 && age <= 34,
      thisYear: age >= 20 && age <= 34 && age % 2 === 0,
      cycle: '2년 (20~34세)',
      method: 'CAPE-15 설문',
      note: '만 20~34세 2년 주기'
    });

    items.push({
      group: '일반',
      name: '생활습관평가',
      target: age === 40 || age === 50 || age === 60 || age === 70,
      thisYear: age === 40 || age === 50 || age === 60 || age === 70,
      cycle: '40·50·60·70세',
      method: '담배·음주·운동·영양·비만 평가 및 상담',
      note: '만 40·50·60·70세에 실시합니다.'
    });

    items.push({
      group: '일반',
      name: '노인신체기능검사',
      target: age === 66 || age === 70 || age === 80,
      thisYear: age === 66 || age === 70 || age === 80,
      cycle: '66·70·80세',
      method: '낙상(하지기능·평형성) 검사',
      note: '만 66·70·80세에 실시합니다.'
    });

    var targets = [];
    var thisYearItems = [];
    for (var i = 0; i < items.length; i += 1) {
      if (items[i].target) { targets.push(items[i]); }
      if (items[i].thisYear) { thisYearItems.push(items[i]); }
    }

    return {
      ok: true,
      asOf: AS_OF,
      year: year,
      birthYear: birth,
      age: age,
      sex: sex,
      parity: parity,
      adult: adult,
      items: items,
      targets: targets,
      thisYearItems: thisYearItems,
      warnings: warnings,
      note: '만 나이는 검진연도 − 출생연도로 계산했습니다. 실제 대상 여부는 국민건강보험공단 건강검진 대상 조회에서 확인하세요.'
    };
  }

  return {
    VERSION: '1.0.0',
    AS_OF: AS_OF,
    TIERS: TIERS,
    TIER_LABEL: TIER_LABEL,
    THREE_LABEL: THREE_LABEL,
    GENERATIONS: GENERATIONS,
    CAP_TABLE: CAP_TABLE,
    CAP_BAND_LABEL: CAP_BAND_LABEL,
    HOSPITAL_KINDS: HOSPITAL_KINDS,
    toNum: toNum,
    won: won,
    manwon: manwon,
    pct: pct,
    calcIndemnity: calcIndemnity,
    quickEstimate: quickEstimate,
    calcCopayCap: calcCopayCap,
    calcHospitalCopay: calcHospitalCopay,
    calcCheckup: calcCheckup
  };
});
