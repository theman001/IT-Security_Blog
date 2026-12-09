# 본문 프리렌더 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 글 본문과 About, 개인정보처리방침, 문의하기 본문을 엣지에서 정화된 HTML로 만들어 첫 응답에 넣고, SPA는 첫 방문에서 그 본문을 그대로 넘겨받는다.

**Architecture:** 마크다운 설정과 펜스를 순수 모듈 `src/lib/markdown-core.js`로 옮긴다. 엣지 `functions/_lib/body.js`는 원시 HTML과 주소 속 문자 참조를 거부하고, marked 렌더러 재정의로 클라이언트 DOM 후처리와 같은 결과를 문자열로 만든다. SPA는 `src/lib/server-body.js`로 첫 방문의 서버 본문을 한 번만 넘겨받고, 그 뒤에는 지금처럼 `renderMarkdown`을 쓴다.

**Tech Stack:** Vanilla JS(ES modules), marked 18.3.0, DOMPurify 3.5.0(클라이언트만), Cloudflare Pages Functions(HTMLRewriter `renderShell`), node --test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-body-prerender-design.md`

## Global Constraints
- 브랜치 `renewal`만 쓴다. `main`에 커밋하거나 푸시하지 않는다. DB 쓰기와 스키마 변경은 없다. 새 npm 의존성도 없다.
- 브리핑(`/briefing*`)은 바꾸지 않는다. 글 꼬리(relatedBy, 이전·다음)는 지금처럼 SPA가 붙인다.
- 엣지가 내보내는 태그는 이 집합뿐이다: `p`, `h1`–`h6`, `a`, `img`, `em`, `strong`, `code`, `pre`, `blockquote`, `ul`, `ol`, `li`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `hr`, `br`, `div`, `span`.
- 원시 HTML(lexer `html` 토큰, 블록이든 인라인이든, 중첩 포함)이 있으면 `renderBodyHtml`은 `null`이다.
- 주소(`href`, `src`)에 `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;` 밖의 문자 참조가 있으면 `null`이다.
- 주소 검사와 속성 값 검사는 DOMPurify 3.5.0 소스(`node_modules/dompurify/dist/purify.es.mjs`)의 `IS_ALLOWED_URI`, `ATTR_WHITESPACE`, `ATTR_VALUE_BREAKOUT`을 그대로 옮겨 쓴다. 옮긴 곳에 버전 3.5.0을 주석으로 적는다.
- 제목 id는 `toc-heading-N`이고 호출마다 0부터 센다. 표는 `<div class="table-wrap">`로 감싼다. 바깥 링크는 `target="_blank" rel="noopener noreferrer"`이다. 이미지는 `https:` 또는 스킴 없는 주소만 남고, `https://i.ytimg.com/`이면 `referrerpolicy="no-referrer"`, 크기 힌트 `/^(\d{1,5})x(\d{1,5})$/`는 양수일 때 `width`/`height`가 되고 `title`은 빠지며, 모두 `loading="lazy" decoding="async"`이다.
- 엣지가 `src/`에서 import하는 것은 순수 모듈뿐이다. 새로 `src/lib/markdown-core.js`가 목록에 들어간다(이 모듈은 `marked`, `escape.js`, `youtube.js`만 import한다).
- 문의하기와 개인정보처리방침의 `%MAIL%`은 엣지에서 정확히 `<span data-mail>메일 주소</span>`가 된다. 서버 HTML과 `dist/`에 `@gmail.com`이 없어야 한다.
- 클라이언트 경로의 TBT 규칙(marked, DOMPurify, 삽입, Prism을 각각 다른 태스크로)은 그대로다. 디자인 토큰만 쓴다(`npm run lint:tokens`).
- 실패한 검사의 출력에 글 본문 전체를 찍지 않는다(앞 200자까지).
- 완료 전 검증: `npm run test:unit`, `npx playwright test`, `npm run test:edge`, `npm run lint:tokens`, `npm run check:bundle`, 프리뷰 확인.

## Review Focus
1. 원시 HTML이 든 글은 서버 본문 없이(`data-prerendered` 없음) 응답하고, SPA가 지금처럼 DOMPurify로 그린다(Task 3 단위, Task 4 e2e 6).
2. 첫 방문 딥 링크(`/posts/…#toc-heading-2`)는 서버 본문을 넘겨받은 뒤에도 그 제목으로 간다(Task 4 e2e 5).
3. 첫 글에서 다른 글로 갔다가 뒤로 가면, 넘겨받기는 이미 끝났으므로 클라이언트가 첫 글을 다시 그리고 내용이 첫 글이다(Task 4 e2e 4).
4. 문의하기와 개인정보처리방침의 서버 HTML에는 주소가 없고, SPA가 붙은 뒤에는 mailto 링크가 있고 자리 표시는 남지 않는다(Task 3 단위, Task 4 e2e 8, Task 5 test-edge).
5. 본문이 빈 글(`contentMd: ''`)은 서버 본문이 빈 문자열이어도 넘겨받은 것으로 처리한다(`??`). 오류도 클라이언트 변환도 없다(Task 4 e2e 7).

---

### Task 1: 공유 마크다운 핵심 분리(클라이언트 결과는 그대로)

**Files:**
- Create: `src/lib/markdown-core.js`
- Modify: `src/render/markdown.js` (`linkCard`, `videoEmbed`, `fences`, `parser`, 이미지 힌트, 바깥 링크 판정)
- Test: `tests/unit/markdown-core.test.js`

**Interfaces:**
- Produces:
  - `markdownOptions({ origin: string }) -> MarkedExtension`: `{ gfm: true, breaks: false, tokenizer: { del: () => undefined }, renderer: { code } }`. `code`는 `link`/`youtube` 펜스면 HTML을, 아니면 `false`를 돌려준다.
  - 펜스 출력 변경: 링크 카드 `<a>`와 영상 재생 `<a>`는 `isExternal(href, origin)`이면 ` target="_blank" rel="noopener noreferrer"`를 가진다. 영상 썸네일 `<img>`는 `referrerpolicy="no-referrer" loading="lazy" decoding="async"`를 가진다. 그 밖의 펜스 마크업과 검증은 지금과 같다.
  - `isExternal(href: string, origin: string) -> boolean`: `/^(?:https?:)?\/\//i`에 맞고 `new URL(href, origin).origin !== origin`이면 `true`. URL 오류는 `false`.
  - `IMAGE_HINT: RegExp` = `/^(\d{1,5})x(\d{1,5})$/`

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/unit/markdown-core.test.js`)
  - `markdown-core: imports under node (no DOM)`: import가 성공한다.
  - `isExternal`: `('https://e.com/x','https://e.com')` false, `('https://o.org/x','https://e.com')` true, `('//o.org/x','https://e.com')` true, `('/x', …)`, `('mailto:a@b.c', …)`, `('#h', …)`, `('http://[', …)` 모두 false.
  - `fences`: `const p = new Marked(markdownOptions({ origin: 'https://e.com' }))`일 때
    - `` ```link\nurl: https://o.org/a\n``` ``의 결과에 `class="link-card"`와 `target="_blank" rel="noopener noreferrer"`가 있다.
    - `url: /posts/x`, `url: https://e.com/a`이면 `target=`이 없다.
    - `url: javascript:x`이면 `<pre><code class="language-link">`이다.
    - `` ```youtube\nhttps://youtu.be/dQw4w9WgXcQ\n``` ``의 결과에 `referrerpolicy="no-referrer"`, `loading="lazy"`, `decoding="async"`, `target="_blank"`가 있다.
  - `tilde stays literal`: `p.parse('1986~1987 a 1992~1995')`에 `<del>`이 없다.
- [ ] **Step 2: 실패 확인.** Run: `node --test tests/unit/markdown-core.test.js` → 모듈이 없어 FAIL.
- [ ] **Step 3: 구현.** `linkCard`, `videoEmbed`와 펜스 표를 `markdown-core.js`로 옮기고 `origin`을 받게 한다. `src/render/markdown.js`는 `new Marked(markdownOptions({ origin: location.origin }))`를 쓰고, DOM 후처리에서 `IMAGE_HINT`와 `isExternal(href, location.origin)`을 쓴다. `FORBID_TAGS`, `FORBID_ATTR`, DOMPurify, `yieldToMain` 단계는 `markdown.js`에 그대로 둔다.
- [ ] **Step 4: 통과 확인.** Run: `node --test tests/unit/markdown-core.test.js && npx playwright test tests/e2e/render.spec.js tests/e2e/post.spec.js` → 모두 PASS. 기존 e2e를 고치지 않고 통과해야 클라이언트 결과가 그대로라는 뜻이다.
- [ ] **Step 5: 커밋.** `refactor: shared markdown core (marked options, fences) for the edge`

### Task 2: 엣지 본문 렌더러

**Files:**
- Create: `functions/_lib/body.js`
- Test: `tests/unit/body.test.js`, `tests/e2e/body-parity.spec.js`

**Interfaces:**
- Consumes: Task 1의 `markdownOptions`, `isExternal`, `IMAGE_HINT`.
- Produces: `renderBodyHtml(md: string, { origin: string }) -> string | null`(동기). 원시 HTML, 허용 밖 문자 참조, 허용 밖 태그, 예외(`console.error('body render failed', e?.name)` 뒤)는 `null`이다.

방법: 호출마다 lexer → `walkTokens`로 `html` 토큰 확인 → 렌더러 재정의(`heading`, `link`, `image`, `table`, 체크박스, 펜스)로 parser → 태그 이름 확인. 주소는 다섯 문자 참조를 푼 값을 검사하고, `IS_ALLOWED_URI`에 맞지 않으면 그 속성만 뺀다(`<a>`는 글자를 남기고, `<img>`는 `src` 없이 남는다. DOMPurify와 같다). 단 `img`의 `src`가 소문자 `data:`로 시작하면 DOMPurify처럼 남긴다(`DATA_URI_TAGS` 예외). 그다음 이미지 스킴 규칙(`https:`이거나 스킴 없음, 아니면 요소째 뺌)을 적용한다. 그래서 `data:` 이미지는 결국 빠진다. 바깥 링크 판정은 푼 값으로 한다. 제목 번호는 호출 안에서만 센다.

- [ ] **Step 1: 실패하는 단위 테스트 작성** (`tests/unit/body.test.js`, `const O = { origin: 'https://e.com' }`)
  - `raw HTML anywhere -> null`: `'<div>x</div>'`, `'a <b>x</b>'`, `'- <img src=x onerror=1>'`, `'| a |\n|---|\n| <i>x</i> |'`, 그리고 `tests/fixtures/api/post-xss.json`의 `post.contentMd` → 모두 `null`.
  - `char reference in a URL -> null`: `'[a](java&#x09;script:alert(1))'`, `'[b](javascript&colon;alert(1))'`, `'[c](&#106;avascript:x)'`, `'![d](https&colon;//x.com/i.png)'` → `null`.
  - `bad schemes lose the attribute, keep the text`: `'[x](javascript:alert(1))'`, `'[x](JaVaScRiPt:alert(1))'`, `'[x](vbscript:x)'`, `'[x](data:text/html,x)'`의 결과에 `<a>x</a>`가 있고 `href=`가 없다.
  - `ordinary URLs stay`: `'[c](https://a.com/?x=1&y=2 "t")'`는 `href="https://a.com/?x=1&amp;y=2"`, `title="t"`, `target="_blank" rel="noopener noreferrer"`를 가진다. `'[i](/posts/a)'`, `'[s](https://e.com/a)'`, `'[m](mailto:a@b.c)'`, `'[h](#x)'`는 `href`가 있고 `target=`이 없다.
  - `images`: `'![a](http://x.com/i.png)'`, `'![a](data:image/png;base64,AA)'` → `<img` 없음. `'![a](javascript:x)'` → `<img`는 있고 `src=`는 없다. `'![a](https://x.com/i.png "800x600")'` → `width="800" height="600"`, `title=` 없음, `loading="lazy" decoding="async"`. `"0x600"` → `width=`, `title=` 모두 없음. `"hello"` → `title="hello"` 남음. `'![a](/img/a.png)'` → 남음. `'![t](https://i.ytimg.com/vi/x/hqdefault.jpg)'` → `referrerpolicy="no-referrer"`.
  - `breakout values dropped`: `'![x--&gt;y](https://x.com/i.png)'`와 `'![x-->y](https://x.com/i.png)'` → `alt=` 없음. `'[a](https://x.com "</title>")'` → `title=` 없음.
  - `headings numbered per call from 0`: `'# a\n\n## b'` → `<h1 id="toc-heading-0">a</h1>`, `<h2 id="toc-heading-1">b</h2>`. 같은 입력으로 두 번째 호출해도 `toc-heading-0`부터.
  - `tables wrapped`: 표 결과에 `<div class="table-wrap"><table>`와 `</table></div>`가 있다.
  - `task list has no checkbox`: `'- [ ] a\n- [x] b'` → `<input` 없음, `<li>` 두 개.
  - `only allowed tags`: Step 4의 `KITCHEN_SINK`(단위 테스트에서도 import) 결과의 모든 태그 이름이 Global Constraints 집합 안이다.
  - `empty and errors`: `renderBodyHtml('', O) === ''`, `renderBodyHtml(null, O) === null`.
- [ ] **Step 2: 실패 확인.** Run: `node --test tests/unit/body.test.js` → 모듈이 없어 FAIL.
- [ ] **Step 3: `renderBodyHtml` 구현** (`functions/_lib/body.js`). Global Constraints의 값을 그대로 쓴다.
- [ ] **Step 4: 일치 e2e 작성** (`tests/e2e/body-parity.spec.js`)
  - `export const KITCHEN_SINK`(같은 파일 또는 `tests/fixtures/kitchen-sink.md`, 빌더가 고름)는 최소 다음을 담는다.
    - `h1`–`h4`
    - `~`와 `&copy; &nbsp;`가 든 문단, 강조/굵게/코드 스팬
    - 바깥/같은 사이트/`//`/`mailto:`/`#` 링크, `javascript:` 링크, 자동 링크 `<https://o.org>`
    - 이미지: https+힌트, 상대, `http:`, `data:`, i.ytimg, `"0x10"`, 일반 제목, `-->`가 든 alt
    - 정렬 있는 표, 작업 목록, `3.`으로 시작하는 중첩 순서 목록, 인용, `---`, 줄 끝 공백 두 칸 줄바꿈
    - 언어가 있는/없는 코드 블록, `link` 펜스(바깥/내부/잘못된 주소), `youtube` 펜스(맞는/잘못된)
  - 테스트 `edge body equals renderMarkdown after browser parsing`: 대상은 `post-tech`, `post-essay` 픽스처의 `contentMd`, `src/content/about.md`, `privacy.md`, `contact.md`, `KITCHEN_SINK`이다. 각각에 대해:
    - `edge = renderBodyHtml(md, { origin: 'http://localhost:5173' })`가 `null`이 아니다.
    - 브라우저(Vite 페이지, API는 다른 스펙처럼 목으로)에서 `client = (await import('/src/render/markdown.js')).renderMarkdown(md)`를 얻는다.
    - 둘을 같은 함수로 정규화한다: `template`에 넣고, 각 요소의 속성을 이름순으로 다시 붙이고, `innerHTML`을 얻는다.
    - `expect(norm(edge)).toBe(norm(client))`.
- [ ] **Step 5: 통과 확인.** Run: `node --test tests/unit/body.test.js && npx playwright test tests/e2e/body-parity.spec.js` → PASS. 다르면 엣지를 고친다. 클라이언트(`markdown.js`)는 고치지 않는다.
- [ ] **Step 6: 커밋.** `feat(edge): sanitized body renderer (marked renderers, raw HTML refused)`

### Task 3: 엣지 연결(글, 정적 페이지 세 개)

**Files:**
- Modify: `src/lib/post-header.js:40-55`, `functions/_lib/edge-handlers.js:72-79,128-130`
- Create: `scripts/static-pages.mjs`, `functions/_lib/static-pages.js`(생성물, 커밋함)
- Test: `tests/unit/edge.test.js`, `tests/unit/post-header.test.js`

**Interfaces:**
- Consumes: Task 2 `renderBodyHtml`.
- Produces:
  - `postLayoutHtml(post, { related, bodyHtml = '', tailHtml = '', prerendered = false })`: `prerendered`이면 `<article class="article…" data-prerendered>`. 그 밖의 마크업은 같다.
  - `STATIC_MD: { about: string, privacy: string, contact: string }` (`functions/_lib/static-pages.js`). 첫 줄 주석은 "generated by `node scripts/static-pages.mjs` from `src/content/*.md`; do not edit"이다. 값은 `JSON.stringify`로 쓴다.
  - `staticMainHtml(key: 'about' | 'privacy' | 'contact', origin: string) -> string | null` (`edge-handlers.js`에서 export): `<article class="article static-page" data-prerendered>${body}</article>`이다. body의 모든 `%MAIL%`은 `<span data-mail>메일 주소</span>`가 된다. 렌더가 `null`이면 `null`이다.
  - 글: `const bodyHtml = renderBodyHtml(out.post.contentMd, { origin })`. 레이아웃은 `postLayoutHtml(out.post, { related: out.related, bodyHtml: bodyHtml ?? '', prerendered: bodyHtml !== null })`이다. `#post-data`는 그대로다.
  - 정적 경로: `staticMainHtml`이 `null`이면 지금의 `h1(title)`을 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `post-header.test.js` `postLayoutHtml marks a prerendered article`: `prerendered: true`이면 `<article class="article" data-prerendered>`, 기본값이면 `data-prerendered`가 없다.
  - `edge.test.js`
    - `static-pages mirror equals src/content`: `STATIC_MD.about === readFileSync('src/content/about.md','utf8')`, privacy, contact도 같다. 실패 메시지에 `run: node scripts/static-pages.mjs`를 넣는다.
    - 기존 `catch-all: about/privacy/contact ship one hidden <h1>…` 테스트를 바꾼다. `/about/`, `/privacy`, `/contact`의 main은:
      - `<article class="article static-page" data-prerendered>`로 시작한다.
      - `<h1`이 하나이고 그것은 `<h1 id="toc-heading-0">About</h1>`(각각 `개인정보처리방침`, `문의하기`)이다.
      - `list-sr`가 없다.
    - `/privacy`와 `/contact`에는 `<span data-mail>메일 주소</span>`가 있고 `%MAIL%`과 `@gmail.com`은 없다. 홈과 `/nope` 단언은 그대로다.
    - 기존 posts 테스트: `content_md: 'x'`일 때 main에 `<article class="article" data-prerendered><p>x</p>`가 있다.
    - 새 테스트 `posts: raw HTML body -> empty article without the marker, payload kept`: `content_md: 'a <b>x</b>'` → main에 `<article class="article"></article>`와 `id="post-data"`가 있고 `data-prerendered`는 없다.
- [ ] **Step 2: 실패 확인.** Run: `node --test tests/unit/edge.test.js tests/unit/post-header.test.js` → 새 단언들이 FAIL.
- [ ] **Step 3: 구현.** `scripts/static-pages.mjs`(세 파일을 읽어 `functions/_lib/static-pages.js`를 씀)를 만들고 한 번 실행한다. `postLayoutHtml`, `handlePost`, `staticMainHtml`, 정적 경로를 바꾼다.
- [ ] **Step 4: 통과 확인.** Run: `npm run test:unit` → 모두 PASS.
- [ ] **Step 5: 커밋.** `feat(edge): post and static page bodies in the first HTML`

### Task 4: SPA가 서버 본문 넘겨받기

**Files:**
- Create: `src/lib/server-body.js`, `tests/e2e/body-prerender.spec.js`
- Modify: `src/pages/post.js` (`load`), `src/pages/about.js`, `src/pages/privacy.js`, `src/pages/contact.js`, `src/lib/mail.js`
- Test: `tests/unit/mail.test.js`, `tests/e2e/body-prerender.spec.js`

**Interfaces:**
- Consumes: Task 2 `renderBodyHtml`, Task 3 `postLayoutHtml(…, { prerendered })`, `staticMainHtml`.
- Produces: `takeServerBody(pathname: string) -> string | null`(`src/lib/server-body.js`). 모듈을 처음 평가할 때 `document.querySelector('#main article[data-prerendered]')?.innerHTML`과 `location.pathname`을 잡아 둔다. `document`가 없으면 `null`이다. 첫 호출이 잡아 둔 것을 비운다. 경로가 같을 때만 HTML을 돌려준다(빈 문자열도 HTML이다).
- `post.load`, 세 정적 페이지 `load`는 `takeServerBody(location.pathname)`가 `null`이 아니면 `markdown.js`와 `.md`를 import하지 않고 그 HTML을 본문으로 쓴다(`??`). 글은 코드 블록, 링크 카드, 영상, 이미지 확대 모듈을 지금처럼 import한다. SPA `render`는 `prerendered`를 넘기지 않는다.
- `withMail(html)`: `%MAIL%`과 `<span data-mail>…</span>`, `<span data-mail="">…</span>`를 모두 mailto 링크로 바꾼다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `mail.test.js` `withMail replaces the edge slot too`: `withMail('<strong><span data-mail="">메일 주소</span></strong>')`와 `withMail('<span data-mail>메일 주소</span>')`에 각각 mailto 링크가 하나 있고 `data-mail`이 없다. `%MAIL%` 기존 단언은 그대로다.
  - `body-prerender.spec.js`
    - 헬퍼 `edgeMain(page, path, mainHtml)`: 문서 응답의 `<main id="main" tabindex="-1"></main>`를 `mainHtml`이 든 main으로 바꾼다. 원문이 없으면 `route.abort()`다(`shell.spec.js`의 `edgeHiddenFooter`와 같은 방식).
    - 글 mainHtml은 `postLayoutHtml(fx.post, { related: fx.related, bodyHtml: body ?? '', prerendered: body !== null }) + <script type="application/json" id="post-data">…</script>`이다. `body = renderBodyHtml(fx.post.contentMd, { origin: 'http://localhost:5173' })`.
    - API는 `mockPost`로 목. `markdown.js` 요청은 `page.on('request')`에서 URL에 `/src/render/markdown.js`가 든 것을 센다.
    1. `first visit adopts the server body`: 픽스처 tech 본문 + 이미지(`asset.taeuk.site` 목). `markdown.js` 요청 0, `.article .code-block__copy` 1개, 목차 보임, 이미지 클릭 시 `dialog.image-zoom` 열림.
    2. `no layout shift on takeover`: `addInitScript`로 `layout-shift` PerformanceObserver(buffered)를 단다. 글꼴 요청(`**/*.woff2`)은 abort한다. 본문이 보이고 1초 뒤 shift 합이 `< 0.01`이다.
    3. `SPA navigation renders on the client`: 1번 뒤 `a.post-nav__next` 클릭 → 다음 글 제목과 본문이 보이고 `markdown.js` 요청이 1 이상.
    4. `back to the first post renders it again`: 3번 뒤 `page.goBack()` → 첫 글 제목, 첫 글 본문 문장이 보인다.
    5. `first-load deep link lands on the heading`: `href + '#toc-heading-2'`로 접속 → `#toc-heading-2`가 `toBeInViewport()`.
    6. `raw-HTML post falls back to the client`: `contentMd: 'a <b>bold</b>'` → `body === null`이라 표시 없는 빈 article. `markdown.js` 요청 1 이상, `.article b` 글자 `bold`.
    7. `empty body is adopted`: `contentMd: ''` → `markdown.js` 요청 0, `h1.post-title` 보임, `[role=alert]` 0개.
    8. `static pages adopt; mail slot becomes a link`: `/about`(mainHtml은 `staticMainHtml('about', 'http://localhost:5173')`)은 `markdown.js` 요청 0, `.static-page h1` 글자 `About`. `/contact`, `/privacy`는 `a[href^="mailto:"]` 보임, `[data-mail]` 0개.
- [ ] **Step 2: 실패 확인.** Run: `node --test tests/unit/mail.test.js && npx playwright test tests/e2e/body-prerender.spec.js` → 새 단언들이 FAIL(1, 7, 8번의 요청 수, 메일 슬롯).
- [ ] **Step 3: 구현.** `server-body.js`, 네 페이지 `load`, `withMail`.
- [ ] **Step 4: 통과 확인.** Run: `npm run test:unit && npx playwright test` → 전체 PASS.
- [ ] **Step 5: 커밋.** `feat(spa): adopt the server-rendered body on first visit`

### Task 5: test-edge, 문서, 최종 검증

**Files:**
- Modify: `scripts/test-edge.mjs:69-70`(그리고 정적 페이지 검사 추가), `CLAUDE.md`, `.claude/skills/blog-platform/SKILL.md`, `docs/api.md`, `docs/seo-strategy.md`, `docs/post-merge-checklist.md`, `docs/superpowers/specs/2026-12-09-body-prerender-design.md`(상태 `구현됨(2026-12-09)`)

- [ ] **Step 1: test-edge 검사 바꾸기와 추가**
  - `post <main> has the empty article container`를 바꾼다. 새 이름은 `post <main> has the prerendered body`이고 조건은 `/<article class="article( essay)?" data-prerendered>\s*<(p|h[1-6]|ul|ol|pre|blockquote|div)\b/`이다.
  - 추가 `/about has the prerendered body`: `<article class="article static-page" data-prerendered>`와 `<h1 id="toc-heading-0">About</h1>`.
  - 추가 `/contact and /privacy hold no address, only the mail slot`: 둘 다 `@gmail.com`이 없고 `<span data-mail>`이 있다.
- [ ] **Step 2: 실행.** Run: `npm run test:edge` → 모든 줄 `ok`.
- [ ] **Step 3: 문서**
  - CLAUDE.md 1절 SEO 문단: 글과 /about·/privacy·/contact 본문을 엣지에서 렌더한다(`functions/_lib/body.js`, 원시 HTML과 주소 속 문자 참조는 거부해 클라이언트 경로로 감). SPA는 첫 방문에 넘겨받는다. 정적 페이지 세 개의 숨긴 h1은 렌더 실패 때만 쓴다.
  - CLAUDE.md 3절: import 가능 목록에 `markdown-core.js`를 넣고, `_lib/body.js`, `_lib/static-pages.js`(생성물)를 적는다.
  - blog-platform 2·4절: 위 내용, 그리고 `src/content/*.md`를 고치면 `node scripts/static-pages.mjs`를 실행해야 한다(단위 테스트가 잡음).
  - `docs/api.md`의 엣지 경로, `docs/seo-strategy.md`의 파일 지도와 "서버 HTML 본문" 항목.
  - `docs/post-merge-checklist.md`:
    - Cloudflare 대시보드 → Workers & Pages → it-security-blog → Metrics에서 글 페이지 CPU 시간을 확인한다.
    - 오류 1102가 보이면 Deployments에서 이전 배포를 Rollback하고, 이 작업을 되돌리는 커밋을 올린다.
  - 스펙 상태: `구현됨(2026-12-09)`.
- [ ] **Step 4: 전체 검증.** Run: `npm run build && npm run test:unit && npx playwright test && npm run lint:tokens && SKIP_BUILD=1 npm run check:bundle` → 모두 통과.
- [ ] **Step 5: 커밋.** `docs: body prerender`

### 컨트롤러(태스크 뒤, 서브에이전트 아님)
- `renewal`을 푸시하고 프리뷰 배포가 끝나기를 기다린다(`gh api …/check-runs`).
- curl로 글 몇 개와 세 정적 페이지의 서버 HTML에 본문이 있는지, `/contact`에 주소가 없는지 본다.
- search-visibility의 "서버 HTML 본문" 경고가 사라지는지 본다.
- CLS(390px, 1280px, 6회 중앙값)가 운영보다 나쁘지 않은지 본다.
- Lighthouse 모바일에서 글 페이지 Perf가 90 이상이고 TBT가 운영 이하인지 본다.
- 본문 이미지가 넘겨받을 때 깜빡이는지 본다.
