# `/api/*` 계약

`renewal` 구현 기준(`functions/_lib/handlers.js`, `queries.js`). 모든 `/api/*` 응답은 JSON(UTF-8). 읽기 전용(GET)만 존재한다. 비API 경로는 맨 아래 "엣지 라우트" 절.

## 공통
- **슬러그**: 글 `slug`와 카테고리 `slug`는 **전체 경로**다 (예: `tech/security/reversing/01-kakao-auth`; 새 Blog_Contents 구조에서는 영소문자-하이픈). 조회는 대소문자 구분이며 공백·`&`·`:`·한글이 들어 있어도 동작한다. URL에서는 세그먼트별로 `encodeURIComponent` 한다. 서버는 `decodeURIComponent` 후 **정확히 일치**하는 값만 조회한다 (부분·마지막 세그먼트 대체 매칭 없음).
- **날짜**: `created_at`은 `timestamp without time zone`이고 값은 전부 `00:00:00`(날짜 정보만 있음)이다. 드라이버가 JS `Date`로 바꾸면 서버 타임존에 따라 하루가 밀리므로, SQL에서 `to_char(created_at, 'YYYY-MM-DD')`로 문자열을 받아 그대로 쓴다. 응답의 `date`는 항상 `YYYY-MM-DD`.
- **정렬 안정성**: 같은 날짜에 글이 여러 개이므로 모든 정렬에 `id`를 보조 키로 쓴다.
- **쿼리**: 값은 항상 파라미터 바인딩(`sql.query(text, [params])`). 문자열 연결 금지. 본문(`content_md`)은 상세 조회에서만 SELECT 한다.
- **섹션**: 슬러그의 **첫 세그먼트**가 섹션이다(`tech` | `trends` | `essays`). 글 URL은 모두 `/posts/<slug>`. 레이아웃은 섹션이 `essays`인지로 정한다.
- **캐시** (`functions/_lib/http.js`): 성공 `Cache-Control: public, max-age=60, s-maxage=600, stale-while-revalidate=60`. 4xx는 `public, max-age=0, s-maxage=60`, 500은 `no-store`. 이 헤더는 브라우저/다운스트림용 힌트이고, **엣지 캐시는 `s-maxage`가 아니라 `functions/_lib/cache.js`(Workers Cache API)가 만든다**: 아래 "엣지 캐시" 절.

- **공통 헤더** (`functions/_middleware.js`, API와 HTML 모두): `X-Robots-Tag: noindex`(모든 `/api*` 응답과 `*.pages.dev`의 모든 응답), `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`.

## 오류 형식
```json
{ "error": { "code": "not_found", "message": "Post not found" } }
```
| status | code | 상황 |
|---|---|---|
| 400 | `bad_request` | 잘못된 `limit`(1–50 밖)/`cursor`/`section`(`tech`·`trends`·`essays` 외)/`category`, 슬러그 디코딩 실패 |
| 404 | `not_found` | 글·카테고리 없음, 위 외 `/api/...` 경로(예: `/api/nope`), 맨 `/api`, `/api/categories/<경로>`에 `/posts` 접미사가 없는 경우 |
| 405 | `method_not_allowed` | GET 외 (HEAD 포함). `/api/posts*`, `/api/categories*`는 응답 헤더 `Allow: GET`. 라우트가 없는 `/api`, `/api/<미등록>`은 엣지 catch-all이 처리하므로 GET/HEAD 외 메서드에 405 + `Allow: GET, HEAD` |
| 500 | `internal` | DB 오류 등. 내부 메시지·접속 정보는 응답에 넣지 않는다 |

## 타입
```ts
PostSummary = {
  id: number, title: string, slug: string,
  date: string,            // "YYYY-MM-DD"
  section: string,         // slug 첫 세그먼트 ("tech" | "trends" | "essays")
  readingMinutes: number,  // max(1, ceil(length(content_md) / 500)), SQL에서 계산
  excerpt: string,         // description 우선, 없으면 본문에서 만든 180자 + "..."
  categoryId: number|null, categoryName: string|null, categoryPath: string|null,
  tags: string[],          // DB text[] (항상 배열, 없으면 [])
  authorType: string|null  // 현재 값은 전부 "admin"
}
Category = {
  id: number, name: string, path: string,   // path = DB slug (전체 경로)
  description: string|null, // _category.md description (하위 카테고리 메타 설명 + 목록 제목 아래 `.list-desc`, 섹션은 null)
  section: string,          // path 첫 세그먼트 (최상위 3개가 섹션)
  parentId: number|null, depth: number,
  postCount: number,        // 직속 글 수
  totalPostCount: number,   // 하위 포함 전체 글 수
  subCategoryCount: number  // 직속 하위 카테고리 수
}
```

## `GET /api/posts?section=&category=&limit=20&cursor=`
최신 글 목록, 본문 제외. `created_at DESC, id DESC`. `limit` 1–50(기본 20). `cursor`는 이전 응답의 `nextCursor`(불투명 문자열, 날짜 `YYYY-MM-DD`와 id만 담음). 커서에 시각이 없으므로 **`created_at`은 항상 자정(날짜만)이어야** 페이지 경계가 정확하다. sync는 front matter `date`(날짜만)로 `created_at`을 채워야 하며 시각을 넣지 않는다(2026-11-27 운영 DB 확인: `created_at`이 자정이 아닌 행 0개 / 전체 5행, 읽기 전용 조회).
- `section`: `tech` | `trends` | `essays`. 그 외 값은 400. 슬러그 첫 세그먼트와 정확히 일치하는 글만.
- `category`: 카테고리 전체 경로(`path`). 그 카테고리와 하위 카테고리의 글. 정확히 일치(부분 일치 없음). 둘 다 주면 AND.
```json
{ "items": [PostSummary], "nextCursor": "…" | null }
```

## `GET /api/posts/<slug…>`
글 상세. 슬러그에 `/`가 들어 있으므로 Functions는 `functions/api/posts/[[slug]].js` (catch-all)로 받는다.
```json
{
  "post": PostSummary & { "contentMd": string, "description": string, "updated": "YYYY-MM-DD" | null },
  "prev": { "slug": string, "title": string } | null,
  "next": { "slug": string, "title": string } | null,
  "related": { "slug": string, "title": string, "excerpt": string, "date": string, "section": string } | null,
  "relatedBy": [PostSummary]
}
```
- `post.updated`: 수정일 `reports.updated_at`(front matter `updated`), 없으면 `null`. 상세에만 있고 목록 `PostSummary`에는 없다.
- `related`: 이 글의 `related_slug`가 가리키는 글(`LEFT JOIN`). `related_slug`가 없거나 대상 글이 없으면 `null`.
- `relatedBy`: `related_slug`가 이 글의 `slug`인 글들의 요약, `created_at DESC, id DESC`, 최대 10개. 없으면 `[]`.
`prev`/`next`는 **같은 카테고리** 안에서 `created_at ASC, id ASC` 기준(SQL `LAG`/`LEAD`). 카테고리가 없는 글은 둘 다 `null`. 글이 없으면 404.

## `GET /api/categories`
카테고리 전체를 평면 배열로(`path` 오름차순). 클라이언트가 `parentId`로 트리를 만든다.
```json
{ "items": [Category] }
```
`path`는 `categories.slug` 컬럼을 그대로 쓴다(이미 전체 경로이므로 부모 경로를 다시 붙이면 중복된다). `totalPostCount`는 `slug`가 같거나 `path || '/'`로 시작하는 카테고리의 글 수 합이다.

## `GET /api/categories/<path…>/posts`
카테고리 하나의 글(`created_at ASC, id ASC`)과 직속 하위 카테고리.
```json
{ "category": Category, "children": [Category], "posts": [PostSummary] }
```
`<path…>`는 전체 경로와 정확히 일치해야 한다. 없으면 404. (끝의 `/posts`는 라우팅용 접미사다. 카테고리 이름이 `posts`인 경우만 모호하므로 그런 카테고리는 만들지 않는다. 접미사가 없으면 404.)

## `GET /api/nav`
글 상세 왼쪽 사이드바용(tech/trends/essays 전체의 카테고리 트리 + 글 제목 목록). 본문·요약 없이 가볍게 한 번에 준다. 파라미터 없음.
```json
{ "categories": [Category], "posts": [{ "slug": string, "title": string }] }
```
- `categories`: `GET /api/categories`와 같은 목록(`path` 오름차순). `posts`: 모든 글(`created_at ASC, id ASC`, slug와 title만). 글의 카테고리는 slug의 폴더 부분(`tech/a/b.md` → `tech/a`)이다. 섹션별 분류와 접기 상태는 클라이언트(`src/components/sidenav.js`)가 만든다.
- GET 외 405(`Allow: GET`). 바인딩할 값이 없다.
- 캐시: 기본 엣지 캐시(성공 600초). 구현: `getNav`(`functions/_lib/queries.js`), `handleNav`, `functions/api/nav.js`.

## `GET /api/link-preview?url=<절대 URL>`
글 본문 외부 링크 카드(` ```link ` 블록에 `url:`만 쓴 경우)의 제목/설명. 엣지(Function)가 그 페이지를 가져와 메타데이터만 돌려준다(브라우저는 외부 사이트에 접속하지 않는다).
```json
{ "title": string, "description": string }
```
`og:title`/`twitter:title`/`<title>`, `og:description`/`twitter:description`/`description` 순으로 읽고 공백을 정리해 제목 120자, 설명 200자로 줄인다(없으면 빈 문자열). 값은 제3자 텍스트이므로 클라이언트는 `textContent`로만 넣는다.
- 남용(SSRF/오픈 프록시) 방지: ① `url`이 **공개된 글 본문에 문자 그대로 들어 있어야** 한다(`strpos(content_md, $1)`, 바인딩, 본문은 SELECT하지 않음), 없으면 404. ② `http(s)`만, IP 주소·`localhost`류·`user:pass@`·포트 지정·점 없는 호스트는 400. ③ 리다이렉트는 수동으로 최대 3번, 매 단계 ②를 다시 검사. ④ 타임아웃 5초, `text/html`만, 본문 앞 256KB만 읽음. ⑤ 쿠키·인증 헤더 없이 일반 GET.
- 오류: 잘못된 url 400, 글에 없는 url 404, 상대 사이트 응답 실패/HTML 아님/타임아웃 502(`upstream_failed`, 저장 안 함), DB 오류 500. 클라이언트는 어떤 오류든 카드를 도메인+링크 그대로 둔다.
- 캐시: 성공(200)은 엣지에 **24시간**(`ttl: 86400`) 저장, 404는 60초. 구현: `functions/_lib/link-preview.js`, `functions/api/link-preview.js`.

## `GET /api/briefings?limit=` · `GET /api/briefings/latest|YYYY-MM-DD`
하루 한 번 올라오는 보안 브리핑(Neon `briefings` 테이블, `docs/sql/briefings.sql`). 목록과 상세 두 가지다.
```json
{ "items": [{ "date": "YYYY-MM-DD" }] }
{ "date": "YYYY-MM-DD", "content": string, "prev": "YYYY-MM-DD" | null, "next": "YYYY-MM-DD" | null }
```
- 목록: 날짜 내림차순, `limit` 1-1000(기본 1000, 숫자 4자리까지만 허용). 본문은 SELECT하지 않는다. 상세: `latest`는 가장 최근 것, 날짜는 실제 달력 날짜만 허용한다(`2026-02-30`, `2026-1-2` 등은 400). `content`는 마크다운 원문(클라이언트가 `marked` -> DOMPurify). `prev`/`next`는 이웃 브리핑 날짜.
- 오류: 잘못된 limit/날짜 400(DB 조회 없음), 없는 날짜 404, 경로 세그먼트가 2개 이상이면 404, DB 오류 500. GET 외 405(`Allow: GET`). 끝 슬래시(`''` 세그먼트)는 무시한다.
- 캐시: 기본 엣지 캐시(성공 600초). 구현: `listBriefings`/`getBriefing`(`functions/_lib/queries.js`), `handleBriefings`, `functions/api/briefings/[[date]].js`. 날짜는 `to_char(date,'YYYY-MM-DD')`, 값은 `$n` 바인딩.

## 엣지 캐시
Cloudflare는 Pages Function이 만든 응답을 `Cache-Control: s-maxage`만으로는 캐시하지 않는다(Cache API를 직접 써야 한다). 그래서 `functions/_lib/cache.js`의 `withEdgeCache`가 각 라우트(`/api/posts*`, `/api/categories*`, `/api/briefings*`, `/posts/*`, `/briefing*`, catch-all의 HTML 응답, `/sitemap.xml`, `/rss.xml`)의 `onRequest`를 감싼다. `/robots.txt`는 정적 파일이라 대상이 아니다.
- GET만 캐시한다(HEAD 등은 통과, `X-Edge-Cache: BYPASS`). 키는 요청 URL 전체(쿼리 포함). catch-all의 정적 파일 통과(`env.ASSETS`)는 감싸지 않는다.
- 저장 대상은 200, 301, 404뿐이다. 400, 405, 5xx, `Cache-Control: no-store` 응답은 절대 저장하지 않는다.
- TTL: 200/301 600초(10분), 404 60초. 저장본에만 `public, max-age=<TTL>`을 붙이고, 클라이언트에는 핸들러가 정한 원래 `Cache-Control`을 돌려준다.
- 요청에 `Cache-Control: no-cache`/`Pragma: no-cache`(브라우저 강력 새로고침)가 있으면 조회를 건너뛰고 새로 만들어 저장본도 갱신한다(`BYPASS`).
- 디버깅 헤더 `X-Edge-Cache: HIT|MISS|BYPASS`. Cache API를 쓸 수 없는 환경이면 헤더 없이 그대로 응답한다.
- 확인: `curl -sI <url> | grep -i -E 'x-edge-cache|cf-cache-status|age'` (두 번 연속 실행: `MISS` 다음 `HIT`). 로컬 `wrangler pages dev`는 Cache API를 에뮬레이트한다. `*.pages.dev`에서도 동작하는지는 확인 필요(동작하지 않으면 항상 `MISS`).

글이 DB에 반영된 뒤 최대 10분 안에 보인다. 즉시 갱신은 Cloudflare Purge Cache(Cache API 항목도 존재와 URL 단위로 지워진다; 커스텀 도메인/Zone 기준, `*.pages.dev`는 확인 필요). 절차: [seo.md](seo.md#2-캐시-퍼지).

## 엣지 라우트 (비API)
`public/_routes.json`이 `/assets/*`, `/favicon.ico`를 Functions에서 제외하고(정적 파일 직접 서빙; `/assets/*`는 `_headers`로 `immutable` 1년), 나머지는 Functions가 처리한다. HTML 응답은 모두 `index.html` 셸에 `HTMLRewriter`로 head를 바꿔 넣은 것이다. 모든 HTML 응답(404 포함)의 `<header>`에는 사이트 헤더(`src/lib/site-header.js`, SPA와 공유, 현재 섹션 메뉴에 `aria-current="page"`)가 들어 있어, SPA가 헤더를 붙일 때 본문이 밀리지 않는다. `<body>`의 `<footer>`에도 푸터 링크(About, 문의하기, 개인정보처리방침; `src/lib/site-footer.js`, SPA와 공유)가 `hidden` 속성으로 들어 있어, JS 없는 크롤러가 세 페이지를 따라가고 화면은 그대로다(SPA가 첫 렌더 뒤에 보이게 한다). 테마 버튼의 `aria-pressed`는 브라우저가 붙인다(그 전에는 아이콘을 숨김). `NAVER_SITE_VERIFICATION`이 있으면 모든 HTML에 `naver-site-verification` meta가 들어간다. origin은 `SITE_URL`(없으면 요청 host).

| 경로 | 응답 |
|---|---|
| `/posts/<slug…>` (`functions/posts/[[slug]].js`) | 글이 있으면 200: title, description, canonical, OG/Twitter, JSON-LD `BlogPosting` + 글 헤더 프리렌더(`src/lib/post-header.js`, SPA와 공유) + 본문 프리렌더(`functions/_lib/body.js`, `<article class="article( essay)?" data-prerendered>`; 원시 HTML 등으로 렌더할 수 없으면 빈 `<article>`이고 SPA가 그린다. 코드 블록은 `.code-block` 틀과 언어 막대째(`withCodeChrome`), 본문에 `h2`/`h3`가 3개 이상이면 그 앞에 접힌 모바일 목차 자리 `<details class="post-toc-mobile">`) + 같은 내용의 `/api/posts/<slug>` 페이로드를 `<script type="application/json" id="post-data">`로 인라인(`<`는 `\u003c`로 이스케이프). 슬러그가 잘못됐거나 글이 없으면 404 |
| `/briefing`, `/briefing/<YYYY-MM-DD>` (`functions/briefing/[[date]].js`) | 브리핑이 있으면 200: title `<M>월 <D>일 보안 브리핑`, 고정 description, canonical(`/briefing` 또는 `/briefing/<날짜>`), OG/Twitter(JSON-LD 없음) + 헤더 프리렌더(`src/lib/briefing.js`) + 같은 내용의 `/api/briefings/<날짜>` 페이로드를 `<script type="application/json" id="briefing-data">`로 인라인(`<`는 `\u003c`). **항상 `<meta name="robots" content="noindex">`**(sitemap/RSS/robots.txt에는 넣지 않는다). 테이블이 비어 있으면 `/briefing`은 빈 상태 문구와 함께 200 noindex. 날짜 형식이 잘못됐거나(`/briefing/2026-02-30`, `/briefing/x`), 세그먼트가 2개 이상이거나, 그 날짜가 없으면 404 noindex(잘못된 경로는 DB 조회 없음). 끝 슬래시 허용 |
| `/about`, `/privacy`, `/contact` | 200, 해당 페이지 메타(JSON-LD 없음) + 본문 프리렌더(`<article class="article static-page" data-prerendered>`, 원문은 생성 파일 `functions/_lib/static-pages.js`; `%MAIL%`은 `<span data-mail>메일 주소</span>`라 주소가 HTML에 없고, SPA의 `withMail`(`src/lib/mail.js`)이 이 span과 `%MAIL%`을 메일 링크로 바꾼다). 렌더 실패 때만 화면에서 숨긴 `<h1>`. 끝 슬래시는 무시(`/about/` = `/about`) |
| `/` | 200, 메타 + `WebSite` JSON-LD + 글 목록 프리렌더(`src/lib/home-view.js`, SPA와 공유; essays 4, 최근 8, tech 3, trends 3, 최신 브리핑 제목) + 같은 데이터를 `<script type="application/json" id="home-data">`로 인라인(`<`는 `\u003c`). SPA는 한 번만 읽고 `/api`를 다시 부르지 않는다. 홈은 `?cursor=`를 무시한다 |
| `/tech`, `/trends`, `/essays`, DB에 있는 `/categories/<섹션>/<하위…>` | 200, 메타 + 보이는 `<h1 class="list-title">` + 글 목록 20개 + 카테고리 트리(`src/lib/list-view.js`, SPA와 공유) + `{path, cursor, categories, posts}`를 `<script type="application/json" id="list-data">`로 인라인. "더 보기"는 `<a class="list-more__btn" href="<경로>?cursor=<nextCursor>">`(JS가 있으면 제자리에 이어 붙임) |
| `/tech?cursor=<c>`, `/categories/…?cursor=<c>` | 그 커서 다음 20개. **`noindex`**, canonical은 `<경로>?cursor=<c>`(자기 주소), sitemap 제외. `decodeCursor`가 거부하는 커서, 또는 형식은 맞지만 글이 하나도 없는 커서는 **404 noindex**(빈 200 없음). `cursor` 외 쿼리(`?utm_…`)는 무시 |
| DB 실패 (홈·섹션) | 이전 응답(메타 + 숨김 `<h1>`, 인라인 데이터 없음)을 **200 + `Cache-Control: no-store`**로 보내고 엣지에 저장하지 않는다. SPA가 `/api`를 직접 불러 다시 시도한다. 카테고리는 존재 여부를 알 수 없으므로 500 셸 |
| `/categories/<섹션>` (섹션 루트) | **301** `Location: /<섹션>` (URL 하나당 페이지 하나). 섹션 목록과 같은 화면이므로 sitemap에도 `/<섹션>`만 들어간다 |
| `/sitemap.xml` | `application/xml`. `/`, `/about`, `/privacy`, `/contact`, 섹션 3개, 섹션 하위 카테고리, 모든 글(`<lastmod>`=수정일, 없으면 글 날짜) |
| `/rss.xml` | `application/rss+xml`. 최신 20개(제목, 링크, 요약) |
| `/robots.txt` | 정적 파일 `public/robots.txt`(`_routes.json`에서 Functions 제외): `User-agent: *`, `Allow: /`, `Sitemap: https://blog.taeuk.site/sitemap.xml`(운영 도메인 고정, 프리뷰에서도 같은 내용) |
| 그 외 모든 경로 (`/nope`, `/posts/없는글`, `/posts`, `/tech/없는카테고리`) | **404** + SPA 셸 + `<meta name="robots" content="noindex">` (SPA가 not-found 화면을 그린다) |
| `/api`, `/api/` 및 미등록 `/api/*` | JSON 404 (`{"error":{"code":"not_found",...}}`) |
| 없는 정적 파일 (`/assets/x.js`, 확장자가 있는 경로) | 404. Pages가 `index.html`을 200으로 돌려주면(soft 404) 404 셸로 바꾼다. `_routes.json` 제외 경로는 `public/404.html`(noindex) |

- 클라이언트용 캐시 헤더: HTML 200 `public, max-age=0, s-maxage=600, stale-while-revalidate=60`; HTML 404 `public, max-age=0, s-maxage=60`; HTML/피드 500 `no-store`(본문은 셸 + noindex, 피드는 JSON 오류); 301 `public, max-age=0, s-maxage=600`; sitemap/rss/robots `public, max-age=60, s-maxage=600, stale-while-revalidate=60`. 엣지 보관은 위 "엣지 캐시" 절의 Cache API 래퍼가 한다.
- GET/HEAD 외 메서드는 405 + `Allow: GET, HEAD`(JSON 오류 본문). 단 `/api/posts*`와 `/api/categories*`는 자체 핸들러라 `Allow: GET`(HEAD도 405)이다.
- DB 오류나 `DATABASE_URL` 누락은 응답에 메시지를 싣지 않고 500만 돌려준다. 로그에는 오류 이름과 코드만 남긴다.
