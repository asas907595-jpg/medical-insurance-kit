# 메디케어랩 · MediCare Kit

실비보험(1~4세대)·병원비·건강검진을 숫자로 확인하는 정적 계산기 사이트입니다.
2026년 12월 기준 법령·고시·금융당국 자료를 반영했습니다.

- 기준 URL: `https://asas907595-jpg.github.io/medical-insurance-kit/`
- 모든 CSS/JS/내부 링크는 상대경로(`./`, `../`)로 작성되어 프로젝트 서브패스와 커스텀 도메인 루트(`/`) 양쪽에서 동작합니다.
- HTML 18개(404 포함), 계산기 4종, 심층 가이드 6편(각 3,500자 이상).

## 페이지 구성

| 경로 | 내용 |
| --- | --- |
| `index.html` | 허브 메인 + 30초 빠른 실비 계산 위젯 |
| `calculators/index.html` | 계산기 모음 |
| `calculators/indemnity.html` | 실손의료보험 1~4세대 본인부담금·예상 환급금 |
| `calculators/copay-cap.html` | 본인부담상한제 환급금 |
| `calculators/hospital-copay.html` | 병원 종별 건강보험 본인부담률 |
| `calculators/health-checkup.html` | 국가 건강검진 대상자·무료 검사항목 |
| `guides/index.html` | 가이드 목록 |
| `guides/indemnity-generations.html` | 1~4세대 비교와 4세대 전환 판단 |
| `guides/copay-cap-refund.html` | 상한제 환급 조회·신청, 사전·사후 정산 |
| `guides/noncovered-claims.html` | 도수치료·비급여 주사 청구 서류, 거절 대응 |
| `guides/referral-system.html` | 진료의뢰서 유효기간, 의료전달체계 |
| `guides/cancer-screening.html` | 6대 암검진 대상·주기·무료 범위 |
| `guides/caregiver-nursing.html` | 간병비와 간호간병통합서비스 |
| `about.html` `privacy.html` `terms.html` `contact.html` | 정책 페이지 |
| `404.html` | 오류 페이지 (AdSense 스크립트 제외) |

## 계산 기준

- **실손보험**: 금융위원회 4세대 실손 상품구조(급여 20%·비급여 30%), 금감원 표준약관의 통원 공제(급여 1만·2만 원, 비급여 3만 원), 3대 비급여 특약(30%·회당 3만 원, 연 350/250/300만 원), 급여 입원 연 자기부담 200만 원, 비급여 통원 회당 20만 원
- **본인부담상한제**: 2026년(1분위 90만 ~ 10분위 843만 원)과 2025년(89만 ~ 826만 원), 요양병원 120일 초과 상한액
- **병원 종별 본인부담률**: 국민건강보험법 시행령 별표2 — 의원 30%, 병원 40%(읍면 35%), 종합병원 50%(읍면 45%), 상급종합 진찰료 전액+60%, 약국 30%, 입원 20%+식대 50%, 6세 미만 70%, 임신부·65세 이상 별도 기준
- **건강검진**: 2026년 실시기준 — 일반검진 짝·홀 출생연도, 6대 암검진 주기, 이상지질혈증(남 24+/여 40+, 4년), B형간염(40세), C형간염(56세), 폐기능·골밀도·인지·정신건강 항목

> 2026년 5월 6일부터 판매된 **5세대 실손**은 계산기에서 제외했습니다(급여 통원은 건강보험 본인부담률 연동, 비급여 중증 30%·비중증 50%). 계산기 페이지에 안내 문구를 두었습니다.

## 검증

```bash
python3 scripts/test_calculators.py   # 계산 엔진 단위 테스트 (124개)
python3 scripts/test_ui.py            # 계산기 화면·이벤트 바인딩 테스트 (46개)
python3 scripts/verify.py             # 정적 사이트 검증 (1,724개)
```

세 스크립트 모두 100% 통과해야 합니다. `js/calc-engine.js`를 quickjs로 직접 실행해 검증하므로, 계산 로직을 고치면 `test_calculators.py`의 기대값도 함께 갱신하세요.

- `test_ui.py`: 각 계산기 HTML에서 입력 요소·기본값을 읽어 DOM 스텁을 만들고 `common.js` + `calc-*.js`를 실행해 초기 렌더링, 이벤트 갱신, 세대별 입력 토글을 확인합니다.
- `verify.py`: 필수 파일, ads.txt, robots, sitemap 일치, AdSense 스크립트, 상대경로 링크 해석, 중복 id, 태그 균형, label for, JS가 참조하는 id 존재, 가이드 본문 3,500자, FAQ·출처·JSON-LD를 검사합니다.

## 가이드 수정

`guides/` 중 02~06은 `scripts/build-guides.py`에서 공통 머리말·꼬리말과 함께 생성합니다. 문구를 고칠 때는 스크립트의 `GUIDES` 본문을 수정한 뒤 다시 실행하세요.

```bash
python3 scripts/build-guides.py
```

`guides/indemnity-generations.html`은 직접 작성한 파일입니다.

## 애드센스

- `ads.txt`: `google.com, pub-2724184968728867, DIRECT, f08c47fec0942fa0`
- 모든 페이지 `<head>`에 AdSense 스크립트(`ca-pub-2724184968728867`) 포함. 404는 제외.
- 광고 슬롯은 자동 광고(Auto ads) 기준으로 두었으며, 승인 후 필요하면 `data-ad-slot`을 추가하세요.

## 배포

정적 파일만으로 동작합니다. GitHub Pages에 `main` 브랜치 루트로 올리면 `https://asas907595-jpg.github.io/medical-insurance-kit/`에서 열립니다. `.nojekyll`이 포함되어 있어 Jekyll 처리를 건너뜁니다.

## 갱신 체크리스트

- [ ] 본인부담상한액 고시(매년 1월경) 반영 → `js/calc-engine.js`의 `CAP_TABLE`
- [ ] 건강검진 실시기준 변경 반영 → `calcCheckup` 항목·주기
- [ ] 실손 표준약관 개정 반영 → 세대별 자기부담률·한도
- [ ] 기준일 문구 갱신(`2026년 12월`) → 페이지 상단·하단
- [ ] `sitemap.xml`의 `lastmod` 갱신
- [ ] 테스트 3종 재실행
