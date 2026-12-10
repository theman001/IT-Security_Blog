# 본문 프리렌더 설계

상태: 구현됨(2026-12-09). 승인 뒤 바꾼 것: 엣지 정화 수단을 HTMLRewriter에서 marked 렌더러 재정의로 바꿨다(5절, 내 판단). 최종 검토 뒤 넘겨받을 때 화면이 움직이지 않도록 목차 자리, 코드 블록 틀, 스크롤 위치 유지를 더했다(6.4절).

## 1. 의도
목록(PR #26)과 푸터(PR #27)는 이제 첫 HTML에 들어 있다. 하지만 글 본문과 About, 개인정보처리방침, 문의하기 본문은 아직 JS로만 그린다. 그래서 JS를 실행하지 않는 크롤러(네이버 Yeti 등)는 링크는 따라가도 내용을 읽지 못한다. search-visibility의 "서버 HTML 본문" 경고도 이것 때문이다. 이 작업은 본문을 엣지에서 HTML로 바꿔 첫 응답에 넣는다. SPA는 첫 방문에서 그 본문을 다시 만들지 않고 그대로 넘겨받는다.

## 2. 목표 / 비목표 / 반목표
- 목표
  - `/posts/*`, `/about`, `/privacy`, `/contact`의 첫 HTML에 정화된 본문이 들어 있다.
  - 첫 방문에서 SPA는 marked와 DOMPurify를 돌리지 않는다. 코드 블록 꾸미기, Prism, 목차, 링크 카드, 영상, 이미지 확대는 지금처럼 붙인다.
  - 사람이 보는 화면은 지금과 같다. 본문은 더 일찍 보인다.
- 비목표
  - 브리핑(`/briefing*`). 항상 noindex이고, 본문이 AI가 만든 신뢰할 수 없는 입력이다. 지금처럼 클라이언트에서만 그린다.
  - 글 꼬리(이 글을 계기로 쓴 글, 이전·다음 글). 지금처럼 SPA가 붙인다.
  - RSS 전문, JSON-LD `articleBody`. 나중 일이다.
- 반목표(이렇게 되면 실패)
  - 정화되지 않은 HTML이 브라우저에 닿는다.
  - 첫 화면에서 본문이 흔들리거나 밀린다(CLS).
  - 본문 변환이 실패해서 글 페이지가 500이 된다. 변환 실패는 본문 없이 지금처럼 응답해야 한다.
  - 문의하기의 메일 주소가 서버 HTML에 평문으로 들어간다.

## 3. 제약
- Cloudflare 무료 플랜이고 문서상 CPU 한도는 요청당 10ms다. 스파이크 결과는 아래 4절에 있다.
- XSS 규칙(CLAUDE.md 4절 8): 마크다운만 정화를 거쳐 HTML이 된다. 다른 DB 필드는 `escapeHtml`을 거친다.
- 엣지가 import하는 `src/` 코드는 순수 모듈이어야 한다. DOM, CSS, fetch, `api.js`를 쓰지 않는다.
- DB는 SELECT만 한다. 스키마 변경은 없다.
- 디자인 토큰 규칙과 기존 TBT 규칙(변환, 정화, 삽입, Prism을 각각 다른 태스크로)을 지킨다. 클라이언트 경로는 SPA 안에서 이동할 때 계속 쓰인다.

## 4. 스파이크 결과(2026-12-09, 시험 브랜치는 삭제함)
- Node에서 marked를 쟀다. 웜 상태는 글 하나에 1.3–6.5ms였다. 새 프로세스의 첫 호출은 길이와 상관없이 28–50ms였다.
- 실제 Workers 프리뷰에서 공개 글 36개를 배포 직후부터 요청했다. 변환 1회 + HTMLRewriter 1회로 모두 200이었다.
- 변환을 50회 반복해 요청당 CPU를 약 60–90ms 쓰게 해도 모두 200이었고, 오류 1102는 없었다.
- 결론: 지금 무료 플랜은 요청당 10ms를 엄격하게 끊지 않는다. 앞으로 바뀔 수 있으므로 머지 후 대시보드에서 CPU 지표를 확인하는 항목을 체크리스트에 넣는다.

## 5. 접근(사용자 선택)
- 변환 위치
  - **채택: 엣지에서 요청마다 변환한다.** 이 저장소만 고치면 되고, 스파이크로 CPU 문제가 없다는 것을 확인했다.
  - 뺀 것: 발행할 때 변환해서 DB 컬럼에 저장하는 방법. SQL과 Blog_Contents 저장소를 함께 바꿔야 하고 변환 코드가 두 저장소에 생긴다. Workers 유료 전환은 무료 플랜 유지가 전제라서 뺐다.
- SPA가 서버 본문을 다루는 방식
  - **채택: 첫 방문에서 그대로 넘겨받는다.** 본문이 첫 HTML과 함께 보이고, 첫 방문의 클라이언트 변환(TBT의 가장 큰 원인)이 없어진다.
  - 뺀 것: SPA가 다시 그려서 바꾸는 방법. 엣지와 SPA의 결과를 맞춰야 하는 수고는 같은데 TBT는 그대로다.
- 엣지 정화 수단(승인 뒤 바꿈, 내 판단)
  - **채택: marked 렌더러 재정의.** 원시 HTML을 거부하면(아래) 모든 태그는 marked의 렌더러와 우리 펜스가 만든다. 글자와 속성 값은 marked와 `escapeHtml`이 이스케이프한다. 그래서 엣지는 렌더러를 재정의해 후처리(제목 id, 표 감싸기, 바깥 링크, 이미지 규칙)와 URL 검사를 문자열을 만들 때 바로 한다. 순수 JS라 Node 단위 테스트로 직접 검증한다.
  - 뺀 것: HTMLRewriter. 정화를 검증하려면 테스트에 진짜 HTMLRewriter(miniflare나 새 개발 의존성)가 필요하다. 또 DOM 없이 문자열을 다시 파싱하므로 해석 차이라는 위험이 하나 더 생긴다. 원시 HTML을 거부하면 다시 파싱할 이유가 없다.
  - 뺀 것: 순수 JS 정화 라이브러리(새 의존성과 번들 증가), 정화를 하지 않는 방법(4절 8 규칙 위반).
  - **문자 참조 위험(2026-12-09 확인).** marked는 링크와 이미지 주소 안의 문자 참조를 풀지 않고 그대로 내보낸다. `[a](java&#x09;script:alert(1))`는 `href="java&#x09;script:alert(1)"`이 되고 `javascript&colon;alert(1)`도 그대로 나온다. 브라우저는 이것을 풀어 `javascript:`로 읽는다. DOMPurify는 풀린 값을 검사하므로 막지만, 문자열만 보는 검사는 놓친다. 그래서 엣지는 주소에 marked가 쓰는 다섯 개(`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`) 밖의 문자 참조가 있으면 문서 전체를 그리지 않는다(`null`, 클라이언트 경로).
- **원시 HTML이 든 마크다운은 엣지에서 그리지 않는다(내 판단, 검토자 질문 1).**
  - 공개 글 36개와 정적 페이지 3개, 모두 39개 문서를 2026-12-09에 marked lexer로 확인했다. 원시 HTML(`html` 토큰)은 0개였다.
  - 그래서 엣지는 marked가 만드는 구조와 우리 펜스(`link`, `youtube`)만 내보낸다. 마크다운에 원시 HTML이 하나라도 있으면 그리지 않는다(`null`). 그 글은 지금처럼 SPA가 DOMPurify로 그린다.
  - 이렇게 하면 DOM 없이 HTML을 다루는 데서 생기는 위험(잘못된 중첩, svg/math/noscript 같은 mutation XSS)이 엣지 경로에 들어오지 않는다. 엣지와 클라이언트 결과도 브라우저가 파싱한 뒤에는 같아질 수 있다.

## 6. 설계

### 6.1 공유 마크다운 핵심(순수 모듈)
- 새 파일 `src/lib/markdown-core.js`에 엣지와 SPA가 함께 쓰는 순수 부분을 모은다.
  - marked 설정: `del` 토크나이저 끔, `gfm: true`, `breaks: false`.
  - ```` ```link ````/```` ```youtube ```` 펜스 렌더러(`linkCard`, `videoEmbed`).
  - 이미지 크기 힌트 정규식(`^(\d{1,5})x(\d{1,5})$`).
  - 바깥 링크 판정(`https?://`, `//`이고 origin이 다른 것).
- `FORBID_TAGS`, `FORBID_ATTR`, DOMPurify, DOM 후처리는 클라이언트만 쓰므로 `src/render/markdown.js`에 남는다.
- `src/render/markdown.js`는 이 모듈을 import해서 지금과 같이 동작한다. 클라이언트 결과는 바뀌지 않아야 한다.
- 이 모듈은 `escape.js`, `youtube.js`만 import한다(둘 다 순수). `functions/`가 import할 수 있는 목록(CLAUDE.md 3절, blog-platform 스킬 2절)에 추가한다.

### 6.2 엣지 본문 렌더러
- 새 파일 `functions/_lib/body.js`. 함수는 `renderBodyHtml(md, { origin }) -> string | null`이다(동기).
  1. lexer로 토큰을 만들고 모든 토큰(중첩 포함)을 훑는다. `html` 토큰(블록, 인라인)이 하나라도 있으면 `null`이다.
  2. `markdown-core` 설정에 엣지용 렌더러 재정의를 더한 marked로 HTML 문자열을 만든다. 제목 번호는 호출마다 0부터 센다.
  3. 결과의 태그 이름을 모두 확인한다. 아래 집합 밖이면 `null`이다. 글자는 이스케이프되어 있으므로 결과의 `<`는 모두 진짜 태그다. 방어용으로, 정상 경로에서는 생기지 않는다(marked를 올렸을 때의 변화를 잡는다).
     - `p`, `h1`–`h6`, `a`, `img`, `em`, `strong`, `code`, `pre`, `blockquote`, `ul`, `ol`, `li`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `hr`, `br`, `div`, `span`
- 주소 검사(`a[href]`, `img[src]`, 펜스 링크 포함)
  - 주소에 다섯 개(`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`) 밖의 문자 참조가 있으면 `null`이다(5절 문자 참조 위험).
  - 다섯 개를 풀고 DOMPurify의 공백 문자(`ATTR_WHITESPACE`)를 지운 값을 DOMPurify 3.5.0의 기본 URI 규칙(`IS_ALLOWED_URI`)으로 검사한다. 맞지 않으면 그 속성만 뺀다(DOMPurify와 같은 동작). 빌더가 세 정규식(아래 `ATTR_VALUE_BREAKOUT` 포함)을 소스에서 옮겨 오고 버전을 주석에 적는다. marked는 링크 주소를 거르지 않으므로 이 검사가 `[x](javascript:…)`를 막는다.
  - 내보내는 속성 값(`href`, `src`, `alt`, `title`)이 DOMPurify 3.5.0의 `ATTR_VALUE_BREAKOUT` 규칙(`SAFE_FOR_XML`, 풀린 값 기준)에 걸리면 그 속성을 뺀다(일치).
- 렌더러 재정의(지금 `renderMarkdown`의 DOM 단계와 같은 결과)
  - 제목: 문서 순서대로 `id="toc-heading-N"`.
  - 표: `<div class="table-wrap">`로 감싼다.
  - GFM 작업 목록의 체크박스는 내보내지 않는다(DOMPurify가 `input`을 지우는 것과 일치).
  - 바깥 링크에는 `target="_blank" rel="noopener noreferrer"`. origin은 호출자가 주는 `SITE_URL` 기준 origin이다. 펜스의 링크(링크 카드, 영상 재생 링크)도 같다.
  - `img`: 주소 검사 뒤 `https:`이거나 스킴이 없는 것만 남긴다(그 밖은 요소째 뺀다). `https://i.ytimg.com/`이면 `referrerpolicy="no-referrer"`. 크기 힌트 `title`은 `width`/`height`로 바꾸고 `title`을 뺀다(값이 양수일 때만). `loading="lazy"`, `decoding="async"`. 영상 썸네일도 같다.
- 실패: 예외가 나면 `null`을 돌려준다. 오류 이름만 로그에 남긴다.

### 6.3 글 페이지(엣지)
- `handlePost`(`postMainHtml`)는 `withCodeChrome(renderBodyHtml(post.contentMd, { origin }))`의 결과를 `postLayoutHtml(post, { related, bodyHtml, prerendered: true })`로 넣는다(코드 블록 틀은 6.4).
- `postLayoutHtml`은 `prerendered`일 때 `<article class="article…" data-prerendered>`를 붙인다.
- 렌더 결과가 `null`이면 지금처럼 빈 article이고 표시도 없다.
- 인라인 `#post-data`는 그대로다(`contentMd` 포함). 서버 본문이 없을 때 SPA가 지금처럼 변환할 수 있게 하려는 것이다.
- 엣지 캐시 정책은 바꾸지 않는다.

### 6.4 SPA가 넘겨받기(글)
- `post.load`는 다음 세 조건이 모두 맞으면 `renderMarkdown` 대신 그 article의 `innerHTML`을 `bodyHtml`로 쓴다.
  - 이번 데이터가 인라인 `#post-data`에서 왔다(첫 방문).
  - `#main article.article[data-prerendered]`가 있다.
  - 슬러그가 같다.
- 넘겨받는 것은 한 번뿐이다(`#post-data`와 같은 규칙). 그 뒤 SPA 안에서 이동할 때는 지금처럼 클라이언트에서 변환한다.
- `render`는 같은 레이아웃 마크업을 만들고 라우터가 `#main`을 그것으로 바꾼다. 같은 마크업만으로는 화면이 그대로가 아니었다(최종 검토, 2026-12-09). `mount`가 목차와 코드 블록 틀을 본문 위에 끼워 넣고, 다시 만든 블록은 `content-visibility`가 기억한 높이를 잃는다. 그래서 아래 세 가지를 더했다. `mount`가 하는 일(코드 블록, Prism, 목차, 링크 카드, 영상, 이미지 확대, 사이드바)은 같다.
  - 모바일 목차 자리: `postLayoutHtml`이 본문에 `h2`/`h3`(목차 id)가 `TOC_MIN`(3)개 이상이면 접힌 `<details class="post-toc-mobile">`를 본문 바로 앞에 넣는다(에세이 제외, `sidenavMobileSlot`과 같은 방식). 엣지와 SPA가 같은 함수를 쓰고, `mount`는 그 안에 목차 `<nav>`만 붙인다.
  - 코드 블록 틀: 엣지는 `renderBodyHtml` 뒤의 별도 단계(`withCodeChrome`, `functions/_lib/body.js`)로 `<pre><code>`마다 `.code-block` 틀과 언어 표시 막대를 보낸다. `enhanceCodeBlocks`는 그 막대에 복사 버튼만 붙이고 Prism을 건다. 막대는 버튼이 있든 없든 높이가 같다(`.code-block__lang`의 최소 높이 = 버튼 높이). `renderBodyHtml`의 결과와 일치 테스트는 그대로다.
  - 스크롤 위치: 첫 렌더에서 `location.hash`가 없고 이미 스크롤돼 있으면(글 중간에서 새로고침) 라우터가 바꾸기 전에 화면 맨 위 블록의 순번과 위치를 적어 두고, 바꾼 뒤 그 위 블록들을 그려(`revealAbove`) 같은 위치로 `scrollBy`한다. 반목표(본문이 밀림)가 "라우터는 바꾸지 않는다"보다 앞선다.
- `data-prerendered`는 엣지가 보낸 마크업에만 있다. SPA의 `render`는 이 표시 없이 마크업을 만든다. 넘겨받기 판단은 "첫 방문인가"로 한다.
- 넘겨받기 방식(내 판단, 검토자 질문 3): 새 모듈 `src/lib/server-body.js`가 앱 시작 때 한 번 `#main article[data-prerendered]`의 `innerHTML`과 그때의 `location.pathname`을 잡아 둔다. `takeServerBody(pathname)`은 경로가 같을 때 한 번만 그 HTML을 돌려준다. 글과 세 정적 페이지가 같은 함수를 쓴다. `#post-data`가 없는 정적 페이지에도 같은 신호가 된다.
- 라우터는 스크롤 위치 유지(위) 말고는 바꾸지 않는다. `render`가 같은 마크업을 돌려주고 라우터가 `#main`을 바꾸는 흐름은 목록 프리렌더와 같다. 본문 이미지가 다시 만들어지면서 깜빡이는지는 프리뷰 검증(6.7)에서 본다.

### 6.5 About, 개인정보처리방침, 문의하기
- 엣지는 6.2의 `renderBodyHtml`로 세 마크다운을 그린다. `mainHtml`은 SPA의 `render`와 같은 `<article class="article static-page" data-prerendered>…</article>`이다.
- 지금 넣는 숨긴 `.list-sr` `<h1>`은 이 세 페이지에서는 뺀다. 마크다운 첫 줄이 `# …`라서 본문에 보이는 `<h1>`이 생긴다. DB 오류와 상관없는 정적 페이지라 대체 경로는 렌더 실패(`null`)일 때만 쓴다(그때는 지금처럼 숨긴 `<h1>`).
- 마크다운 전달: Pages Functions 번들은 `.md`를 바로 import하지 못한다. 그래서 세 파일 내용을 문자열로 담은 순수 모듈 `functions/_lib/static-pages.js`를 두고, 단위 테스트가 `src/content/*.md`와 같은지 확인한다(`sections.js` 미러와 같은 방식). 빌더가 생성 스크립트를 둘지 손으로 맞출지 정한다. 단, 테스트가 어긋남을 반드시 잡아야 한다.
- 메일 주소: 엣지는 `%MAIL%`을 서버 HTML에서 주소로 바꾸지 않는다. 대신 `<span data-mail>메일 주소</span>`로 바꾼다. SPA의 `withMail`은 `%MAIL%` 토큰(클라이언트에서 그린 경우)과 이 자리 표시(넘겨받은 경우)를 모두 메일 링크로 바꾼다. 두 경우 모두 굵은 글씨 한 줄이라 높이가 같다. `npm run check:bundle`의 `@gmail.com` 금지는 그대로다. test-edge에 `/contact` HTML에 `@gmail.com`이 없는지 검사를 추가한다.
- SPA의 세 페이지 `load`도 6.4와 같은 규칙으로 넘겨받는다(첫 방문 + `data-prerendered` + 경로 일치). 문의하기는 넘겨받은 뒤 `withMail`을 적용한다.

### 6.6 테스트
- 엣지 렌더러는 순수 JS라 Node 단위 테스트(`npm run test:unit`)로 직접 검증한다. 네트워크와 DB 없이 도는 조건은 그대로다.
- 정화 사례: 원시 HTML이 든 마크다운(`tests/fixtures/api/post-xss.json` 본문 포함)은 `null`이어야 한다. 원시 HTML이 없는 경로에서는 아래 각 경우를 최소 한 번씩 넣는다.
  - `[x](javascript:…)`, `[x](JaVaScRiPt:…)`, `vbscript:`, `data:text/html` 링크(속성이 빠져야 함)
  - 문자 참조 변형 `java&#x09;script:`, `javascript&colon;`, `&#106;avascript:`(문서 전체가 `null`이어야 함), `?a=1&b=2` 같은 보통 주소(그대로 남아야 함)
  - `![x](data:…)`, `![x](http://…)` 이미지(지워져야 함), 상대 경로와 `https:` 이미지(남아야 함)
  - 크기 힌트 제목(`"800x600"`), 일반 제목, 0이나 너무 큰 값
  - GFM 작업 목록 체크박스(지워져야 함), 표, 바깥 링크와 같은 사이트 링크, `link`/`youtube` 펜스의 잘못된 URL(일반 코드 블록이 됨)
- 일치 테스트: 원시 HTML이 없는 픽스처 글들과 세 정적 페이지에서 엣지 결과와 클라이언트 `renderMarkdown` 결과가 같은지 확인한다. Playwright 브라우저에서 두 결과를 같은 방식(`template`에 넣고 다시 직렬화)으로 파싱하고, 속성 순서만 정규화한 뒤 정확히 같아야 한다. 엣지 문자열과 DOM 직렬화의 표기 차이(`&#39;`와 `'` 등)는 이 파싱이 없앤다.
- e2e
  - 서버 본문이 들어 있는 HTML에서 첫 방문에 `renderMarkdown`이 불리지 않는다.
  - 코드 블록, 목차, 이미지 확대가 동작한다.
  - 레이아웃이 움직이지 않는다. Layout Instability API는 다시 만든 노드의 이동을 보지 못하므로 위치로 잰다. 넘겨받기를 붙잡아 둔 채(`code-blocks.js` 요청 보류) 서버가 그린 화면의 본문 첫 블록, 첫 `<pre>`, 화면 안 블록의 `top`을 재고, 풀어 준 뒤 1px 안에서 같은지 본다(390x844, 820x1180, 1280x720, 웹폰트 차단, 맨 위와 스크롤한 경우).
  - SPA 안 이동은 지금처럼 클라이언트에서 변환한다.
- test-edge(실제 DB)
  - 글 하나의 서버 HTML에 `data-prerendered`와 본문 문단이 있다.
  - 그 글의 모바일 목차 자리는 `h2`/`h3`가 3개 이상일 때만 있고(에세이 제외), `<pre>`마다 코드 블록 막대가 있다.
  - `/about`에 본문이 있다.
  - `/contact`에 `@gmail.com`이 없다.

### 6.7 검증(프리뷰)
- curl로 글 몇 개와 세 정적 페이지의 서버 HTML에 본문이 있는지 본다.
- search-visibility에서 "서버 HTML 본문" 경고가 사라지는지 본다.
- CLS(390px, 1280px, 6회 중앙값)가 운영보다 나쁘지 않다.
- Lighthouse 모바일에서 글 페이지 Perf가 90 이상이고, TBT가 운영보다 낮거나 같다.
- 머지 후 체크리스트: Cloudflare 대시보드 → Workers & Pages → it-security-blog → Metrics에서 글 페이지 CPU 시간을 확인한다.

### 6.8 CPU 한도가 나중에 엄격해지면(내 판단, 검토자 질문 2)
- 별도 끄기 스위치(환경 변수)는 두지 않는다. Pages 환경 변수는 다음 배포부터 적용되므로 즉시 끄는 수단이 되지 못한다.
- 대응은 지금 문서의 롤백과 같다. Pages 대시보드에서 이전 배포로 되돌리면 바로 적용된다. 그다음 이 작업을 되돌리는 커밋을 올린다. `docs/post-merge-checklist.md`에 오류 1102가 보이면 이렇게 하라고 적는다.

## 7. 빌더에게 남긴 것
- DOMPurify 정규식(`IS_ALLOWED_URI`, `ATTR_WHITESPACE`, `ATTR_VALUE_BREAKOUT`)을 옮겨 오는 구체 방법과 모듈 구성.
- 렌더러 재정의 방법(marked 기본 렌더러를 감쌀지 다시 쓸지), 펜스가 바깥 링크와 썸네일 속성을 받는 방법. 일치 테스트가 기준이다.
- `static-pages.js`를 만드는 방식(생성 스크립트 또는 수동 + 테스트).
- 메일 자리 표시의 정확한 문구.
- 정규화 비교의 세부 규칙.
