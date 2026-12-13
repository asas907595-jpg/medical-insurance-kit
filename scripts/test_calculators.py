#!/usr/bin/env python3
"""계산 엔진 단위 테스트.

브라우저가 실행하는 js/calc-engine.js 를 quickjs로 그대로 불러와
실손·상한제·병원비·건강검진 계산 결과를 검증합니다.
실행: python3 scripts/test_calculators.py
"""
import json
import pathlib
import sys

import quickjs

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENGINE = ROOT / "js" / "calc-engine.js"

ctx = quickjs.Context()
ctx.eval(ENGINE.read_text(encoding="utf-8"))

checks = 0
failures = []


def call(expr):
    return json.loads(ctx.eval("JSON.stringify(" + expr + ")"))


def check(name, cond, detail=""):
    global checks
    checks += 1
    if not cond:
        failures.append(name + (" :: " + str(detail) if detail else ""))


def eq(name, actual, expected):
    check(name, actual == expected, "expected %r, got %r" % (expected, actual))


def close(name, actual, expected, tol=0.5):
    check(name, abs(actual - expected) <= tol, "expected ~%r, got %r" % (expected, actual))


def indemnity(**kw):
    return call("MCK.calcIndemnity(%s)" % json.dumps(kw))


# ---------------------------------------------------------------- 공통 유틸
eq("toNum 콤마 제거", call("MCK.toNum('1,234,000원')"), 1234000)
eq("toNum 빈 값", call("MCK.toNum('')"), 0)
eq("won 표기", call("MCK.won(1250000)"), "1,250,000원")
eq("won 0", call("MCK.won(0)"), "0원")
eq("pct 표기", call("MCK.pct(0.2)"), "20.0%")
eq("세대 4종 정의", call("Object.keys(MCK.GENERATIONS).length"), 4)

# ---------------------------------------------------------------- 4세대
r = indemnity(gen="4", kind="outpatient", tier="clinic", covered=30000, uncovered=100000)
eq("4세대 지급액", r["payout"], 90000)
eq("4세대 자기부담", r["selfPay"], 40000)
eq("4세대 급여 보상", r["coveredPayout"], 20000)
eq("4세대 비급여 보상", r["uncoveredPayout"], 70000)
close("4세대 보상률", r["rate"], 90000 / 130000)
eq("4세대 계산행 수", len(r["rows"]), 2)

r = indemnity(gen="4", kind="outpatient", tier="general", covered=200000, uncovered=100000)
eq("4세대 종합병원 급여 공제 2만", r["coveredSelf"], 40000)
eq("4세대 종합병원 지급", r["payout"], 230000)

r = indemnity(gen="4", kind="outpatient", tier="clinic", covered=5000)
eq("4세대 소액 통원 자기부담=본인부담", r["selfPay"], 5000)
eq("4세대 소액 통원 지급 0", r["payout"], 0)

r = indemnity(gen="4", kind="inpatient", tier="clinic", covered=30000000)
eq("4세대 입원 자기부담 연 200만 상한", r["selfPay"], 2000000)
eq("4세대 입원 지급", r["payout"], 28000000)
check("4세대 상한 경고", len(r["warnings"]) >= 1, r["warnings"])

r = indemnity(gen="4", kind="outpatient", tier="clinic", uncovered=1000000)
eq("4세대 비급여 통원 회당 20만 한도", r["payout"], 200000)
eq("4세대 비급여 한도 후 자기부담", r["selfPay"], 800000)
check("4세대 한도 경고", any("20만" in w for w in r["warnings"]), r["warnings"])

r = indemnity(gen="4", kind="outpatient", tier="clinic", covered=30000, uncovered=0,
              three={"manual": {"amount": 1500000, "count": 10}})
eq("4세대 도수 10회 보상", r["threePayout"], 1050000)
eq("4세대 도수 포함 지급", r["payout"], 1070000)

r = indemnity(gen="4", kind="outpatient", tier="clinic",
              three={"manual": {"amount": 6000000, "count": 10}})
eq("4세대 도수 연 350만 한도", r["threePayout"], 3500000)
check("4세대 도수 한도 경고", any("연간 보상한도" in w for w in r["warnings"]), r["warnings"])

r = indemnity(gen="4", kind="inpatient", tier="clinic", covered=5000000, uncovered=3000000)
eq("4세대 입원 급여 지급", r["coveredPayout"], 4000000)
eq("4세대 입원 비급여 지급", r["uncoveredPayout"], 2100000)
eq("4세대 입원 합계", r["payout"], 6100000)

r = indemnity(gen="4", kind="outpatient", tier="tertiary", covered=20000)
eq("4세대 상급종합 통원 공제 2만", r["selfPay"], 20000)
eq("4세대 상급종합 소액 지급 0", r["payout"], 0)

r = indemnity(gen="4", kind="outpatient", tier="clinic", covered=0, uncovered=0)
eq("빈 입력 지급 0", r["payout"], 0)
eq("빈 입력 행 없음", len(r["rows"]), 0)

# ---------------------------------------------------------------- 3세대
r = indemnity(gen="3", kind="outpatient", tier="clinic", covered=100000, uncovered=100000)
eq("3세대 급여 지급", r["coveredPayout"], 80000)
eq("3세대 비급여 지급", r["uncoveredPayout"], 80000)
eq("3세대 합계", r["payout"], 160000)

r = indemnity(gen="3", plan3="basic10", kind="outpatient", tier="clinic", covered=100000)
eq("3세대 선택형 급여 10%", r["coveredPayout"], 90000)

r = indemnity(gen="3", kind="outpatient", tier="clinic",
              three={"injection": {"amount": 400000, "count": 5}})
eq("3세대 주사 특약 보상", r["threePayout"], 280000)

r = indemnity(gen="3", kind="inpatient", tier="clinic", covered=1000000)
eq("3세대 입원 20%", r["selfPay"], 200000)

# ---------------------------------------------------------------- 2세대
r = indemnity(gen="2", kind="outpatient", tier="clinic", covered=30000, uncovered=100000)
eq("2세대 급여 지급", r["coveredPayout"], 20000)
eq("2세대 비급여 지급", r["uncoveredPayout"], 80000)
eq("2세대 합계", r["payout"], 100000)

r = indemnity(gen="2", kind="outpatient", tier="hospital", covered=30000)
eq("2세대 병원 공제 1.5만", r["selfPay"], 15000)

r = indemnity(gen="2", kind="inpatient", tier="clinic", covered=1000000)
eq("2세대 입원 10%", r["selfPay"], 100000)

r = indemnity(gen="2", kind="inpatient", tier="clinic", covered=30000000)
eq("2세대 입원 연 200만 상한", r["selfPay"], 2000000)
check("2세대 상한 경고", any("자기부담 상한" in w for w in r["warnings"]), r["warnings"])

r = indemnity(gen="2", kind="outpatient", tier="clinic",
              three={"mri": {"amount": 500000, "count": 1}})
eq("2세대 3대는 비급여 합산", r["uncoveredPayout"], 400000)
check("2세대 합산 안내", any("합산" in w for w in r["warnings"]), r["warnings"])

# ---------------------------------------------------------------- 1세대
r = indemnity(gen="1", kind="outpatient", tier="clinic", covered=30000, uncovered=100000)
eq("1세대 통원 공제 5천 1회", r["selfPay"], 5000)
eq("1세대 급여 전액 보상", r["coveredPayout"], 30000)
eq("1세대 비급여 보상", r["uncoveredPayout"], 95000)
eq("1세대 합계", r["payout"], 125000)

r = indemnity(gen="1", gen1Rate=0.2, kind="outpatient", tier="clinic", covered=30000, uncovered=100000)
eq("1세대 생보 20% 자기부담", r["selfPay"], 26000)
eq("1세대 생보 지급", r["payout"], 104000)

r = indemnity(gen="1", kind="outpatient", tier="clinic", covered=3000)
eq("1세대 소액 자기부담=총액", r["selfPay"], 3000)
eq("1세대 소액 지급 0", r["payout"], 0)

# ---------------------------------------------------------------- 상한제
r = call("MCK.calcCopayCap({year:'2026', band:7, annual:10000000})")
eq("2026 10분위 상한액", r["cap"], 8430000)
eq("2026 10분위 환급액", r["excess"], 1570000)

r = call("MCK.calcCopayCap({year:'2026', band:1, annual:900000})")
eq("상한액 이하 환급 0", r["excess"], 0)
check("상한액 이하 안내", len(r["warnings"]) >= 1, r["warnings"])

r = call("MCK.calcCopayCap({year:'2026', band:3, annual:2000000})")
eq("2026 4~5분위 상한", r["cap"], 1730000)
eq("2026 4~5분위 환급", r["excess"], 270000)

r = call("MCK.calcCopayCap({year:'2026', band:1, annual:1500000, longStay:true})")
eq("요양병원 120일 초과 상한", r["cap"], 1430000)
eq("요양병원 초과 환급", r["excess"], 70000)

r = call("MCK.calcCopayCap({year:'2025', band:7, annual:9000000})")
eq("2025 10분위 상한", r["cap"], 8260000)
eq("2025 10분위 환급", r["excess"], 740000)

r = call("MCK.calcCopayCap({year:'2025', band:1, annual:1500000, longStay:true})")
eq("2025 요양병원 상한", r["cap"], 1410000)

r = call("MCK.calcCopayCap({year:'2024', band:1, annual:1000000})")
eq("미지원 연도 오류", r["ok"], False)

# ---------------------------------------------------------------- 병원비
def hospital(**kw):
    return call("MCK.calcHospitalCopay(%s)" % json.dumps(kw))


r = hospital(kind="clinic", total=50000)
eq("의원 30%", r["copay"], 15000)
eq("의원 공단부담", r["insurer"], 35000)
close("의원 부담률", r["rate"], 0.3)

r = hospital(kind="hospital", total=50000)
eq("병원 40%", r["copay"], 20000)
r = hospital(kind="hospital", area="rural", total=50000)
eq("병원 읍면 35%", r["copay"], 17500)
r = hospital(kind="general", total=50000)
eq("종합병원 50%", r["copay"], 25000)
r = hospital(kind="general", area="rural", total=50000)
eq("종합병원 읍면 45%", r["copay"], 22500)

r = hospital(kind="tertiary", total=200000, consult=20000)
eq("상급종합 진찰료+60%", r["copay"], 128000)
eq("상급종합 공단부담", r["insurer"], 72000)
r = hospital(kind="tertiary", total=200000, consult=0)
eq("진찰료 미입력 시 60%", r["copay"], 120000)
r = hospital(kind="tertiary", total=200000, patient="pregnant")
eq("상급종합 임신부 40%", r["copay"], 80000)
r = hospital(kind="tertiary", total=200000, consult=20000, patient="child")
eq("상급종합 6세미만 70%", r["copay"], 95600)

r = hospital(kind="clinic", total=50000, patient="child")
eq("의원 6세미만 21%", r["copay"], 10500)
r = hospital(kind="clinic", total=50000, patient="pregnant")
eq("의원 임신부 10%", r["copay"], 5000)

r = hospital(kind="clinic", total=10000, patient="senior")
eq("65세 의원 1.5만 이하 정액", r["copay"], 1500)
r = hospital(kind="clinic", total=18000, patient="senior")
eq("65세 의원 10%", r["copay"], 1800)
r = hospital(kind="clinic", total=22000, patient="senior")
eq("65세 의원 20%", r["copay"], 4400)
r = hospital(kind="clinic", total=30000, patient="senior")
eq("65세 의원 30%", r["copay"], 9000)

r = hospital(kind="pharmacy", total=10000, patient="senior")
eq("65세 약국 1만 이하 정액", r["copay"], 1000)
r = hospital(kind="pharmacy", total=11000, patient="senior")
eq("65세 약국 20%", r["copay"], 2200)
r = hospital(kind="pharmacy", total=20000)
eq("약국 30%", r["copay"], 6000)

r = hospital(kind="general", total=1000000, meal=100000, mode="inpatient")
eq("입원 20%+식대 50%", r["copay"], 230000)
r = hospital(kind="clinic", total=33333, mode="outpatient")
eq("외래 100원 미만 절사", r["copay"], 9900)
r = hospital(kind="clinic", total=0)
eq("진료비 0", r["copay"], 0)

# ---------------------------------------------------------------- 건강검진
def checkup(**kw):
    return call("MCK.calcCheckup(%s)" % json.dumps(kw))


def names(result, key="thisYearItems"):
    return [i["name"] for i in result[key]]


r = checkup(birthYear=1986, sex="male", year=2026)
eq("1986 남 2026 나이", r["age"], 40)
eq("1986 짝수 짝수", r["parity"], True)
check("1986 일반검진 올해", "일반건강검진" in names(r))
check("1986 위암 올해", "위암" in names(r))
check("1986 B형간염", "B형간염 검사" in names(r))
check("1986 생활습관", "생활습관평가" in names(r))
check("1986 유방암 제외", "유방암" not in names(r, "targets"))
check("1986 폐암 제외", "폐암" not in names(r, "targets"))

r = checkup(birthYear=1985, sex="male", year=2026)
eq("1985 홀수 대상 아님", r["parity"], False)
check("1985 일반검진 대상이나 올해 아님", "일반건강검진" in names(r, "targets") and "일반건강검진" not in names(r))
check("1985 위암 올해 아님", "위암" in names(r, "targets") and "위암" not in names(r))

r = checkup(birthYear=1990, sex="female", year=2026)
eq("1990 여 2026 나이", r["age"], 36)
check("1990 자궁경부 올해", "자궁경부암" in names(r))
check("1990 유방암 미대상", "유방암" not in names(r, "targets"))
check("1990 우울증 1회", "정신건강검사(우울증)" in names(r))

r = checkup(birthYear=1970, sex="male", year=2026)
eq("1970 남 2026 나이", r["age"], 56)
check("1970 C형간염", "C형간염 검사" in names(r))
check("1970 폐기능", "폐기능 검사" in names(r))
check("1970 대장암", "대장암" in names(r))
check("1970 폐암 미대상(비흡연)", "폐암" not in names(r, "targets"))

r = checkup(birthYear=1960, sex="female", year=2026, smoker=True, packYears=40)
eq("1960 여 2026 나이", r["age"], 66)
check("1960 폐암 대상", "폐암" in names(r, "targets"))
check("1960 폐암 올해", "폐암" in names(r))
check("1960 골밀도", "골밀도 검사" in names(r))
check("1960 인지기능", "인지기능장애 검사" in names(r))
check("1960 노인신체기능", "노인신체기능검사" in names(r))

r = checkup(birthYear=1965, sex="male", year=2026, smoker=True, packYears=20)
check("20갑년 폐암 미대상", "폐암" not in names(r, "targets"))

r = checkup(birthYear=1980, sex="male", year=2026, liverRisk=True)
check("간암 고위험", "간암" in names(r, "targets"))
check("간암 6개월 주기", any(i["name"] == "간암" and i["cycle"] == "6개월" for i in r["items"]))

r = checkup(birthYear=2015, sex="male", year=2026)
eq("미성년 일반검진 제외", r["adult"], False)
check("미성년 경고", len(r["warnings"]) >= 1, r["warnings"])

r = checkup(birthYear=2030, sex="male", year=2026)
eq("미래 출생연도 오류", r["ok"], False)

# ---------------------------------------------------------------- 결과
print("검사 항목: %d개" % checks)
if failures:
    print("실패: %d개" % len(failures))
    for f in failures:
        print("  - " + f)
    sys.exit(1)
print("전체 통과 (100%)")
