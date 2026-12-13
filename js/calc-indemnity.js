/* 실손의료보험(1~4세대) 계산기 UI */
(function () {
  'use strict';
  var MCK = window.MCK;
  var UI = window.MCKUI;

  function readThree(key) {
    return {
      amount: UI.readNumber('three-' + key + '-amount'),
      count: UI.readNumber('three-' + key + '-count') || 1
    };
  }

  function collect() {
    return {
      gen: UI.readRadio('gen', '4'),
      plan3: UI.readRadio('plan3', 'standard'),
      gen1Rate: UI.readRadio('gen1rate', '0') === '0.2' ? 0.2 : 0,
      kind: UI.readRadio('kind', 'outpatient'),
      tier: UI.readValue('tier', 'clinic'),
      covered: UI.readNumber('covered'),
      uncovered: UI.readNumber('uncovered'),
      three: {
        manual: readThree('manual'),
        injection: readThree('injection'),
        mri: readThree('mri')
      }
    };
  }

  function rowsHtml(rows) {
    if (!rows.length) {
      return '<div class="receipt-row"><span>입력한 진료비가 없습니다.</span><span class="amt">0원</span></div>';
    }
    var html = '';
    for (var i = 0; i < rows.length; i += 1) {
      var r = rows[i];
      html += '<div class="receipt-row"><span>' + r.label + '<br><span class="t-small">' + r.detail + '</span></span>' +
        '<span class="amt neg">−' + MCK.won(r.deductible) + '</span></div>';
      html += '<div class="receipt-row pos"><span>→ 보상금</span><span class="amt">' + MCK.won(r.payout) + '</span></div>';
    }
    return html;
  }

  function toggleGroups(gen) {
    var g1 = document.getElementById('gen1-options');
    var g3 = document.getElementById('gen3-options');
    var three = document.getElementById('three-fieldset');
    var threeHelp = document.getElementById('three-help');
    if (g1) { g1.hidden = gen !== '1'; }
    if (g3) { g3.hidden = gen !== '3'; }
    var hasThree = gen === '3' || gen === '4';
    if (three) { three.hidden = !hasThree; }
    if (threeHelp) { threeHelp.hidden = hasThree; }
  }

  function render(result) {
    if (!result.ok) {
      UI.setText('result-payout', '—');
      UI.setText('result-note', result.error || '입력값을 확인해 주세요.');
      return;
    }
    UI.setText('result-payout', MCK.won(result.payout));
    UI.setText('result-sub', result.genName + ' · ' + (result.kind === 'inpatient' ? '입원' : '통원') + ' · ' + result.tierLabel + ' 기준');
    UI.setText('result-self', MCK.won(result.selfPay));
    UI.setText('result-rate', MCK.pct(result.rate));
    UI.setText('result-covered', MCK.won(result.coveredPayout));
    UI.setText('result-uncovered', MCK.won(result.uncoveredPayout + result.threePayout));
    UI.setText('result-total', MCK.won(result.totalMedical));
    var body = document.getElementById('result-rows');
    if (body) { body.innerHTML = rowsHtml(result.rows); }

    var note = result.note;
    if (result.warnings && result.warnings.length) {
      note += ' ' + result.warnings.join(' ');
    }
    UI.setText('result-note', note);
    UI.flash(document.getElementById('result-payout'));
  }

  function init() {
    var form = document.getElementById('indemnity-form');
    if (!form) { return; }
    function calc() {
      var input = collect();
      toggleGroups(input.gen);
      render(MCK.calcIndemnity(input));
    }
    form.addEventListener('input', calc);
    form.addEventListener('change', calc);
    var btn = document.getElementById('calc-submit');
    if (btn) {
      btn.addEventListener('click', function (event) {
        event.preventDefault();
        calc();
      });
    }
    calc();
  }

  UI.ready(init);
})();
