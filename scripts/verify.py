#!/usr/bin/env python3
"""메디케어랩 정적 사이트 검증.

- 필수 파일·ads.txt·robots·sitemap
- 모든 HTML: 메타/AdSense/상대경로/중복 id/태그 균형/label for
- 계산기: JS가 참조하는 id 존재, 이벤트 대상 존재, 결과 영역 존재
- 가이드: 본문 3,500자 이상, 목차·FAQ·출처·계산기 링크
실행: python3 scripts/verify.py
"""
import json
import pathlib
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from urllib.parse import unquote, urlparse

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://asas907595-jpg.github.io/medical-insurance-kit"
ADS = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2724184968728867" crossorigin="anonymous"></script>'
ADS_TXT = "google.com, pub-2724184968728867, DIRECT, f08c47fec0942fa0"

checks = 0
failures = []
notes = []


def check(name, cond, detail=""):
    global checks
    checks += 1
    if not cond:
        failures.append(name + (" :: " + str(detail) if detail else ""))
    return bool(cond)


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


def exists(rel):
    return (ROOT / rel).exists()


def walk(dir_rel, out=None):
    if out is None:
        out = []
    base = ROOT / dir_rel
    for p in sorted(base.iterdir()):
        if p.name in (".git", "node_modules"):
            continue
        rel = str(p.relative_to(ROOT)).replace("\\", "/")
        if p.is_dir():
            walk(rel, out)
        else:
            out.append(rel)
    return out


ALL_FILES = walk(".")
HTML_FILES = [f for f in ALL_FILES if f.endswith(".html")]

# ---------------------------------------------------------------- 1. 필수 파일
REQUIRED = [
    ".nojekyll", "ads.txt", "robots.txt", "sitemap.xml", "404.html", "index.html",
    "about.html", "privacy.html", "terms.html", "contact.html",
    "css/style.css", "js/common.js", "js/calc-engine.js", "js/quick-calc.js",
    "js/calc-indemnity.js", "js/calc-copaycap.js", "js/calc-hospital.js", "js/calc-checkup.js",
    "js/quick-hospital.js",
    "assets/favicon.svg",
    "calculators/index.html", "calculators/indemnity.html", "calculators/copay-cap.html",
    "calculators/hospital-copay.html", "calculators/health-checkup.html",
    "guides/index.html", "guides/indemnity-generations.html", "guides/copay-cap-refund.html",
    "guides/noncovered-claims.html", "guides/referral-system.html",
    "guides/cancer-screening.html", "guides/caregiver-nursing.html",
]
for rel in REQUIRED:
    check("필수 파일 " + rel, exists(rel))

pages = [f for f in HTML_FILES if f != "404.html"]
check("콘텐츠 페이지 15개 이상", len(pages) >= 15, len(pages))
notes.append("HTML %d개 (404 제외 %d개)" % (len(HTML_FILES), len(pages)))

# ---------------------------------------------------------------- 2. ads.txt / robots
ads_txt = read("ads.txt").strip()
check("ads.txt 정확", ads_txt == ADS_TXT, ads_txt)
robots = read("robots.txt")
check("robots.txt Sitemap", ("Sitemap: %s/sitemap.xml" % BASE) in robots)
check("robots.txt Allow", "Allow: /" in robots)

# ---------------------------------------------------------------- 3. sitemap
ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
tree = ET.parse(ROOT / "sitemap.xml")
locs = [el.text.strip() for el in tree.getroot().findall("sm:url/sm:loc", ns)]
check("sitemap URL 15개 이상", len(locs) >= 15, len(locs))
check("sitemap 중복 없음", len(locs) == len(set(locs)))
check("sitemap https 기준", all(l.startswith(BASE) for l in locs))

sitemap_targets = set()
for loc in locs:
    path = loc[len(BASE):].split("#")[0]
    if path in ("", "/"):
        rel = "index.html"
    elif path.endswith("/"):
        rel = path.strip("/") + "/index.html"
    else:
        rel = unquote(path.lstrip("/"))
    sitemap_targets.add(rel)
    check("sitemap 대상 존재 " + loc, exists(rel), rel)

check("모든 페이지가 sitemap에 포함", set(pages) <= sitemap_targets,
      sorted(set(pages) - sitemap_targets))
check("404는 sitemap 제외", "404.html" not in sitemap_targets)

# ---------------------------------------------------------------- 파서
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
        "param", "source", "track", "wbr"}
OPTIONAL = {"p", "li", "td", "th", "tr", "thead", "tbody", "option", "dt", "dd"}
BLOCK = {"div", "section", "article", "aside", "header", "footer", "nav", "form",
         "table", "ul", "ol", "dl", "h1", "h2", "h3", "h4", "p", "figure", "details",
         "fieldset", "main"}


class DocParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.errors = []
        self.ids = []
        self.links = []
        self.labels = []
        self.scripts = []
        self.styles = []
        self.title = ""
        self._in_title = False
        self.h1 = 0
        self.imgs_without_alt = 0
        self.head_scripts = []
        self.in_head = False
        self.text_parts = []
        self.article_depth = 0
        self.article_text = []
        self.metas = {}
        self.canonical = None
        self.jsonld = []
        self._in_jsonld = False
        self.jsonld_buf = []
        self.details = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "head":
            self.in_head = True
        if tag == "body":
            self.in_head = False
        if tag == "title":
            self._in_title = True
        if tag == "h1":
            self.h1 += 1
        if tag == "img" and not a.get("alt"):
            self.imgs_without_alt += 1
        if a.get("id"):
            self.ids.append(a["id"])
        if a.get("href"):
            self.links.append(a["href"])
        if a.get("src"):
            src = a["src"]
            if tag == "script":
                self.scripts.append(src)
                if self.in_head:
                    self.head_scripts.append(src)
            elif tag == "link" and a.get("rel") == "stylesheet":
                self.styles.append(src)
            else:
                self.links.append(src)
        if tag == "link" and a.get("rel") == "stylesheet" and a.get("href"):
            self.styles.append(a["href"])
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href")
        if tag == "meta":
            key = a.get("name") or a.get("property")
            if key:
                self.metas[key] = a.get("content", "")
        if tag == "meta" and a.get("charset"):
            self.metas["charset"] = a.get("charset")
        if tag == "label" and a.get("for"):
            self.labels.append(a["for"])
        if tag == "details":
            self.details += 1
        if tag == "article" and "article-main" in (a.get("class") or ""):
            self.article_depth += 1
        if tag == "script" and a.get("type") == "application/ld+json":
            self._in_jsonld = True
            self.jsonld_buf = []
        if tag in VOID:
            return
        if tag in BLOCK and self.stack and self.stack[-1] == "p":
            self.stack.pop()
        if tag in OPTIONAL and self.stack and self.stack[-1] == tag:
            self.stack.pop()
        self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids.append(a["id"])
        if a.get("href"):
            self.links.append(a["href"])
        if a.get("src"):
            if tag == "script":
                self.scripts.append(a["src"])
            else:
                self.links.append(a["src"])
        if tag == "link" and a.get("rel") == "stylesheet" and a.get("href"):
            self.styles.append(a["href"])
        if tag == "img" and not a.get("alt"):
            self.imgs_without_alt += 1

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag == "head":
            self.in_head = False
        if tag == "script" and self._in_jsonld:
            self._in_jsonld = False
            self.jsonld.append("".join(self.jsonld_buf))
        if tag == "article" and self.article_depth > 0:
            self.article_depth -= 1
        if tag in VOID:
            return
        if tag not in self.stack:
            self.errors.append("닫는 태그만 있음: </%s>" % tag)
            return
        while self.stack:
            top = self.stack.pop()
            if top == tag:
                break
            if top not in OPTIONAL:
                self.errors.append("태그 불일치: <%s> 안에서 </%s>" % (top, tag))

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._in_jsonld:
            self.jsonld_buf.append(data)
        if self.article_depth > 0:
            self.article_text.append(data)

    def close(self):
        super().close()
        for tag in self.stack:
            if tag not in OPTIONAL:
                self.errors.append("닫히지 않은 태그: <%s>" % tag)


def parse(rel):
    p = DocParser()
    p.feed(read(rel))
    p.close()
    return p


def resolve(rel_file, href):
    clean = href.split("#")[0].split("?")[0]
    if not clean:
        return None
    if clean.startswith("//"):
        return None
    if re.match(r"^[a-z][a-z0-9+.-]*:", clean, re.I):
        return None
    base_dir = pathlib.PurePosixPath(rel_file).parent
    target = (base_dir / clean).as_posix()
    parts = []
    for seg in target.split("/"):
        if seg == "..":
            if parts:
                parts.pop()
        elif seg in (".", ""):
            continue
        else:
            parts.append(seg)
    return "/".join(parts)


def resolve_exists(rel_file, href):
    target = resolve(rel_file, href)
    if target is None:
        return True
    p = ROOT / target
    if p.is_dir():
        return (p / "index.html").exists()
    return p.exists()


parsed = {}
for rel in HTML_FILES:
    parsed[rel] = parse(rel)

# ---------------------------------------------------------------- 4. 페이지별 검사
for rel in HTML_FILES:
    d = parsed[rel]
    src = read(rel)
    is_404 = rel == "404.html"
    check(rel + " doctype", src.lstrip().lower().startswith("<!doctype html>"))
    check(rel + " lang=ko", 'lang="ko"' in src[:400])
    check(rel + " charset", 'charset="utf-8"' in src[:600].lower())
    check(rel + " viewport", 'name="viewport"' in src)
    check(rel + " title", 8 <= len(d.title.strip()) <= 90, d.title.strip())
    desc = d.metas.get("description", "")
    check(rel + " description", 50 <= len(desc) <= 220, "%d자" % len(desc))
    check(rel + " h1 하나", d.h1 == 1, d.h1)
    check(rel + " 태그 균형", not d.errors, d.errors[:4])
    dup = [i for i in set(d.ids) if d.ids.count(i) > 1]
    check(rel + " id 중복 없음", not dup, dup)
    check(rel + " img alt", d.imgs_without_alt == 0)
    check(rel + " 남은 치환자 없음", "%%" not in src)

    # AdSense
    if is_404:
        check("404 AdSense 없음", "adsbygoogle.js" not in src)
    else:
        check(rel + " AdSense 스크립트", ADS in src)
        check(rel + " canonical", bool(d.canonical) and d.canonical.startswith(BASE), d.canonical)
        expected_url = BASE + "/" + ("" if rel == "index.html" else rel)
        if rel.endswith("index.html") and rel != "index.html":
            expected_url = BASE + "/" + rel[:-len("index.html")]
        check(rel + " canonical 일치", d.canonical == expected_url,
              "%s != %s" % (d.canonical, expected_url))
        check(rel + " 문의 이메일", "asas907593@gmail.com" in src)
        check(rel + " 개인정보처리방침 링크", "privacy.html" in src)

    # 스타일시트
    check(rel + " CSS 1개 이상", len(d.styles) >= 1, d.styles)
    for href in d.styles:
        check(rel + " CSS 경로 " + href, resolve_exists(rel, href))

    # label for
    for target in d.labels:
        check(rel + " label for=" + target, target in d.ids)

# ---------------------------------------------------------------- 5. 링크 검사
for rel in HTML_FILES:
    d = parsed[rel]
    src = read(rel)
    for href in d.links:
        if href.startswith("#"):
            check(rel + " 앵커 대상 " + href, href[1:] in d.ids, href)
            continue
        if href.startswith("mailto:") or href.startswith("tel:"):
            continue
        if href.startswith("http://"):
            check(rel + " http 링크 금지 " + href, False)
            continue
        if href.startswith("https://"):
            continue
        if href.startswith("/"):
            check(rel + " 절대경로 금지 " + href, False)
            continue
        check(rel + " 링크 대상 " + href, resolve_exists(rel, href))
        if href.endswith(".html") or href.endswith("/"):
            check(rel + " .html 링크 " + href, ".html" in href or href.endswith("/"), href)
    for s in d.scripts:
        if s.startswith("https://"):
            continue
        check(rel + " 스크립트 경로 " + s, resolve_exists(rel, s))

# ---------------------------------------------------------------- 6. 계산기 바인딩
CALC_MAP = {
    "js/calc-indemnity.js": "calculators/indemnity.html",
    "js/calc-copaycap.js": "calculators/copay-cap.html",
    "js/calc-hospital.js": "calculators/hospital-copay.html",
    "js/calc-checkup.js": "calculators/health-checkup.html",
    "js/quick-calc.js": "index.html",
    "js/quick-hospital.js": "index.html",
}
for js_rel, page in CALC_MAP.items():
    js = read(js_rel)
    ids = set(re.findall(r"getElementById\(['\"]([^'\"]+)['\"]\)", js))
    page_ids = set(parsed[page].ids)
    missing = sorted(ids - page_ids)
    check(js_rel + " 참조 id 존재", not missing, missing)
    check(js_rel + " 결과 영역", any(i.startswith("result-") or i.startswith("quick-") or i.startswith("checkup-") for i in ids))
    check(page + " 계산 스크립트", js_rel in read(page))
    check(page + " 엔진 스크립트", 'js/calc-engine.js' in read(page))
    check(page + " 공통 스크립트", 'js/common.js' in read(page))
    check(page + " 계산 버튼", 'id="calc-submit"' in read(page) or page == "index.html")
    check(page + " 폼", 'novalidate' in read(page) or page == "index.html")

# 라디오/체크박스 name이 JS와 일치하는지
radio_pairs = [
    ("js/calc-indemnity.js", "calculators/indemnity.html", ["gen", "kind", "gen1rate", "plan3"]),
    ("js/calc-hospital.js", "calculators/hospital-copay.html", ["mode", "area"]),
    ("js/calc-checkup.js", "calculators/health-checkup.html", ["sex"]),
    ("js/quick-calc.js", "index.html", ["quick-gen", "quick-kind"]),
]
for js_rel, page, names in radio_pairs:
    src = read(page)
    for name in names:
        check(page + " radio name=" + name, ('name="%s"' % name) in src)

# select 옵션 값이 JS 기본값과 일치
select_pairs = [
    ("calculators/indemnity.html", "tier", ["clinic", "hospital", "general", "tertiary"]),
    ("calculators/copay-cap.html", "year", ["2025", "2026"]),
    ("calculators/copay-cap.html", "band", ["1", "2", "3", "4", "5", "6", "7"]),
    ("calculators/hospital-copay.html", "kind", ["clinic", "hospital", "general", "tertiary", "pharmacy"]),
    ("calculators/hospital-copay.html", "patient", ["general", "child", "pregnant", "senior"]),
    ("index.html", "quick-hospital-kind", ["clinic", "hospital", "general", "tertiary"]),
]
for page, sel_id, values in select_pairs:
    m = re.search(r'<select[^>]*id="%s"[^>]*>(.*?)</select>' % sel_id, read(page), re.S)
    check(page + " select #" + sel_id, bool(m), sel_id)
    if m:
        for v in values:
            check(page + " option %s=%s" % (sel_id, v), ('value="%s"' % v) in m.group(1))

# ---------------------------------------------------------------- 7. 가이드
GUIDES = [f for f in HTML_FILES if f.startswith("guides/") and not f.endswith("index.html")]


def toc_ids_match(src):
    toc_block = re.search(r'<nav class="toc".*?</nav>', src, re.S)
    if not toc_block:
        return False
    toc_targets = set(re.findall(r'href="#([^"]+)"', toc_block.group(0)))
    h2_ids = set(re.findall(r'<h2 id="([^"]+)"', src))
    return toc_targets <= h2_ids and "faq" in toc_targets


check("가이드 6편 이상", len(GUIDES) >= 6, len(GUIDES))
for rel in GUIDES:
    d = parsed[rel]
    text = re.sub(r"\s+", "", "".join(d.article_text))
    check(rel + " 본문 3,500자 이상", len(text) >= 3500, len(text))
    check(rel + " 목차", 'class="toc"' in read(rel))
    check(rel + " FAQ 4개 이상", d.details >= 4, d.details)
    check(rel + " h2 5개 이상", read(rel).count("<h2 id=") >= 5, read(rel).count("<h2 id="))
    check(rel + " 출처", 'class="source-list"' in read(rel))
    check(rel + " 고지", 'class="disclaimer"' in read(rel))
    check(rel + " 계산기 링크", 'calculators/' in read(rel))
    check(rel + " 목차 앵커 일치", toc_ids_match(read(rel)), "TOC와 h2 id 불일치")
    check(rel + " JSON-LD", len(d.jsonld) >= 1)
    for block in d.jsonld:
        try:
            json.loads(block)
            ok = True
        except Exception as e:  # noqa: BLE001
            ok = False
            notes.append("%s JSON-LD 오류: %s" % (rel, e))
        check(rel + " JSON-LD 파싱", ok)
    notes.append("%s 본문 %d자" % (rel, len(text)))

check("가이드 목록 6개 링크", read("guides/index.html").count('class="guide-item"') >= 6)
check("홈 가이드 링크 6개", read("index.html").count('class="guide-item"') >= 6)
check("홈 계산기 카드 4개", read("index.html").count('class="card card-hover calc-card"') >= 4)

# ---------------------------------------------------------------- 8. CSS/JS 위생
css = read("css/style.css")
check("CSS 중괄호 균형", css.count("{") == css.count("}"), "%d/%d" % (css.count("{"), css.count("}")))
check("CSS 잘못된 별표", not re.search(r":\s*[^;{}]*\*\s*;", css))
check("CSS 틸 컬러", "#0d9488" in css)
check("CSS 블루 컬러", "#0284c7" in css)
check("모바일 미디어쿼리", "@media (max-width: 820px)" in css)
check("반응형 그리드", "grid-template-columns" in css)
check("엔진 마커", "calcIndemnity" in read("js/calc-engine.js"))
check("엔진 상한액 2026", "8430000" in read("js/calc-engine.js"))

# ---------------------------------------------------------------- 결과
print("검사 항목: %d개" % checks)
for n in notes:
    print("  · " + n)
if failures:
    print("실패: %d개" % len(failures))
    for f in failures:
        print("  ✗ " + f)
    sys.exit(1)
print("전체 통과 (100%)")
