# 일일 보안 브리핑 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** n8n이 Mattermost로 보내는 보안 메시지 5개를 하루 1개의 브리핑으로 묶어 새 레포 -> Neon `briefings` -> 블로그 `/briefing`(noindex)으로 게시하고, 홈에 최신 브리핑 제목을 작게 노출한다.

**Architecture:** n8n이 조립한 마크다운을 private 레포 `Blog_Briefing`에 API 커밋하면 Actions가 Neon `briefings`를 미러링한다. 블로그는 기존 패턴 그대로(`functions/_lib` 쿼리·핸들러, `edgeCached`, `renderShell` + inline payload, SPA 페이지) 새 API·엣지 경로·페이지를 더한다. 글 페이지의 3단 레이아웃과 CSS를 재사용한다.

**Tech Stack:** Vanilla JS(ES modules), Vite, Cloudflare Pages Functions, Neon(`@neondatabase/serverless` 읽기 / `pg` 쓰기), marked -> DOMPurify -> Prism, node:test, Playwright, GitHub Actions, n8n.

**Spec:** `docs/superpowers/specs/2026-12-02-daily-briefing-design.md` (구현자는 이 계획과 함께 읽는다)

## Global Constraints
- 이 레포는 `renewal` 브랜치에서만 커밋한다. `main` 커밋·push 금지. `main` 병합 PR은 사용자가 지시할 때만 연다.
- 기존 규칙 전부(`CLAUDE.md`, `blog-platform` 스킬): SQL 값은 항상 `$n` 바인딩. 날짜는 `to_char(date,'YYYY-MM-DD')`. 마크다운만 DOMPurify를 거쳐 innerHTML로 넣고, 그 외 값은 `escapeHtml`. CSS는 토큰 변수만 쓴다(`npm run lint:tokens`). 브라우저 번들에 DB 문자열이 들어가면 안 된다.
- 구현자는 DB에 DDL이나 쓰기를 실행하지 않는다. `docs/sql/briefings.sql`은 사용자가 Neon SQL Editor에서 실행한다.
- 비밀값(GitHub PAT, `briefing_writer` 비밀번호, DATABASE_URL)은 코드, 커밋, 문서, 로그 어디에도 남기지 않는다.
- `Blog_Briefing`: private 레포, Node 22, 런타임 의존성은 `pg` 하나. 원격 push는 사용자가 레포를 만들고 승인한 뒤에만 한다.
- 고정 문구(그대로 쓴다)
  - 메뉴 라벨 `Briefing`, 홈 라벨 `브리핑`
  - 제목 `${M}월 ${D}일 보안 브리핑`(앞자리 0 없음)
  - 섹션 h2: `국내 보안 뉴스`, `국외 보안 뉴스`, `국내 보안 공지`, `취약점`, `랜섬웨어`
  - 실패 대체 줄 `_오늘은 이 항목을 정리하지 못했습니다._`
  - 빈 상태 `아직 브리핑이 없습니다.`, 홈 실패 `브리핑을 불러오지 못했습니다.`
  - description `국내외 보안 뉴스, 보안 공지, 취약점, 랜섬웨어 동향을 하루 한 번 정리한 브리핑.`
- 브리핑 HTML은 항상 `<meta name="robots" content="noindex">`. sitemap/RSS/robots.txt는 바꾸지 않는다.

## Review Focus
1. **모바일에서 넓은 표와 긴 URL**(랜섬웨어 표 26행, 긴 링크): 390px에서 페이지가 가로로 스크롤되지 않고 표만 자체 스크롤된다. Task 7 e2e에서 확인.
2. **AI 본문에 섞인 HTML·스크립트**(RSS 프롬프트 인젝션): `<img onerror>`, `<script>`, `javascript:` 링크가 제거되거나 무력화된다. Task 7 e2e에서 확인.
3. **이전 달의 브리핑을 열 때 사이드바**: 그 날짜가 속한 달만 펼쳐지고 현재 날짜가 표시된다(이번 달이 아님). Task 6 unit에서 확인.
4. **끝 슬래시**: `/briefing/`, `/briefing/2026-12-02/`는 404가 아니라 각각 최신, 해당 날짜로 200을 돌려준다. Task 5 unit에서 확인.
5. **좁은 화면의 메뉴 5개**: 320px에서 헤더 메뉴(Home, Tech, Trends, Essays, Briefing)가 화면 밖으로 넘치지 않는다. Task 7 e2e에서 확인.

## File Map
| 파일 | 책임 |
|---|---|
| `docs/sql/briefings.sql` (new) | 테이블, GRANT, `briefing_writer` role (사용자가 실행) |
| `src/lib/briefing.js` (new) | 순수 모듈(SPA와 엣지 공유): 날짜 검증, 제목, href, 레이아웃 HTML, 고정 문구 |
| `functions/_lib/queries.js` | `listBriefings`, `getBriefing` 추가 |
| `functions/_lib/handlers.js` | `handleBriefings` 추가, `guarded`가 `params.date`를 받도록 |
| `functions/api/briefings/[[date]].js` (new) | API 라우트 |
| `functions/_lib/edge-handlers.js` | `handleBriefing` 추가, `inlineData`에 id 인자 |
| `functions/briefing/[[date]].js` (new) | 엣지 HTML 라우트 |
| `src/lib/api.js` | `getBriefings`, `getBriefing`(inline `#briefing-data`) |
| `src/components/briefing-nav.js` (new) | 월별 날짜 사이드바 HTML |
| `src/pages/briefing.js` (new) | 브리핑 페이지 |
| `src/styles/briefing.css` (new, 필요할 때만) | post.css로 안 되는 것만 |
| `src/main.js`, `src/components/header.js` | 라우트, 메뉴 |
| `src/pages/home.js`, `src/styles/home.css` | 홈 브리핑 칸 |
| `tests/unit/briefing.test.js`, `tests/unit/briefing-api.test.js`, `tests/unit/briefing-nav.test.js` (new), `tests/unit/edge.test.js` | unit |
| `tests/e2e/briefing.spec.js` (new), `tests/e2e/home.spec.js`, `tests/e2e/a11y.spec.js`, `tests/e2e/mock-api.js`, `tests/fixtures/api/briefings.json`, `briefing-detail.json`, `briefing-xss.json` (new) | e2e |
| `blog_briefing/` (별도 레포 `Blog_Briefing`의 로컬 clone, 이 레포에서는 gitignore) | sync, 조립, n8n 노드 |

---

### Task 1: DB SQL과 작업 폴더 준비

**Files:**
- Create: `docs/sql/briefings.sql`
- Modify: `.gitignore` (`blog_briefing/` 한 줄 추가. 사용자가 이미 추가해 둔 `tests/news/` 줄도 함께 커밋)

**Interfaces:**
- Produces: 테이블 `briefings(date date PRIMARY KEY, content_md text NOT NULL CHECK (length(content_md) > 0), updated_at timestamptz NOT NULL DEFAULT now())`, `app_reader` SELECT, role `briefing_writer`(SELECT/INSERT/UPDATE/DELETE on `briefings` only)

- [ ] **Step 1: `docs/sql/briefings.sql` 작성.** 스펙 5.4의 SQL을 그대로 쓴다. 비밀번호는 자리표시 `'<CHANGE_ME>'`. 파일 머리 주석에 넣을 것: (a) SQL Editor에서 소유자 계정으로 실행, (b) Neon 콘솔/API로 만든 role은 `neon_superuser`에 속하므로 이 role은 SQL로 만든다, (c) 비밀번호는 Neon 요구 강도(엔트로피)에 맞춰 무작위로 생성해 GitHub secret에만 저장, (d) 실행 뒤 확인 쿼리 `SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = 'briefings';`
- [ ] **Step 2: 확인.** `grep -n "CHANGE_ME" docs/sql/briefings.sql`는 1줄이어야 하고, `git check-ignore blog_briefing/x`는 경로를 출력해야 한다.
- [ ] **Step 3: Commit.** `git add docs/sql/briefings.sql .gitignore docs/superpowers/specs/2026-12-02-daily-briefing-design.md docs/superpowers/plans/2026-12-02-daily-briefing.md && git commit -m "chore(briefing): design, plan, Neon schema SQL; ignore local blog_briefing clone"`
- [ ] **Step 4: [사용자 작업 알림]** 사용자에게 SQL 검토와 실행, private 레포 `theman001/Blog_Briefing` 생성, Actions secret `DATABASE_URL`(briefing_writer) 등록을 요청한다. 이후 작업은 기다리지 않고 진행한다.

### Task 2: Blog_Briefing: 경로 검증과 동기화 계산 (lib)

**Files** (`blog_briefing/` 안, `git init -b main`):
- Create: `package.json` (`"type":"module"`, scripts `test: node --test`, `sync: node scripts/sync.js`, `sync:dry-run: node scripts/sync.js --dry-run`, engines node >=22, dependencies `pg`), `.gitignore`(node_modules)
- Create: `scripts/lib/files.js`, `scripts/lib/plan.js`
- Test: `scripts/lib/files.test.js`, `scripts/lib/plan.test.js`

**Interfaces:**
- Produces: `dateFromPath(relPath: string): string | null`, `contentError(buf: Buffer): string | null`, `planSync(files: Map<string,string>, db: Map<string,string>): { upserts: string[], deletes: string[] }`(맵 값은 md5 hex, 결과는 날짜 오름차순), `massDeleteError(deletes: number, total: number, allow: boolean): string | null`, 상수 `MAX_BYTES = 512 * 1024`

- [ ] **Step 1: Write the failing tests**
```js
// files.test.js
assert.equal(dateFromPath('briefings/2026/2026-12-02.md'), '2026-12-02');
for (const p of ['briefings/2025/2026-12-02.md', 'briefings/2026/2026-02-30.md', 'briefings/2026-12-02.md',
  'briefings/2026/2026-12-02.txt', 'briefings/2026/x/2026-12-02.md', 'briefings/2026/2026-1-2.md', 'other/2026/2026-12-02.md'])
  assert.equal(dateFromPath(p), null, p);
assert.equal(contentError(Buffer.from('## a')), null);
assert.match(contentError(Buffer.from('')), /empty/);
assert.match(contentError(Buffer.from('  \n')), /empty/);
assert.match(contentError(Buffer.alloc(MAX_BYTES + 1, 0x61)), /too large/);
assert.match(contentError(Buffer.from([0xc3, 0x28])), /utf-8/i);
// plan.test.js
const f = new Map([['2026-12-01', 'a'], ['2026-12-02', 'b2'], ['2026-12-03', 'c']]);
const d = new Map([['2026-11-30', 'z'], ['2026-12-01', 'a'], ['2026-12-02', 'b1']]);
assert.deepEqual(planSync(f, d), { upserts: ['2026-12-02', '2026-12-03'], deletes: ['2026-11-30'] });
assert.deepEqual(planSync(new Map(), new Map()), { upserts: [], deletes: [] });
assert.equal(massDeleteError(10, 100, false), null);
assert.match(massDeleteError(11, 100, false), /ALLOW_MASS_DELETE/);
assert.match(massDeleteError(2, 3, false), /ALLOW_MASS_DELETE/);   // ratio > 0.5
assert.equal(massDeleteError(11, 100, true), null);
assert.equal(massDeleteError(0, 0, false), null);
```
- [ ] **Step 2: 실패 확인.** `cd blog_briefing && npm test`: 모듈이 없어서 FAIL.
- [ ] **Step 3: 구현.** `dateFromPath`: 정규식 `^briefings\/(\d{4})\/(\d{4})-(\d{2})-(\d{2})\.md$`, 폴더 연도 == 파일 연도, `Date.UTC` 왕복으로 실제 날짜 확인. `contentError`: `new TextDecoder('utf-8', { fatal: true })`, trim 후 비었으면 `empty`, 크기 초과면 `too large`. 대량 삭제 기준은 Blog_Contents와 같게 `deletes > 10 || deletes / total > 0.5`(total 0이면 비율 0).
- [ ] **Step 4: 통과 확인.** `npm test`: PASS.
- [ ] **Step 5: Commit.** (blog_briefing 레포) `git add -A && git commit -m "feat(sync): briefing path validation and mirror plan"`

### Task 3: Blog_Briefing: Neon 미러 sync + Actions

**Files:**
- Create: `scripts/sync.js`, `.github/workflows/sync.yml`, `README.md`

**Interfaces:**
- Consumes: Task 2의 네 함수
- Produces: CLI `node scripts/sync.js [--dry-run]`. 환경변수 `DATABASE_URL`, `ALLOW_MASS_DELETE`(`"1"`이면 허용)

- [ ] **Step 1: `scripts/sync.js` 작성.** 흐름:
  1. `briefings/` 아래 `.md`를 재귀로 모두 찾는다.
  2. 각 파일에 `dateFromPath`/`contentError` 적용. 오류가 하나라도 있으면 전부 출력하고 exit 1(DB 접속 전).
  3. md5는 `createHash('md5').update(text, 'utf8')`.
  4. `pg` Client로 `SELECT to_char(date,'YYYY-MM-DD') AS date, md5(content_md) AS h FROM briefings`.
  5. `planSync`, 이어서 `massDeleteError`(오류면 exit 1).
  6. `--dry-run`이면 계획만 출력.
  7. 아니면 `BEGIN` → 각 upsert `INSERT INTO briefings (date, content_md) VALUES ($1::date, $2) ON CONFLICT (date) DO UPDATE SET content_md = EXCLUDED.content_md, updated_at = now()` → `DELETE FROM briefings WHERE date = ANY($1::date[])` → `COMMIT`(실패 시 `ROLLBACK`, exit 1).
  8. 로그는 날짜와 건수만 남긴다(본문, URL 출력 금지).
- [ ] **Step 2: `sync.yml` 작성.** `on: push(branches [main], paths ['briefings/**']) + workflow_dispatch`, `concurrency: { group: briefing-sync, cancel-in-progress: false }`, `actions/checkout@v4`, `actions/setup-node@v4`(node 22, cache npm), `npm ci`, `node scripts/sync.js`(env `DATABASE_URL: ${{ secrets.DATABASE_URL }}`, `ALLOW_MASS_DELETE: ${{ vars.ALLOW_MASS_DELETE }}`).
- [ ] **Step 3: README 작성.** 구조, 파일 규칙(`briefings/YYYY/YYYY-MM-DD.md`, front matter 없음, 512KB 이하), 수정·삭제 방법(파일을 고치거나 지우고 push), 대량 삭제 변수, 로컬 dry-run.
- [ ] **Step 4: 로컬 확인.** `npm i && npm test`는 PASS. 샘플 `briefings/2026/2026-12-02.md`(내용 `## 국내 보안 뉴스\n\n테스트`)를 두고, `DATABASE_URL` 없이 `node scripts/sync.js --dry-run`을 실행하면 파일 검증은 통과하고 DB 접속 오류로 exit 1이어야 한다(메시지에 URL 없음). 잘못된 경로 파일을 하나 추가하면 DB 접속 전에 exit 1이어야 한다. 확인 뒤 샘플은 지운다.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "feat(sync): mirror briefings/ to Neon via GitHub Actions"`
- [ ] **Step 6: [사용자 확인 후] 원격 연결과 push.** 레포와 secret이 준비됐는지 사용자에게 확인한 뒤 `git remote add origin` → `git push -u origin main`. 첫 push에는 `briefings/`가 없어 sync가 돌지 않는 것이 정상이다. 사용자 승인을 받아 샘플 파일 1개를 push하고, Actions 로그(`upserted 1`)와 사용자의 Neon 행 확인을 거친 뒤 파일 삭제를 push한다(`deleted 1`. 1/1은 비율 기준을 넘으므로 이 1회만 `ALLOW_MASS_DELETE=1`을 켰다 끈다).

### Task 4: Blog_Briefing: 조립 코드와 n8n 노드

**Files:**
- Create: `n8n/assemble.js`, `n8n/assemble.test.js`, `n8n/build-nodes.mjs`, `n8n/briefing-nodes.json`(생성물, 커밋), `n8n/fixtures/2026-12-02/1-domestic.md` … `5-ransomware.md`, `n8n/README.md`

**Interfaces:**
- Produces:
  - `SECTIONS: string[]` (Global Constraints의 h2 5개, 순서 고정)
  - `FAILED_LINE`
  - `assembleBriefing(summaries: string[5]): string`
  - `shiftHeadings(md: string, top: number): string`
  - `briefingPath(date: string): string`
  - `kstDate(now: Date): string`
  - `n8n/briefing-nodes.json`: n8n 클립보드 형식 `{ nodes, connections }`

- [ ] **Step 1: fixture 만들기.** 이 레포의 `tests/news/261202_result.md`(gitignore됨)를 줄 범위 1-202, 204-440, 442-558, 560-774, 776-끝으로 잘라 5개 파일로 저장한다(203/441/559/775행의 `---`는 메시지 사이 구분선이라 버린다).
- [ ] **Step 2: Write the failing tests**
```js
const msgs = ['1-domestic','2-global','3-advisory','4-vuln','5-ransomware'].map((n) => read(`fixtures/2026-12-02/${n}.md`));
const out = assembleBriefing(msgs);
const h2 = out.split('\n').filter((l) => /^## /.test(l));
assert.deepEqual(h2, SECTIONS.map((s) => `## ${s}`));
assert.ok(out.startsWith('## 국내 보안 뉴스\n'));
assert.ok(!/^# /m.test(out));
assert.match(out, /^### 🔴 취약점 브리핑 — 2026-12-01 \(KST\)$/m);   // vuln ## -> ###
assert.match(out, /^#### 🆕 어제 신규 공개/m);                        // vuln ### -> ####
assert.match(out, /^### 📰 국내 보안 뉴스 요약$/m);                   // others stay ###
// section edges: no '---' directly after an h2 or right before the next h2
assert.ok(!/^## .+\n+---$/m.test(out) && !/^---\n+## /m.test(out));
const fail = assembleBriefing(['⚠️ AI 요약 생성에 실패했습니다. n8n 실행 로그에서 DeepSeek 호출 오류를 확인하세요.', '', 'x', 'x', 'x']);
assert.match(fail, /## 국내 보안 뉴스\n\n_오늘은 이 항목을 정리하지 못했습니다._\n\n## 국외 보안 뉴스\n\n_오늘은 이 항목을 정리하지 못했습니다._/);
const fmt = assembleBriefing(['⚠️ [포맷 오류 감지: 표포함] 모델 원문을 그대로 첨부합니다.\n\n### 📰 국내\n- a', 'x', 'x', 'x', 'x']);
assert.ok(!fmt.includes('포맷 오류') && fmt.includes('### 📰 국내\n- a'));
assert.equal(shiftHeadings('#### a\n```\n# not\n```\n###### b', 3), '### a\n```\n# not\n```\n##### b');   // uniform -1, fence untouched
assert.equal(shiftHeadings('# a\n###### b', 3), '### a\n###### b');           // capped at 6
assert.equal(briefingPath('2026-12-02'), 'briefings/2026/2026-12-02.md');
assert.equal(kstDate(new Date('2026-12-01T23:50:00Z')), '2026-12-02');
assert.equal(kstDate(new Date('2026-12-02T14:59:59Z')), '2026-12-02');
// drift guard: the committed node JSON embeds the current assemble.js
assert.equal(read('briefing-nodes.json'), buildNodesJson());
```
- [ ] **Step 3: 실패 확인.** `npm test`: FAIL.
- [ ] **Step 4: `assemble.js` 구현.** `shiftHeadings`는 펜스(```` ``` ````/`~~~`) 밖의 `^#{1,6}\s` 줄만 다룬다. 가장 얕은 단계를 `top`으로 맞추도록 모든 제목을 같은 양만큼 옮기고, 결과는 1-6 사이로 자른다. `assembleBriefing` 처리 순서(섹션마다):
  1. trim해서 비었거나 `⚠️ AI 요약 생성에 실패`로 시작하면 `FAILED_LINE`.
  2. `⚠️ [포맷 오류 감지`로 시작하면 첫 빈 줄까지(첫 문단) 삭제.
  3. 앞뒤의 `---`/`***`만 있는 줄과 빈 줄을 반복해서 제거.
  4. `shiftHeadings(…, 3)`.
  5. 결과는 `## ${SECTIONS[i]}\n\n${body}`를 `\n\n`로 잇고 끝에 `\n`.

  `kstDate`는 `now.getTime() + 9h`의 UTC 날짜다.
- [ ] **Step 5: `build-nodes.mjs` 구현.** `export function buildNodesJson(): string`(assemble.test.js가 import)과, 직접 실행하면 `briefing-nodes.json`을 쓰는 부분. 노드 5개:
  - `브리핑/Merge`: `n8n-nodes-base.merge` v3.2, `{ numberInputs: 5 }`
  - `브리핑/조립`: `n8n-nodes-base.code` v2, `onError: 'continueErrorOutput'`. jsCode는 `assemble.js` 소스에서 `export ` 를 뺀 것에 아래 연결 코드를 붙인다.
    ```js
    const names = ['국내 뉴스 / 후처리','국외 뉴스 / 후처리','국내 보안 공지 / 후처리','취약점 / 후처리','랜섬웨어 / 후처리'];
    const date = kstDate(new Date());
    return [{ json: { path: briefingPath(date), content: assembleBriefing(names.map((n) => $(n).first().json.summary ?? '')), message: `briefing: ${date}` } }];
    ```
  - `브리핑/GitHub 생성`: `n8n-nodes-base.github`, resource file, operation create, owner `theman001`, repository `Blog_Briefing`, filePath `={{ $json.path }}`, fileContent `={{ $json.content }}`, commitMessage `={{ $json.message }}`, `onError: 'continueErrorOutput'`
  - `브리핑/GitHub 덮어쓰기`: 같은 노드의 operation edit. 생성 노드의 오류 출력에서 이어지고, 입력이 생성 노드의 출력이므로 경로·내용은 `$('브리핑/조립').first().json.*`로 참조한다. `onError: 'continueErrorOutput'`
  - `MM_BRIEFING_ERROR`: `n8n-nodes-base.mattermost` v1. channelId는 `tests/news/n8n.json`의 `MM_ERROR_ALERT` 값을 복사하고, message는 `=⚠️ 브리핑 게시 실패 ({{ $now.setZone('Asia/Seoul').toFormat('yyyy-MM-dd') }}): {{ $json.error?.message ?? $json.message ?? '' }}`

  connections: Merge → 조립 → 생성. 조립의 오류 출력 → MM_BRIEFING_ERROR. 생성의 오류 출력 → 덮어쓰기. 덮어쓰기의 오류 출력 → MM_BRIEFING_ERROR. credentials 필드는 넣지 않는다(붙여 넣은 뒤 선택).
- [ ] **Step 6: 통과 확인.** `node n8n/build-nodes.mjs && npm test`: PASS.
- [ ] **Step 7: `n8n/README.md` 작성.** 적용 절차:
  1. 운영 워크플로우를 복제한다.
  2. 사본의 MM 봇 6개를 비활성화한다.
  3. `briefing-nodes.json`을 캔버스에 붙여 넣는다.
  4. `후처리` 5개 → `브리핑/Merge` 입력 1-5를 순서대로 연결한다(기존 MM 연결은 그대로).
  5. GitHub 자격증명(fine-grained PAT, Blog_Briefing만, Contents read/write)과 Mattermost 자격증명을 선택한다.
  6. 사본을 수동 실행해 커밋, Actions, 행이 생기는지 확인한다.
  7. 같은 날 다시 실행해 덮어쓰기를 확인한다.
  8. 운영 워크플로우에 같은 변경을 적용한다.

  덧붙일 내용: 조립 로직을 바꿀 때는 `assemble.js`를 고치고 `node n8n/build-nodes.mjs`를 실행한 뒤 Code 노드 내용을 교체한다.
- [ ] **Step 8: Commit.** `git add -A && git commit -m "feat(n8n): briefing assembler (tested) and paste-ready n8n nodes"`. 원격 push는 Task 3 Step 6 뒤에.
- [ ] **Step 9: [사용자 작업 알림]** README 절차대로 n8n 적용을 요청한다.

### Task 5: 블로그: 공유 모듈, 쿼리, API, 엣지 HTML

**Files:**
- Create: `src/lib/briefing.js`, `functions/api/briefings/[[date]].js`, `functions/briefing/[[date]].js`
- Modify: `functions/_lib/queries.js`, `functions/_lib/handlers.js`(`guarded`: `asParts(params?.slug ?? params?.path ?? params?.date)`), `functions/_lib/edge-handlers.js`(`inlineData(out, id = 'post-data')`), `docs/api.md`(새 API 2개 + 엣지 라우트 `/briefing[/날짜]`, noindex)
- Test: `tests/unit/briefing.test.js`, `tests/unit/briefing-api.test.js`, `tests/unit/edge.test.js`(추가)

**Interfaces:**
- Produces (`src/lib/briefing.js`, 순수 모듈: `functions/`가 import해도 되는 목록에 추가):
  - 함수:
    - `isBriefingDate(s: unknown): boolean`
    - `briefingTitle(date: string): string`
    - `briefingHref(date?: string): string`(`/briefing` 또는 `/briefing/<date>`)
    - `briefingLayoutHtml(b: { date: string }, { bodyHtml = '', tailHtml = '' } = {}): string`
  - 상수:
    - `BRIEFING_EMPTY = '아직 브리핑이 없습니다.'`
    - `BRIEFING_DESCRIPTION`(Global Constraints 문구)
    - `BRIEFING_LABEL = 'Briefing'`
- Produces (functions):
  - `listBriefings(db, { limit: number }): Promise<{ date: string }[]>`
  - `getBriefing(db, date: string | null): Promise<{ date, content, prev, next } | null>`(prev/next는 문자열 또는 null)
  - `handleBriefings(ctx, deps)`
  - `handleBriefing(ctx, deps)`
- API 응답:
  - `GET /api/briefings?limit=` → `{ items: [{ date }] }`
  - `GET /api/briefings/latest|YYYY-MM-DD` → `{ date, content, prev, next }`
  - 엣지 inline: `<script type="application/json" id="briefing-data">`(같은 객체)

- [ ] **Step 1: Write the failing tests**
```js
// briefing.test.js
assert.equal(isBriefingDate('2026-12-02'), true);
for (const s of ['2026-02-30', '2026-1-2', '2026-12-02x', '', null, '../x', '2026-13-01']) assert.equal(isBriefingDate(s), false, String(s));
assert.equal(briefingTitle('2026-12-02'), '12월 2일 보안 브리핑');
assert.equal(briefingTitle('2026-01-10'), '1월 10일 보안 브리핑');
assert.equal(briefingHref(), '/briefing');
assert.equal(briefingHref('2026-12-02'), '/briefing/2026-12-02');
const html = briefingLayoutHtml({ date: '2026-12-02' }, { bodyHtml: '<p>b</p>' });
for (const c of ['class="post post--tech post--briefing"', '<div class="post-sidenav"></div>', '<h1 class="post-title">12월 2일 보안 브리핑</h1>',
  '<time datetime="2026-12-02">2026-12-02</time>', '<article class="article"><p>b</p></article>']) assert.ok(html.includes(c), c);
assert.ok(!briefingLayoutHtml({ date: '<x>' }).includes('<x>'));
// briefing-api.test.js (same fakeDb/mk helpers as handlers.test.js; params key = date)
// 405 + Allow: GET; limit 0/1001/abc/1.5 -> 400, no db call; no limit -> params include 1000; limit=1 -> 1
// /latest -> getBriefing(null) -> 200; /2026-12-02 -> 200 {date,content,prev,next}; row missing -> 404 not_found
// /2026-02-30, /..,  /2026-1-2 -> 400 bad_request, no db call; /2026-12-02/x -> 404; db throws -> 500 no-store, no leak
// queries: listBriefings + getBriefing text contains "to_char(", never bare "content_md" in listBriefings, values only in params
assert.deepEqual(await getBriefing(fakeDb([{ date: '2026-12-02', content_md: 'm', prev: null, next: '2026-12-03' }]), '2026-12-02'),
  { date: '2026-12-02', content: 'm', prev: null, next: '2026-12-03' });
assert.equal(await getBriefing(fakeDb([]), null), null);
// edge.test.js (FakeHR helpers)
// /briefing (params {}) and /briefing/ (params {date:['']}) -> latest 200, noindex(r) true, head has '<title>12월 2일 보안 브리핑 - TheMan의 Patch Notes</title>'
// /briefing/2026-12-02 and /briefing/2026-12-02/ (params {date:['2026-12-02','']}) -> 200, noindex, canonical ends '/briefing/2026-12-02'
// main has 'id="briefing-data"' and a content '</script><x>' appears only as '</script><x>'
// /briefing/2026-02-30, /briefing/x, /briefing/2026-12-02/x -> 404 + noindex, db never queried
// valid date but no row -> 404 noindex; latest with empty table -> 200 noindex, main includes BRIEFING_EMPTY
// db throws -> 500 noindex no-store; POST -> 405 Allow 'GET, HEAD'
// sitemap and rss bodies (existing fakes) contain no '/briefing'
```
- [ ] **Step 2: 실패 확인.** `npm run test:unit`: 새 테스트만 FAIL.
- [ ] **Step 3: `src/lib/briefing.js` 구현.** `escapeHtml` 하나만 import한다(순수 모듈 유지). 레이아웃 구조는 `.post.post--tech.post--briefing` 안에 다음 순서로 둔다. 이렇게 하면 post.css 3단 그리드를 그대로 쓴다.
  - `.post-sidenav`(빈 칸)
  - `<header class="post-head">`: `<p class="post-crumb"><a data-link href="/briefing">Briefing</a></p>`, h1, `.post-meta`(time)
  - `.post-body > article.article`
  - `tailHtml`
- [ ] **Step 4: 쿼리 구현.** `listBriefings`: `SELECT to_char(date,'YYYY-MM-DD') AS date FROM briefings ORDER BY date DESC LIMIT $1::int`. `getBriefing`:
```sql
SELECT to_char(b.date,'YYYY-MM-DD') AS date, b.content_md,
  (SELECT to_char(max(p.date),'YYYY-MM-DD') FROM briefings p WHERE p.date < b.date) AS prev,
  (SELECT to_char(min(n.date),'YYYY-MM-DD') FROM briefings n WHERE n.date > b.date) AS next
FROM briefings b
WHERE b.date = COALESCE($1::date, (SELECT max(date) FROM briefings))
```
- [ ] **Step 5: `handleBriefings` + 라우트 파일 구현.** 라우트 파일은 `functions/api/posts/[[slug]].js`와 같은 3줄 형태다. parts에서 빈 문자열을 걸러 낸다. `limit`는 `/^\d{1,4}$/`이고 1-1000 범위, 기본값 1000.
- [ ] **Step 6: `handleBriefing` + 라우트 파일 구현.** `guarded`/`page`/`notFound`/`shell500`을 재사용한다. 빈 parts는 latest, parts 1개는 `isBriefingDate`일 때만 해당 날짜, 그 외는 404. 메타는 `pageMeta({ title: briefingTitle(date), description: BRIEFING_DESCRIPTION, path: latest ? '/briefing' : briefingHref(date) }, origin)`이고 `noindex: true`. 본문은 `briefingLayoutHtml(out) + inlineData(out, 'briefing-data')`. 빈 테이블의 latest는 `mainHtml: <p class="briefing-empty">${BRIEFING_EMPTY}</p>`로 200 noindex.
- [ ] **Step 7: 통과 확인.** `npm run test:unit`: 전체 PASS.
- [ ] **Step 8: `docs/api.md` 갱신 후 Commit.** `git add src/lib/briefing.js functions tests/unit docs/api.md && git commit -m "feat(briefing): API, edge HTML (noindex) and shared pure module"`

### Task 6: 블로그: API 클라이언트와 날짜 사이드바

**Files:**
- Modify: `src/lib/api.js`
- Create: `src/components/briefing-nav.js`
- Test: `tests/unit/api.test.js`(추가), `tests/unit/briefing-nav.test.js`

**Interfaces:**
- Consumes: `briefingHref`, `isBriefingDate`(Task 5)
- Produces:
  - `getBriefings(params?: { limit?: number }): Promise<{ items: { date }[] }>`
  - `getBriefing(date: string | null): Promise<{ date, content, prev, next }>`: 부팅 때 잡아 둔 `#briefing-data`를 한 번만 쓰고, `date`가 null이거나 payload.date와 같을 때만 사용. 그 외에는 `/api/briefings/${date ?? 'latest'}`
  - `briefingNavHtml(dates: string[], current: string): string`

- [ ] **Step 1: Write the failing tests**
```js
// briefing-nav.test.js
const dates = ['2026-12-02', '2026-12-01', '2026-11-30', '2025-06-03'];
let h = briefingNavHtml(dates, '2026-12-01');
assert.ok(h.startsWith('<nav class="sidenav" aria-label="브리핑 날짜">'));
assert.match(h, /<details open><summary><span class="sidenav__name">2026년 12월<\/span><span class="sidenav__count">2<\/span>/);
assert.match(h, /<details><summary><span class="sidenav__name">2026년 11월<\/span>/);
assert.match(h, /href="\/briefing\/2026-12-01" aria-current="page">12월 1일</);
assert.ok(h.indexOf('2026년 12월') < h.indexOf('2026년 11월') && h.indexOf('2026년 11월') < h.indexOf('2025년 6월'));
h = briefingNavHtml(dates, '2025-06-03');                                   // Review Focus 3
assert.match(h, /<details open><summary><span class="sidenav__name">2025년 6월/);
assert.equal((h.match(/<details open>/g) ?? []).length, 1);
assert.ok(!briefingNavHtml(['<x>'], '').includes('<x>'));
// api.test.js: getBriefings({limit:1}) fetches '/api/briefings?limit=1'; getBriefing(null) -> '/api/briefings/latest';
// inline #briefing-data {date:'2026-12-02'} is used once for getBriefing(null) and for getBriefing('2026-12-02'), not for '2026-12-01', then removed
```
- [ ] **Step 2: 실패 확인.** `npm run test:unit`: FAIL.
- [ ] **Step 3: 구현.** sidenav는 기존 `.sidenav`/`.sidenav__sections`/`.sidenav__name`/`.sidenav__count`/`.sidenav__post` 클래스를 재사용한다(새 CSS 없음). 월은 입력 순서(최신순)대로 묶는다. 링크 문구는 `${M}월 ${D}일`. inline 처리는 기존 `takeInlinePost`와 같은 방식이며, 부팅 때 `document.getElementById('briefing-data')`를 잡아 둔다.
- [ ] **Step 4: 통과 확인.** `npm run test:unit`: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(briefing): API client with inline payload and month-grouped date sidebar"`

### Task 7: 블로그: 브리핑 페이지, 라우트, 메뉴

**Files:**
- Create: `src/pages/briefing.js`, `tests/e2e/briefing.spec.js`, `tests/fixtures/api/briefings.json`(`{ items: [{date:'2026-12-02'},{date:'2026-12-01'},{date:'2026-11-30'}] }`), `tests/fixtures/api/briefing-detail.json`(`{ content }`: h2 5개(Global Constraints 순서), 각 h2 아래 h3 1개 이상, 30행 3열 표, 공백 없는 200자 URL 링크), `tests/fixtures/api/briefing-xss.json`(`{ content }`: `<img src=x onerror="window.__xss=1">`, `<script>window.__xss=1</script>`, `[x](javascript:window.__xss=1)`)
- Modify: `src/main.js`(`route('/briefing', briefing); route('/briefing/:date', briefing);`), `src/components/header.js`(`['about','About']` → `['briefing', BRIEFING_LABEL]`), `tests/e2e/mock-api.js`(`mockBriefings(page, { fail, empty, content })`, `mockSite`에서 호출), `tests/e2e/a11y.spec.js`(탭 순서 `'/about'` → `'/briefing'`, 메뉴 링크 표의 about 행 → briefing. 페이지 순회 목록에 briefing 추가), 필요 시 `src/styles/briefing.css`

**Interfaces:**
- Consumes: Task 5 `briefingLayoutHtml`, `briefingTitle`, `isBriefingDate`, `BRIEFING_EMPTY`, Task 6 `getBriefing`, `getBriefings`, `briefingNavHtml`, 기존 `renderMarkdown`(dynamic import), `buildToc`/`observeToc`, `notFoundView`/`mountNotFound`
- Produces: 페이지 객체 `{ load(params), render(data), mount(root, data), unmount() }`(router 규약). 마크업은 다음과 같다.
  - 사이드바: `.post-sidenav`와 모바일 `<details class="post-sidenav-mobile"><summary>브리핑 날짜</summary>`
  - 목차: `.post-toc`와 `<details class="post-toc-mobile"><summary>이 브리핑의 목차</summary>`
  - 이전/다음: `<nav class="post-nav" aria-label="이전·다음 브리핑">`(label `이전 브리핑`/`다음 브리핑`, title은 `briefingTitle`, 가운데는 `<span></span>`)

- [ ] **Step 1: mock과 fixture 작성.** `mockBriefings`는 `**/api/briefings?*`에 `fixture('briefings')`를 limit로 잘라 응답한다. `**/api/briefings/**`에는 `latest`이면 첫 날짜, 목록에 있는 날짜면 `{ date, content, prev, next }`(목록 기준으로 계산)를 응답한다. 없으면 404 오류 형식, `fail`이면 500, `empty`이면 목록 `[]`과 latest 404.
- [ ] **Step 2: Write the failing e2e tests (`briefing.spec.js`)**
```js
// 1440x900: /briefing -> h1 '12월 2일 보안 브리핑'; title starts '12월 2일 보안 브리핑'; .post-toc nav > ol > li (top level) count 5 with texts = 5 section names
//   .post-sidenav details[open] summary has '2026년 12월'; a[aria-current="page"] href '/briefing/2026-12-02'
//   header .site-header__nav a[href="/briefing"] aria-current="page"; no '.site-header__nav a[href="/about"]'; footer a[href="/about"] visible
//   click a.post-nav__prev -> URL /briefing/2026-12-01, h1 '12월 1일 보안 브리핑', no full reload (window marker survives)
// /briefing/2026-11-30 -> no .post-nav__prev; has .post-nav__next
// /briefing/2026-13-01 -> not-found view, no /api/briefings/ request made; /briefing/2026-10-01 (mock 404) -> not-found view
// empty mock -> /briefing shows '아직 브리핑이 없습니다.'
// 390x844 (Review Focus 1): details.post-sidenav-mobile and details.post-toc-mobile exist before article;
//   document.documentElement.scrollWidth <= window.innerWidth
// xss fixture (Review Focus 2): window.__xss undefined after load; no <script> or [onerror] inside .article; no a[href^="javascript:"]
// 320x640 (Review Focus 5): for every .site-header__nav a, boundingBox right <= 320; scrollWidth <= innerWidth
```
- [ ] **Step 3: 실패 확인.** `npx playwright test tests/e2e/briefing.spec.js`: FAIL.
- [ ] **Step 4: `src/pages/briefing.js` 구현.**
  - `load`: `params.date`가 있는데 `isBriefingDate`가 거짓이면 API를 부르지 않고 `{ notFound: true }`. 그다음 `getBriefing(params.date ?? null)`과 `renderMarkdown` import를 함께 기다린다. ApiError 404는 날짜가 있으면 `{ notFound: true }`, latest면 `{ empty: true }`.
  - `render`: 제목은 `briefingTitle(date)`, 본문은 `briefingLayoutHtml(b, { bodyHtml, tailHtml: navHtml })`. empty면 `<div class="static-page"><p>${BRIEFING_EMPTY}</p></div>`.
  - `mount`: 목차는 post.js와 같은 두 벌(TOC_MIN 3). 사이드바는 `getBriefings()` 뒤에 채운다(실패해도 무시, 본문은 기다리지 않음). 현재 날짜 링크가 보이도록 스크롤한다.
  - `unmount`: cleanups.
- [ ] **Step 5: main.js 라우트, header.js 메뉴, a11y.spec 기대값 수정.**
- [ ] **Step 6: 통과 확인.** `npm test`: 전체 PASS. 새로 바뀐 a11y 탭 순서 포함.
- [ ] **Step 7: 토큰과 빌드 확인.** `npm run lint:tokens && npm run build`: PASS.
- [ ] **Step 8: Commit.** `git commit -m "feat(briefing): /briefing page with date sidebar, toc and prev/next; Briefing replaces About in the header"`

### Task 8: 블로그: 홈 브리핑 칸

**Files:**
- Modify: `src/pages/home.js`, `src/styles/home.css`, `tests/e2e/home.spec.js`

**Interfaces:**
- Consumes: `getBriefings`(Task 6), `briefingTitle`, `briefingHref`, `BRIEFING_EMPTY`
- Produces: 마크업 `.home-top > .home-main(.home-lead + section.home-briefing[aria-labelledby="home-briefing"]) + aside.home-recent`. `.home-briefing` 안에는 `<h2 id="home-briefing" class="home-label">브리핑</h2>`와 제목 링크 `<a class="home-briefing__link" data-link href="/briefing/<date>">` 하나만 둔다.

- [ ] **Step 1: Write the failing tests (home.spec.js)**
```js
// 1440x900 with mockSite: .home-briefing__link text '12월 2일 보안 브리핑', href '/briefing/2026-12-02'; .home-briefing has no .post-meta and no excerpt <p>
//   .home-recent contains no 'briefing' href; briefing box top >= lead box bottom; briefing.x == lead.x; briefing right < recent left
//   ratio = briefing.height / (lead.height + briefing.height) is between 0.25 and 0.4
// 390x844: lead.top < briefing.top < recent.top
// briefings mock fail -> '브리핑을 불러오지 못했습니다.' and .home-lead__title still visible; empty -> '아직 브리핑이 없습니다.'
// request log: exactly one /api/briefings?limit=1 call
```
- [ ] **Step 2: 실패 확인.** `npx playwright test tests/e2e/home.spec.js`: 새 테스트 FAIL.
- [ ] **Step 3: 구현.** `load`의 `Promise.all`에 `items(getBriefings({ limit: 1 }))`를 추가한다. `briefing`은 실패면 undefined, 없으면 null, 있으면 `{date}`. CSS의 1024px 이상 구간에서 `.home-main`은 `grid-column: 1 / span 8; display: grid; grid-template-rows: 2fr 1fr`로 하고, `.home-briefing`은 `border-top: var(--rule)` + 토큰 간격으로 한다. 기존 `.home-lead`의 `grid-column` 규칙은 `.home-main`으로 옮긴다.
- [ ] **Step 4: 통과 확인.** `npm test && npm run lint:tokens`: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(home): latest briefing title under the lead essay (one third, title only)"`

### Task 9: 문서 갱신과 전체 검증

**Files:**
- Create: `docs/briefing-repo.md`(Blog_Briefing 구조, 파일 규칙, sync, n8n 노드와 적용 절차 요약, 수정·삭제 방법, 장애 시 확인 순서: MM 오류 알림 → Actions 로그 → Neon 행 → 엣지 캐시 Purge)
- Modify:
  - `docs/seo.md`: 브리핑 noindex 정책, robots에서 막지 않는 이유
  - `CLAUDE.md`: 1절 데이터에 `briefings`, 3절 레이아웃, 8절 데이터 사실(`briefings(date PK, content_md, updated_at)`, 쓰기는 Blog_Briefing sync만, 본문은 AI 생성 untrusted), 상태 줄
  - `.claude/skills/blog-platform/SKILL.md`: functions가 import할 수 있는 순수 모듈에 `src/lib/briefing.js` 추가, 브리핑 noindex, 본문 untrusted
  - `docs/post-merge-checklist.md`: 병합 전후 사용자 작업 확인 항목
  - `README.md`: 페이지 목록이 있으면 브리핑 추가

- [ ] **Step 1: 문서 갱신.**
- [ ] **Step 2: 전체 검증.** `npm ci && npm run build && npm test && npm run lint:tokens && SKIP_BUILD=1 npm run check:bundle`: 모두 PASS(출력 첨부).
- [ ] **Step 3: 실제 DB 엣지 테스트.** 사용자가 SQL을 실행한 뒤 `scripts/test-edge.mjs`에 `/briefing`(200 또는 빈 상태 200, noindex)과 `/briefing/2000-01-01`(404) 검사를 추가하고 `npm run test:edge`: PASS.
- [ ] **Step 4: Commit 후 `renewal` push.** `git push origin renewal`. 미리보기 `https://renewal.it-security-blog.pages.dev`에서 webapp-testing으로 홈(PC, 모바일), `/briefing`, 지난 날짜, 라이트/다크를 스크린샷으로 확인하고, `curl -s .../briefing | grep 'noindex'`를 확인한다.
- [ ] **Step 5: 보고.** 테스트 출력, 스크린샷 경로, 남은 사용자 작업을 보고한다. `main` PR은 열지 않는다(사용자 지시 대기).
