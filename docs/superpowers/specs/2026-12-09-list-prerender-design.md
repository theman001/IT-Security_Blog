# 글 목록 엣지 프리렌더: 설계 문서

작성: 2026-12-09 / 상태: 구현됨(2026-12-09) / 브랜치: `renewal`
관련: `CLAUDE.md`, `blog-platform` 스킬, `docs/api.md`, `docs/seo-strategy.md`, 글 헤더 프리렌더(`src/lib/post-header.js`, `#post-data`)

## 1. 의도와 이유
- 홈, 섹션(`/tech` `/trends` `/essays`), 카테고리(`/categories/...`) 페이지의 첫 HTML에는 사이트 헤더와 숨김 `<h1>`만 있다. 글 목록은 JS가 `/api`를 호출해 그린다.
- 네이버 Yeti 등 JS를 실행하지 않거나 늦게 실행하는 크롤러가 **글 목록을 링크(`<a href>`)로 서버 HTML에서 바로 읽게** 한다. 네이버 가이드: 링크는 표준 `<a href>`로, Yeti는 JS가 수집되기 전에는 정적 HTML을 먼저 색인한다.
- search-visibility 진단(2026-12-09): 홈·섹션의 "서버 HTML 본문" WARN, `--crawl`에서 링크로 닿지 않는 글 약 40개(고아 페이지).
- 사람에게 보이는 화면은 지금과 같아야 한다.

## 2. 목표 / 비목표 / 실패 조건
- 목표
  1. 홈, 섹션, 카테고리 첫 HTML에 SPA가 그리는 것과 같은 목록 마크업(글 링크 포함)이 들어 있다.
  2. 섹션·카테고리의 "더 보기"가 크롤러가 따라갈 수 있는 링크다. 마지막 글까지 링크로 닿는다.
  3. SPA는 첫 HTML에 넣은 데이터를 써서 `/api`를 다시 부르지 않는다(DB 조회가 두 번 일어나지 않음).
- 비목표
  - 글 본문 프리렌더(B). 무료 플랜 CPU 10ms 때문에 별도 결정(발행 시 렌더링 등).
  - 브리핑 목록, About·개인정보처리방침·문의하기 본문.
  - 목록 화면 디자인 변경, 페이지 번호 UI.
  - 쿼리 최적화(목록 API 약 0.7초의 원인 조사). 별도 작업.
- 실패 조건(동작해도 실패)
  - 첫 화면이 흔들린다(CLS가 지금보다 나빠짐). 모바일 390px, 데스크톱 1280px 모두.
  - DB가 잠깐 실패했을 때 홈·섹션이 500이 되거나, 목록 없는 페이지가 10분 동안 캐시된다.
  - 무료 플랜 CPU 한도(10ms)에 닿는다.
  - 커서 페이지가 제목·설명이 같은 페이지로 대량 색인된다(네이버는 중복 제목을 지적한다).
  - DB 값이 이스케이프 없이 HTML·속성·`<script>`에 들어간다.

## 3. 결정 사항 (사용자가 정한 것)
| 항목 | 결정 |
|---|---|
| 범위 | A(목록)만. B(본문)는 보류 |
| 오래된 글 | (나) "더 보기"를 진짜 링크로: `<a href="?cursor=…">`. JS가 있으면 지금처럼 제자리에 이어 붙임 |
| 구현 방식 | 1번: 마크업 공유 + 엣지 전체 렌더 + 데이터 인라인, SPA가 같은 마크업으로 다시 그림 |
| 성능 | 캐시가 비었을 때 첫 화면이 0.3~0.7초 늦어지는 것을 받아들임(목록이 보이는 시점은 같거나 빨라짐) |
| 플랜 | Cloudflare 무료 플랜 유지 |

## 4. 지금 동작
- 엣지 `functions/_lib/edge-handlers.js` `handleCatchAll`: `/`·섹션은 DB 없이 메타 + 숨김 `<h1>`(`h1()`)만. 카테고리는 `listCategories`로 존재 확인과 메타를 만들고 숨김 `<h1>`.
- `renderShell(..., { mainHtml })`가 `<main id="main">`을 채운다. SPA는 데이터를 받은 뒤 `main.innerHTML`을 통째로 바꾼다(`src/router.js`).
- 홈 `src/pages/home.js` `load()`: `getPosts` 4번(essays 4, 최근 8, tech 3, trends 3) + `getBriefings({limit:1})`. 요청별 실패는 그 블록에 안내 문구(`null`/`undefined` 구분).
- 목록 `src/pages/section.js` `load()`: `getCategories()` + `getPosts({ category: path, limit: 20 })`. "더 보기"는 `<button>`이고 클릭하면 `getPosts({ cursor })` 결과를 이어 붙인다.
- 마크업: `src/components/post-card.js`(`postCardHtml`, `postRowHtml`, `pullQuoteHtml`, `sectionChipHtml`)가 `cards.css`를 import해서 엣지에서 쓸 수 없다. 홈·목록 렌더 함수는 페이지 모듈 안에 있고 `api.js`를 import한다.
- 커서: `functions/_lib/cursor.js` base64url JSON `{date,id}`, `decodeCursor`가 검증. keyset 방식이라 새 글이 올라와도 `?cursor=X`가 가리키는 글 묶음은 그대로다.
- 엣지 캐시 키는 쿼리 포함 URL 전체. 200/301 600초, 404 60초.

## 5. 접근 방식
1. **(채택) 마크업 공유 + 엣지 전체 렌더 + 데이터 인라인.** 글 페이지(`post-header.js` + `#post-data`)와 같은 방식. SPA는 인라인 데이터로 `load()`를 즉시 끝내고 같은 마크업으로 `main`을 바꾼다. 검증된 경로라 새 개념이 없다.
2. 엣지 렌더 + SPA는 다시 그리지 않고 기능만 붙임. 다시 그리는 비용(목록 20줄)은 작은데, 홈·목록의 mount 코드를 "있는 DOM 기준"으로 다시 짜야 해서 범위가 커진다. 탈락.
3. 크롤러용 링크 목록만 따로 넣기. 보이게 하면 SPA 교체 때 CLS, 숨기면 클로킹으로 보일 수 있다. 탈락.

## 6. 설계
### 6.1 공유 마크업 모듈 (순수)
- 엣지와 SPA가 같은 함수로 마크업을 만든다. 순수 모듈 조건: DOM, CSS import, `api.js`, `fetch` 없음. `escape.js`, `urls.js`, `site.js`, `briefing.js`, `src/content/sections.js`만 import.
- 옮길 것
  - `post-card.js`: `cards.css` import를 쓰는 페이지 모듈(`home.js`, `section.js`, `not-found.js` 등)로 옮기고 파일 자체는 순수하게 만든다. 모든 페이지 CSS는 `main.js`에서 정적으로 import되어 한 파일로 묶이므로 화면 변화는 없다(빌드 후 `dist/index.html`의 CSS 한 파일에 `cards.css` 규칙이 있는지 확인).
  - 홈 렌더(`leadHtml`, `briefingBlockHtml`, `recentHtml`, `sectionHtml`, `render()` 본문)와 홈 데이터 가공(`load()`의 essays 첫 글 분리, recent에서 lead 제외 등): 순수 모듈로. `load()`는 "API 응답 5개 -> render 입력"으로 바꾸는 순수 함수와 fetch 부분으로 나눈다. 엣지는 같은 순수 함수에 DB 결과를 넣는다.
  - 목록 렌더(`crumbsHtml`, `chipsHtml`, `treeNode`, `rowsHtml`, `render()` 본문, 섹션 루트 합성 로직): 순수 모듈로. mount(트리 열기, 더 보기)는 페이지 모듈에 남긴다.
- `functions/`가 import할 수 있는 `src/` 목록에 새 모듈과 `src/content/sections.js`를 더한다(CLAUDE.md, 스킬). `functions/_lib/sections.js` 미러는 유지(기존 단위 테스트가 둘을 같게 지킨다).

### 6.2 엣지: 홈 `/`
- `listPosts` 4번 + `listBriefings({limit:1})`를 병렬로 부른다(API와 같은 인자). 결과는 API 응답과 같은 모양(`{items, nextCursor}`, `{items}`).
- 6.1의 순수 함수로 `<main>` 마크업을 만들고, 같은 데이터를 `<script type="application/json" id="home-data">`로 붙인다(`<`는 `<`).
- 숨김 `<h1 class="home-sr">`는 홈 마크업에 이미 있으므로 `h1()` 헬퍼는 실패 시에만 쓴다.

### 6.3 엣지: 섹션 `/<섹션>`, 카테고리 `/categories/<섹션>/<…>`
- `listCategories` + `listPosts({ category: path, limit: 20, cursor })`. 섹션도 `category: '<섹션>'`으로 부른다(SPA와 같은 호출). 카테고리는 지금처럼 `listCategories` 결과로 존재 확인과 메타를 만든다.
- 6.1의 목록 렌더로 `<main>`을 채우고 `<script type="application/json" id="list-data">`로 `{ path, cursor, categories: {items}, posts: {items, nextCursor} }`를 붙인다.
- 보이는 `<h1 class="list-title">`이 마크업에 있으므로 숨김 `<h1>`은 실패 시에만.

### 6.4 SPA가 인라인 데이터를 쓰는 방식
- `api.js`의 `#post-data` 처리와 같다: 부팅 때 한 번 집어서 지우고, 첫 해당 `load()`에서만 쓴다. 목록은 `path`와 `cursor`가 현재 요청과 같을 때만 쓴다(다른 페이지 데이터를 잘못 쓰지 않게).
- 인라인 데이터가 없거나 맞지 않으면 지금처럼 `/api`를 부른다.

### 6.5 "더 보기" 링크
- `<button class="list-more__btn">` 대신 `<a class="list-more__btn" href="<현재 경로>?cursor=<nextCursor>">더 보기</a>`. `data-link` 없음(라우터가 가로채지 않음).
- JS: 클릭을 `preventDefault`하고 지금처럼 `/api/posts?cursor=`로 이어 붙인 뒤 `href`를 다음 커서로 바꾸거나, 더 없으면 상자를 지운다. 로딩·오류·포커스 이동 동작은 지금과 같다. 모양은 버튼과 같게(`list.css`, 토큰만).
- JS가 없으면 링크를 따라 다음 페이지 HTML을 받는다(6.6).

### 6.6 커서 페이지 `/<섹션>?cursor=X`, `/categories/…?cursor=X` (Claude 제안)
- 내용: 그 커서 다음 20개 + 다음 "더 보기" 링크. 머리말(경로, 제목, 설명, 글 수, 칩, 트리)은 첫 페이지와 같다.
- 색인: `<meta name="robots" content="noindex">`(링크는 따라감). canonical은 커서를 포함한 자기 주소. sitemap에 넣지 않는다. 이유: 제목·설명이 첫 페이지와 같아서 색인되면 중복 제목이 된다. 글 자체는 sitemap과 링크로 발견된다.
- 잘못된 커서(`decodeCursor` 실패) -> 404 + noindex. 형식은 맞지만 글이 하나도 없는 커서(글이 지워진 경우 등)도 404 + noindex(빈 200은 soft 404). 커서 외의 쿼리(`?utm_…` 등)는 지금처럼 무시하고 첫 페이지.
- SPA로 커서 주소에 바로 들어온 경우: `load(params, searchParams)`에서 `cursor`를 읽어 같은 목록을 그린다. API 400(잘못된 커서)은 not-found 화면.
- 홈은 커서를 쓰지 않는다(`/?cursor=` 무시).

### 6.7 DB 실패 시 (Claude 제안)
- 홈·섹션: 쿼리 하나라도 실패하면 **지금의 응답**(메타 + 숨김 `<h1>`, 인라인 데이터 없음)을 200으로 보내되 `Cache-Control: no-store`로 엣지 캐시에 저장하지 않는다. SPA가 직접 `/api`를 불러 다시 시도한다. 부분 렌더는 하지 않는다(단순하게).
- 카테고리: 지금처럼(DB가 있어야 존재 여부를 알 수 있으므로 실패하면 500 셸, no-store).

### 6.8 데스크톱 카테고리 트리 (주의)
- 트리는 `<details class="cat-nav">`이고 지금은 mount가 데스크톱(`min-width: 64em`)에서 `open`을 켠다. 엣지 HTML의 `details`는 닫혀 있으므로, 그대로 두면 데스크톱 첫 화면에서 사이드바가 비었다가 JS 뒤에 나타난다.
- 요구: 데스크톱 첫 화면에서 트리가 보이고 모바일은 지금처럼 접혀 있다. 후보: `details` 바로 뒤의 짧은 인라인 스크립트로 첫 페인트 전에 `open`을 맞추는 방법(`index.html`의 테마 스크립트와 같은 방식). CSS(`::details-content`)는 브라우저 지원을 확인해야 한다. 구현자가 정하되 CLS·시각 확인 필수.

### 6.9 성능과 CPU
- DB 대기는 CPU 시간에 들어가지 않는다. 템플릿 문자열로 20줄 남짓 만드는 비용은 1ms 미만으로 예상. 구현 후 `wrangler pages dev`에서 대략 확인.
- 캐시 미스 때 HTML은 쿼리 중 가장 느린 것만큼 늦다(병렬). 캐시 적중 때는 목록이 지금보다 빨리 보인다.

## 7. 보안
- 공유 모듈은 지금처럼 모든 DB 필드를 `escapeHtml`로 처리한다(제목, 요약, 날짜, 카테고리 이름·경로, 태그, 슬러그). `href`는 `postHref`/`categoryHref`(세그먼트 인코딩) 후 이스케이프.
- 커서는 `decodeCursor`로 검증한 것만 쓰고, 링크에 넣을 때도 `encodeURIComponent` + 속성 이스케이프.
- 인라인 JSON은 `JSON.stringify` 후 `<`를 `<`로(`inlineData`와 같은 함수 재사용).

## 8. 테스트와 검증
- 단위(`tests/unit/edge.test.js`, 가짜 HTMLRewriter): 홈·섹션·카테고리·커서 페이지의 `main`에 글 링크와 인라인 데이터, 커서 페이지 noindex와 canonical, 잘못된 커서 404, DB 실패 시 숨김 `<h1>` + no-store, 이스케이프(`<`, `"`가 든 제목·카테고리), 인라인 JSON `</script>` 탈출 불가.
- 공유 모듈 단위 테스트: 같은 입력에 SPA 렌더와 엣지 렌더가 같은 문자열(한 함수라 자명하지만 홈 데이터 가공 함수는 테스트).
- e2e(`tests/e2e`, API 목): "더 보기"가 링크이고 클릭 시 제자리 추가, 인라인 데이터가 있으면 `/api` 요청을 하지 않음, JS 끈 컨텍스트에서 링크로 다음 페이지 이동(가능하면).
- `npm run test:edge`(실제 DB): JS 없이 받은 `/`, `/trends`, 카테고리 HTML에 `/posts/` 링크가 있고, 커서 링크가 200 + noindex + 글 링크를 돌려준다.
- 프리뷰: CLS(모바일·데스크톱, 운영과 비교), Lighthouse 모바일(Perf ≥ 90), search-visibility `--crawl`에서 고아 페이지가 거의 0, 데스크톱 트리 첫 화면 확인.

## 9. 문서
CLAUDE.md(엣지 SEO 설명, functions import 허용 목록), blog-platform 스킬, `docs/api.md`(엣지 라우트: 목록 프리렌더, `?cursor`), `docs/seo-strategy.md`(8번 JS 전용 항목, 파일 지도).

## 10. 구현자에게 맡기는 것
- 새 순수 모듈의 이름과 위치(`src/lib/` 권장), 홈 데이터 가공 함수의 경계.
- 인라인 JSON의 정확한 키 이름(위 모양을 지키는 범위에서).
- 카테고리 페이지에서 `listCategories`와 `listPosts`를 병렬로 부를지.
- 6.8 트리 첫 페인트 방법.
- 테스트 파일 구성.
