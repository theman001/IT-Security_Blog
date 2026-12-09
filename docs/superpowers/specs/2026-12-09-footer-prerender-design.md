# 푸터 프리렌더 설계 (짧은 설계)

상태: 구현됨(2026-12-09)

## 의도
`/about`, `/privacy`, `/contact`로 가는 링크는 JS로 그리는 푸터에만 있다. 그래서 JS를 실행하지 않는 크롤러(네이버 Yeti 등)는 링크로 이 세 페이지에 닿지 못한다. 목록 프리렌더(PR #26) 이후 search-visibility 크롤에서 남은 고아 페이지 3개가 바로 이 세 페이지다. 사이트맵에는 들어 있다.

## 목표 / 비목표
- 목표: 모든 엣지 HTML의 첫 응답에 푸터 링크 3개가 들어 있다. 사람이 보는 화면과 CLS는 지금과 같다.
- 비목표: `/about`, `/privacy`, `/contact`의 본문 프리렌더. 엣지에서 마크다운을 렌더링해야 하므로 글 본문 프리렌더(B)와 함께 따로 다룬다.
- 반목표: 푸터가 첫 화면에서 보였다가 본문이 들어올 때 밀려나는 것(CLS). 이 때문에 SPA는 첫 렌더 뒤에 푸터를 붙인다(커밋 `f48071d`, 홈 CLS 0.109 -> 0).

## 접근
1. **채택: 처음부터 HTML에 넣되 `hidden`으로 숨긴다.** 엣지가 `<footer class="site-footer" hidden>`에 마크업을 채운다. SPA는 지금과 같은 시점(첫 렌더 뒤, 최대 1.5초)에 `hidden`을 푼다. JS 없는 크롤러는 CSS와 상관없이 HTML의 `<a href>`를 읽는다. 화면 동작은 지금과 같다.
2. 처음부터 보이게 둔다: `<main>`이 처음에 거의 비어 있는 페이지(About, 개인정보처리방침, 문의하기, 404)에서 푸터가 헤더 밑에 있다가 밀려난다. CLS가 나빠지므로 뺐다.
3. 세 페이지 본문까지 프리렌더한다: 작업이 커서 뺐다(비목표).

## 설계
- 새 순수 모듈 `src/lib/site-footer.js`의 `siteFooterHtml()`이 `footer.js`의 지금 마크업(`.site-footer__inner`, 링크 3개, `ⓒtheman`)을 그대로 돌려준다. DOM, CSS, fetch를 쓰지 않는다. `functions/`가 import할 수 있는 목록에 추가한다.
- `functions/_lib/shell.js`의 `renderShell`이 `body > footer`에 `class="site-footer"`와 `hidden` 속성을 주고 `siteFooterHtml()`을 채운다. 헤더와 같은 방식이고 모든 엣지 HTML(글, 목록, 정적 페이지, 브리핑, 404)에 적용된다.
- `src/components/footer.js`의 `mountFooter`는 같은 마크업을 쓰고 `hidden`을 푼다. Vite 개발 서버처럼 엣지가 없어도 지금처럼 동작한다. `src/main.js`의 마운트 시점은 바꾸지 않는다.
- `.site-footer`에는 `display` 규칙이 없어서 `hidden`이 그대로 작동한다. 나중에 `display`를 주면 `hidden`이 깨지므로 그 자리에 주석을 남긴다.

## 검증
- 단위: `renderShell`이 `body > footer`에 `class`, `hidden`, `siteFooterHtml()`을 넣는다. `siteFooterHtml()`이 세 링크를 담는다.
- e2e: 엣지가 보낸 것처럼 숨긴 푸터가 들어 있는 HTML에서도 첫 렌더 뒤 푸터가 보인다.
- test-edge(실제 DB): `/`의 서버 HTML에 `href="/about"`, `href="/privacy"`, `href="/contact"`가 있다.
- 프리뷰: search-visibility `--crawl --max-pages 60` 고아 페이지 0, CLS(390px, 1280px)가 운영과 같다.

## 빌더에게 남긴 것
테스트 이름, 주석 문구, 문서(CLAUDE.md, blog-platform 스킬, `docs/api.md`, `docs/seo-strategy.md`)에서 고칠 문장의 위치.
