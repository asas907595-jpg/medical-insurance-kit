/* 메인 페이지 병원비 빠른 계산 위젯 */
(function () {
  'use strict';
  var MCK = window.MCK;
  var UI = window.MCKUI;

  function init() {
    var form = document.getElementById('quick-hospital-form');
    if (!form) { return; }
    function calc() {
      var result = MCK.calcHospitalCopay({
        kind: UI.readValue('quick-hospital-kind', 'clinic'),
        total: UI.readNumber('quick-hospital-total')
      });
      UI.setText('quick-hospital-copay', MCK.won(result.copay));
      UI.setText('quick-hospital-insurer', MCK.won(result.insurer));
      UI.setText('quick-hospital-rate', MCK.pct(result.rate));
    }
    form.addEventListener('input', calc);
    form.addEventListener('change', calc);
    calc();
  }

  UI.ready(init);
})();
