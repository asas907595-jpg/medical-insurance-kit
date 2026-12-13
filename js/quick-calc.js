/* 메인 페이지 빠른 계산 위젯 */
(function () {
  'use strict';
  var MCK = window.MCK;
  var UI = window.MCKUI;

  function collect() {
    return {
      gen: UI.readRadio('quick-gen', '4'),
      kind: UI.readRadio('quick-kind', 'outpatient'),
      tier: UI.readValue('quick-tier', 'clinic'),
      covered: UI.readNumber('quick-covered'),
      uncovered: UI.readNumber('quick-uncovered')
    };
  }

  function render(result) {
    if (!result.ok) {
      UI.setText('quick-payout', '—');
      return;
    }
    UI.setText('quick-payout', MCK.won(result.payout));
    UI.setText('quick-note', result.genName + ' · 총 진료비 ' + MCK.won(result.totalMedical) + ' 중 예상 보상률 ' + MCK.pct(result.rate));
  }

  function init() {
    var form = document.getElementById('quick-form');
    if (!form) { return; }
    function calc() {
      render(MCK.quickEstimate(collect()));
    }
    form.addEventListener('input', calc);
    form.addEventListener('change', calc);
    calc();
  }

  UI.ready(init);
})();
