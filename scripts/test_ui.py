#!/usr/bin/env python3
"""계산기 화면(UI) 런타임 테스트.

각 계산기 HTML에서 입력 요소와 기본값을 읽어 최소 DOM 스텁을 만들고,
실제 js/common.js + js/calc-*.js 를 quickjs에서 실행해
- 초기 계산이 렌더링되는지
- 입력을 바꿨을 때 이벤트로 결과가 갱신되는지
- 세대 선택에 따라 입력 영역이 토글되는지
를 확인합니다.
실행: python3 scripts/test_ui.py
"""
import json
import pathlib
import re
import sys

import quickjs

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENGINE = (ROOT / "js" / "calc-engine.js").read_text(encoding="utf-8")
COMMON = (ROOT / "js" / "common.js").read_text(encoding="utf-8")

checks = 0
failures = []


def check(name, cond, detail=""):
    global checks
    checks += 1
    if not cond:
        failures.append(name + (" :: " + str(detail) if detail else ""))


def eq(name, actual, expected):
    check(name, actual == expected, "expected %r, got %r" % (expected, actual))


def collect_elements(html):
    els = []
    seen = set()
    # input
    for m in re.finditer(r"<input\b([^>]*)>", html):
        attrs = m.group(1)
        idm = re.search(r'\bid="([^"]+)"', attrs)
        typ = re.search(r'\btype="([^"]+)"', attrs)
        val = re.search(r'\bvalue="([^"]*)"', attrs)
        name = re.search(r'\bname="([^"]+)"', attrs)
        input_type = typ.group(1) if typ else "text"
        if not idm:
            # id 없는 라디오·체크박스도 이벤트 대상이므로 합성 id로 등록
            if name and input_type in ("radio", "checkbox"):
                eid = "__%s__%s" % (name.group(1), (val.group(1) if val else ""))
            else:
                continue
        else:
            eid = idm.group(1)
        df = re.search(r'data-format="([^"]+)"', attrs)
        els.append({
            "id": eid,
            "tag": "input",
            "type": input_type,
            "value": val.group(1) if val else "",
            "checked": bool(re.search(r"\bchecked\b", attrs)),
            "name": name.group(1) if name else "",
            "attrs": {"data-format": df.group(1) if df else ""},
        })
        seen.add(eid)
    # select
    for m in re.finditer(r'<select\b([^>]*)>(.*?)</select>', html, re.S):
        attrs, body = m.group(1), m.group(2)
        idm = re.search(r'\bid="([^"]+)"', attrs)
        if not idm:
            continue
        eid = idm.group(1)
        selected = re.search(r'<option[^>]*value="([^"]*)"[^>]*selected', body)
        if not selected:
            selected = re.search(r'<option[^>]*selected[^>]*value="([^"]*)"', body)
        first = re.search(r'<option[^>]*value="([^"]*)"', body)
        els.append({
            "id": eid,
            "tag": "select",
            "type": "select",
            "value": (selected.group(1) if selected else (first.group(1) if first else "")),
            "checked": False,
            "name": "",
            "attrs": {},
        })
        seen.add(eid)
    # 그 외 id를 가진 요소
    for m in re.finditer(r'<(\w+)\b([^>]*\bid="([^"]+)"[^>]*)>', html):
        tag, attrs, eid = m.group(1), m.group(2), m.group(3)
        if eid in seen or tag in ("input", "select"):
            continue
        els.append({"id": eid, "tag": tag, "type": tag, "value": "", "checked": False, "name": "", "attrs": {}})
        seen.add(eid)
    return els


STUB = """
var __els = {};
function El(cfg) {
  this.id = cfg.id; this.tagName = cfg.tag.toUpperCase(); this.type = cfg.type;
  this.value = cfg.value; this.checked = !!cfg.checked; this.name = cfg.name || '';
  this.textContent = ''; this.innerHTML = ''; this.hidden = false; this.className = '';
  this.title = ''; this.style = {}; this.offsetWidth = 12; this.attributes = cfg.attrs || {};
  this.handlers = {}; this.children = [];
  this.classList = { add: function(){}, remove: function(){}, contains: function(){ return false; }, toggle: function(){ return false; } };
}
El.prototype.addEventListener = function(t, fn){ (this.handlers[t] = this.handlers[t] || []).push(fn); };
El.prototype.fire = function(t){ var hs = this.handlers[t] || []; for (var i = 0; i < hs.length; i++) { hs[i]({ target: this, preventDefault: function(){}, key: '' }); } };
El.prototype.setAttribute = function(k, v){ this.attributes[k] = String(v); };
El.prototype.getAttribute = function(k){ return this.attributes[k] === undefined ? null : this.attributes[k]; };
El.prototype.appendChild = function(c){ this.children.push(c); return c; };
El.prototype.focus = function(){};
El.prototype.setSelectionRange = function(){};
El.prototype.removeAttribute = function(k){ delete this.attributes[k]; };

var __elList = __ELEMENTS__;
for (var i = 0; i < __elList.length; i++) { __els[__elList[i].id] = new El(__elList[i]); }
var __ids = Object.keys(__els);

var document = {
  readyState: 'complete',
  getElementById: function(id){ return __els[id] || null; },
  querySelector: function(sel){
    var m = /^input\\[name="([^"]+)"\\]:checked$/.exec(sel);
    if (m) { for (var i = 0; i < __ids.length; i++) { var el = __els[__ids[i]]; if (el.tagName === 'INPUT' && el.name === m[1] && el.checked) { return el; } } return null; }
    if (sel.charAt(0) === '#') { return __els[sel.slice(1)] || null; }
    return null;
  },
  querySelectorAll: function(sel){
    if (sel === 'input[data-format="won"]') {
      var out = [];
      for (var i = 0; i < __ids.length; i++) { var el = __els[__ids[i]]; if (el.tagName === 'INPUT' && el.attributes['data-format'] === 'won') { out.push(el); } }
      return out;
    }
    return [];
  },
  addEventListener: function(){},
  createElement: function(tag){ return new El({ id: '', tag: tag }); }
};
var window = { location: { pathname: '__PATH__' }, MCK: null, MCKUI: null };
function __get(id){ return __els[id]; }
function __text(id){ var e = __els[id]; return e ? e.textContent : null; }
function __html(id){ var e = __els[id]; return e ? e.innerHTML : null; }
function __hidden(id){ var e = __els[id]; return e ? e.hidden : null; }
function __set(id, value){ __els[id].value = value; }
function __check(name, value, on){ for (var i = 0; i < __ids.length; i++) { var el = __els[__ids[i]]; if (el.tagName === 'INPUT' && el.name === name) { el.checked = (el.value === value) ? !!on : false; } } }
function __fire(id, type){ __els[id].fire(type || 'change'); }
"""


class Page:
    def __init__(self, rel, scripts):
        self.rel = rel
        html = (ROOT / rel).read_text(encoding="utf-8")
        self.ctx = quickjs.Context()
        stub = (STUB
                .replace("__ELEMENTS__", json.dumps(collect_elements(html), ensure_ascii=False))
                .replace("__PATH__", "/medical-insurance-kit/" + rel))
        self.ctx.eval(stub)
        self.ctx.eval(ENGINE)
        self.ctx.eval("window.MCK = MCK;")
        self.ctx.eval(COMMON)
        for s in scripts:
            self.ctx.eval((ROOT / s).read_text(encoding="utf-8"))

    def text(self, i):
        return self.ctx.eval("__text(%s)" % json.dumps(i))

    def html(self, i):
        return self.ctx.eval("__html(%s)" % json.dumps(i))

    def hidden(self, i):
        return self.ctx.eval("__hidden(%s)" % json.dumps(i))

    def set(self, i, v):
        self.ctx.eval("__set(%s, %s)" % (json.dumps(i), json.dumps(v)))

    def check(self, name, value, on=True):
        self.ctx.eval("__check(%s, %s, %s)" % (json.dumps(name), json.dumps(value), "true" if on else "false"))

    def fire(self, i, t="change"):
        self.ctx.eval("__fire(%s, %s)" % (json.dumps(i), json.dumps(t)))


# ---------------------------------------------------------------- 실손 계산기
p = Page("calculators/indemnity.html", ["js/calc-indemnity.js"])
eq("실손 초기 지급", p.text("result-payout"), "20,000원")
eq("실손 초기 자기부담", p.text("result-self"), "10,000원")
check("실손 초기 계산내역", "급여 본인부담금" in p.html("result-rows"), p.html("result-rows"))
eq("실손 초기 세대 표시", p.text("result-sub"), "4세대 실손 · 통원 · 의원·보건소 기준")

p.set("covered", "30,000")
p.set("uncovered", "100,000")
p.fire("indemnity-form")
eq("실손 비급여 포함 지급", p.text("result-payout"), "90,000원")
eq("실손 비급여 포함 자기부담", p.text("result-self"), "40,000원")
check("실손 공제 표시", "−30,000원" in p.html("result-rows"), p.html("result-rows"))

p.check("gen", "1", True)
p.fire("indemnity-form", "input")
eq("1세대 지급", p.text("result-payout"), "125,000원")
eq("1세대 3대 특약 숨김", p.hidden("three-fieldset"), True)
eq("1세대 옵션 표시", p.hidden("gen1-options"), False)

p.check("gen", "3", True)
p.fire("indemnity-form")
eq("3세대 지급", p.text("result-payout"), "100,000원")
eq("3세대 옵션 표시", p.hidden("gen3-options"), False)

p.check("gen", "4", True)
p.set("uncovered", "0")
p.check("kind", "inpatient", True)
p.fire("indemnity-form")
eq("4세대 입원 지급", p.text("result-payout"), "24,000원")

# ---------------------------------------------------------------- 상한제 계산기
p = Page("calculators/copay-cap.html", ["js/calc-copaycap.js"])
eq("상한제 초기 환급", p.text("result-refund"), "1,740,000원")
eq("상한제 초기 상한액", p.text("result-cap"), "3,260,000원")
check("상한제 계산내역", "예상 환급액" in p.html("result-rows"), p.html("result-rows"))

p.set("band", "7")
p.set("annual", "10,000,000")
p.fire("copaycap-form")
eq("상한액 변경 환급", p.text("result-refund"), "1,570,000원")
eq("환급 비율", p.text("result-rate"), "15.7%")

p.set("annual", "500,000")
p.fire("copaycap-form")
eq("상한액 이하 0원", p.text("result-refund"), "0원")

p.set("annual", "2,000,000")
p.ctx.eval("__els['longstay'].checked = true;")
p.fire("copaycap-form")
eq("요양병원 상한 반영", p.text("result-cap"), "10,960,000원")
eq("요양병원 환급 0", p.text("result-refund"), "0원")

# ---------------------------------------------------------------- 병원비 계산기
p = Page("calculators/hospital-copay.html", ["js/calc-hospital.js"])
eq("의원 초기 본인부담", p.text("result-copay"), "15,000원")
eq("의원 부담률", p.text("result-rate"), "30.0%")
eq("의원 공단부담", p.text("result-insurer"), "35,000원")
eq("진찰료 입력 숨김", p.hidden("consult-row"), True)

p.set("kind", "tertiary")
p.fire("hospital-form")
eq("상급종합 진찰료 표시", p.hidden("consult-row"), False)
eq("상급종합 본인부담", p.text("result-copay"), "38,000원")
check("상급종합 계산식", "진찰료" in p.text("result-note"), p.text("result-note"))

p.check("mode", "inpatient", True)
p.set("meal", "100000")
p.set("total", "1000000")
p.fire("hospital-form")
eq("입원 식대 표시", p.hidden("meal-row"), False)
eq("입원 본인부담", p.text("result-copay"), "230,000원")

p.check("mode", "outpatient", True)
p.set("kind", "clinic")
p.set("patient", "senior")
p.set("total", "10000")
p.fire("hospital-form")
eq("65세 정액", p.text("result-copay"), "1,500원")

# ---------------------------------------------------------------- 검진 계산기
p = Page("calculators/health-checkup.html", ["js/calc-checkup.js"])
eq("검진 초기 개수", p.text("checkup-count"), "6개")
check("검진 초기 목록", "일반건강검진" in p.text("checkup-list"), p.text("checkup-list"))
check("검진 표 렌더", "국가암검진" in p.html("checkup-rows"), p.html("checkup-rows"))
check("검진 표 B형간염", "B형간염 검사" in p.html("checkup-rows"))

p.set("birth-year", "1987")
p.fire("checkup-form")
eq("1987 검진 개수", p.text("checkup-count"), "1개")
check("1987 올해 대상 안내", "위암" not in p.text("checkup-list"), p.text("checkup-list"))

p.set("birth-year", "1960")
p.check("sex", "female", True)
p.ctx.eval("__els['smoker'].checked = true;")
p.set("pack-years", "40")
p.fire("checkup-form")
check("폐암 대상 표시", "폐암" in p.text("checkup-list"), p.text("checkup-list"))
eq("검진 나이 표시", p.text("checkup-title"), "2026년 기준 만 66세 여성")

# ---------------------------------------------------------------- 메인 빠른 계산
p = Page("index.html", ["js/quick-calc.js", "js/quick-hospital.js"])
eq("빠른 계산 초기", p.text("quick-payout"), "20,000원")
p.set("quick-covered", "30,000")
p.set("quick-uncovered", "100,000")
p.fire("quick-form")
eq("빠른 계산 갱신", p.text("quick-payout"), "90,000원")

p.check("quick-gen", "3", True)
p.fire("quick-form")
eq("빠른 계산 3세대", p.text("quick-payout"), "100,000원")

eq("병원비 위젯 초기", p.text("quick-hospital-copay"), "15,000원")
eq("병원비 위젯 부담률", p.text("quick-hospital-rate"), "30.0%")
p.set("quick-hospital-kind", "general")
p.fire("quick-hospital-form")
eq("병원비 위젯 종합병원", p.text("quick-hospital-copay"), "25,000원")
eq("병원비 위젯 공단부담", p.text("quick-hospital-insurer"), "25,000원")

print("검사 항목: %d개" % checks)
if failures:
    print("실패: %d개" % len(failures))
    for f in failures:
        print("  - " + f)
    sys.exit(1)
print("전체 통과 (100%)")
