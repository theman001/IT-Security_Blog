# 일일 보안 브리핑: 설계 문서

작성: 2026-12-02 / 상태: 승인됨 / 브랜치: `renewal`(개편 PR에 함께 포함)
관련: `CLAUDE.md`, `blog-platform` 스킬, `docs/api.md`, `docs/contents-repo.md`(같은 방식의 기존 sync)

## 1. 의도와 이유
- n8n 워크플로우가 매일 08:50(KST) 국내외 보안 뉴스, 국내 보안 공지, 취약점, 랜섬웨어 피해 현황을 모아 AI로 정리한 뒤 Mattermost로 메시지 5개를 보낸다(운영 중).
- 같은 5개를 **하루 1개의 글로 합쳐 블로그에도 올린다.** 블로그에서는 "브리핑"이라는 독립 영역으로, 기존 섹션(기술, 동향, 사유)과 섞지 않는다.
- 사람이 손대지 않는 자동 게시다. 사람이 쓴 글(`reports`, Blog_Contents)과 데이터, 레포, 노출 경로를 모두 분리한다.

## 2. 목표 / 비목표 / 실패 조건
- 목표
  1. n8n이 Mattermost로 보내는 5개 메시지를 그대로 묶어 하루 1개의 브리핑으로 블로그에 게시한다(09:10 전후 노출).
  2. 상단 메뉴 `Briefing`에서 최신 브리핑을 읽고, 사이드바로 지난 날짜로 이동한다.
  3. 홈에는 최신 브리핑 제목만 작게 노출한다.
- 비목표
  - 검색 노출(색인, sitemap, RSS). 브리핑은 검색 엔진에 내보내지 않는다.
  - 브리핑 목록 페이지(섹션 목록 같은 카드 목록), 홈의 브리핑 목록 블록, "최근 글" 포함.
  - 과거 Mattermost 메시지 소급 등록(시작일부터 쌓는다).
  - 게시 전 사람 검토 단계, 브리핑 편집 UI. 고치려면 레포 파일을 직접 수정한다.
- 실패 조건(기술적으로 동작해도 실패)
  - 새 브랜치 때문에 기존 Mattermost 전송이 하나라도 빠지거나 늦어지는 것.
  - 브리핑 페이지가 검색 결과에 오르는 것(자동 생성 AI 요약이 사이트 품질 평가를 끌어내림).
  - "⚠️ AI 요약 생성에 실패했습니다" 같은 운영용 문구가 블로그에 노출되는 것.
  - 브리핑이 사유·기술 글보다 홈에서 크게 보이는 것.

## 3. 결정 사항 (사용자가 정한 것)
| 항목 | 결정 |
|---|---|
| 단위 | Mattermost 메시지 5개 -> 블로그 글 1개(하루 1개) |
| 저장 | Neon에 브리핑 전용 새 테이블 |
| n8n | Mattermost 전송 직전 5개 데이터를 한곳에 병합해 새 GitHub 레포에 올린다. 기존 흐름에 영향 없이 병렬로 |
| 동기화 | 새 레포에 push가 오면 GitHub Actions가 새 테이블에 반영(Blog_Contents와 같은 방식) |
| 상단 메뉴 | `About`을 빼고 `Briefing`을 넣는다. About은 footer에만(footer에는 이미 있음) |
| 홈 PC | 현재 사유 영역(왼쪽 8칸)을 위아래로 나눠 아래 약 1/3에 최신 브리핑. **제목만** |
| 홈 모바일 | 사유 -> 브리핑(제목만) -> 최근 글 순서 |
| 홈 제외 | 최근 글 목록과 Tech/Trends/Essays 블록에 브리핑을 넣지 않는다 |
| 검색 | 노출하지 않는다 |
| 동향 섹션 | 별개로 둔다 |
| 브리핑 페이지 | 최신 브리핑 + 왼쪽 날짜 사이드바(질문의 C안) |

## 4. 접근 방식
| 안 | 내용 | 장단점 | 판단 |
|---|---|---|---|
| **A. 새 레포 + Actions sync** | n8n -> GitHub 새 레포에 커밋 -> Actions -> Neon `briefings` | 파일로 기록이 남아 수정·삭제가 쉽다. n8n에 DB 권한이 필요 없다. Blog_Contents와 같은 운영 방식 | **채택**(사용자 결정) |
| B. n8n이 Neon에 직접 INSERT | Postgres 노드로 바로 저장 | 가장 짧은 경로. 기록이 남지 않고 n8n에 DB 쓰기 자격증명이 들어간다 | 제외 |
| C. Blog_Contents에 폴더 추가 | 기존 레포와 sync 재사용 | 매일 자동 커밋이 사람이 쓴 글 레포에 섞이고, 기존 sync의 대량 삭제 보호와 충돌할 수 있다 | 제외 |

A 안의 세부 사항으로 "pull -> add -> push"는 **GitHub API 커밋**(n8n GitHub 노드)으로 대신한다. 결과는 같은 커밋이고, n8n 서버에 clone이나 git 자격증명을 둘 필요가 없다.

## 5. 설계

### 5.1 전체 흐름
```
n8n 08:50 ─┬─ 5개 갈래 ... 후처리 ──> MM_*_BOT (기존, 변경 없음)
           │                                └──> [브리핑/Merge 5입력] -> [브리핑/조립] -> [브리핑/GitHub 커밋]
           │                                                       └─(실패)─> [MM 오류 알림]
GitHub Blog_Briefing(main) ── push ──> Actions sync ──> Neon briefings
블로그(Pages Functions) ── SELECT(app_reader) ──> /api/briefings*, /briefing[/날짜], 홈 제목
```

### 5.2 n8n 변경 (기존 노드는 수정하지 않는다)
- **구현 시 변경**: Merge 입력 1-5는 `후처리`가 아니라 `MM_*_BOT` 5개의 출력에 연결한다. n8n 실행 순서(v1)에서는 한 노드의 분기가 캔버스 위쪽부터 하나씩 실행되어, `후처리`에 달면 Merge -> 조립 -> GitHub가 마지막 Mattermost 발송보다 먼저 돌 수 있기 때문이다(발송 지연 금지). 조립은 노드 이름으로 요약을 읽으므로 데이터는 같다.
- **브리핑/Merge**: Merge v3, append, 입력 5개. 입력 1-5에 `MM_DOMESTIC_NEWS_BOT`, `MM_GLOBAL_NEWS_BOT`, `MM_SECURITY_ADVISORY_BOT`, `MM_VULNERABILITY_BOT`, `MM_RANSOMWARE_BOT`의 출력을 연결한다(`후처리`→MM 연결은 그대로). 각 `후처리`는 AI 실패 때도 항상 `{summary}` 1개를 내보내고 MM 봇이 그만큼 내보내므로 Merge가 멈추지 않는다. 대기 역할만 하며, 순서는 조립 단계에서 노드 이름으로 정한다.
- **브리핑/조립**(Code): 각 `후처리`의 `summary`를 노드 이름으로 읽어(`$('국내 뉴스 / 후처리').first().json.summary` 등) 아래 규칙으로 마크다운 1개를 만든다. 출력: `{ path, content, message }`.
  - 날짜 = 실행 시각의 KST 날짜(`$now.setZone('Asia/Seoul')`). 경로 `briefings/YYYY/YYYY-MM-DD.md`. 커밋 메시지 `briefing: YYYY-MM-DD`.
  - 순서와 큰 제목(h2) 고정: `## 국내 보안 뉴스`, `## 국외 보안 뉴스`, `## 국내 보안 공지`, `## 취약점`, `## 랜섬웨어`.
  - 각 메시지 안의 ATX 제목은 가장 얕은 것이 h3가 되도록 한꺼번에 내린다(최대 h6). AI 출력 형식이 흔들려도 목차의 최상위 5개는 항상 같다.
  - 메시지 앞뒤의 `---` 줄은 지운다(섹션 사이 구분은 h2가 맡는다).
  - `summary`가 비었거나 `⚠️ AI 요약 생성에 실패`로 시작하면 본문을 `_오늘은 이 항목을 정리하지 못했습니다._` 한 줄로 바꾼다.
  - `⚠️ [포맷 오류 감지`로 시작하면 그 경고 문단만 지우고 나머지(모델 원문)는 싣는다.
  - front matter는 두지 않는다. 날짜는 파일 경로가 유일한 출처다. 본문 첫 줄은 항상 `## `이므로 front matter로 잘못 읽힐 일이 없다.
- **브리핑/GitHub 커밋**: 레포 `Blog_Briefing`, 브랜치 `main`, 파일을 **만들거나 덮어쓴다**(같은 날 재실행 시 덮어쓰기). 방법(GitHub 노드 Create 실패 시 Edit, 또는 HTTP Request로 contents API sha 조회 후 PUT)은 구현자가 정한다.
- **오류 격리**: 조립·커밋 노드는 `On Error: Continue (using error output)`로 두고, 오류 출력을 새 Mattermost 노드(`MM_BRIEFING_ERROR`, 기존 `MM_ERROR_ALERT`와 같은 채널)에 연결한다. 새 갈래가 실패해도 실행이 멈추지 않으므로, 실행 순서상 아직 안 나간 MM 메시지가 막히지 않는다.
- **자격증명**: GitHub fine-grained PAT, 대상 레포 `Blog_Briefing` 하나, 권한 `Contents: Read and write`만.
- **전달물**: 붙여 넣을 노드 JSON(Merge, 조립, 커밋, 오류 알림 + 연결)과 적용 방법 안내. n8n 적용은 사용자가 한다(이 환경에서 n8n 접근 불가).

### 5.3 새 레포 `Blog_Briefing` (private)
- **private**: public이면 GitHub 페이지 자체가 검색에 색인돼 "검색 노출 안 함" 결정이 무력해진다. Actions 사용량은 하루 1분 미만이라 무료 한도 안이다.
- 구조
  ```
  briefings/2026/2026-12-02.md          # n8n이 커밋
  scripts/sync.js                        # Neon 미러 동기화
  scripts/lib/*.js + *.test.js           # 경로 검증, 변경 계산, 대량 삭제 보호 (node --test)
  n8n/assemble.js + assemble.test.js     # 5.2 조립 규칙의 원본(n8n Code 노드에 붙여 넣는 코드)
  .github/workflows/sync.yml
  package.json                           # 의존성: pg 하나
  ```
- **sync.yml**: `push`(branch `main`, paths `briefings/**`) + `workflow_dispatch`. Node 22. secret `DATABASE_URL`(= `briefing_writer`), 변수 `ALLOW_MASS_DELETE`.
- **sync.js**(미러, 스스로 복구됨)
  1. `briefings/*/*.md`를 전부 읽는다. 경로가 `briefings/YYYY/YYYY-MM-DD.md` 형식이고, 폴더 연도와 파일 연도가 같고, 실제 달력 날짜이고, UTF-8이고, 비어 있지 않고, 512KB 이하여야 한다. 하나라도 어긋나면 **아무것도 쓰지 않고 실패**한다.
  2. DB의 `date, md5(content_md)`를 읽어 비교한 뒤 새 파일·바뀐 파일만 upsert하고, 파일이 없는 날짜의 행은 삭제한다. 트랜잭션 하나로 처리한다.
  3. 대량 삭제 보호: Blog_Contents와 같은 기준(10건 초과 또는 50% 초과)이면 `ALLOW_MASS_DELETE=1` 없이는 중단한다.
  4. `--dry-run`을 지원한다.
- **작업 위치**: 이 레포 안 `blog_briefing/`에 clone해서 작업한다(`blog_contents/`처럼 `.gitignore`에 추가). 레포 생성과 secret 등록은 사용자가 하거나, 승인을 받은 뒤 `gh`로 한다.

### 5.4 Neon 스키마와 권한 (사용자 승인 후 실행)
```sql
CREATE TABLE briefings (
  date        date PRIMARY KEY,
  content_md  text NOT NULL CHECK (length(content_md) > 0),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON briefings TO app_reader;

-- 쓰기 전용 계정: SQL로 만든다. Neon 콘솔/API로 만든 role은 neon_superuser에 속해 권한이 넓다.
CREATE ROLE briefing_writer WITH LOGIN PASSWORD '<사용자가 생성, 저장소에 남기지 않음>';
GRANT SELECT, INSERT, UPDATE, DELETE ON briefings TO briefing_writer;
```
- `briefing_writer`는 `reports`/`categories`에 아무 권한도 없다. 비밀번호는 GitHub secret에만 둔다.
- SQL 파일은 이 레포 `docs/sql/briefings.sql`에 둔다(비밀번호 자리만 비워 둠). 실행은 사용자가 Neon SQL Editor(소유자 계정)에서 한다. Neon의 role 생성 방식과 비밀번호 규칙은 실행 전에 문서로 한 번 더 확인한다.
- 새 테이블은 기존(live) 블로그와 Blog_Contents sync에 영향을 주지 않는다.

### 5.5 블로그 (이 레포, `renewal`)
**제목 규칙**: 제목은 DB에 두지 않고 날짜에서 만든다. `src/lib/briefing.js`의 순수 함수 `briefingTitle('2026-12-02')` -> `12월 2일 보안 브리핑`. SPA와 엣지(`functions/`)가 같이 쓴다(`post-header.js`처럼 순수 모듈로만).

**쿼리**(`functions/_lib/queries.js`, 값은 항상 바인딩, 날짜는 `to_char(date,'YYYY-MM-DD')`, Neon 드라이버가 `date`를 JS Date로 바꾸지 않게)
- `listBriefings(db, { limit })`: `SELECT to_char(date,'YYYY-MM-DD') AS date FROM briefings ORDER BY date DESC LIMIT $1`
- `getBriefing(db, date | null)`: 해당 날짜(없으면 최신)의 `date, content_md`와 바로 이전/다음 날짜 `prev`, `next`(사이에 빠진 날은 건너뜀). 본문은 이 쿼리에서만 읽는다.

**API**(`functions/api/briefings/[[date]].js`, `edgeCached`, 기존 posts API와 같은 헤더·오류 형식)
- `GET /api/briefings?limit=N` -> `{ items: [{ date }] }`. 최신순, `limit` 1-1000, 기본 1000(사이드바용). 잘못된 limit은 400.
- `GET /api/briefings/latest`, `GET /api/briefings/YYYY-MM-DD` -> `{ date, content, prev, next }`. 형식이 틀리거나 존재하지 않는 날짜(예: `2026-02-30`)는 400, 없는 날짜는 404, GET 외 메서드는 405 + `Allow: GET`.
- 날짜 파라미터 검증: `^\d{4}-\d{2}-\d{2}$` + 실제 달력 날짜, 그다음 `$1::date`로 바인딩.

**엣지 HTML**(`functions/briefing/[[date]].js` -> `handleBriefing`, `edgeCached`)
- `/briefing`(최신), `/briefing/YYYY-MM-DD`. 그 밖의 형태(`/briefing/x`, `/briefing/2026-12-02/y`)와 없는 날짜는 진짜 404(noindex 셸). 끝 슬래시는 기존 규칙과 같다.
- 응답: `renderShell(..., { noindex: true })`. title/description/OG만 넣고 JSON-LD는 넣지 않는다. 3단 레이아웃의 빈 사이드바·목차 자리를 미리 잡고(글 페이지처럼 본문이 밀리지 않게), API 응답과 같은 데이터를 `<script type="application/json" id="briefing-data">`로 넣는다(`<`는 `<`로 이스케이프).
- 브리핑이 아직 하나도 없을 때 `/briefing`은 200 noindex로 "아직 브리핑이 없습니다."를 보여준다(헤더 링크가 404로 가지 않게).
- `sitemap.xml`, `rss.xml`, `robots.txt`는 바꾸지 않는다(`reports`만 읽으므로 브리핑은 자동으로 빠진다). robots.txt로 막지 않는 이유: 막으면 크롤러가 noindex를 읽지 못한다. 위 두 피드에 `/briefing`이 없음을 테스트로 고정한다.

**SPA**
- 헤더(`src/components/header.js`): `['about','About']` -> `['briefing','Briefing']`. 메뉴 순서 Home, Tech, Trends, Essays, Briefing. `/briefing/*`에서 `aria-current`.
- 라우터: `/briefing`, `/briefing/:date` -> `src/pages/briefing.js`.
- 브리핑 페이지
  - 글 페이지의 3단 구성(`post-sidenav` | 본문 | `post-toc`)과 CSS를 재사용한다. 새 색상·간격 값은 쓰지 않는다(토큰만).
  - 본문: 글과 같은 파이프라인(`marked` -> `DOMPurify` -> Prism)과 외부 링크 처리(새 탭, `noopener noreferrer`). 제목: `briefingTitle(date)`, 그 아래 날짜.
  - 왼쪽 사이드바: `/api/briefings`의 날짜를 월별로 묶은 접이식 목록. 보고 있는 날짜가 속한 달만 펼치고, 그 날짜에 `aria-current="page"`. 사이드바는 본문 렌더 뒤에 채운다(본문이 기다리지 않음).
  - 오른쪽 목차: 기존 `toc.js`(h2/h3). 최상위는 5개 섹션.
  - 본문 끝: `← 이전 날짜` / `다음 날짜 →`(`prev`/`next`가 없으면 생략).
  - 모바일: 글 페이지처럼 날짜 목록과 목차를 본문 위 `<details>`로 넣는다.
  - 첫 진입은 `#briefing-data`를 쓰고, 이후 이동은 API를 호출한다.
- 홈(`src/pages/home.js`, `src/styles/home.css`)
  - 기존 요청에 `/api/briefings?limit=1`을 추가한다. 실패해도 홈 전체는 실패하지 않는다(기존 `items()` 방식).
  - `.home-lead` 칸 안에 사유(위)와 브리핑(아래)을 쌓는다. PC에서 브리핑은 칸 높이의 약 1/3이고 사유보다 확실히 작다. 내용은 `브리핑` 라벨 + 제목 링크 하나.
  - 모바일 순서는 DOM 순서(사유 -> 브리핑 -> 최근 글)로 자연스럽게 나온다.
  - 없음: "아직 브리핑이 없습니다." / 실패: "브리핑을 불러오지 못했습니다."

**문서 갱신**: `docs/api.md`(새 API·엣지 경로), `docs/briefing-repo.md`(새로 작성: Blog_Briefing 구조, sync, n8n 노드, 운영 방법), `docs/seo.md`(브리핑 noindex 정책), `CLAUDE.md` 8절(데이터 사실: `briefings` 테이블), `blog-platform` 스킬(브리핑 규칙), `docs/post-merge-checklist.md`.

## 6. 보안
- 브리핑 본문은 **제3자 RSS를 AI가 요약한 신뢰할 수 없는 입력**이다. 글 본문과 같이 DOMPurify를 거친 뒤에만 삽입하고, 날짜 외 다른 필드는 없다(날짜도 escape).
- 남는 위험(수용): RSS를 통한 프롬프트 인젝션으로 엉뚱한 링크가 블로그 이름으로 게시될 수 있다(사람 검토 없음). 완화: noindex, 링크는 새 탭 + noopener, 해당 날짜 파일을 삭제하거나 수정하면 다음 sync에서 반영된다. 즉시 내리려면 Purge Cache(`docs/seo.md`).
- `/api/link-preview`는 `reports` 본문에 있는 URL만 가져오므로 브리핑 때문에 외부 요청이 늘지 않는다(브리핑의 ` ```link ` 블록은 도메인만 표시).
- 최소 권한: n8n PAT는 레포 하나에 Contents 쓰기만, `briefing_writer`는 `briefings` 테이블만, 블로그는 계속 `app_reader`(SELECT만).
- 비밀값(PAT, `briefing_writer` 비밀번호)은 n8n 자격증명과 GitHub secret에만 둔다. 코드, 커밋, 문서, 로그에 남기지 않는다.

## 7. 테스트와 검증
- 이 레포 unit(`npm run test:unit`): 쿼리(바인딩, `to_char`, 본문은 상세에서만), API 핸들러(목록, 최신, 날짜, 400/404/405, limit), 엣지(noindex 메타, 제목, 잘못된/없는 날짜 404, 빈 테이블 200, inline payload `<` 이스케이프), sitemap/RSS에 `/briefing` 없음, `briefingTitle`.
- e2e(`npm test`, API 모킹 `tests/fixtures/api/briefings*.json`): 헤더 메뉴 순서(a11y 탭 순서 테스트 갱신, About은 footer에만), 브리핑 페이지(본문, 사이드바 월 그룹과 현재 날짜, 목차 5개 최상위, 이전/다음), 모바일 `<details>`, 홈 브리핑 블록(제목만, PC 배치, 모바일 순서), 홈에서 브리핑 요청이 실패해도 나머지 정상.
- `npm run test:edge`(실제 DB): 테이블이 생긴 뒤 `/briefing` noindex와 200, 없는 날짜 404 추가.
- `npm run lint:tokens`, `npm run check:bundle`, 미리보기 실제 브라우저 확인(PC, 모바일, 라이트, 다크).
- Blog_Briefing: `node --test`(경로 검증, 변경 계산, 대량 삭제 보호, 조립 규칙: 2026-12-02 실제 메시지 5개를 fixture로 h2 5개, 실패 문구 치환, 경고 줄 제거, 제목 단계 내림). 수동으로 파일 하나 push -> DB 행 확인 -> 파일 삭제 push -> 행 삭제 확인.
- n8n: 운영 워크플로우를 복제해 MM 노드를 끈 사본으로 수동 실행 -> 커밋, sync, 블로그 표시 확인 -> 운영 워크플로우에 적용 -> 다음 날 08:50 실행에서 MM 5개 + 브리핑 1개 확인.

## 8. 진행 순서와 사용자 작업
1. 이 문서 승인 -> 구현 계획(`docs/PLAN.md` 또는 별도 계획 문서).
2. **[사용자]** `docs/sql/briefings.sql` 검토 후 Neon에서 실행(테이블, GRANT, `briefing_writer`).
3. **[사용자 또는 승인 후 gh]** private 레포 `Blog_Briefing` 생성, secret `DATABASE_URL` 등록.
4. Blog_Briefing sync와 조립 코드 작성 -> 수동 push로 sync 검증.
5. 블로그 변경(`renewal`) -> 테스트 -> 미리보기 확인.
6. **[사용자]** n8n에 노드 적용(사본으로 먼저 시험).
7. 모든 블로그 작업은 `renewal`에서 하고 개편 PR에 함께 들어간다(사용자 결정). 사용자 작업(2, 3, 6)은 구현과 병행한다. `main` 병합 요청(PR)은 사용자가 지시할 때 연다. 병합 뒤 브리핑이 운영 블로그에 보이며, 그 전에도 sync는 돌며 데이터가 쌓인다.

## 9. 구현자에게 남긴 것
- GitHub 커밋 노드의 "만들거나 덮어쓰기" 구현 방식, 노드 배치.
- 홈 사유/브리핑 칸의 정확한 비율과 CSS 방식(사유보다 확실히 작고, PC에서 대략 1/3).
- 사이드바 월 그룹 마크업(기존 `sidenav.js`를 일반화할지 작은 전용 함수를 둘지).
- `/briefing` 최신 페이지의 canonical(noindex라 영향이 작다. 자기 경로로 두면 충분).

## 10. 내가 정한 것 (사용자 확인 필요)
| 항목 | 정한 내용 | 이유 |
|---|---|---|
| 메뉴 라벨·주소 | `Briefing`, `/briefing/YYYY-MM-DD` | 다른 메뉴가 영어, 하루 1개라 날짜가 곧 식별자 |
| 제목 | `12월 2일 보안 브리핑`(날짜에서 생성, DB에 제목 없음) | 저장·동기화할 값이 하나 줄어든다 |
| 레포 | `Blog_Briefing`, **private** | public이면 GitHub에서 색인되어 noindex 결정과 충돌 |
| 파일 | `briefings/YYYY/YYYY-MM-DD.md`, front matter 없음 | 날짜 출처를 경로 하나로 |
| 본문 구성 | h2 5개 고정 + 내부 제목 내림, `---` 제거 | AI 형식 변동과 무관하게 목차 일정 |
| 실패 처리 | 실패 항목은 한 줄 안내, 포맷 경고 줄 삭제 | 운영 문구 비노출 |
| 재실행 | 같은 날짜 파일 덮어쓰기 | 수동 재실행을 안전하게 |
| sync | 전체 미러 + md5 비교로 바뀐 것만 쓰기, 대량 삭제 보호 | 누락된 실행도 다음 push에 복구 |
| DB 계정 | SQL로 만든 `briefing_writer`(테이블 하나만) | Blog_Contents 쓰기 계정 재사용 안 함, 최소 권한 |
| RSS | 제외 | 퍼가기를 통한 간접 색인 방지 |
| 이전/다음 | 본문 끝 링크, 날짜 선택 칸 없음 | 사이드바와 중복 |
| 보관 | 기간 제한 없이 보관 | 하루 약 40KB, 부담 없음 |
