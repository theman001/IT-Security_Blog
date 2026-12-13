# SEO, 검색 등록, 캐시 퍼지

> 전체 전략과 구현 파일 지도는 [seo-strategy.md](seo-strategy.md). 이 문서는 검색엔진 등록, 캐시 퍼지, Lighthouse 측정 절차를 다룬다.

모든 HTML 경로는 엣지(Pages Functions + `HTMLRewriter`)가 `index.html` 셸의 head를 바꿔 내보낸다. 동작은 `functions/_lib/{seo,shell,edge-handlers}.js`, 라우트별 응답은 [api.md](api.md#엣지-라우트-비api).

## 1. 검색엔진 등록
> 주의: 아래 외부 서비스(네이버, Google, Cloudflare)의 메뉴·화면 이름과 경로는 일반 지식으로 적은 것이며 이 환경에서 직접 확인하지 못했다. 서비스 개편으로 달라질 수 있으니 실제 화면에서 확인한다.

### 네이버 서치어드바이저
0. **현재 상태**: 소유확인 토큰이 `index.html`의 `<head>`에 직접 들어 있다(`<meta name="naver-site-verification" content="ed69e7e7…">`). 모든 HTML 응답(글, 404 포함)에 나가므로 환경변수는 설정하지 않는다(설정하면 같은 태그가 두 번 나간다). 토큰을 바꾸려면 `index.html`의 `content` 값을 고친다. 아래 1~2는 환경변수 방식으로 바꾸고 싶을 때의 절차이고, 그때는 `index.html`의 태그를 지운다.
1. Cloudflare Pages -> Settings -> Environment variables에 `NAVER_SITE_VERIFICATION`을 **Production과 Preview 모두** 추가한다. 값은 아래 3단계에서 받는 토큰(`content="..."`의 값만, 따옴표·태그 제외). 다음 배포부터 적용되므로 저장 후 재배포한다.
2. 동작 방식: 값이 비어 있지 않으면 엣지가 모든 HTML 응답(404/500 포함)의 `</head>` 앞에 `<meta name="naver-site-verification" content="<값>">`을 넣는다(값은 속성 이스케이프, 앞뒤 공백 제거). 비어 있으면 아무것도 넣지 않는다.
3. https://searchadvisor.naver.com 로그인 -> 웹마스터 도구 -> 사이트 등록 -> 운영 URL(`SITE_URL`과 같은 주소) 입력 -> 소유확인에서 **HTML 태그**를 고르고 표시되는 `content` 값을 1단계에 넣는다.
4. 재배포 후 `curl -s https://<운영 도메인>/ | grep naver-site-verification`로 태그를 확인하고, 서치어드바이저에서 "소유확인"을 누른다.
5. 요청 -> 사이트맵 제출에 `https://<운영 도메인>/sitemap.xml`, 요청 -> RSS 제출에 `https://<운영 도메인>/rss.xml`을 제출한다. (`robots.txt`에도 sitemap 위치가 있다.) 새 글 색인을 빨리 받으려면 요청 -> 웹 페이지 수집에서 URL을 넣는다.

### Google Search Console
1. https://search.google.com/search-console -> 속성 추가. 소유 확인은 **도메인 속성 + DNS TXT 레코드**가 가장 간단하다(Cloudflare DNS에 TXT 추가). HTML 태그 방식은 이 레포에 주입 코드가 없다.
2. 소유 확인 후 Sitemaps에 `sitemap.xml`을 제출한다. `rss.xml`은 별도 제출 없이 `<link rel="alternate">`로 노출된다.

## 2. 캐시 퍼지
HTML, API, sitemap/rss는 Workers Cache API 래퍼(`functions/_lib/cache.js`)가 엣지에 10분(404/301 일부는 60초) 보관한다(`s-maxage`만으로는 Function 응답이 캐시되지 않는다). 그래서 글을 sync한 뒤 최대 10분 동안 옛 내용이 보일 수 있다. 브라우저에는 `stale-while-revalidate=60`만 나간다. 동작 규칙은 [api.md](api.md#엣지-캐시). 정적 `/assets/*`는 해시 파일명 + `immutable`이라 퍼지할 필요가 없다.

대시보드(메뉴 이름은 확인 필요): Cloudflare -> 해당 도메인(Zone) -> Caching -> Configuration -> Purge Cache -> **Custom Purge**(URL 목록) 또는 **Purge Everything**. 글 하나를 고쳤다면 `/posts/<slug>`(퍼센트 인코딩된 전체 URL), `/`, 해당 섹션(`/tech` 등), 글이 속한 카테고리(`/categories/<경로>`, 첫 HTML에 목록이 들어 있다)와 `?cursor=` 페이지(글을 지우거나 이름을 바꿨다면 해당 목록의 `?cursor=` URL도 대상이라 Purge Everything이 낫다), `/sitemap.xml`, `/rss.xml`, `/api/posts?...`가 대상이다. 다 모르겠으면 Purge Everything.

API (placeholder를 직접 채운다. 토큰은 Zone > Cache Purge 권한만, 저장소·로그에 남기지 않는다):
```bash
curl -X POST "https://api.cloudflare.com/client/v4/zones/<ZONE_ID>/purge_cache" \
  -H "Authorization: Bearer <API_TOKEN>" -H "Content-Type: application/json" \
  --data '{"files":["https://<운영 도메인>/","https://<운영 도메인>/sitemap.xml"]}'   # 전체는 '{"purge_everything":true}'
```
Cache API 항목은 Zone(커스텀 도메인)의 Purge Cache로 지워진다(확인 필요: 대시보드/API 동작은 이 환경에서 검증하지 못했다). `*.pages.dev` 주소가 위 방법으로 퍼지되는지, 애초에 거기서 Cache API가 동작하는지는 **확인하지 못했다**(확인 필요). 퍼지가 안 되면 최대 10분(404는 60초)을 기다린다.

캐시 동작 확인(두 번 연속 실행, 첫 응답 `MISS` 다음 `HIT`; `*.pages.dev`에서 항상 `MISS`면 그 호스트에서는 Cache API가 동작하지 않는 것이다):
```bash
curl -sI https://<운영 도메인>/tech | grep -i -E 'x-edge-cache|cf-cache-status|age'
```

## 3. 페이지 종류별 엣지 주입
공통: `<title>`, `meta description`, `link rel=canonical`, `og:*`, `twitter:*`를 셸의 기본값 대신 넣는다(기존 태그는 제거). 모든 값은 이스케이프되며 origin은 `SITE_URL`이다. `og:image`는 모든 페이지가 기본 공유 이미지 `<origin>/og-default.png`(1200x630)이고 `twitter:card`는 `summary_large_image`다.

| 페이지 | title | description | og:type | JSON-LD |
|---|---|---|---|---|
| `/` | `TheMan의 Patch Notes - IT Security Blog` | 사이트 기본 설명 | website | `WebSite`(name, alternateName `TheMan's Patch Notes`) |
| `/about` | `About - TheMan의 Patch Notes` | 소개 문구 | website | 없음 |
| `/privacy` | `개인정보처리방침 - TheMan의 Patch Notes` | 방침 소개 문구 | website | 없음 |
| `/tech` `/trends` `/essays` | `<섹션 제목> - TheMan의 Patch Notes` | 섹션 설명(`functions/_lib/sections.js`) | website | 없음 |
| `/categories/<섹션>/<하위>` | `<카테고리명> - TheMan의 Patch Notes` | 사이트 기본 설명 | website | 없음 |
| `/posts/<slug>` | `<글 제목>`(접미사 없음) | 글 `description`, 없으면 본문 앞부분 요약 | article (+`article:published_time`) | `BlogPosting`: headline, datePublished, dateModified(=수정일, 없으면 글 날짜), description, url, mainEntityOfPage, author(Person, url `/about`, sameAs GitHub), keywords(태그), articleSection; + `BreadcrumbList` |
| `/briefing`, `/briefing/<날짜>` | `<M>월 <D>일 보안 브리핑 - TheMan의 Patch Notes` | 고정 문구(국내외 보안 뉴스, 보안 공지, 취약점, 랜섬웨어 동향 브리핑) | website | 없음. **항상 `<meta name="robots" content="noindex">`** |
| 404 / 500 | 셸 기본값 | 셸 기본값 | - | 없음. `<meta name="robots" content="noindex">` 추가 |

글 페이지는 추가로 글 헤더를 프리렌더하고 API 페이로드를 인라인한다(LCP와 요청 수 개선). JSON-LD의 `<`는 `\u003c`로 이스케이프된다.

### 브리핑 noindex 정책
브리핑(`/briefing*`)은 자동 생성된 AI 요약이라 검색에 내보내지 않는다(사이트 품질 평가 보호). HTML은 항상 noindex, sitemap/RSS에는 넣지 않는다(`reports`만 읽으므로 자동으로 빠지고 테스트로 고정). **robots.txt로 막지 않는다**: 막으면 크롤러가 페이지를 읽지 못해 noindex를 볼 수 없다. 운영: [briefing-repo.md](briefing-repo.md).

## 3-1. SEO 한계
글 본문과 /about·/privacy·/contact 본문은 2026-12-09부터 엣지가 렌더해 첫 HTML의 `<article data-prerendered>`에 넣는다([seo-strategy.md](seo-strategy.md) 2절 "서버 HTML 본문"). 그래서 JS를 실행하지 않는 크롤러도 본문을 본다. 원시 HTML, 주소·대체 텍스트·제목 속성의 특이한 문자 참조, DOMPurify가 고쳐 쓸 속성 값(`-->`, `</title>` 같은 값)이 있는 글은 렌더하지 않고 빈 `<article>`을 보내 클라이언트가 예전처럼 그린다(그 글은 JSON `#post-data`만 있음). 브리핑은 항상 noindex라 클라이언트에서만 그린다.

## 4. llms.txt (선택, 미구현)
LLM 크롤러용 안내 파일은 아직 없다. 추가하려면 `public/llms.txt`에 사이트 설명과 주요 URL(`/sitemap.xml`, `/rss.xml`, 섹션 3개)을 적으면 된다. 확장자가 있는 경로는 catch-all이 정적 파일로 서빙하므로(HTML이 아니면 그대로 반환) 다른 설정은 필요 없다. 글 목록까지 자동으로 넣으려면 `functions/rss.xml.js`처럼 `functions/llms.txt.js`를 만들어 `listPosts`로 생성한다. 검색 노출에 직접적인 효과는 확인되지 않았으니 필요할 때만 한다.

## 5. SITE_URL
- **Production에서 필수**: canonical, sitemap, RSS, og:url, 파비콘 링크가 모두 이 값을 쓴다(`robots.txt`의 Sitemap 주소는 정적 파일에 고정). 형식 `https://<운영 도메인>` (끝 슬래시는 제거됨).
- 비어 있으면 요청 host를 쓴다. 그러면 `<프로젝트>.pages.dev`, 브랜치 프리뷰, 커스텀 도메인이 같은 글을 각자의 canonical로 내보내 **중복 색인** 위험이 있다. 운영 값을 설정하면 어느 호스트로 접근해도 canonical은 운영 주소를 가리킨다.
- Preview에는 비워도 된다(프리뷰는 자기 host 기준). 값을 바꾸면 다음 배포부터 적용된다.

## 6. Lighthouse (프리뷰 `renewal.it-security-blog.pages.dev`, 2026-12-08, 모바일 기본 설정, 색상 개편 후)
| 페이지 | Perf | A11y | BP | SEO | TBT | LCP | CLS |
|---|---|---|---|---|---|---|---|
| `/` | 99 | 100 | 100 | 66* | 127ms | 1.0s | 0 |
| `/tech` | 100 | 100 | 100 | 66* | 88ms | 1.0s | 0 |
| `/trends` | 97 | 100 | 100 | 66* | 208ms | 1.1s | 0 |
| `/essays` | 100 | 100 | 100 | 66* | 43ms | 1.1s | 0.022 |
| `/briefing` | 94 | 100 | 100 | 66* | 285ms | 0.9s | 0 |
| `/about` | 99 | 100 | 100 | 66* | 136ms | 1.2s | 0.021 |
| 기술 글 `/posts/tech/security/usb2shell` | 96 | 100 | 100 | 69* | 216ms | 0.9s | 0.019 |
| 사유 글 `/posts/essays/alignment-without-control` | 99 | 100 | 100 | 66* | 100ms | 0.9s | 0.016 |
| 동향 글 `/posts/trends/software/bento-take-software-apart` | 99 | 100 | 100 | 69* | 118ms | 0.9s | 0.058 |

\* SEO 감점은 모든 페이지에서 `is-crawlable` 하나뿐이다: 프리뷰 호스트(`*.pages.dev`)는 일부러 `X-Robots-Tag: noindex`를 보낸다(`functions/_middleware.js`). 운영 도메인에서는 이 감사가 통과한다. 긴 글의 TBT는 실행마다 편차가 크다(usb2shell 글 4회: 122~461ms). 프리뷰 호스트 기준 값이라 운영에서는 달라질 수 있다.

2026-12-09 본문 렌더 분할(`docs/seo-strategy.md` 성능 표) 뒤 같은 조건 3회씩: usb2shell TBT 102/152/332ms, 성능 99/98/93(이전 164/209/393ms, 98/97/90); `/briefing` TBT 147/124/357ms, 성능 99/99/92(이전 300/257/446ms, 94/95/89). LCP 약 0.9s, CLS 0, 접근성·권장사항 100 그대로.

2026-12-10 UI v2 뒤 로컬 측정(`wrangler pages dev`, 모바일 기본 설정, 같은 기계에서 v2 이전 빌드와 3회씩 비교; 프리뷰 재측정 전 참고값): 홈 성능 97~100(이전 97~100), `/briefing` 95~96(이전 94~95), 기술 글 99~100, 사유 글 98, `/about`·`/tech` 100. 접근성·권장사항 100, SEO 100(브리핑은 noindex라 66). v2 피드가 홈의 첫 레이아웃을 두 배로 늘려 TBT가 올랐던 것은 화면 밖 날짜 묶음과 브리핑 영역 안 블록의 `content-visibility: auto`로 되돌렸다.

2026-12-10 UI v2 미리보기(배포 bf24f0c, 모바일 기본 설정, 2회): 홈 95/99, `/tech` 99/94, `/trends` 99/99, `/essays` 100/100, `/briefing` 94/95, `/about` 100/100, 기술 글 100/99, 사유 글 97/99, 동향 글 96/98. TBT 10~280ms, LCP 0.9~1.3s, CLS 0~0.02. 접근성 100(브리핑만 96: 화면 밖으로 건너뛴 취약점 공급사 목록이 작은 추정 높이 밖으로 넘쳐 푸터 링크와 겹친 것으로 계산된 target-size, cac7d98에서 목록 줄 수로 추정 높이를 정해 로컬 100), 권장사항 100, SEO 66/69(미리보기 noindex).

수정 배포(64fa613) 뒤 `/briefing` 5회(엣지 캐시를 피하려고 `?v=` 쿼리): 접근성 100(5회 모두), 성능 92/96/84/91/95(중앙값 92, TBT 210~620ms), LCP 1.0~1.5s, CLS 0~0.014.

2026-12-14 시안 A(UI v3) 뒤 로컬 측정(`wrangler pages dev`, 모바일 기본 설정, 2회; `/briefing`은 5회): 홈 100/98, `/tech` 96/95, `/categories/tech/security` 97/97, 기술 글 97/97, 동향 글 96/96, 사유 글 95/89, `/briefing` 87/93/93/93/87(중앙값 93, TBT 290~530ms), `/about` 100, `/privacy` 97, `/contact` 100. CLS 0~0.05, 권장사항 100. 접근성 95~96(`/tech`는 100): 감점은 `color-contrast` 하나이고, 걸린 글자는 모두 하늘색 글씨 `--color-link`(라이트 `#6CC0EE`, 1.84~2.02:1)다. 소유자가 고른 값이라 예외로 둔다(`DESIGN.md` 1, CLAUDE.md DoD). 브리핑 뉴스 항목은 하나씩 화면 밖 건너뛰기를 해서(`article.css`) 웹폰트 교체 때 모든 항목을 다시 배치하던 긴 작업을 없앴다.

2026-12-14 시안 A 미리보기(배포 448a57d, 모바일 기본 설정, 2회; `/briefing`은 5회): 홈 97/99, `/tech` 99/95, `/trends` 97/97, `/essays` 100/100, `/categories/tech/security` 99/99, `/briefing` 89/96/96/93/98(중앙값 96), `/about` 99/100, `/privacy`·`/contact` 100/100, 기술 글 97/98, 동향 글 99/97, 사유 글 95/97. TBT 5~325ms, LCP 0.9~1.6s, 권장사항 100, SEO 66/69(미리보기 noindex의 `is-crawlable`만). 접근성 95~96(`/tech`·`/trends`·`/essays` 100): 감점은 하늘색 글씨 `color-contrast`(1.84~2.02:1, 소유자 예외)뿐이다. CLS 0~0.029, 단 `/briefing` 1회차만 0.149: 그 회차에서 `markdown` 조각(marked + DOMPurify)이 1.8초 걸려 첫 렌더가 `main.js`의 푸터 대기 상한 1.5초를 넘겼고, 먼저 보인 푸터가 본문에 밀려 내려갔다(다른 회차 조각 0.15~0.21초). v2부터 있던 상한의 동작이다. 소유자 결정(2026-12-14)으로 상한을 없앴다: 이제 푸터는 첫 렌더(실패하면 오류 화면)가 끝난 뒤에만 보인다.

재측정 (Lighthouse 기본값이 모바일 에뮬레이션 + 스로틀링):
```bash
npx lighthouse "https://<URL>/" --only-categories=performance,accessibility,best-practices,seo \
  --output=html --output-path=./lh-home.html --chrome-flags="--headless=new"
```
URL을 홈, `/tech`, `/about`, 실제 글(`/posts/...`)로 바꿔 각각 측정한다. 한 번의 점수는 편차가 있으니 3회 정도 보고 중앙값을 쓴다.

## 7. robots.txt: Cloudflare 관리형 규칙
`public/robots.txt`(정적 파일, 2026-12-09부터)의 내용은 `User-agent: *` / `Allow: /` + `Sitemap: https://blog.taeuk.site/sitemap.xml`뿐이다(모두 허용). 규칙을 바꾸려면 이 파일을 고쳐 배포한다. `/api`와 `/briefing`은 막지 않는다(`/api`는 구글이 SPA를 렌더링할 때 필요하고, `/briefing`을 막으면 크롤러가 noindex를 못 읽는다). 그런데 운영 도메인(`blog.taeuk.site`)의 `/robots.txt`를 받아 보면(2026-11-28 확인) **앞쪽에 Cloudflare가 자동으로 붙인 규칙**이 있다: `Content-Signal: search=yes,ai-train=no,use=reference`, 그리고 Amazonbot, Applebot-Extended, Bytespider, CCBot, ClaudeBot, GPTBot, Google-Extended, anthropic-ai, cohere-ai, meta-externalagent, GoogleOther, Baiduspider, PetalBot 등의 `Disallow: /`. Google 검색과 네이버 검색 봇은 막히지 않는다. 이 규칙은 이 저장소의 코드가 아니라 Cloudflare 설정이다.

모두 허용하려면 Cloudflare 대시보드에서 해당 도메인의 **관리형 robots.txt(AI 크롤러에 robots.txt로 지시하기)** 와 **AI 봇 차단** 옵션을 끈다. 메뉴 이름과 위치(Security/Bots 쪽으로 알고 있음)는 이 환경에서 확인하지 못했으니 화면에서 찾는다. 두 가지는 별개다: robots.txt 문구를 없애도 **AI 봇 차단(실제 차단)** 이 켜져 있으면 봇은 계속 막힌다.

끈 뒤 확인(엣지 캐시 때문에 최대 10분 걸리므로 `no-cache`로 갱신):
```bash
curl -s -H "Cache-Control: no-cache" https://<운영 도메인>/robots.txt | grep -c "Disallow"   # 0이면 관리형 규칙이 없다
```
허용하면 AI 학습용 크롤러(GPTBot, ClaudeBot, Google-Extended 등)도 글을 수집할 수 있다. 검색 노출에는 필요하지 않으니, 허용 범위는 의도에 맞게 정한다.

