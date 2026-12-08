# DESIGN.md — 디자인 토큰 계약

실험 노트 · 차분한 숲 녹색 · 라이트/다크 · 한글 우선. 같은 노트에 형광펜 색만 다르게: 페이지는 하나의 녹색 포인트, 글과 카테고리 칩만 섹션 색. `src/styles/tokens.css`는 이 문서의 값을 그대로 옮긴다. 색/간격/반경/폰트/모션은 **여기 정의된 CSS 변수만** 쓴다(인라인 하드코딩 금지, `npm run lint:tokens`가 검사). 새 값이 필요하면 이 문서를 먼저 고친다. 디자인 시스템의 주인은 UI UX Pro Max(Editorial Grid / Magazine, Swiss Modernism 계열 후보에서 선택)이고, Impeccable은 검수만 한다.

## 1. 색상
팔레트는 소유자가 정했다(2026-12-08, 라이트·다크 모두). UI UX Pro Max 기준(`color-accessible-pairs`, `color-not-only`)으로 대비를 계산해 AA(일반 텍스트 4.5:1) 미달 세 곳만 색상(hue)을 유지한 채 밝기만 고쳤다: 라이트 기본 포인트 `#2F7A4F` → `#2D784D`(면 위 4.40 → 4.53), 라이트 칩 글자(포인트 85% + 본문 글자 15%), 주석 `#6E8076` → `#798B81`(라이트 코드 바탕 3.98 → 4.63).
라이트와 다크는 **같은 키**를 가진다(대칭). 두 테마에서 같은 값(문법색, 칩 투명도)은 `tokens.css`의 테마 무관 블록에 한 번만 둔다.

| 토큰 | 용도 | 라이트 | 다크 | 대비(라이트/다크) |
|---|---|---|---|---|
| `--color-bg` | 페이지 배경 | `#F4F6F1` | `#0F1512` | |
| `--color-surface` | 면(인라인 코드, 호버, 콜아웃) | `#E8EDE5` | `#16201B` | |
| `--color-fg` | 제목·본문 | `#17201B` | `#E3EAE5` | 15.3 / 15.1 (on bg) |
| `--color-fg-muted` | 보조 텍스트(날짜, 태그, 메뉴 기본) | `#5C6B62` | `#8FA197` | 5.2 / 6.8 |
| `--color-border` | 구분선, 테두리 | `#D5DDD3` | `#26332C` | |
| `--color-accent` | 기본 포인트(홈·목록·브리핑·메뉴, '전체' 칩) | `#2D784D` | `#7FD3A0` | 4.9 / 10.3 (면 위 4.5 / 9.3) |
| `--color-on-accent` | 포인트색 면 위 글자 | `#FFFFFF` | `#0F1512` | 5.4 / 10.3 |
| `--color-danger` | 오류 | `#B3261E` | `#F2837B` | 6.0 / 7.3 |
| `--color-focus` | 포커스 링 | `var(--color-accent)` | 같음 | |
| `--accent-tech` | 기술 포인트(청록 민트) | `#0F6F5C` | `#52DDB4` | 5.6 / 10.9 |
| `--accent-essays` | 사유 포인트(겨자 올리브) | `#76620A` | `#E2CC5E` | 5.5 / 11.5 |
| `--accent-trends` | 동향 포인트(코퍼) | `#B04A1F` | `#EE9468` | 5.0 / 8.0 |
| `--chip-ink` | 칩 글자 = 포인트와 `--color-fg` 혼합 비율 | `85%` | `100%` | 칩 바탕 위 4.9~5.5 / 6.4~8.5 |
| `--code-bg` | 코드 블록 배경(두 테마 모두 어둡다) | `#17201B` | `#0A0F0C` | |
| `--code-fg` | 코드 기본 | `#E3EAE5` | `#D7E0DA` | 13.6 / 14.3 |

테마 무관(한 번만 정의): `--chip-tint: 14%`(칩 바탕 = 포인트 14% 투명도), 문법색 `--code-keyword #8FC7E8`, `--code-string #B5D98A`, `--code-number #E8B87A`, `--code-function #D9C98A`, `--code-tag #F0A08C`, `--code-comment #798B81`, `--code-punct #A9B8B0`(라이트 코드 바탕 위 최소 4.6, 다크 5.4), `--code-rule`(코드 블록 안 선, `--code-fg` 18%), `--code-border`, `--focus-ring-code`(코드 위 포커스 링은 `--code-fg`: 포인트색은 어두운 코드 바탕에서 3:1이 안 된다).

선택자: 라이트는 `:root`, 다크는 `:root[data-theme="dark"]`. `data-theme`가 없으면 `@media (prefers-color-scheme: dark)`가 다크 값을 적용한다.

**섹션 포인트(범위 한정).** `data-accent="tech|trends|essays"`가 붙은 요소 안에서만 `--color-accent`가 그 섹션 색으로 바뀐다(`tokens.css`). 붙는 곳은 세 군데뿐: 글 페이지 루트(`.post`, 링크·브레드크럼·목차·사이드바 막대·인용선·버튼·포커스 링), 목록의 카테고리 칩(`.post-chip`), 헤더 메뉴의 섹션 링크(활성일 때 그 색). 홈·목록·브리핑 페이지 자체, '전체' 칩은 기본 포인트. 섹션별 배경색은 없다. `var()`를 쓰는 파생 토큰(`--color-focus`, `--focus-ring`)은 `:root, [data-accent]`에 다시 선언해 섹션 색을 따른다(커스텀 속성의 `var()`는 선언된 요소에서 풀리기 때문).

## 2. 타이포그래피
| 토큰 | 값 |
|---|---|
| `--font-body` | `"Pretendard Variable", Pretendard, system-ui, sans-serif` (본문 400, UI, 기본 제목 700) |
| `--font-display` | `var(--font-body)`: 제목·소제목. `[data-section="essays"]` 안에서는 `--font-essay-title`로 바뀐다(사유 글 페이지, 목록의 사유 글 제목, 홈 대표 사유) |
| `--font-essay-title` | `"Gowun Batang", serif` (사유 제목만, 700; 굵기 없는 목록 링크는 400) |
| `--font-logo` | `"JetBrains Mono", var(--font-body)` (사이트명 500; 한글 "의"는 Pretendard로 대체) |
| `--font-mono` | `"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace` (코드 400) |
| `--font-support` | `"Cafe24 Syongsyong", var(--font-body)` (후원 위젯 글자만; 16KB 서브셋, `src/assets/fonts/`, OFL 1.1) |
| `--font-definition` | `"Definition Serif", var(--font-essay-title)` (홈 "사유" 사전적 정의 한 줄만; 이롭게 바탕체 서브셋 9KB, `src/assets/fonts/`, OFL 1.1; 원본의 예약 글꼴 이름 때문에 내부 이름을 바꿈, NOTICE 참고) |

영문 전용 폰트는 본문에 쓰지 않는다(한글 글리프 필요). 폰트는 모두 npm 패키지로 자체 호스팅한다(`pretendard` 동적 서브셋 가변, `@fontsource/gowun-batang` 400/700, `@fontsource/jetbrains-mono` latin 400/500; `src/styles/fonts.css`를 첫 렌더 뒤에 지연 로드: 첫 페인트는 대체 글꼴이고 로드되면 swap). 한글은 `unicode-range` 서브셋이라 쓰인 글자의 조각만 내려받는다(Gowun Batang은 사유 제목이 있는 페이지에서만 받는다).

타입 스케일(modular, 1.2 비율 기반; `rem`, 루트 16px):
| 토큰 | 값 | 용도 |
|---|---|---|
| `--text-2xs` | `0.6875rem` | 카테고리 칩만(11px, 하한) |
| `--text-xs` | `0.75rem` | 라벨, 메타 |
| `--text-sm` | `0.875rem` | 보조 텍스트, 코드(인라인) |
| `--text-base` | `1rem` | 기술·동향 본문 |
| `--text-lg` | `1.125rem` | 사유 본문(글꼴은 같은 Pretendard) |
| `--text-xl` | `1.375rem` | 소제목(h3) |
| `--text-2xl` | `1.75rem` | h2, 카드 제목 |
| `--text-3xl` | `2.25rem` | 글 제목 |
| `--text-4xl` | `3rem` | 홈 대표 사유 제목(위 라벨은 "사유" + 사전적 정의 한 줄) |
줄간격: `--leading-tight: 1.25`(제목), `--leading-support: 1.125`(후원 버튼 두 줄 라벨), `--leading-body: 1.8`(모든 본문), `--leading-code: 1.6`. 굵기: `--weight-regular: 400`, `--weight-medium: 500`, `--weight-semibold: 600`(칩), `--weight-bold: 700`. 자간: 제목만 `--tracking-title: -0.01em`, 라벨 `--tracking-label: 0.08em`(대문자 라벨).
줄바꿈: 본문 기본값은 `word-break: keep-all; overflow-wrap: break-word`(한글은 어절 단위로 줄바꿈, 긴 URL·토큰만 강제 줄바꿈).
제목(`h1`~`h4`)은 `text-wrap: balance`(줄 길이를 고르게), 문단·목록(`p`, `li`)은 `text-wrap: pretty`(마지막 줄에 한 단어만 남지 않게)를 씁니다. 글 제목의 CVE 번호(`(CVE-2026-98232)`)는 `titleHtml()`이 `.cve`(inline-block)로 감싸서, 한 줄에 들어가면 통째로 다음 줄로 넘어가고 줄보다 길 때만 하이픈에서 나뉩니다.

## 3. 간격 · 폭 · 반경 · 모션
- 간격(4px 기반): `--space-1: 0.25rem`, `--space-2: 0.5rem`, `--space-3: 0.75rem`, `--space-4: 1rem`, `--space-6: 1.5rem`, `--space-8: 2rem`, `--space-12: 3rem`, `--space-16: 4rem`, `--space-24: 6rem`.
- 본문 폭: `--measure-tech: 72ch`, `--measure-essay: 60ch`, `--container: 72rem`(전체 레이아웃), `--toc-width: 14rem`.
- 반경: `--radius-sm: 0.25rem`, `--radius-md: 0.5rem`, `--radius-pill: 999px`(칩/태그만).
- 선: `--border: 1px solid var(--color-border)`, 강조 선 `--rule-strong: 2px solid var(--color-fg)`(마스트헤드).
- 모션: `--duration-fast: 120ms`, `--duration-base: 200ms`, `--ease: cubic-bezier(0.2, 0, 0, 1)`. `prefers-reduced-motion: reduce`에서는 모든 transition/animation을 0으로(읽기 진행선 포함).
  - 페이지 전환: SPA 이동 시 View Transitions API 크로스페이드(`--duration-base`, `router.js`). 첫 로드, reduced motion, 브라우저가 이미 제스처 전환을 보여준 뒤로가기(`hasUAVisualTransition`)에서는 생략. 미지원 브라우저는 즉시 교체.
  - 라이트/다크 전환: 테마 토글 클릭 시 같은 크로스페이드(`src/lib/motion.js`의 `withTransition`, 조건 동일). OS 테마를 따라가는 자동 변경은 즉시.
  - 버튼 누름: `button`, `.support-widget`이 `:active`에서 `scale(0.97)`(`--duration-fast`).
  - 스크롤: 목록 카드(`.post-card`, `.post-row`, `.pull-quote`)만 화면에 들어올 때 투명도와 `--space-4` 상승(scroll-driven `animation-timeline: view()`, 미지원 브라우저는 정지 상태). 글 본문에는 스크롤 모션을 넣지 않는다. 애니메이션 라이브러리는 쓰지 않는다.
- 브레이크포인트(미디어쿼리 값은 변수 불가이므로 문서화): 모바일 `<640px`, 태블릿 `<1024px`, 목차 고정은 `>=1200px`.
- 공용 선/포커스 토큰: `--rule: 1px solid var(--color-border)`, `--focus-ring: 2px solid var(--color-focus)`.
- 그림자는 쓰지 않는다(선과 면으로 위계). 터치 대상 최소 44x44px.

## 4. 컴포넌트 규칙
- **마스트헤드**: 위쪽 `--rule-strong` 선, 좌측 사이트명(`--font-logo`, 500), 우측 `Home · Tech · Trends · Essays · Briefing`(대문자 라벨 스타일) + 테마 토글. 현재 섹션 링크는 `aria-current="page"` + 밑줄 + 포인트색(섹션 링크는 `data-accent`로 그 섹션 색, Home·Briefing은 기본 포인트).
- **글 카드/목록 행**: 날짜(`--color-fg-muted`, mono 아님), 카테고리 칩(섹션 한글 이름: 기술·동향·사유) + 하위 카테고리 이름(섹션보다 깊을 때만), 제목(display), 요약 2줄 말줄임. 카드 배경은 면이 아니라 상단 가는 선. 카드·행·홈 최근 글 항목은 `data-section`을 가진다(사유 제목 글꼴). 홈의 Tech·Trends 두 열(1024px 이상)은 subgrid로 행을 공유해, 같은 순번의 카드가 같은 위치·높이를 갖는다(더 높은 카드 기준, 보통 좁은 Trends).
- **카테고리 칩(`.post-chip`)**: `data-accent`로 그 섹션 색. 바탕 포인트 `--chip-tint`(14%), 글자 포인트(`--chip-ink`), `--radius-pill`, `--text-2xs`(11px) `--weight-semibold`, 대문자 변환 없음. 글자가 항상 섹션을 말한다(색만으로 구분하지 않는다).
- **사유(Essays) 표현**: 홈에서는 `description`을 큰 인용(pull quote, 본문 글꼴)으로, 왼쪽에 accent 선(너비 `--space-1`). 사유 글 상세는 `--measure-essay`, 목차 없음, 상단 `--color-accent` 읽기 진행선(`--space-1` 높이).
- **연결 카드(related)**: `--border`, `--radius-md`, 라벨 "이 생각의 계기가 된 글" / "이 글에서 이어진 사유"(대문자 라벨 스타일, accent 색), 제목 + 요약 1~2줄.
- **칩(하위 카테고리 메뉴)**: `--radius-pill`, `--border`, 활성은 `--color-accent` 배경 + `--color-on-accent` 글자(기본 포인트; '전체' 포함). 최소 높이 44px(터치).
- **사이드바(글 상세, tech/trends/essays 전부)**: `>=1280px`에서 본문 왼쪽 열(폭 `--toc-width`, 목차와 같음, sticky). 전체 폭이 `--container`를 넘어 왼쪽 여백까지 쓴다(`#main:has(.post)`). 기술 / 동향 / 사유 세 섹션이 접이식 폴더(`<details>`)이고 각각 카테고리 트리와 글, 글 수를 가진다(폴더는 접고 펼치기만 하고 별도 "전체 보기" 링크는 없다). 현재 글이 있는 섹션과 폴더만 펼친 채 시작하고 나머지는 접힘, 현재 글은 accent 막대. 목차는 오른쪽 열(`>=1200px`)이고 사이드바와 목차 둘 다 제목(브레드크럼) 줄에서 시작한다. 두 열 자리는 첫 HTML부터 고정이라 내용이 늦게 와도 본문이 움직이지 않는다. 본문은 열에 맞춰 왼쪽 정렬(사유 글도 같은 x). `<1280px`는 본문 위의 접힌 `<details>`(사이드바), `<1200px`는 목차도 `<details>`.
- **목차**: 오른쪽 sticky, 현재 위치 항목에 accent 선, h3는 한 단계 들여쓰기, 모바일은 `<details>`.
- **코드 블록**: 두 테마 모두 어두운 바탕. `--code-*` 토큰만 쓴다(상단 바 선 `--code-border`, 언어 라벨 `--code-comment`, 복사 버튼 `--code-fg`, 포커스 링 `--focus-ring-code`), `--radius-md`, 가로 스크롤(줄바꿈 없음), 데스크톱에서 `--measure-tech`보다 최대 `--space-12` 넓게. 인라인 코드는 `--color-surface` 배경, `--radius-sm`.
- **표**: 세로선 없음, 머리글 아래/표 위아래 `--border`, 짝수 행 배경 없음. 좁은 화면은 래퍼 가로 스크롤.
- **인용(기술·동향)**: 조용한 콜아웃. `--color-surface` 배경, `--color-fg-muted` 글자, 선 없음(accent 선은 사유 인용 전용).
- **링크**: 본문 링크는 accent + 밑줄, 호버 시 밑줄 두께 증가. 포커스는 `outline: 2px solid var(--color-focus); outline-offset: var(--space-1)`(제거 금지).
- **빈 상태/오류**: 한 문장 안내 + 홈 또는 최근 글 링크. 아이콘 일러스트 없음.

## 5. 금지 패턴
- 하드코딩된 색(hex, rgb, hsl, 직접 oklch), 하드코딩 간격/폰트 크기/반경/폰트 패밀리.
- 그라데이션 배경·텍스트, 글로우/네온, 블러 유리 효과, 큰 그림자, 이모지 아이콘.
- 섹션별 배경색, 섹션 색을 글 페이지·카테고리 칩·헤더 섹션 링크 밖으로 넓히기, 색만으로 섹션 구분(칩에 글자 필수), 채도 높은 형광 녹색, 해커 터미널풍(검은 바탕 + 녹색 글자), 카테고리 그래프, 자동 재생 모션.
- 포커스 링 제거, 색만으로 정보 전달, 11px 미만 글자, 영문 전용 폰트를 한글 본문에 사용.
- `prefers-reduced-motion`을 무시하는 애니메이션.
- 라이트/다크 한쪽에만 있는 토큰 키.

## Scrollbars
Slim pill thumb on a transparent track (12px box, 2px transparent border), color `--scrollbar-thumb` (muted foreground at 45%), `--scrollbar-thumb-hover` (accent). Defined in `tokens.css`, applied globally in `base.css` (WebKit/Blink pseudo-elements; Firefox via `scrollbar-width: thin` + `scrollbar-color`).
