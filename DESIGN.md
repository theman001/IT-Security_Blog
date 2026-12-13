# DESIGN.md — 디자인 토큰 계약 (UI v2)

크림색 종이 · 짙은 숲 녹색 잉크 · 카키 다크 · 한글 우선. UI v2는 소유자의 개선안 명세(2026-12-10, 참고 폴더 `blog-ui-v2/`, 커밋하지 않음)를 옮긴 것이다. `src/styles/tokens.css`는 이 문서의 값을 그대로 옮긴다. 색/간격/반경/폰트/모션은 **여기 정의된 CSS 변수만** 쓴다(인라인 하드코딩 금지, `npm run lint:tokens`가 검사). 새 값이 필요하면 이 문서를 먼저 고친다. 디자인 시스템의 주인은 UI UX Pro Max이고, Impeccable은 검수만 한다.

## 1. 색상
팔레트는 소유자가 정했다(2026-12-10, 라이트·다크 모두). 모든 글자 쌍이 4.5:1 이상이다(아래 대비는 바탕 위 / 면 위).
라이트와 다크는 **같은 키**를 가진다(대칭). 두 테마에서 같은 값(문법색)은 `tokens.css`의 테마 무관 블록에 한 번만 둔다.

| 토큰 | 용도 | 라이트 | 다크 | 대비(라이트 / 다크) |
|---|---|---|---|---|
| `--color-bg` | 페이지 바탕 | `#FFFBEB` | `#1A1812` | |
| `--color-surface` | 면(선택된 항목, 카드, 상자, 인라인 코드, 호버) | `#F8F0D2` | `#221F17` | |
| `--color-fg` | 제목 글자, 반전 버튼 바탕 | `#15370D` | `#EDE6CC` | 12.8·11.6 / 14.2·13.2 |
| `--color-body` | 본문 글자 | `#1E3F15` | `#D9D2BA` | 11.4·10.4 / 11.7·10.9 |
| `--color-fg-muted` | 보조 글자(메뉴 기본, 날짜, 요약, 라벨) | `#4C6448` | `#BAB399` | 6.3·5.7 / 8.5·7.8 |
| `--color-border` | 구분선 | `#EEE4C4` | `#2D2A20` | |
| `--color-border-strong` | 진한 구분선, 테두리 버튼 | `#E5CD82` | `#433F2F` | |
| `--color-accent` | 링크, 현재 위치, 섹션 표시에만 | `#2F5E27` | `#A9CBA2` | 7.4·6.7 / 9.9·9.2 |
| `--color-on-accent` | 강조색 면 위 글자 | `#FFFFFF` | `#1A1812` | 7.6 / 9.9 |
| `--color-danger` | 오류 | `#B3261E` | `#F2837B` | 6.3·5.7 / 7.0·6.5 |
| `--color-focus` | 포커스 링 | `var(--color-accent)` | 같음 | |
| `--accent-tech` | 기술 섹션 색 | `#2F5E27` | `#A9CBA2` | 7.4 / 9.9 |
| `--accent-trends` | 동향 섹션 색 | `#7E6114` | `#D8C690` | 5.6 / 10.5 |
| `--accent-essays` | 사유 섹션 색(점은 속이 빈 원) | `#15370D` | `#EDE6CC` | 12.8 / 14.2 |
| `--code-bg` | 코드 블록 바탕(두 테마 모두 어둡다) | `#15370D` | `#12110C` | |
| `--code-fg` | 코드 기본 글자 | `#FFF2B4` | `#D9D2BA` | 11.8 / 12.5 |
| `--code-comment` | 언어 라벨, 주석 | `#A9B79F` | `#9E987F` | 6.3 / 6.5 |
| `--code-rule` | 코드 블록 안의 선 | `#24501A` | `#2A281E` | |

테마 무관(한 번만 정의): 문법색 `--code-keyword #A9CBA2`(코드 바탕 위 7.4 / 10.6), `--code-string #E5CD82`(8.5 / 12.1), `--code-punct #D8CFA0`(8.4 / 12.0), `--code-border`(`--code-rule` 1px), `--focus-ring-code`(코드 위 포커스 링은 `--code-fg`: 강조색은 어두운 코드 바탕에서 3:1이 안 된다). 스크롤바 `--scrollbar-thumb`(보조 글자 45%), `--scrollbar-thumb-hover`(강조색).

선택자: 라이트는 `:root`, 다크는 `:root[data-theme="dark"]`. `data-theme`가 없으면 `@media (prefers-color-scheme: dark)`가 다크 값을 적용한다. 테마 저장·초기화는 `src/lib/theme.js` 그대로다.

**섹션 색(범위 한정).** 두 가지 장치가 있다.
- `data-section="tech|trends|essays"`: `--section-color`를 정한다. 목록 항목·경로·About 줄의 섹션 점과 섹션 이름이 이 색을 쓴다. `essays`는 `--font-display`를 바탕체(`--font-essay`)로 바꾼다(사유 제목).
- `data-accent="tech|trends|essays"`: 그 요소 안에서만 `--color-accent`를 섹션 색으로 바꾼다. 붙는 곳은 글 페이지 루트(`.post`: 링크, 목차 표시, 읽기 진행선, 포커스 링)뿐이다. 홈·목록·브리핑·정적 페이지는 기본 강조색. 섹션별 배경색은 없다.
- `var()`를 쓰는 파생 토큰(`--color-focus`, `--focus-ring`)은 `:root, [data-accent]`에 다시 선언해 섹션 색을 따른다(커스텀 속성의 `var()`는 선언된 요소에서 풀리기 때문).

## 2. 타이포그래피
| 토큰 | 값 |
|---|---|
| `--font-body` | `"Pretendard Variable", Pretendard, system-ui, sans-serif` (본문, UI, 기본 제목) |
| `--font-display` | `var(--font-body)`: 제목·소제목. `[data-section="essays"]` 안에서는 `--font-essay` |
| `--font-essay` | `"Gowun Batang", serif` (사유 제목과 사유 본문, 홈 대표 사유 제목) |
| `--font-logo` | `"JetBrains Mono", var(--font-body)` (사이트명; 한글 "의"는 Pretendard로 대체) |
| `--font-mono` | `"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace` (코드, 날짜 숫자, h2 번호, CVE 배지, 푸터 "© theman") |

영문 전용 폰트는 본문에 쓰지 않는다(한글 글리프 필요). 폰트는 모두 npm 패키지로 자체 호스팅한다(`pretendard` 동적 서브셋 가변, `@fontsource/gowun-batang` 400/700, `@fontsource/jetbrains-mono` latin 400/500). `src/styles/fonts.css`는 첫 렌더 뒤에 지연 로드한다: 첫 페인트는 대체 글꼴이고 로드되면 swap. 한글은 `unicode-range` 서브셋이라 쓰인 글자의 조각만 내려받는다. 사유 글 하나를 끝까지 읽으면 약 650KB(그중 Gowun Batang 약 380KB), 기술 글은 약 470KB.

타입 스케일: 토큰 이름이 명세의 px 크기다(`rem`, 루트 16px). `--text-12-5`, `13`, `13-5`, `14`, `14-5`, `15`, `16`, `16-5`, `17`, `17-5`, `18`, `19`, `20`, `21`, `22`, `25`, `28`, `30`, `32`, `34`, `36`, `42`. 이전 스케일(`--text-sm/base/lg/xl/2xl/3xl`)은 `base.css`의 기본 h1~h3와 `article.css` 일부에만 남아 있다.

| 쓰임 | 크기 (모바일 640px 이하) |
|---|---|
| 홈 h1(태그라인) · 목록 h1 · 브리핑 h1 | 34 (28) |
| 글 제목 · 정적 페이지 h1 · 404 | 36 (28) |
| 사유 제목 | 42 (32), 바탕체 |
| 홈 대표 사유 제목 | 30, 바탕체 |
| 목록 항목 제목 | 20, `--weight-title` 650 |
| 요약(목록) | 15, 보조 글자, 두 줄 말줄임 |
| 글 본문 | 17.5 (16.5), 줄 간격 1.85, `--color-body` |
| 글 h2 / h3 | 25 / 19, h2 앞 두 자리 번호(mono 14, 보조 글자) |
| 브리핑 h2 | 22, 번호 같음 |
| 사유 본문 | 19 (17.5), 바탕체, 줄 간격 2 |
| 정적 페이지 첫 문장 / h2 / 본문 | 19 (18) / 21 / 17 (16.5) |
| 헤더 로고 / 메뉴 | 17 mono / 15 |

줄간격: `--leading-tight 1.3`(페이지 제목), `--leading-snug 1.4`(목록 제목, 카드 안 작은 제목), `--leading-normal 1.5`, `--leading-excerpt 1.65`, `--leading-base 1.7`(UI 글), `--leading-loose 1.8`, `--leading-body 1.85`(글 본문), `--leading-essay 2`(사유 본문), `--leading-code 1.65`. 굵기: `--weight-regular 400`, `--weight-medium 500`, `--weight-semibold 600`, `--weight-title 650`(목록 제목, 섹션 이름), `--weight-bold 700`. 자간: `--tracking-display -0.02em`(h1), `--tracking-heading -0.015em`(h2), `--tracking-title -0.01em`, `--tracking-label 0.08em`(남은 곳만; 새 화면에서 영어 대문자 자간 라벨은 쓰지 않는다).
줄바꿈: 본문 기본값은 `word-break: keep-all; overflow-wrap: break-word`(한글은 어절 단위로 줄바꿈, 긴 URL·토큰만 강제 줄바꿈).

## 3. 간격 · 폭 · 반경 · 모션
- 간격(4px 기반, 명세에 필요한 반 단계 포함): `--space-0-5 0.125rem`, `1 0.25rem`, `1-5`, `2`, `2-5`, `3`, `3-5`, `4 1rem`, `4-5`, `5`, `6 1.5rem`, `7`, `8 2rem`, `9`, `10`, `11`, `12 3rem`, `14`, `16 4rem`, `18`, `24 6rem`.
- 레이아웃: `--container 70rem`(1120px), `--page-pad`(24px, 640px 이하 18px), `--header-height 3.75rem`(60px), `--sticky-top 5.75rem`(sticky 열의 위치), `--touch 2.75rem`(누르는 영역 최소 44px), `--dot 0.4375rem`(섹션 점 7px), `--hairline 1px`, `--progress 0.1875rem`(읽기 진행선 3px).
- 폭: `--home-hero 44.25rem`(708px), `--home-aside 18.75rem`(300px), `--day-col 5.25rem`(홈 날짜 칸 84px), `--tree-width 13.75rem`(목록 카테고리 트리 220px), `--list-width 47.5rem`(760px), `--post-width 43.75rem`(글 본문 700px), `--toc-width 13.75rem`(목차 220px), `--essay-width 40rem`(사유·정적 페이지·404 열 640px), `--days-width 11.25rem`(브리핑 날짜 열 180px), `--briefing-width 46.25rem`(740px), `--measure-tech 72ch`, `--measure-essay 60ch`, `--main-min-height 60vh`.
- 반경: `--radius-sm 0.25rem`, `--radius-md 0.5rem`, `--radius-lg 0.625rem`(상자, 카드, 코드 블록, 표: 10px), `--radius-pill 999px`(남발 금지).
- 선: `--border` / `--rule`(1px `--color-border`), `--border-strong`(1px `--color-border-strong`), `--focus-ring`(2px `--color-focus`, `:focus-visible`, offset `--space-1`).
- 그림자는 쓰지 않는다(선과 면으로 위계).
- 모션 토큰: `--duration-fast 120ms`, `--duration-base 200ms`, `--duration-enter 420ms`(항목이 떠오르는 시간), `--stagger 25ms`(항목 사이 지연), `--duration-spin 360ms`(테마 아이콘 회전), `--duration-loading 1.2s`(로딩 선·회전 고리 한 바퀴), `--rise 0.625rem`(떠오르는 거리), `--ease cubic-bezier(0.2, 0, 0, 1)`.
- 움직임(`src/lib/motion.js`; anime.js는 쓸 때 동적 import로만 받고 첫 화면 번들에는 없다):
  - SPA로 페이지를 열 때: 목록 항목이 차례로 떠오르고(`enterIn`), 글·사유 제목 영역이 나타난다(`enterHead`). 서버가 그린 첫 화면은 움직이지 않는다.
  - 홈 거르기 탭: 밑줄이 미끄러지고(`slideBar`), 바뀐 항목이 떠오른다(`riseIn`). "더 보기"로 붙은 항목도 떠오른다.
  - 테마 전환: 아이콘 회전(`spinIcon`) + View Transitions 크로스페이드(`withTransition`). SPA 이동도 같은 크로스페이드(`--duration-base`).
  - 버튼 누름: `:active`에서 `scale(0.97)`(`--duration-fast`).
  - 로딩: 페이지 로딩이 300ms를 넘으면 화면 맨 위에 짧은 선이 지나간다(`html.is-loading`, `router.js`의 `LOADING_DELAY`). "더 보기"를 불러오는 동안 버튼에 회전 고리(`aria-busy`).
  - `prefers-reduced-motion: reduce`이면 모든 transition/animation이 0이 되고(로딩 선은 멈춘 선), anime.js 움직임은 실행하지 않는다.
- 브레이크포인트(미디어쿼리 값은 변수 불가이므로 문서화): 1041px 이상 글 목차 오른쪽 열(아래는 본문 위 접는 상자), 960px 이하 홈 한 단, 901px 이상 브리핑 날짜 열(아래는 "다른 날짜 보기" 상자), 860px 이하 카테고리 트리 숨김, 640px 이하 헤더 두 줄·홈 탭 숨김·날짜 칸이 묶음 위로·제목 축소. 390px에서도 가로 스크롤이 없어야 한다.

## 4. 컴포넌트 규칙
- **헤더**: 641px 이상 sticky, 640px 이하 static. 불투명 바탕, 아래 1px 구분선. 왼쪽 로고(`--font-logo` 17px), 메뉴 "기술 · 동향 · 사유 · 브리핑"(15px, 보조 글자), 현재 메뉴는 `--color-fg` + 아래 2px 밑줄(`aria-current="page"`). 오른쪽 44px 테마 버튼(해/달 아이콘). 640px 이하는 두 줄이고 둘째 줄 메뉴 네 칸이 너비를 똑같이 나눈다.
- **푸터**: 위 구분선. 왼쪽 "© theman"(mono, 보조 글자), 오른쪽 About · 문의하기 · 개인정보처리방침 · RSS.
- **섹션 점**: 7px 원, `--section-color`. 사유는 속이 빈 원(안쪽 1.5px 테두리). 점 옆에는 항상 섹션 이름 글자가 있다(색만으로 구분하지 않는다).
- **홈**: 위쪽 h1(태그라인; 사이트명은 같은 h1 안에 시각적으로 숨김)과 한 줄 소개, 오늘의 브리핑 띠(테두리 한 줄 링크 + 화살표). 961px 이상에서는 머리 영역도 두 열(본문 열 + 300px)이고 브리핑 띠는 오른쪽 열, 카테고리 위에 세로 가운데로 놓인다(CSS만, 마크업은 엣지와 공유하므로 그대로; 960px 이하는 소개 아래). 그 아래 메인 + 오른쪽 300px 사이드바(간격 64px, 960px 이하 한 단). 메인 첫 블록은 대표 사유(위 진한 구분선, 속 빈 원 + "대표 사유", 바탕체 제목, 요약, "날짜 · N분 · 읽어 보기 →"). 그 아래 최근 글을 날짜별로 묶는다(왼쪽 84px 칸에 mono `MM.DD` + 요일). 거르기 탭 "전체 · 기술 · 동향 · 사유"는 641px 이상에서만. 끝에 "이전 글 더 보기". 사이드바는 카테고리(기술·동향 두 열, 이름과 글 수)와 후원 상자. 화면 밖 날짜 묶음은 `content-visibility: auto`(첫 레이아웃 비용, TBT).
- **목록 항목(`.post-entry`)**: 메타 줄(섹션 점 + 섹션 이름 + 카테고리, 오른쪽 "N분"; 목록 페이지는 카테고리 · `YYYY.MM.DD` · N분) / 제목 20px 650 / 요약 15px 두 줄 말줄임. 항목은 `data-section`을 가진다(사유 제목은 바탕체).
- **섹션·카테고리 목록**: 경로(섹션 점 + 섹션 이름, 하위면 "› 상위 카테고리"), h1, 설명(섹션 첫 페이지와 설명이 있는 카테고리), "N개의 글". 왼쪽 220px 트리(현재 항목은 면 바탕 + 왼쪽 안쪽 3px 섹션 색 막대, 이름 옆 글 수) + 오른쪽 목록(최대 760px). 칩 줄: "전체 N"(현재 페이지, `--color-fg` 바탕 반전 글자) + 하위 카테고리 링크, 맨 아래 단계에는 없음. 사유 섹션은 트리와 칩 없이 목록만.
- **글 상세**: 경로(섹션 점 + 섹션 / 카테고리 / 하위 카테고리, 각각 목록 링크), 제목, 요약문 18px 보조 글자, 위아래 구분선 사이 메타 줄("YYYY년 M월 D일 · N분 분량", 수정일이 있으면 "수정 …"). 1041px 이상은 본문 700px + 오른쪽 220px sticky 목차(현재 제목에 강조색 왼쪽 선과 굵은 글자), 아래는 본문 위 접는 "목차". 왼쪽 사이드바는 없다. 끝: 태그(작은 테두리 링크), 이전/다음 글 두 카드(모바일도 양옆, 제목 세 줄 말줄임), "○○ 글 모두 보기", 후원 상자. 맨 위 3px 강조색 읽기 진행선.
- **본문(`.article`)**: h2 번호는 장식이라 접근 이름에서 뺀다. 제목의 "#" 앵커는 마우스 전용(`aria-hidden`, `tabindex=-1`). 메모·인용 상자는 면 바탕 + `--radius-lg`. 표는 바깥 테두리 + `--radius-lg`, 머리 행 면 바탕, 행 사이 구분선, 좁은 화면은 가로 스크롤. 인라인 코드는 면 바탕. 화면 밖 블록은 `content-visibility: auto`(사유 제외).
- **코드 블록**: 두 테마 모두 어두운 바탕, `--code-*` 토큰만, `--radius-lg`. 머리 줄에 언어 이름과 "복사" 버튼(누르면 1.6초 "복사됨"), 출력이 있으면 점선 아래 "출력" 영역. 가로 스크롤(줄바꿈 없음).
- **브리핑**: 왼쪽 180px sticky 날짜 목록(현재 날짜는 면 바탕, "이전 날짜 더 보기") + 본문 최대 740px, 900px 이하는 접는 "다른 날짜 보기". 위쪽: 경로 "브리핑", h1 "M월 D일 보안 브리핑", 요일 포함 날짜, 테두리 안내 상자(정보 아이콘 + `BRIEFING_NOTE`). 영역이 둘 이상이면 영역 이동 칩. 렌더링 뒤 DOM을 영역(`section.b-sec`)으로 재배치한다(`src/render/briefing-layout.js`): 뉴스·공지는 기사 목록(제목 링크 + 오른쪽 출처, 아래 한 줄 요약), 인사이트·동향·권고는 접힌 "AI 요약 · …" 상자, 취약점은 건수 줄 + 공급사 묶음 + CVE 줄(mono 배지, 심각도, 설명), 랜섬웨어는 네 칸 표. 모양이 예상과 다르면 렌더링된 그대로 보여준다. 제목과 상자 라벨의 이모지만 뗀다. 끝에 이전/다음 브리핑 두 카드. 화면 밖 건너뛰기는 영역이 아니라 영역 안 블록 단위다.
- **사유 글**: 가운데 640px 열. 위쪽 "사유" 경로(속 빈 원), 바탕체 제목, "날짜 · N분", 짧은 가로선. 본문 바탕체. 인용은 상자 없이 가운데 22px(모바일 21px) 글자. 맨 위 이 글의 계기가 된 글 카드(있을 때). 끝: "다음 사유"(바로 앞에 쓴 사유) 링크와 "목록" 버튼, 이 글에서 이어진 글 카드, 후원 상자("이 글이 생각할 거리가 됐다면 …"). 맨 위 2px `--color-fg` 읽기 진행선.
- **연결 카드(related)**: 테두리 + `--radius-lg`, 라벨 "이 생각의 계기가 된 글" / "이 글에서 이어진 글", 제목 + 요약 + 날짜.
- **정적 페이지(About·문의하기·개인정보처리방침)**: 가운데 640px 열, h1 36px, 첫 문장 19px(About은 사이트명만 mono), h2 21px. About의 섹션 목록과 연락처 목록은 줄 목록이다: 줄 전체가 링크, 오른쪽 화살표(새 탭 링크는 ↗), 호버 시 면 바탕. 섹션 줄은 섹션 점 + "기술 Tech"(영문 이름은 보조 글자) + 설명, 연락처 줄은 왼쪽 72px 라벨 열. 줄 목록은 마크다운의 링크로 고른다(`ul:has(a[href="/tech"])`, `ul:has(a[href="/rss.xml"])`): `src/content/about.md`의 링크를 바꾸면 스타일도 확인한다.
- **후원 상자**: 면 바탕, 문장 + `--color-fg` 바탕 버튼. 문장은 홈 사이드바 "글이 도움이 됐다면", 글 끝 "이 글이 도움이 됐다면 커피 한 잔으로 응원해 주세요.", 사유 끝 "이 글이 생각할 거리가 됐다면 커피 한 잔으로 응원해 주세요."
- **상태 화면**: 404와 오류는 정적 페이지와 같은 열(제목 또는 메시지, 한 줄 안내, 테두리 "홈으로" 버튼; 404는 아래 "최근 글"). 빈 목록("아직 글이 없습니다")과 빈 브리핑("아직 브리핑이 없습니다.")은 면 바탕 상자에 가운데 정렬. 아이콘 일러스트 없음.
- **링크**: 본문 링크는 강조색 + 밑줄. 포커스는 `--focus-ring` + `outline-offset: var(--space-1)`(제거 금지).

## 5. 금지 패턴
- 하드코딩된 색(hex, rgb, hsl, 직접 oklch), 하드코딩 간격/폰트 크기/반경/폰트 패밀리.
- 그라데이션, 빛 번짐, 반투명 유리 효과, 큰 그림자, 이모지 아이콘.
- 강조색을 링크·현재 위치·섹션 표시 밖에 쓰기, 섹션별 배경색, 색만으로 섹션 구분(점 옆에 섹션 이름 필수).
- 영어 대문자 자간 라벨, 왼쪽 색 막대 카드(목차와 목록 트리의 현재 위치 표시만 예외), 알약 모양 배지 남발.
- 포커스 링 제거, 색만으로 정보 전달, 12.5px 미만 글자, 영문 전용 폰트를 한글 본문에 사용.
- `prefers-reduced-motion`을 무시하는 움직임, 서버가 그린 첫 화면의 움직임, 첫 화면 번들에 anime.js 넣기.
- 라이트/다크 한쪽에만 있는 토큰 키.

## Scrollbars
Slim pill thumb on a transparent track (12px box, 2px transparent border), color `--scrollbar-thumb` (muted foreground at 45%), `--scrollbar-thumb-hover` (accent). Defined in `tokens.css`, applied globally in `base.css` (WebKit/Blink pseudo-elements; Firefox via `scrollbar-width: thin` + `scrollbar-color`).
