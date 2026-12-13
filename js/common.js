/* ==========================================================================
   메디케어랩 · 공통 UI 스크립트
   - 모바일 내비게이션, 현재 페이지 표시, 숫자 입력 콤마, 연도 표시
   - 계산기 페이지의 결과는 각 js/calc-*.js 가 담당합니다.
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;

  function ready(fn) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  /* 1. 모바일 내비게이션 */
  function initNav() {
    var toggle = doc.querySelector('.nav-toggle');
    var nav = doc.getElementById('primary-nav');
    if (!toggle || !nav) { return; }
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (event) {
      if (event.target && event.target.tagName === 'A' && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  /* 2. 현재 페이지 표시 (aria-current) */
  function initCurrentPage() {
    var path = window.location.pathname.replace(/\/+$/, '');
    var file = path.split('/').pop() || 'index.html';
    var links = doc.querySelectorAll('.nav a, .quickbar a, .footer-col a');
    for (var i = 0; i < links.length; i += 1) {
      var href = links[i].getAttribute('href') || '';
      var target = href.split('#')[0].split('/').pop();
      if (!target) { continue; }
      if (target === file) {
        links[i].setAttribute('aria-current', 'page');
      }
    }
  }

  /* 3. 연도 표시 */
  function initYear() {
    var nodes = doc.querySelectorAll('[data-year]');
    var y = String(new Date().getFullYear());
    for (var i = 0; i < nodes.length; i += 1) {
      if (!nodes[i].getAttribute('data-year') || nodes[i].getAttribute('data-year') === 'now') {
        nodes[i].textContent = y;
      }
    }
  }

  /* 4. 숫자 입력 콤마 처리 */
  function strip(value) {
    return String(value || '').replace(/[^0-9]/g, '');
  }

  function format(value) {
    var digits = strip(value);
    if (!digits) { return ''; }
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function initNumberInputs() {
    var inputs = doc.querySelectorAll('input[data-format="won"]');
    for (var i = 0; i < inputs.length; i += 1) {
      (function (input) {
        input.addEventListener('focus', function () {
          input.value = strip(input.value);
        });
        input.addEventListener('blur', function () {
          input.value = format(input.value);
        });
        input.addEventListener('input', function () {
          var pos = input.selectionStart;
          var before = input.value.length;
          input.value = format(input.value);
          var after = input.value.length;
          if (pos !== null && after !== before && input.setSelectionRange) {
            input.setSelectionRange(after, after);
          }
        });
      })(inputs[i]);
    }
  }

  /* 5. 계산기 공통: 입력값 읽기 */
  function readNumber(id) {
    var el = doc.getElementById(id);
    if (!el) { return 0; }
    return window.MCK ? window.MCK.toNum(el.value) : Number(String(el.value).replace(/[^0-9.-]/g, '')) || 0;
  }

  function readValue(id, fallback) {
    var el = doc.getElementById(id);
    if (!el) { return fallback; }
    return el.value || fallback;
  }

  function readRadio(name, fallback) {
    var el = doc.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : fallback;
  }

  function readChecked(id) {
    var el = doc.getElementById(id);
    return !!(el && el.checked);
  }

  function setText(id, value) {
    var el = doc.getElementById(id);
    if (el) { el.textContent = value; }
  }

  function flash(el) {
    if (!el) { return; }
    el.classList.remove('is-updated');
    void el.offsetWidth;
    el.classList.add('is-updated');
  }

  /* 6. 칩 선택 상태(구형 브라우저 :has 대체) */
  function initChips() {
    var chips = doc.querySelectorAll('.chip');
    if (!chips.length) { return; }
    function sync() {
      for (var i = 0; i < chips.length; i += 1) {
        var input = chips[i].querySelector('input');
        if (input && input.checked) {
          chips[i].classList.add('is-checked');
        } else {
          chips[i].classList.remove('is-checked');
        }
      }
    }
    doc.addEventListener('change', sync);
    sync();
  }

  var MCK_UI = {
    ready: ready,
    readNumber: readNumber,
    readValue: readValue,
    readRadio: readRadio,
    readChecked: readChecked,
    setText: setText,
    flash: flash,
    format: format,
    strip: strip
  };

  window.MCKUI = MCK_UI;

  ready(function () {
    initNav();
    initCurrentPage();
    initYear();
    initNumberInputs();
    initChips();
  });
})();
