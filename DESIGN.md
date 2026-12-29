# DESIGN.md — 디자인 토큰 계약 (시안 A)

Cloud White 종이 · 남색 잉크 · Skyblue(누를 수 있는 것) · Scarlet(지금 여기, 핵심) · 깊은 남색 다크 · 한글 우선. 시안 A는 소유자의 명세(2026-12-13, 참고 폴더 `blog-ui-v3/`, 커밋하지 않음)를 옮긴 것이고 UI v2(카키)를 대신한다. `src/styles/tokens.css`는 이 문서의 값을 그대로 옮긴다. 색/간격/반경/폰트/모션은 **여기 정의된 CSS 변수만** 쓴다(인라인 하드코딩 금지, `npm run lint:tokens`가 검사). 새 값이 필요하면 이 문서를 먼저 고친다. 디자인 시스템의 주인은 UI UX Pro Max이고, Impeccable은 검수만 한다.

## 1. 색상
팔레트는 소유자가 정했다(2026-12-13, 라이트·다크 모두). 라이트와 다크는 **같은 키**를 가진다(대칭). 두 테마에서 같은 값은 `tokens.css`의 테마 무관 블록에 한 번만 둔다.

| 토큰 | 용도 | 라이트 | 다크 | 대비(바탕·카드) 라이트 / 다크 |
|---|---|---|---|---|
| `--color-bg` | 페이지 바탕 | `#F8FAFC` | `#0B1220` | |
| `--color-card` | 카드, 상자, 테마 버튼 바탕 | `#FFFFFF` | `#111B2E` | |
| `--color-fg` | 제목 글자(ink) | `#0F172A` | `#F1F5F9` | 17.1·17.9 / 17.1·15.7 |
| `--color-body` | 본문 글자 | `#111827` | `#E2E8F0` | 17.0·17.7 / 15.2·14.0 |
| `--color-fg-muted` | 보조 글자(요약, 메뉴 기본, 라벨) | `#334155` | `#B4C0CF` | 9.9·10.4 / 10.1·9.3 |
| `--color-fg-faint` | 흐린 글자(날짜, 캡션, 푸터) | `#475569` | `#8D9BB0` | 7.2·7.6 / 6.6·6.1 |
| `--color-border` | 구분선 | `#E2E8F0` | `#1E2A3F` | |
| `--color-card-border` | 카드 테두리 | `#E2E8F0` | `#22304A` | |
| `--color-border-strong` | 진한 선(테두리 버튼, 호버 선) | `#CBD5E1` | `#3B4D6B` | |
| `--color-surface` | 옅은 면(표 머리, AI 분석 상자, 목차 현재 항목) | `#F1F5F9` | `#16233A` | |
| `--color-surface-2` | 인라인 코드 바탕 | `#EEF2F7` | `#1C2A44` | |
| `--color-link` | **하늘색 글씨**: 링크, 경로, 목차 번호, eyebrow | `#6CC0EE` | `#1A73A8` | 1.9·2.0 / 3.6·3.3 (소유자 예외, 아래) |
| `--color-btn` / `--color-btn-hover` | 채운 버튼 바탕(흰 글자 `--color-on-btn`), 선택된 거르기 칩 | `#1A73A8` / `#155E8A` | 같음 | 흰 글자 5.2 |
| `--color-sky` | 장식: 헤더 띠, 로고 막대, 화살표, 카드 호버 테두리, 포커스 링 | `#2C99D6` | 같음 | |
| `--color-scarlet` | 점, 선, 밑줄, 테두리, 읽기 진행선(글자 아님) | `#EB2F33` | 같음 | |
| `--color-scarlet-text` | 작은 Scarlet 글자(절 번호, "N POSTS" 숫자, LATEST) | `#D0262A` | `#FF7477` | 5.0·5.3 / 7.1·6.6 |
| `--color-scarlet-soft` | Scarlet 테두리 버튼 호버 바탕 | `#FDECEC` | `#3A1418` | |
| `--color-hl` | 노란 형광펜 띠(단색) | `#FFE16D` | `#7A5F0A` | 위 제목 글자 13.8 / 5.5 |
| `--color-solid` / `--color-on-solid` / `--color-on-solid-muted` | 선택된 칸(트리 현재 항목, "전체 N" 칩, 브리핑 현재 날짜) | `#0F172A` / `#FFFFFF` / `#CBD5E1` | `#E2E8F0` / `#0B1220` / `#475569` | 17.9·12.0 / 15.2·6.1 |
| `--color-logo-bg` | 로고 사각형 | `#0F172A` | `#1A2742` | |
| `--color-danger` | 오류 | `#B3261E` | `#FF7477` | 6.2·6.5 / 7.1·6.6 |
| `--color-crit` / `--color-high` | 브리핑 심각도 점: 9.0 이상 / 7.0 이상 | `#B3261E` / `#A15C00` | `#FF7477` / `#F2AE5C` | 6.2 · 5.0 / 7.1 · 9.8 |
| `--code-bg` / `--code-frame` | 코드 블록 바탕 / 1px 테두리(라이트는 바탕과 같아 안 보임) | `#0F172A` / `#0F172A` | `#060B14` / `#22304A` | |
| `--code-fg` / `--code-comment` / `--code-rule` | 코드 글자 / 언어 이름·주석 / 블록 안 선 | `#E2E8F0` / `#94A3B8` / `#1E293B` | 같음 | 14.5·7.0 / 16.0·7.7 |

**섹션 태그 색**(팔레트와 독립, 팔레트를 바꿔도 유지): 바탕 / 글자.

| 섹션 | 라이트 | 다크 | 대비 |
|---|---|---|---|
| 기술 `--color-tag-tech(-bg)` | `#E5ECF6` / `#2B4068` | `#1B2A47` / `#AFC8F2` | 8.7 / 8.4 |
| 동향 `--color-tag-trends(-bg)` | `#DBEFE6` / `#0D3C2A` | `#123528` / `#8FE3C0` | 10.3 / 8.9 |
| 사유 `--color-tag-essays(-bg)` | `#F4EAF5` / `#5A3D57` | `#38223A` / `#EBBDE6` | 8.0 / 8.9 |

테마 무관(한 번만 정의): 문법색 `--code-keyword #6CC0EE`(코드 바탕 위 8.9 / 9.8), `--code-string #FFE16D`(13.8 / 15.2), `--code-punct #CBD5E1`(12.0 / 13.3; 코드 "복사" 버튼 글자도 이것), `--code-border`(`--code-rule` 1px), "대표 글" 배지 `--color-feat-bg #D0262A` + `--color-feat #FFFFFF`, 후원하기 버튼 `--color-support #D0262A`(흰 글자 5.3, 다크도 같음: 명세의 다크 `#FF7477` + 흰 글자는 2.6이라 소유자가 바꿈 2026-12-13) + `--color-support-hover`, `--color-focus`(= `--color-sky`), `--focus-ring`(2px), `--focus-ring-code`(코드 위는 `--code-fg`), 로고 가운데 막대 `--color-logo-bar #F8FAFC`, 목록 경로 사이 점 `--color-crumb-dot #93C5E8`. 스크롤바 `--scrollbar-thumb`(보조 글자 45%), `--scrollbar-thumb-hover`(sky).

선택자: 라이트는 `:root`, 다크는 `:root[data-theme="dark"]`. `data-theme`가 없으면 `@media (prefers-color-scheme: dark)`가 다크 값을 적용한다. 테마 저장·초기화는 `src/lib/theme.js` 그대로다.

**색 쓰임 규칙.**
- Skyblue는 누를 수 있는 것(링크, 채운 버튼, 선택된 거르기 칩, 목차·경로)과 장식(헤더 띠, 로고, 화살표, 포커스 링)에만.
- Scarlet은 "지금 여기 / 핵심"에만: 현재 메뉴 밑줄, 글 경로 앞 점, 절 번호(01·02…), "N POSTS"의 숫자, LATEST 라벨, 사유 제목 아래 짧은 선, 대표 글 배지, 후원하기 버튼, 브리핑 영역 번호, 브리핑 랜섬웨어 표의 국가 `KR`(`--color-feat-bg` 바탕 + `--color-feat` 글자, 소유자 2026-12-29), 읽기 진행선.
- **하늘색 글씨는 소유자 예외다**(2026-12-13): `--color-link`는 라이트 약 1.9:1, 다크 약 3.6:1로 4.5:1보다 낮다. 소유자가 고른 값이라 그대로 쓰고 임의로 바꾸지 않는다. 쓰는 곳(9단계 측정, 라이트 / 다크): 홈 eyebrow "IT · AI · SECURITY"(1.93 / 3.62), 홈 대표 글 "글 읽기 →"(2.02 / 3.33), 목록 영어 경로·글 경로의 섹션 이름·글과 정적 페이지 본문 링크·브리핑 eyebrow(1.93 / 3.62), 카드 바탕 위 링크와 링크 카드 주소(2.02 / 3.33), 브리핑 AI 상자 소제목(1.84 / 3.04). 새 화면에서 하늘색 글씨를 늘리지 않는다.
- 그 밖의 글자 대비는 모두 4.5:1 이상이다(위 표).
- 섹션 색 `data-section="tech|trends|essays"`: `--section-color`/`--section-bg`를 정한다. 섹션 태그(카드, 대표 글)와 섹션 점(About 줄)에만 쓴다. `essays`는 `--font-display`를 바탕체로 바꾼다(사유 페이지 제목; 홈·목록 카드 제목은 사유도 고딕, 소유자 2026-12-13). 섹션별 배경색이나 섹션별 강조색(v2의 `data-accent`)은 없다.

## 2. 타이포그래피
| 토큰 | 값 |
|---|---|
| `--font-body` | `"Pretendard Variable", Pretendard, system-ui, sans-serif` (본문, UI, 기본 제목) |
| `--font-display` | `var(--font-body)`: 제목·소제목. `[data-section="essays"]` 안에서는 `--font-essay` |
| `--font-essay` | `"Gowun Batang", serif` (사유 페이지 제목과 본문, 인용, "다음 사유" 제목) |
| `--font-logo` | `var(--font-body)` (사이트명: 헤더 로고와 About 첫 줄, 800) |
| `--font-mono` | `"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace` (코드, 날짜 숫자, 경로, 절·목차 번호, CVE ID, 글 수) |

영문 전용 폰트는 본문에 쓰지 않는다(한글 글리프 필요). 폰트는 모두 npm 패키지로 자체 호스팅한다(`pretendard` 동적 서브셋 가변, `@fontsource/gowun-batang` 400/700, `@fontsource/jetbrains-mono` latin 400/500). JetBrains Mono는 400/500 파일만 둔다: 명세가 600/700을 말하는 mono 글자도 500으로 쓴다(소유자 2026-12-13). `src/styles/fonts.css`는 첫 렌더 뒤에 지연 로드한다: 첫 페인트는 대체 글꼴이고 로드되면 swap. 한글은 `unicode-range` 서브셋이라 쓰인 글자의 조각만 내려받는다.

타입 스케일: 토큰 이름이 명세의 px 크기다(`rem`, 루트 16px). `--text-12`, `12-5`, `13`, `13-5`, `14`, `14-5`, `15`, `16`, `16-5`, `17`, `17-5`, `18`, `19`, `20`, `21`, `22`, `23`, `24`, `25`, `27`, `28`, `30`, `32`, `34`, `36`, `38`, `40`, `42`, `44`, `46`, `54`. 이전 스케일(`--text-sm/base/lg/xl/2xl/3xl`)은 `base.css`의 기본 h1~h3와 `article.css` 일부에만 남아 있다. **가장 작은 글자는 12px**(읽기 분량, AI 배지 등; 소유자 2026-12-13).

| 쓰임 | 크기 (좁은 화면) |
|---|---|
| 홈 h1(태그라인, 둘째 줄 형광펜) | 54 (860px 이하 44, 640px 이하 38), 800 |
| 목록 h1 · 브리핑 h1 | 46 (860px 이하 36, 640px 이하 32), 800 |
| 글 제목 | 40 (640px 이하 30), 800 |
| 사유 제목 | 44 (32), 바탕체 |
| 홈 "최근 글" h2 | 36 |
| "N POSTS" | 24, 800, 숫자 Scarlet |
| 카드 제목(홈·목록) / 대표 글 | 20 / 25, 800 |
| 요약(카드) | 15, 보조 글자 |
| 글 본문 | 17 (16), 줄 높이 32px, `--color-body` |
| 글 h2 / h3 | 27 / 20, 800; h2 앞 두 자리 번호(mono 13, Scarlet 글자) |
| 브리핑 h2 | 22, 번호 같음 + 건수 |
| 사유 본문 / 인용 | 19 (17.5) 줄 간격 2 / 23 굵게, 바탕체 |
| 정적 페이지 h1 / 첫 문장 / h2 / 본문 | 36 / 19 (18) / 21 / 17 (16.5) |
| 헤더 로고 / 메뉴 | 19 800 (359px 이하 16) / 15 |
| eyebrow·경로(mono) | 13 |

줄간격(배수, 실제 줄 높이는 4px 단위로 반올림: 3장): `--leading-display 1.14`(홈 h1), `--leading-title 1.18`(목록 h1), `--leading-heading 1.25`, `--leading-tight 1.3`(페이지 제목), `--leading-h2 1.35`, `--leading-snug 1.4`(카드 제목), `--leading-h3 1.45`, `--leading-normal 1.5`, `--leading-tag 1.6`, `--leading-excerpt 1.65`, `--leading-base 1.7`(UI 글), `--leading-relaxed 1.75`(홈 소개), `--leading-loose 1.8`, `--leading-body 1.85`(브리핑·정적 본문), `--leading-post 1.9`(글 본문), `--leading-essay 2`, `--leading-code 1.65`. 굵기: `--weight-regular 400`, `medium 500`, `semibold 600`, `title 650`, `bold 700`, `heavy 800`(시안 A 제목과 로고). 자간: `--tracking-hero -0.035em`(홈 h1), `--tracking-section -0.03em`(섹션 제목, 글 h1), `--tracking-h2 -0.025em`, `--tracking-display -0.02em`, `--tracking-heading -0.015em`, `--tracking-title -0.01em`; 영어 대문자 라벨만 `--tracking-eyebrow 0.12em`(LATEST, CATEGORIES, ARCHIVE), `--tracking-label 0.08em`(eyebrow), `--tracking-badge 0.04em`(AI 배지), `--tracking-caps 0.02em`(N POSTS).
줄바꿈: 본문 기본값은 `word-break: keep-all; overflow-wrap: break-word`(한글은 어절 단위, 긴 URL·토큰만 강제 줄바꿈).

## 3. 간격 · 폭 · 반경 · 모션
- **8포인트 그리드**(소유자 2026-12-28, 시안 A의 15·18·22px 같은 값을 대신한다; 기준은 블로그 글 `tech/ui/8-point-grid-system`):
  - 간격은 8의 배수만 쓰고, 좁은 곳(아이콘 옆, 묶인 글자 사이, 칩 안쪽)에만 4px와 12px를 쓴다. 토큰 이름 × 4 = px: `--space-1`(4), `2`(8), `3`(12), `4`(16), `6`(24), `8`(32), `10`(40), `12`(48), `14`(56), `16`(64), `18`(72), `20`(80), `24`(96). 이 밖의 값은 만들지 않는다(`tests/unit/grid.test.js`가 검사).
  - 자주 쓰는 값: 카드 안쪽 24(640px 이하 16), 카드 사이 16, 열 사이 40, 단락 사이 24, 페이지 옆 여백 24(640px 이하 16).
  - 줄 높이는 4의 배수. 스타일은 `line-height` 대신 배수 변수 `--lh`(= `--leading-*`)를 정하고, `base.css`의 `*` 규칙이 요소마다 `round(--lh × 글자 크기, 4px)`로 맞춘다. 글자 크기는 그리드에 맞추지 않는다.
  - 누르는 영역은 48px. 예외: 1px 선과 테두리(안쪽 여백에서 빼지 않고 더한다), 3px 강조선, 반경, 화면에 따라 늘어나는 너비, 인라인 코드의 위아래 1px.
- 레이아웃: `--container 70rem`(1120px), `--page-pad`(24px, 640px 이하 16px), `--header-band 0.1875rem`(헤더 위 3px sky 띠), `--header-height 4.25rem`(68px; 띠와 아래 선을 더한 헤더 전체가 72px), `--header-total`(띠 + 줄 + 아래 선; 앵커 `scroll-margin`의 기준), `--sticky-top`(sticky 열: 헤더 아래 24px), `--logo 2rem`(32px), `--theme-btn 2.5rem`(40px 원, 누르는 영역은 `--touch`), `--touch 3rem`(48px), `--btn-height 3.5rem`(홈 버튼·브리핑 바 56px), `--pill-height 2.5rem`(40px 칩, 누르는 영역 48px), `--dot 0.5rem`(8px), `--hairline 1px`, `--hairline-thick 1.5px`(테두리 버튼), `--progress 0.1875rem`(읽기 진행선 3px), `--essay-mark 0.1875rem`(사유 제목 아래 40×3px 선).
- 폭: `--day-col 10rem`(홈 날짜 칸 160px), `--tree-width 15rem`(목록 트리 240px), `--post-width 47.5rem`(글 본문 760px), `--toc-width 16rem`(목차 256px), `--essay-post-width 45rem`(사유 페이지 720px), `--essay-width 40rem`(정적 페이지·404·목록 설명 640px), `--days-width 12.5rem`(브리핑 ARCHIVE 200px), `--note-width 42.5rem`(브리핑 안내 680px), `--briefing-width 46rem`(빈 브리핑 상자), `--measure-tech 72ch`, `--measure-essay 60ch`, `--main-min-height 60vh`.
- 반경: `--radius-xs 0.125rem`(목록 네모 글머리), `--radius-sm 0.25rem`, `--radius-tag 0.375rem`(섹션 태그, 배지), `--radius-md 0.5rem`(로고 사각형), `--radius-item 0.625rem`(트리 링크), `--radius-btn 0.75rem`, `--radius-lg 0.875rem`(카드, 상자, 코드 블록, 표: 14px), `--radius-xl 1rem`(큰 카드 16px), `--radius-pill 999px`(칩, 버튼).
- 선: `--border` / `--rule`(1px `--color-border`), `--border-strong`, `--focus-ring`(2px sky, `:focus-visible`, offset `--space-1`).
- 그림자는 쓰지 않는다(선과 면으로 위계).
- 모션 토큰: `--duration-fast 120ms`, `--duration-base 200ms`, `--duration-enter 420ms`, `--stagger 25ms`, `--duration-spin 360ms`, `--duration-loading 1.2s`, `--rise 0.5rem`, `--ease cubic-bezier(0.2, 0, 0, 1)`.
- 움직임(`src/lib/motion.js`; anime.js는 동적 import로만 받고 첫 화면 번들에는 없다):
  - SPA로 페이지를 열 때: 카드와 브리핑 요약 카드가 차례로 떠오르고(`enterIn`), 글·사유 제목 영역이 나타난다(`enterHead`). 서버가 그린 첫 화면은 움직이지 않는다.
  - 홈 거르기 칩: 바뀐 카드가 떠오른다(`riseIn`; 미끄러지는 밑줄은 없앴다). "더 보기"로 붙은 카드도 떠오른다.
  - 테마 전환: 아이콘 회전(`spinIcon`) + View Transitions 크로스페이드(`withTransition`). SPA 이동도 같은 크로스페이드.
  - 버튼 누름: `:active`에서 `scale(0.97)`.
  - 로딩: 300ms를 넘으면 화면 맨 위에 짧은 선(`html.is-loading`, `router.js`의 `LOADING_DELAY`), "더 보기"는 회전 고리(`aria-busy`).
  - `prefers-reduced-motion: reduce`이면 모든 transition/animation이 0이고(로딩 선은 멈춘 선), anime.js 움직임은 실행하지 않는다.
- 브레이크포인트(미디어쿼리 값은 변수 불가이므로 문서화): 981px 이상 글 목차 오른쪽 열(아래는 본문 위 접는 "목차"), 960px 이하 브리핑 요약 카드 3열, 861px 이상 브리핑 ARCHIVE 열(아래는 요약 카드 밑 접는 "다른 날짜 보기" 2열), 860px 이하 홈 히어로 한 단·목록 트리 숨김, 640px 이하 헤더 두 줄(static)·홈 거르기 칩 숨김·날짜 칸이 묶음 위 한 줄·후원 상자 가운데·브리핑 요약 카드 2열·제목 축소, 359px 이하 로고 글자 16px. 390px에서도 가로 스크롤이 없어야 한다.

## 4. 컴포넌트 규칙
- **카드**: `--color-card` 바탕, 1px `--color-card-border`, `--radius-lg`(큰 카드 `--radius-xl`). 카드 전체가 링크면 제목 링크의 `::after`가 카드를 덮는다. **호버는 테두리만 sky로 바뀐다**(제목 밑줄, 그림자, 움직임 없음).
- **헤더**: 641px 이상 sticky, 640px 이하 static. 불투명 `--color-bg`, 위 3px sky 띠, 아래 1px 선. 왼쪽 로고: 32px 둥근 사각형(`--color-logo-bg`) 안 왼쪽 정렬 가로 막대 셋(위 sky 16px, 가운데 Cloud White 12px, 아래 Scarlet 8px, 두께 3px, 둥근 끝) + "TheMan의 Patch Notes" 19px 800. 메뉴 "기술 · 동향 · 사유 · 브리핑" 15px 보조 글자, 현재 메뉴는 `--color-fg` 굵게 + 아래 3px Scarlet 밑줄(`aria-current="page"`). 오른쪽 테마 버튼: 40px 원(카드 바탕, 1px 테두리, 24px 아이콘)이 48px 누르는 영역 안에 있다, 라이트는 달 · 다크는 해. About은 헤더에 없다. 640px 이하는 두 줄: 첫 줄 로고 + 테마 버튼(둘째 줄 "브리핑" 칸 가운데 위), 둘째 줄 메뉴 네 칸이 너비를 똑같이 나눈다.
- **푸터**: 위 1px 선. 왼쪽 "© 2026 ~ 2027 THEMAN"(흐린 글자), 오른쪽 About · 문의하기 · 개인정보처리방침. 640px 이하 세로로 쌓인다. RSS 링크는 푸터에 없다(About 연락처 줄에 있음).
- **섹션 태그**: `--section-bg` 바탕 + `--section-color` 글자, `--radius-tag`. 글자가 항상 있어 색만으로 구분하지 않는다.
- **홈**: 히어로 2단(1.25fr / 1fr, 간격 56px; 860px 이하 한 단). 왼쪽: eyebrow "IT · AI · SECURITY"(mono 13, 하늘색 글씨) / h1 태그라인(사이트명은 같은 h1 안에 `.home-sr`로 숨김, 둘째 줄 아래 42% 높이 형광펜) / 소개 문장 17px / 버튼 줄 "동향 읽기"·"기술 읽기"(`--color-btn` 채움) + 오른쪽 끝 "후원하기 ↗"(1.5px Scarlet 테두리, Scarlet 글자), 높이 56px. 오른쪽: 대표 글 카드(섹션 태그 + "대표 글" 배지 + "MM.DD · N분" / 제목 25px 800 / 요약 / "글 읽기 →") + 그 아래 56px 브리핑 바("M월 D일 보안 브리핑" + sky 화살표). 넓은 화면에서 eyebrow 윗선 = 카드 윗선, 버튼 줄 = 브리핑 바 줄. 구분선 아래 "● LATEST"(Scarlet 점 + Scarlet 글자) / h2 "최근 글" / 설명 + 오른쪽 거르기 칩 "전체 · 기술 · 동향 · 사유"(선택은 `--color-btn` 채움, 640px 이하 숨김). 최근 글은 날짜별 묶음: 왼쪽 160px 날짜 칸(mono "MM.DD" + 요일, 묶음 안에서 sticky; 640px 이하 묶음 위 한 줄 "12.10 목요일") + 카드 목록(간격 16px, 묶음 사이 40px). 홈 카드에는 날짜가 없다(섹션 태그 + 카테고리 경로 "보안 › MITRE ATT&CK" + N분 / 제목 / 요약). 끝에 가운데 "이전 글 더 보기 (N개)" 테두리 버튼. 사이드바는 없다. 화면 밖 날짜 묶음은 `content-visibility: auto`(TBT).
- **섹션·카테고리 목록**: 위쪽 영어 대문자 경로(mono 13, "TECH · SECURITY · MITRE-ATTACK", 조각마다 그 목록 링크, 현재 조각은 `--color-fg` 굵게, 사이 점 `--color-crumb-dot`), h1(카테고리 이름, 섹션 첫 페이지면 섹션 이름), 설명 문장. 한글 경로와 "N개의 글"은 없다. 왼쪽 240px 트리 카드("CATEGORIES"; "전체 ○○" + 카테고리 + 하위 카테고리 모두 링크, 오른쪽 mono 글 수, 현재 항목 `--color-solid` 바탕, 현재 항목의 상위는 펼침; 860px 이하 숨김) + 오른쪽 목록. 목록 머리 "N POSTS"(1개면 "1 POST") + 칩 줄("전체 N" 현재 = solid, 하위 카테고리 링크 칩; 하위가 없으면 없음). 카드는 홈과 같고 날짜(mono "MM.DD 요일")가 있다. 끝에 "이 목록의 마지막 글이에요." 사유 섹션은 트리와 칩 없이 한 단.
- **글 상세(기술·동향)**: 경로(Scarlet 점 + 섹션 이름 하늘색 굵게 / 카테고리 / 하위 카테고리, 한글 표시 이름, 각각 목록 링크), h1, 요약문 18px 보조 글자, 위아래 1px 선 사이 정보 줄("YYYY년 M월 D일" + mono "N분 분량", 수정일이 있으면 둘째 줄 "수정 …"). 981px 이상 본문 최대 760px + 오른쪽 256px sticky 목차 카드(간격 64px; "이 글의 목차", h2는 하늘색 mono 두 자리 번호, h3은 번호 없이 들여쓰기, 현재 항목은 옅은 면 바탕, 아래 "↑ 맨 위로"), 아래는 본문 위 접는 "목차" 카드(`postLayoutHtml`이 자리를 미리 잡는다). 끝: 태그(둥근 테두리 칩, 카드 바탕) → 이 글에서 이어진 글 카드 → 이전/다음 글 두 카드(모바일도 양옆; 없으면 점선 상자 "이전 글이 없어요. 이 카테고리의 첫 글이에요." / "다음 글이 없어요. 가장 최근 글이에요.") → 가운데 "○○ 글 모두 보기"(가장 아래 단계 카테고리) → 후원 상자. 맨 위 3px Scarlet 읽기 진행선. 왼쪽 사이드바는 없다.
- **본문(`.article`)**: h2는 위에 1px 선과 여백(첫 h2는 선 없음), 앞 두 자리 번호는 장식이라 접근 이름에서 뺀다. 제목의 "#" 앵커는 마우스 전용(`aria-hidden`, `tabindex=-1`). 목록 글머리는 하늘색 작은 네모. 표는 카드 상자(`--radius-lg`), 머리 행 옅은 면, 첫 열 굵게, 좁은 화면은 가로 스크롤. 인라인 코드는 `--color-surface-2` + mono. 메모·"핵심 요약" 상자는 카드 상자 + 굵은 라벨. 링크 카드는 카드 상자: 주소(mono, 하늘색) / 제목 16.5px 800 / 설명 14.5px 보조. 그림 캡션 14px 흐린 글자 가운데. 화면 밖 블록은 `content-visibility: auto`(사유 제외).
- **코드 블록**: 두 테마 모두 어두운 바탕, `--code-*` 토큰만, `--radius-lg`, 1px `--code-frame`. 머리 줄 왼쪽 언어 이름, 오른쪽 "복사"(`--code-punct`; 누르면 1.6초 "복사됨"), 출력이 있으면 점선 아래 "출력". 가로 스크롤(줄바꿈 없음).
- **사유 글**: 가운데 720px 열, 목차·절 번호 없음. 맨 위 "이 생각의 계기가 된 글" 카드(있을 때). 머리 가운데: 속 빈 Scarlet 원 + "사유" 링크 / 바탕체 제목 / "날짜 · N분" / 40×3px Scarlet 선. 본문 바탕체. 인용은 테두리 없이 가운데 바탕체 23px 굵게. 끝: 가운데 태그 → 1px 선 → "다음 사유"(바로 앞에 쓴 사유) + 제목(바탕체 22px; 없으면 "다음 사유가 아직 없어요.") → "목록" 버튼 → 후원 상자("이 글이 생각할 거리가 됐다면 커피 한 잔으로 응원해 주세요."). 읽기 진행선은 글 상세와 같다.
- **후원**: 상자는 카드 + 문장("이 글이 도움이 됐다면 커피 한 잔으로 응원해 주세요.") + `--color-support` 채운 "후원하기" 버튼(컵 아이콘, 흰 글자). 640px 이하 문장과 버튼을 가운데 세로로. 홈은 히어로의 테두리 버튼 "후원하기 ↗"만 있다.
- **브리핑**: 위쪽 경로 "홈 › 브리핑", eyebrow "DAILY BRIEFING · 2026.12.13 SUN"(mono, 하늘색 글씨), h1 "M월 D일 보안 브리핑"(날짜 부분 형광펜), 안내 상자(정보 아이콘 + `BRIEFING_NOTE`). 요약 숫자 카드 5개(국내 보안 뉴스 · 국외 보안 뉴스 · 국내 보안 공지 · 신규 취약점 · 랜섬웨어 피해; 큰 숫자 + "건" + 보조 줄; 누르면 그 영역 카드 위로 이동; 960px 이하 3열, 640px 이하 2열; `nav[aria-label]` 안 링크). 861px 이상 왼쪽 200px sticky ARCHIVE 카드(현재 날짜 solid, "이전 날짜 더 보기") + 본문(간격 32px), 아래는 요약 카드 밑 접는 "다른 날짜 보기"(2열). 렌더링 뒤 DOM을 영역 카드(`section.b-sec`: h2 22px + Scarlet 두 자리 번호 + 건수)로 재배치한다(`src/render/briefing-layout.js`). 뉴스·공지는 모든 기사(제목 링크 새 창 / 한 줄 요약 / 출처 칩). AI 분석(인사이트·동향·권고)은 펼친 옅은 면 상자: 머리 "AI" 배지(12px) + 제목, 소제목(하늘색 h4)과 글머리 목록, 굵은 라벨·인라인 코드 유지. 취약점은 건수 칩 줄 → 묶음 머리(h3 + 범위 + 요약) → 공급사 줄(이름 + N건) → CVE 줄(mono CVE ID는 NVD 링크 · 심각도 점(9.0 이상 crit, 7.0 이상 high, 그 밖 흐린 글자; KEV만 있으면 crit) + "NVD 9.8 / CNA 10.0 · KEV" · 설명; KEV 기한은 CVE 줄에 둔다). 랜섬웨어는 네 칸 표(국가 `KR`은 빨간 바탕 흰 글자 `<mark>`) + AI 상자. 0건 영역은 안내 카드로 남긴다. 제목과 라벨의 이모지와 "점"만 뗀다. 모양이 예상과 다르면 렌더링된 그대로 보여 준다(대비책). 끝에 이전/다음 브리핑 두 카드(다음이 없으면 점선 상자 "오늘이 최신 브리핑이에요"). 화면 밖 건너뛰기는 영역이 아니라 영역 안 블록, 뉴스 목록은 기사 하나씩(`.b-items > .b-item`, 높이 추정 192px · 640px 이하 288px; 앵커 이동은 router `revealAbove`가 먼저 그린다).
- **정적 페이지(About·문의하기·개인정보처리방침)**: 시안 A 디자인이 없어 토큰과 헤더·푸터만 바뀌었다. 가운데 640px 열, h1 36px, 첫 문장 19px(About은 사이트명만 로고처럼 800), h2 21px. About의 섹션 목록과 연락처 목록은 줄 목록이다: 줄 전체가 링크, 오른쪽 화살표(새 탭 링크는 ↗), 호버 시 면 바탕. 섹션 줄은 섹션 점 + "기술 Tech"(영문 이름 보조 글자) + 설명, 연락처 줄은 왼쪽 72px 라벨 열. 줄 목록은 마크다운의 링크로 고른다(`ul:has(a[href="/tech"])`, `ul:has(a[href="/rss.xml"])`): `src/content/about.md`의 링크를 바꾸면 스타일도 확인한다.
- **상태 화면**: 404와 오류는 정적 페이지와 같은 열(제목 또는 메시지, 한 줄 안내, 테두리 "홈으로" 버튼; 404는 아래 "최근 글" 카드). 빈 목록("아직 글이 없습니다")과 빈 브리핑("아직 브리핑이 없습니다.")은 면 바탕 상자에 가운데 정렬. 아이콘 일러스트 없음.
- **링크**: 본문 링크는 하늘색 글씨 + 밑줄. 포커스는 `--focus-ring` + `outline-offset: var(--space-1)`(제거 금지).

## 5. 금지 패턴
- 하드코딩된 색(hex, rgb, hsl, 직접 oklch), 하드코딩 간격/폰트 크기/반경/폰트 패밀리.
- 그라데이션, 빛 번짐, 반투명 유리 효과, 큰 그림자, 이모지 아이콘(형광펜은 단색 띠라 허용).
- Skyblue·Scarlet을 1장 "색 쓰임 규칙" 밖에 쓰기, 섹션별 배경색이나 강조색, 색만으로 정보 전달.
- 카드 호버에서 테두리 색 말고 다른 것 바꾸기(밑줄, 그림자, 들어 올림).
- 하늘색 글씨 말고 4.5:1 미만 글자, 12px 미만 글자, 포커스 링 제거, 48px 미만 누르는 영역(예외: 본문 속 링크, 트리·날짜·목차처럼 촘촘한 줄 32~40px, 코드 "복사" 32px).
- JetBrains Mono 600/700 파일 추가(400/500만), 영문 전용 폰트를 한글 본문에 사용.
- `prefers-reduced-motion`을 무시하는 움직임, 서버가 그린 첫 화면의 움직임, 첫 화면 번들에 anime.js 넣기.
- 라이트/다크 한쪽에만 있는 토큰 키.

## Scrollbars
Slim pill thumb on a transparent track (12px box, 2px transparent border), color `--scrollbar-thumb` (muted foreground at 45%), `--scrollbar-thumb-hover` (sky). Defined in `tokens.css`, applied globally in `base.css` (WebKit/Blink pseudo-elements; Firefox via `scrollbar-width: thin` + `scrollbar-color`).
