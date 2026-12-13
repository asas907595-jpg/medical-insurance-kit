/* 본인부담상한제 환급금 계산기 UI */
(function () {
  'use strict';
  var MCK = window.MCK;
  var UI = window.MCKUI;

  function collect() {
    return {
      year: UI.readValue('year', '2026'),
      band: UI.readValue('band', '4'),
      annual: UI.readNumber('annual'),
      longStay: UI.readChecked('longstay')
    };
  }

  function render(result) {
    if (!result.ok) {
      UI.setText('result-refund', '—');
      UI.setText('result-note', result.error || '');
      return;
    }
    UI.setText('result-refund', MCK.won(result.excess));
    UI.setText('result-sub', result.year + '년 진료분 · ' + result.bandLabel);
    UI.setText('result-cap', MCK.won(result.cap));
    UI.setText('result-annual', MCK.won(result.annual));
    UI.setText('result-rate', MCK.pct(result.refundRate));
    UI.setText('result-max', MCK.won(result.maxCap));

    var rows = document.getElementById('result-rows');
    if (rows) {
      rows.innerHTML =
        '<div class="receipt-row"><span>연간 급여 본인부담금</span><span class="amt">' + MCK.won(result.annual) + '</span></div>' +
        '<div class="receipt-row"><span>적용 상한액' + (result.longStay ? ' (요양병원 120일 초과)' : '') + '</span><span class="amt neg">−' + MCK.won(result.cap) + '</span></div>' +
        '<div class="receipt-total"><span>예상 환급액</span><span class="amt">' + MCK.won(result.excess) + '</span></div>';
    }

    var note = result.note;
    if (result.warnings && result.warnings.length) {
      note += ' ' + result.warnings.join(' ');
    }
    UI.setText('result-note', note);
    UI.flash(document.getElementById('result-refund'));
  }

  function init() {
    var form = document.getElementById('copaycap-form');
    if (!form) { return; }
    function calc() {
      var result = MCK.calcCopayCap(collect());
      render(result);
      var longRow = document.getElementById('longstay-row');
      var isLong = collect().longStay;
      if (longRow) { longRow.hidden = !isLong; }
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
