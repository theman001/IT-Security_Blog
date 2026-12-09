# 글 목록 엣지 프리렌더 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 홈·섹션·카테고리 첫 HTML에 SPA와 같은 글 목록 마크업(글 링크)과 그 데이터를 넣고, "더 보기"를 크롤러가 따라갈 수 있는 링크로 바꾼다.

**Architecture:** 목록 마크업과 데이터 가공을 순수 모듈(`src/lib/home-view.js`, `src/lib/list-view.js`, 순수화한 `src/components/post-card.js`)로 옮겨 엣지와 SPA가 같은 함수를 쓴다. 엣지는 기존 쿼리로 `<main>`을 채우고 데이터를 `<script type="application/json">`로 붙이며, SPA는 그 데이터를 한 번 써서 같은 마크업으로 다시 그린다(글 페이지의 `post-header.js` + `#post-data` 방식).

**Tech Stack:** Vanilla JS ES modules, Cloudflare Pages Functions + HTMLRewriter, Neon(`app_reader`, SELECT만), node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-list-prerender-design.md`

## Global Constraints
- 브랜치 `renewal`만. `main`에 커밋·푸시 금지.
- DB: 스키마·쓰기·권한 변경 없음. 새 SQL 없음(`listPosts`, `listCategories`, `listBriefings` 재사용).
- 순수 모듈(엣지가 import): DOM, CSS import, `api.js`, `fetch` 금지. import는 `escape.js`, `urls.js`, `site.js`, `briefing.js`, `src/content/sections.js`, 순수 컴포넌트만.
- 모든 DB 필드는 `escapeHtml`, 인라인 JSON은 `<` -> `<`(`edge-handlers.js` `inlineData` 재사용).
- 목록 한 페이지 20개(`LIST_LIMIT = 20`), 데스크톱 기준 `(min-width: 64em)`.
- 커서 페이지: `<meta name="robots" content="noindex">`, canonical = `<자기 경로>?cursor=<커서>`, sitemap 제외. 잘못된 커서·빈 커서 페이지는 404 + noindex.
- DB 실패: 홈·섹션은 지금 응답(메타 + 숨김 `<h1>`, 인라인 데이터 없음) 200 + `Cache-Control: no-store`. 카테고리는 지금처럼 500 셸.
- 색·간격·반경·글꼴은 토큰만(`npm run lint:tokens`).
- 완료 전 검증: `npm run test:unit`, `npx playwright test`, `npm run test:edge`, `npm run lint:tokens`, `npm run check:bundle`, 프리뷰 확인.

## Review Focus
- 제목·요약·카테고리 이름에 `<`, `"`, `&`가 든 글: 엣지 HTML과 인라인 JSON 어디서도 태그·속성 탈출이 없어야 한다 -> Task 4, 5 단위 테스트.
- 섹션에 DB 카테고리 행이 없는 경우(폴더 없음): 엣지도 SPA처럼 루트를 합성해 200과 빈 목록 문구를 보여야 한다 -> Task 1(`listModel`), Task 5 단위 테스트.
- 첫 HTML의 인라인 데이터가 다른 페이지 것일 때(뒤로 가기 등): SPA는 경로·커서가 맞을 때만 쓰고 아니면 `/api`를 부른다 -> Task 3 e2e.
- 커서 페이지에 JS로 들어온 사람이 "더 보기"를 누르면 그 다음 글이 이어 붙어야 한다(첫 페이지로 돌아가지 않음) -> Task 2 e2e.
- 데스크톱에서 카테고리 트리가 첫 화면에 보이고, 모바일은 접힌 채로 첫 화면이 흔들리지 않아야 한다 -> Task 5 단위 테스트 + Task 6 프리뷰 측정.

---

### Task 1: 순수 마크업 모듈로 분리 (동작 변화 없음)

**Files:**
- Modify: `src/components/post-card.js` (`cards.css` import 제거)
- Modify: `src/pages/home.js`, `src/pages/section.js`, `src/pages/not-found.js` (`import '../styles/cards.css'` 추가, 렌더 함수는 새 모듈에서 import)
- Create: `src/lib/home-view.js`, `src/lib/list-view.js`
- Test: `tests/unit/views.test.js`

**Interfaces:**
- Produces (`src/lib/home-view.js`):
  - `HOME_QUERIES = { essays: { section: 'essays', limit: 4 }, recent: { limit: 8 }, tech: { section: 'tech', limit: 3 }, trends: { section: 'trends', limit: 3 } }`, `HOME_BRIEFINGS_LIMIT = 1`
  - `homeModel({ essays, recent, tech, trends, briefings }) -> { lead, briefing, recent, sections }`: 각 입력은 `Item[] | null`(null = 그 요청 실패), `briefings`는 `[{date}] | null`. 현재 `home.js load()`의 가공(lead = essays[0], recent에서 lead 제외 후 5개, sections = [tech, trends, essays.slice(1)], undefined/null 구분)을 그대로.
  - `homeHtml(model) -> string`: 현재 `home.js render()`의 `html` 그대로(숨김 `<h1 class="home-sr">` 포함).
- Produces (`src/lib/list-view.js`):
  - `LIST_LIMIT = 20`, `LIST_DESKTOP = '(min-width: 64em)'`
  - `listModel(path, categories, posts) -> { notFound: true } | { cat, byPath, cats, posts }`: `categories`는 `Category[]`(API `items`), `posts`는 `{ items, nextCursor }`. 섹션 루트 합성 포함(현재 `section.js load()` 뒷부분).
  - `listView(model) -> { title, html }`: 현재 `section.js render()` 그대로(notFound 처리는 페이지 모듈에 남김).
  - `rowsHtml(items) -> string`
- `home.js`/`section.js`의 `load()`는 fetch 후 위 함수를 부르고, `render`/`mount`/`unmount`는 동작이 같다.

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/unit/views.test.js`
  - `views: modules import under node (no DOM, no CSS)`: 세 모듈을 동적 import해서 예외가 없다.
  - `homeModel: lead split, recent excludes lead (max 5), undefined vs null`: essays `[e1,e2,e3]`, recent `[e1,r1..r6]` -> `lead.slug === e1.slug`, `recent` 5개이고 e1 없음, `sections[2]`가 `[e2,e3]`. essays `null` -> `lead === undefined`, `sections[2] === null`. essays `[]` -> `lead === null`. briefings `null` -> `briefing === undefined`.
  - `listModel: section with no DB row is synthesized`: `listModel('essays', [], { items: [], nextCursor: null })`가 notFound가 아니고 `cat.name === '사유'`. `listModel('nope', [], …)`과 `listModel('tech/x', [{path:'tech',…}], …)`은 `{ notFound: true }`.
  - `listView escapes category names and titles`: 이름 `Web <x>`, 제목 `a"<b>` -> html에 `Web &lt;x&gt;`, `a&quot;&lt;b&gt;`가 있고 `<x>` 원문은 없다.
- [ ] **Step 2: 실행해서 실패 확인** — `node --test tests/unit/views.test.js`, Expected: 모듈 없음으로 FAIL
- [ ] **Step 3: 두 모듈을 만들고 페이지 모듈이 쓰도록 옮긴다.** 마크업 문자열은 한 글자도 바꾸지 않는다.
- [ ] **Step 4: 통과 확인** — `npm run test:unit` 전부 PASS, `npx playwright test tests/e2e/home.spec.js tests/e2e/section.spec.js` PASS, `npm run build` 후 `dist/index.html`이 링크하는 CSS 한 파일에 `.post-card` 규칙이 있다.
- [ ] **Step 5: 커밋** — `refactor(views): home and list markup in pure modules the edge can import`

### Task 2: "더 보기"를 링크로 + 커서 주소를 SPA가 읽음

**Files:**
- Modify: `src/lib/list-view.js` (더 보기 마크업), `src/pages/section.js` (`load(params, searchParams)`에서 `cursor`, mount 클릭 처리), `src/styles/list.css` (`.list-more__btn` 링크 모양, `:disabled` -> `[aria-disabled="true"]`)
- Test: `tests/e2e/section.spec.js`, `tests/unit/views.test.js`

**Interfaces:**
- Consumes: Task 1 `listModel`, `listView`, `rowsHtml`.
- Produces: `moreHref(catPath, nextCursor) -> string` = `categoryHref(catPath) + '?cursor=' + encodeURIComponent(nextCursor)` (`list-view.js`). `listView(model)`는 `model.posts.nextCursor`가 있으면 `<div class="list-more"><a class="list-more__btn" href="${e(moreHref(...))}">더 보기</a></div>`를 낸다(`data-link` 없음).
- `section.js load(params, searchParams)`: `cursor = searchParams?.get('cursor') || undefined`, `getPosts({ category: path, limit: LIST_LIMIT, cursor })`. API 400이면 `{ notFound: true }`.

- [ ] **Step 1: 테스트를 바꾸고 추가한다** — `tests/e2e/section.spec.js`의 `getByRole('button', { name: '더 보기' | '다시 시도' })` 세 테스트를 `getByRole('link', …)`로. 진행 중 상태는 `aria-disabled="true"`와 `aria-busy="true"`로 확인(기존 `toBeEnabled` 대신 `not.toHaveAttribute('aria-disabled', 'true')`). 추가:
  - `더 보기 is a crawlable link to ?cursor= of the current list`: `href === '/categories/tech/security/reversing?cursor=20'`(mock의 nextCursor `'20'`).
  - `landing on ?cursor= lists the posts after it and keeps paging`: `/categories/tech/security/reversing?cursor=20`로 이동 -> mock 호출에 `cursor: '20'`, 행 5개, 클릭 후 다음 커서로 이어 붙음(45개 픽스처로 20 -> 40 확인).
  - `views.test.js` `moreHref encodes the cursor and the path`: `moreHref('tech', 'a+b/c')` -> `/tech?cursor=a%2Bb%2Fc`, `moreHref('tech/a b', 'x')` -> `/categories/tech/a%20b?cursor=x`.
- [ ] **Step 2: 실패 확인** — `npx playwright test tests/e2e/section.spec.js`, Expected: 링크 역할 테스트 FAIL
- [ ] **Step 3: 구현** — 클릭은 `preventDefault`, 진행 중에는 `aria-disabled`/`aria-busy`를 켜고 추가 클릭 무시, 성공하면 `href`를 다음 커서로 바꾸고 없으면 상자를 지운다. 문구·포커스 이동·오류 문구는 지금과 같다. CSS: `display: inline-flex; align-items: center; text-decoration: none`(토큰만).
- [ ] **Step 4: 통과 확인** — `npx playwright test` 전부, `npm run lint:tokens`
- [ ] **Step 5: 커밋** — `feat(list): 더 보기 is a ?cursor= link crawlers can follow; SPA reads the cursor`

### Task 3: SPA가 인라인 데이터를 한 번 사용

**Files:**
- Modify: `src/lib/api.js`, `src/pages/home.js`, `src/pages/section.js`
- Test: `tests/e2e/home.spec.js`, `tests/e2e/section.spec.js`

**Interfaces:**
- Consumes: Task 1 `HOME_QUERIES`, `HOME_BRIEFINGS_LIMIT`, `LIST_LIMIT`.
- Produces (`api.js`, 엣지 Task 4·5가 이 모양으로 넣는다):
  - `#home-data` JSON: `{ essays, recent, tech, trends, briefings }`, 각 `Item[]`(briefings는 `[{date}]`). `getHomeData() -> Promise<{ essays, recent, tech, trends, briefings }>`: 인라인이 있으면 그것(부팅 때 한 번 집고 요소 제거, 처음 한 번만), 없으면 지금처럼 요청 5개(요청별 실패는 `null`).
  - `#list-data` JSON: `{ path, cursor, categories: Category[], posts: { items, nextCursor } }`(`cursor`는 없으면 `null`). `getListData(path, cursor) -> Promise<{ categories, posts }>`: 인라인의 `path`·`cursor`가 같을 때만 사용, 아니면 `getCategories()` + `getPosts({ category: path, limit: LIST_LIMIT, cursor })`(실패는 지금처럼 throw).
  - 잘못된 JSON이면 무시하고 요청한다(`takeInlinePost`와 같은 처리).

- [ ] **Step 1: 실패하는 e2e 작성** — 문서 요청을 `page.route`로 가로채 `route.fetch()` 응답의 `</main>` 앞에 인라인 스크립트를 넣는 헬퍼(`mock-api.js`에 `injectInline(page, path, id, data)`).
  - `home: inline #home-data renders without /api/posts or /api/briefings requests`: 요청 기록이 비어 있고 카드가 그려진다.
  - `list: inline #list-data for the same path is used once; another path ignores it`: `/tech`에 `path:'tech'` 데이터 -> `/api` 요청 0. `/trends`에 `path:'tech'` 데이터 -> `/api/posts?category=trends` 요청 발생.
  - `inline data with "</script>" inside a title renders as text`: 제목 `x</script><img src=x onerror=alert(1)>` -> `img` 요소 없음.
- [ ] **Step 2: 실패 확인** — `npx playwright test tests/e2e/home.spec.js tests/e2e/section.spec.js`
- [ ] **Step 3: 구현** — `getHomeData`, `getListData`를 `api.js`에, 페이지 `load()`가 사용.
- [ ] **Step 4: 통과 확인** — `npx playwright test` 전부
- [ ] **Step 5: 커밋** — `feat(api): SPA uses the edge-inlined home/list payload once`

### Task 4: 엣지 홈 프리렌더 + DB 실패 대체

**Files:**
- Modify: `functions/_lib/edge-handlers.js` (`/` 분기, `page()`에 `cache` 전달), `CLAUDE.md`(functions가 import하는 `src/` 목록에 `home-view.js`, `list-view.js`, `post-card.js`, `content/sections.js`)
- Test: `tests/unit/edge.test.js`

**Interfaces:**
- Consumes: Task 1 `HOME_QUERIES`, `HOME_BRIEFINGS_LIMIT`, `homeModel`, `homeHtml`; Task 3 `#home-data` 모양; `queries.js` `listPosts(db, {section, limit})`, `listBriefings(db, {limit})`.
- Produces: `page(ctx, deps, meta, { mainHtml, noindex, cache })` — `cache: 'none'`이면 `renderShell`에 `{ cache: 'none' }`.

- [ ] **Step 1: 실패하는 테스트** — `tests/unit/edge.test.js`. 가짜 DB가 쿼리 텍스트로 응답을 고르게 한다(`fakeDb`를 확장하거나 새 헬퍼).
  - `home: main has the shared markup with post links and #home-data (escaped)`: 제목 `T<1>"` 글 -> `main`에 `href="/posts/…"`, `T&lt;1&gt;&quot;`, `<script type="application/json" id="home-data">`, JSON 부분에 `<` 없음, 숨김 `<h1 class="home-sr">` 정확히 1개.
  - `home: any DB failure -> today's shell (hidden h1, no data), 200, no-store`: `getDb`가 throw하거나 쿼리 하나가 reject -> status 200, `main === '<h1 class="home-sr">…</h1>'`, `Cache-Control`에 `no-store`.
  - 기존 `catch-all: every 200 page ships one hidden <h1>` 테스트는 `/`를 DB 성공 경로로 바꾸고(숨김 h1이 마크업 안에 있음) 섹션 기대값은 Task 5에서 바꾼다.
- [ ] **Step 2: 실패 확인** — `node --test tests/unit/edge.test.js`
- [ ] **Step 3: 구현** — 쿼리 5개 `Promise.all`, 하나라도 실패하면 대체 응답. `mainHtml = homeHtml(homeModel(r)) + inlineData(r, 'home-data')`.
- [ ] **Step 4: 통과 확인** — `npm run test:unit`
- [ ] **Step 5: 커밋** — `feat(edge): home first HTML carries the post lists and their payload`

### Task 5: 엣지 섹션·카테고리 프리렌더 + 커서 페이지

**Files:**
- Modify: `functions/_lib/edge-handlers.js` (섹션·카테고리 분기)
- Test: `tests/unit/edge.test.js`

**Interfaces:**
- Consumes: Task 1 `listModel`, `listView`, `LIST_LIMIT`, `LIST_DESKTOP`; Task 2 `moreHref`; Task 3 `#list-data` 모양; `decodeCursor`; `listCategories`, `listPosts(db, { category, limit, cursor })`.
- 트리 첫 페인트: `listView`의 html에 `.cat-nav`가 있으면 그 뒤에 엣지 전용 스크립트 `<script>(d=>{if(d&&matchMedia('${LIST_DESKTOP}').matches)d.open=true})(document.querySelector('#main .cat-nav'))</script>`를 붙인다(SPA 마크업에는 넣지 않음).

- [ ] **Step 1: 실패하는 테스트**
  - `section: main has list rows, visible h1, #list-data with path and cursor null`: `/tech` -> `<h1 class="list-title">기술</h1>`, `href="/posts/tech/…"`, `"path":"tech"`, `"cursor":null`. 숨김 `list-sr` h1 없음.
  - `section with nextCursor links 더 보기 to ?cursor=`: listPosts가 21행 -> `href="/tech?cursor=…"` 1개.
  - `cursor page: noindex, canonical with cursor, #list-data cursor set`: `/tech?cursor=<encodeCursor({date:'2026-01-02',id:5})>` -> noindex, `<link rel="canonical" href="http://x/tech?cursor=…">`, `og:url`도 같다.
  - `cursor page: bad cursor and empty result -> 404 noindex`: `?cursor=zzz`, 행 0개 -> 404 + noindex. 첫 페이지 행 0개는 200(빈 목록 문구).
  - `section with no category rows still renders (synthesized root)`: `/essays`, categories `[]` -> 200, `사유`.
  - `category: name escaped in list markup; DB failure stays 500 no-store`: 이름 `Web <x>` -> `Web &lt;x&gt;`.
  - `section: DB failure -> hidden h1, 200, no-store`.
  - `tree script only when the page has a category tree`: 트리 있는 섹션에는 `matchMedia('(min-width: 64em)')` 스크립트 1개, 없는 경우 0개.
  - `catch-all: every 200 page ships one hidden <h1>` 테스트 갱신: about·privacy·contact만 숨김 h1.
- [ ] **Step 2: 실패 확인** — `node --test tests/unit/edge.test.js`
- [ ] **Step 3: 구현** — 섹션은 `listCategories` + `listPosts({ category: key, limit: LIST_LIMIT, cursor })` 병렬. 카테고리는 기존 존재 확인 뒤 같은 렌더. 커서 페이지 meta는 `pageMeta` 결과의 `canonical`과 `og['og:url']`을 `+ '?cursor=' + encodeURIComponent(cursor)`로 바꾸고 `noindex: true`. `mainHtml = listView(model).html + 트리 스크립트 + inlineData({ path, cursor: cursor ?? null, categories, posts }, 'list-data')`.
- [ ] **Step 4: 통과 확인** — `npm run test:unit`, `npx playwright test`
- [ ] **Step 5: 커밋** — `feat(edge): section and category lists in the first HTML; ?cursor= pages are noindex`

### Task 6: 실제 DB 엣지 검사, 문서, 프리뷰 검증

**Files:**
- Modify: `scripts/test-edge.mjs`, `docs/api.md`(엣지 라우트 표: 목록 프리렌더, `?cursor`, DB 실패), `docs/seo-strategy.md`(8번 JS 전용 항목, 파일 지도), `.claude/skills/blog-platform/SKILL.md`(엣지 HTML 규칙에 목록 프리렌더·커서 정책), `CLAUDE.md`(SEO at the edge 문장), 설계 문서 상태를 "구현됨"으로

- [ ] **Step 1: test-edge 검사 추가** — JS 없이 받은 HTML 기준:
  - `/`: `href="/posts/` 링크 1개 이상, `id="home-data"` 1개
  - `/trends`: `class="post-row"` 1개 이상, `id="list-data"` 1개, `<h1 class="list-title">` 1개
  - 첫 페이지에 `?cursor=` 링크가 있으면 그 주소가 200 + `noindex` + `post-row` 1개 이상
  - `/tech?cursor=zzz` -> 404
- [ ] **Step 2: 실행** — `npm run test:edge`, Expected: `all edge checks passed`
- [ ] **Step 3: 전체 검증** — `npm run test:unit`, `npx playwright test`, `npm run lint:tokens`, `npm run check:bundle` 모두 통과
- [ ] **Step 4: 문서 갱신 후 커밋, `renewal` 푸시** — `docs: list prerender`
- [ ] **Step 5: 프리뷰 확인** (`https://renewal.it-security-blog.pages.dev`, 캐시는 `Cache-Control: no-cache`로 갱신)
  - curl: `/`, `/trends`, 카테고리 하나에 글 링크
  - CLS(390px, 1280px): `/`, `/tech`, `/categories/tech/security`를 운영과 비교해 나빠지지 않음. 데스크톱 첫 화면 스크린샷에서 트리가 펼쳐져 있음
  - Lighthouse 모바일 `/`, `/tech`: Perf ≥ 90
  - search-visibility `--crawl --max-pages 60`: 고아 페이지가 거의 0
  - CPU(무료 플랜 10ms): node에서 `listView(listModel(...))`(20행 + 트리)와 `homeHtml(homeModel(...))`를 1000번 돌린 평균이 각각 0.5ms 미만(측정값을 PR 본문에 기록)
