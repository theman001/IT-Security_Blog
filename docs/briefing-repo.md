# Blog_Briefing (일일 보안 브리핑 레포)

설계: [superpowers/specs/2026-12-02-daily-briefing-design.md](superpowers/specs/2026-12-02-daily-briefing-design.md). 이 레포의 `blog_briefing/`에 clone해 작업한다(`.gitignore` 대상). 레포 자체의 README는 `blog_briefing/README.md`, n8n 상세는 `blog_briefing/n8n/README.md`.

## 흐름
```
n8n 08:50 ─> 후처리 5개 ─> 브리핑/Merge ─> 브리핑/조립 ─> 브리핑/GitHub 생성(실패 시 덮어쓰기)
                                            └(오류)─> MM_BRIEFING_ERROR (Mattermost)
Blog_Briefing(main) push ─> GitHub Actions sync ─> Neon briefings ─> 블로그 /briefing, 홈 제목
```
기존 Mattermost 전송 노드는 수정하지 않는다. 새 갈래가 실패해도 기존 5개 메시지는 나간다.

## 레포 구조 (private)
- `briefings/YYYY/YYYY-MM-DD.md`: 하루 한 파일. front matter 없음. 날짜의 유일한 출처는 경로다. 제목은 DB에 없고 `src/lib/briefing.js`의 `briefingTitle()`이 날짜에서 만든다(`12월 2일 보안 브리핑`).
- `scripts/sync.js`, `scripts/lib/`: 파일 -> Neon 미러. `n8n/`: 조립 코드(`assemble.js`)와 붙여 넣을 노드 JSON. `.github/workflows/sync.yml`.
- 레포는 반드시 private이다. public이면 GitHub 페이지가 색인돼 noindex 정책이 무력해진다.

## 파일 규칙과 sync
- 경로 `briefings/YYYY/YYYY-MM-DD.md`, 폴더 연도 = 파일 연도, 실제 달력 날짜, UTF-8, 비어 있지 않음, 512KB 이하. 하나라도 어긋나면 DB에 쓰지 않고 전체가 실패한다.
- 파일 전체를 미러한다(md5 비교로 바뀐 것만 upsert, 파일이 없는 날짜의 행은 삭제, 트랜잭션 하나). 10건 초과 또는 50% 초과 삭제는 변수 `ALLOW_MASS_DELETE=1` 없이는 중단된다(끝나면 끈다).
- 트리거: `main`에 `briefings/**` push, 또는 수동 `workflow_dispatch`. secret `DATABASE_URL`은 `briefing_writer` 접속 문자열이다. 로컬 확인: `DATABASE_URL=... node scripts/sync.js --dry-run`.

## n8n 노드
`후처리` 5개 -> `브리핑/Merge`(Merge v3, 입력 5개) -> `브리핑/조립`(Code, `assemble.js`) -> `브리핑/GitHub 생성`(같은 날 파일이 있으면 `브리핑/GitHub 덮어쓰기`). 조립은 h2 5개(국내 보안 뉴스, 국외 보안 뉴스, 국내 보안 공지, 취약점, 랜섬웨어)를 고정하고, AI 실패 문구는 `_오늘은 이 항목을 정리하지 못했습니다._`로 바꾸고, 포맷 경고 문단과 앞뒤 `---`를 지우고, 내부 제목을 h3부터 오게 내린다.
- 자격증명: GitHub fine-grained PAT(대상 레포 하나, Contents read/write만)와 Mattermost. 노드 JSON에는 자격증명이 없으니 붙여 넣은 뒤 직접 선택한다.
- 적용 절차(사본 먼저): 운영 워크플로우 복제 -> 사본의 MM 봇 비활성화 -> `blog_briefing/n8n/briefing-nodes.json` 붙여 넣기 -> `후처리` 5개를 Merge 입력 1-5에 연결 -> 자격증명 선택, GitHub 노드 파라미터 확인 -> 수동 실행으로 커밋, Actions, DB 행 확인 -> 같은 날 재실행으로 덮어쓰기 확인 -> 운영에 적용.
- 조립 규칙을 바꿀 때는 `assemble.js` 수정 -> `node n8n/build-nodes.mjs` -> `npm test` -> 운영의 `브리핑/조립` 노드 내용 교체.

## 수정·삭제
- 잘못된 브리핑: 해당 날짜 파일을 고치거나 지우고 push한다. 다음 sync에서 행이 갱신·삭제된다. 즉시 내리려면 엣지 캐시 Purge(`/briefing`, `/briefing/<날짜>`, `/api/briefings*`, 홈 `/`, 방법은 [seo.md](seo.md#2-캐시-퍼지)).
- 본문은 제3자 RSS를 AI가 요약한 신뢰할 수 없는 입력이다(DOMPurify만 거쳐 렌더). 링크는 새 탭 + `noopener noreferrer`.

## DB 권한
- 스키마와 권한: `docs/sql/briefings.sql`(사용자가 Neon SQL Editor에서 소유자로 실행. 비밀번호 자리는 비워 둔다). `app_reader`는 SELECT만, `briefing_writer`는 `briefings`에 SELECT/INSERT/UPDATE/DELETE만 갖고 `reports`/`categories` 권한은 없다.
- Neon Data API 역할 `anonymous`/`authenticated`가 새 테이블에 기본 권한(default grants)을 받는다. 의도한 상태는 `app_reader`(SELECT)와 `briefing_writer`(SELECT/INSERT/UPDATE/DELETE)만 접근 가능한 것이다. 아래로 회수하고 확인한다.
```sql
REVOKE ALL ON briefings FROM anonymous, authenticated;

SELECT grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name = 'briefings' ORDER BY grantee, privilege_type;
```
결과에 `anonymous`/`authenticated`가 없어야 한다(소유자 행은 정상).

## 장애 시 확인 순서
1. Mattermost 오류 알림(`MM_BRIEFING_ERROR`): n8n 조립 또는 GitHub 커밋 실패. n8n 실행 기록을 본다.
2. Blog_Briefing의 커밋이 생겼는지, GitHub Actions `sync` 로그(날짜와 건수만 출력, 검증 실패 파일 경로가 나온다).
3. Neon `briefings`에 해당 날짜 행이 있는지(`SELECT date, length(content_md), updated_at FROM briefings ORDER BY date DESC LIMIT 5`).
4. 행은 있는데 사이트에 안 보이면 엣지 캐시(최대 10분): Cloudflare Purge Cache.
