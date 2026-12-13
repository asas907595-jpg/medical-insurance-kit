/* 국가 건강검진 대상자 계산기 UI */
(function () {
  'use strict';
  var MCK = window.MCK;
  var UI = window.MCKUI;

  function collect() {
    return {
      birthYear: UI.readValue('birth-year', '1986'),
      sex: UI.readRadio('sex', 'male'),
      year: UI.readValue('exam-year', '2026'),
      smoker: UI.readChecked('smoker'),
      packYears: UI.readNumber('pack-years'),
      liverRisk: UI.readChecked('liver-risk')
    };
  }

  function statusCell(item) {
    if (!item.target) {
      return '<span class="pill">대상 아님</span>';
    }
    if (item.thisYear) {
      return '<span class="pill pill-teal">올해 대상</span>';
    }
    return '<span class="pill pill-blue">대상 · 올해 아님</span>';
  }

  function render(result) {
    if (!result.ok) {
      UI.setText('checkup-title', result.error || '출생연도를 확인해 주세요.');
      return;
    }
    var thisNames = [];
    for (var i = 0; i < result.thisYearItems.length; i += 1) {
      thisNames.push(result.thisYearItems[i].name);
    }
    UI.setText('checkup-title', result.year + '년 기준 만 ' + result.age + '세 ' + (result.sex === 'female' ? '여성' : '남성'));
    UI.setText('checkup-count', String(result.thisYearItems.length) + '개');
    UI.setText('checkup-list', thisNames.length ? thisNames.join(' · ') : '올해 해당하는 검진 항목이 없습니다.');

    var body = document.getElementById('checkup-rows');
    if (body) {
      var html = '';
      var group = '';
      for (var j = 0; j < result.items.length; j += 1) {
        var item = result.items[j];
        var label = item.group === '암' ? '국가암검진' : '일반건강검진';
        if (label !== group) {
          html += '<tr><th colspan="5" scope="colgroup" style="background:var(--teal-soft);color:var(--teal-dark);font-size:.78rem;">' + label + '</th></tr>';
          group = label;
        }
        html += '<tr>' +
          '<td><strong>' + item.name + '</strong><br><span class="t-small">' + item.note + '</span></td>' +
          '<td>' + statusCell(item) + '</td>' +
          '<td class="num">' + item.cycle + '</td>' +
          '<td>' + item.method + '</td>' +
          '</tr>';
      }
      body.innerHTML = html;
    }

    var note = result.note;
    if (result.warnings && result.warnings.length) {
      note += ' ' + result.warnings.join(' ');
    }
    UI.setText('checkup-note', note);
  }

  function init() {
    var form = document.getElementById('checkup-form');
    if (!form) { return; }
    function calc() {
      render(MCK.calcCheckup(collect()));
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
