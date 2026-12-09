# 푸터 프리렌더 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 모든 엣지 HTML의 첫 응답에 푸터 링크(About, 문의하기, 개인정보처리방침)를 넣는다. 사람에게는 지금처럼 첫 렌더 뒤에 보인다.

**Architecture:** 푸터 마크업을 순수 모듈 `src/lib/site-footer.js`로 옮긴다. 엣지 `renderShell`은 헤더와 같은 방식으로 `body > footer`를 `hidden` 상태로 채운다. SPA `mountFooter`는 같은 마크업을 쓰고 지금과 같은 시점에 `hidden`을 푼다.

**Tech Stack:** Vanilla JS(ES modules), Cloudflare Pages Functions(HTMLRewriter), node --test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-footer-prerender-design.md`

## Global Constraints
- 브랜치 `renewal`만 쓴다. `main`에 커밋하거나 푸시하지 않는다. DB 변경은 없다.
- `src/lib/site-footer.js`는 순수 모듈이다. DOM, CSS import, `fetch`, `api.js`를 쓰지 않는다. `functions/`가 import할 수 있는 목록(CLAUDE.md 3절, blog-platform 스킬 2절)에 추가한다.
- 마크업은 지금 `src/components/footer.js`와 글자 하나까지 같다. 링크 순서는 About, 문의하기, 개인정보처리방침이고 `data-link`를 유지한다. 저작권 표시는 `ⓒtheman`이다.
- 엣지 푸터 속성은 `class="site-footer"`와 `hidden`이다. `src/main.js`의 푸터 마운트 시점(첫 렌더 뒤, 최대 1.5초)은 바꾸지 않는다.
- 색, 간격, 반경, 글꼴은 토큰만 쓴다(`npm run lint:tokens`).
- 완료 전 검증: `npm run test:unit`, `npx playwright test`, `npm run test:edge`, `npm run lint:tokens`, `npm run check:bundle`, 프리뷰 확인.

## Review Focus
1. 엣지가 숨긴 푸터를 보낸 페이지에서 SPA가 푸터를 붙이면 푸터는 하나만 있어야 한다. 중복이 생기거나 숨긴 채로 남으면 안 된다(Task 1 e2e).
2. 데이터 요청이 멈춰도 숨긴 푸터는 지금처럼 약 1.5초 안에 보여야 한다(Task 1 e2e).
3. 글, 목록, 404 등 모든 엣지 HTML에 푸터가 들어가야 한다. 홈만 들어가면 안 된다(Task 1 단위 테스트에서 경로 3개).
4. 나중에 누가 `.site-footer`에 `display`를 주면 `hidden`이 깨져서 첫 화면에 푸터가 보이고 밀려난다. `shell.css`의 `.site-footer`에 주석을 남긴다(Task 1).
5. Vite 개발 서버(엣지 없음)에서도 푸터가 지금처럼 나와야 한다. 기존 e2e가 Vite에서 돌기 때문에 기존 푸터 테스트 통과로 확인한다(Task 1).

---

### Task 1: 공유 푸터 마크업, 엣지 채우기, SPA 표시

**Files:**
- Create: `src/lib/site-footer.js`
- Modify: `src/components/footer.js`, `functions/_lib/shell.js`(헤더를 채우는 `rw.on('body > header', …)` 바로 뒤), `src/styles/shell.css`(`.site-footer` 규칙 위 주석)
- Test: `tests/unit/site-footer.test.js`(새 파일), `tests/unit/edge.test.js`, `tests/e2e/shell.spec.js`

**Interfaces:**
- Produces: `siteFooterHtml(): string`. `body > footer`의 내부 HTML이고, `<div class="site-footer__inner">`로 시작한다.
- Consumes: 없음(`site.js` 등을 import하지 않는다).

- [ ] **Step 1: 실패하는 단위 테스트 작성**
  - `tests/unit/site-footer.test.js`, `site footer markup: three links in order, copyright`
    ```js
    const h = siteFooterHtml();
    assert.match(h, /^<div class="site-footer__inner">/);
    assert.deepEqual([...h.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]),
      [['/about', 'About'], ['/contact', '문의하기'], ['/privacy', '개인정보처리방침']]);
    assert.ok(h.includes('<p class="site-footer__copy">ⓒtheman</p>'));
    ```
  - `tests/unit/edge.test.js`, `every shell response prerenders the site footer, hidden until the SPA shows it`
    - `/posts/tech/a`(`renderShell` 직접), `/nope`, `/` 세 경로를 기존 헤더 테스트처럼 확인한다.
    - `r.rewrite.attrs['body > footer']`가 `{ class: 'site-footer', hidden: '' }`이다.
    - `r.rewrite.inner['body > footer']`가 `siteFooterHtml()`이다.
    - 파일 위쪽의 FakeHR 주석도 `body > footer`를 포함하도록 고친다.

- [ ] **Step 2: 실패 확인**
  - Run: `node --test tests/unit/site-footer.test.js tests/unit/edge.test.js`
  - Expected: `site-footer.js` 모듈이 없어서 실패하고, edge 테스트는 `body > footer`가 없어서 실패한다.

- [ ] **Step 3: 구현**
  - `src/lib/site-footer.js`: `siteFooterHtml()`이 지금 `footer.js`의 템플릿 문자열을 그대로 돌려준다. 맨 위 주석에 "SPA(components/footer.js)와 엣지(functions/_lib/shell.js)가 공유하는 순수 모듈"이라고 쓰고, 기존 행 구성 주석을 옮긴다.
  - `functions/_lib/shell.js`: `rw.on('body > footer', …)`에서 `class="site-footer"`와 `hidden=""` 속성을 주고, `setInnerContent(siteFooterHtml(), { html: true })`로 채운다. 주석에는 링크가 JS 없는 크롤러용이라는 것과, `hidden`이 첫 렌더 전 푸터 밀림(CLS)을 막는다는 것을 적는다.
  - `src/components/footer.js`: `mountFooter(el)`가 `className = 'site-footer'`, `innerHTML = siteFooterHtml()`, `el.hidden = false`를 한다.
  - `src/styles/shell.css`: `.site-footer` 위에 "엣지가 `hidden`으로 보내고 SPA가 첫 렌더 뒤에 푼다. 여기에 `display`를 주면 `hidden`이 깨진다"는 주석을 단다.

- [ ] **Step 4: e2e 추가**(`tests/e2e/shell.spec.js`)
  - 테스트 이름: `edge-sent hidden footer: shown once after the first render, never duplicated`.
  - `page.route`로 `/about` 문서 응답의 `<footer></footer>`를 `<footer class="site-footer" hidden>${siteFooterHtml()}</footer>`로 바꾼다. `injectInline`처럼 `route.fetch()`를 쓰고 문서 요청만 바꾼다.
  - 이동한 뒤 `footer a[href="/privacy"]`가 보이고(`toBeVisible`), `footer a[href="/privacy"]` 개수가 1이며, `footer[hidden]` 개수가 0인지 확인한다.
  - 같은 주입에 데이터 요청이 멈추는 경우도 하나 추가한다. 기존 테스트 `footer still mounts (within ~2s) when the page data request never answers`의 방식을 따르고, 2초 안에 보여야 한다.

- [ ] **Step 5: 통과 확인**
  - Run: `node --test tests/unit/site-footer.test.js tests/unit/edge.test.js` → PASS
  - Run: `npx playwright test tests/e2e/shell.spec.js` → PASS
  - 기존 푸터 테스트도 모두 통과해야 한다(Review Focus 5).

- [ ] **Step 6: 커밋**
  ```bash
  git add src/lib/site-footer.js src/components/footer.js functions/_lib/shell.js src/styles/shell.css tests/unit/site-footer.test.js tests/unit/edge.test.js tests/e2e/shell.spec.js
  git commit -m "feat(edge): footer links in the first HTML, hidden until the SPA shows them"
  ```

### Task 2: 실제 DB 엣지 검사, 문서, 검증

**Files:**
- Modify: `scripts/test-edge.mjs`, `CLAUDE.md`(1절 SEO at the edge 문장, 3절 `functions/`의 `src/` import 목록), `.claude/skills/blog-platform/SKILL.md`(2절 엣지 HTML, import 목록), `docs/api.md`(엣지 라우트 설명에서 헤더를 언급한 곳), `docs/seo-strategy.md`(첫 렌더 행, 파일 지도), 설계 문서 상태를 "구현됨(2026-12-09)"으로

- [ ] **Step 1: test-edge 검사 추가**
  - 기존 `check(name, ok, extra)`를 쓴다.
  - `/`의 서버 HTML에 `<footer class="site-footer" hidden>`이 있어야 한다.
  - 같은 HTML에 `href="/about"`, `href="/privacy"`, `href="/contact"`가 각각 있어야 한다.
  - `/nope`(404)에도 `<footer class="site-footer" hidden>`이 있어야 한다.

- [ ] **Step 2: 실행**
  - Run: `npm run test:edge`
  - Expected: `all edge checks passed`

- [ ] **Step 3: 전체 검증**
  - `npm run test:unit`, `npx playwright test`, `npm run lint:tokens`, `npm run check:bundle`가 모두 통과해야 한다.

- [ ] **Step 4: 문서를 고치고 커밋**
  - 커밋 메시지는 `docs: footer prerender`이다.

- [ ] **Step 5: 프리뷰 확인**(`renewal` 푸시 뒤, 캐시는 `Cache-Control: no-cache`로 우회)
  - curl: `/`, `/tech`, 글 하나, `/nope`의 HTML에 숨긴 푸터와 링크 3개가 있는지 본다.
  - search-visibility `--crawl --max-pages 60`: 고아 페이지가 0이어야 한다.
  - CLS(390px, 1280px, 6번 측정 중앙값): `/`, `/about`, `/tech`가 운영보다 나쁘지 않아야 한다.
