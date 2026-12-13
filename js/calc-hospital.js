/* 병원 종별 본인부담률 계산기 UI */
(function () {
  'use strict';
  var MCK = window.MCK;
  var UI = window.MCKUI;

  function collect() {
    return {
      kind: UI.readValue('kind', 'clinic'),
      area: UI.readRadio('area', 'urban'),
      patient: UI.readValue('patient', 'general'),
      mode: UI.readRadio('mode', 'outpatient'),
      total: UI.readNumber('total'),
      consult: UI.readNumber('consult'),
      meal: UI.readNumber('meal')
    };
  }

  function toggleDetail(kind, mode) {
    var consultRow = document.getElementById('consult-row');
    var mealRow = document.getElementById('meal-row');
    if (consultRow) { consultRow.hidden = !(kind === 'tertiary' && mode === 'outpatient'); }
    if (mealRow) { mealRow.hidden = mode !== 'inpatient'; }
  }

  function render(result, input) {
    UI.setText('result-copay', MCK.won(result.copay));
    UI.setText('result-sub', result.kindLabel + ' · ' + (input.mode === 'inpatient' ? '입원' : '외래'));
    UI.setText('result-rate', MCK.pct(result.rate));
    UI.setText('result-insurer', MCK.won(result.insurer));
    UI.setText('result-total', MCK.won(result.total));
    var rows = document.getElementById('result-rows');
    if (rows) {
      if (result.total <= 0) {
        rows.innerHTML = '<div class="receipt-row"><span>진료비를 입력해 주세요.</span><span class="amt">—</span></div>';
      } else {
        rows.innerHTML =
          '<div class="receipt-row"><span>요양급여비용 총액</span><span class="amt">' + MCK.won(result.total) + '</span></div>' +
          '<div class="receipt-row neg"><span>본인부담금</span><span class="amt">' + MCK.won(result.copay) + '</span></div>' +
          '<div class="receipt-row pos"><span>공단부담금</span><span class="amt">' + MCK.won(result.insurer) + '</span></div>' +
          '<div class="receipt-total"><span>실제 부담률</span><span class="amt">' + MCK.pct(result.rate) + '</span></div>';
      }
    }
    var note = document.getElementById('result-note');
    if (note) {
      var text = result.formula || '';
      if (result.notes && result.notes.length) {
        text += ' ' + result.notes[0];
      }
      note.textContent = text;
    }
    var list = document.getElementById('result-notes');
    if (list) {
      var html = '';
      var notes = result.notes || [];
      for (var i = 1; i < notes.length; i += 1) {
        html += '<li>' + notes[i] + '</li>';
      }
      list.innerHTML = html;
    }
    UI.flash(document.getElementById('result-copay'));
  }

  function init() {
    var form = document.getElementById('hospital-form');
    if (!form) { return; }
    function calc() {
      var input = collect();
      toggleDetail(input.kind, input.mode);
      render(MCK.calcHospitalCopay(input), input);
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
