# Blog_Briefing (일일 보안 브리핑 레포)

설계: [superpowers/specs/2026-12-02-daily-briefing-design.md](superpowers/specs/2026-12-02-daily-briefing-design.md). 이 레포의 `blog_briefing/`에 clone해 작업한다(`.gitignore` 대상). 레포 자체의 README는 `blog_briefing/README.md`, n8n 상세는 `blog_briefing/n8n/README.md`.

## 흐름
```
n8n 00:10 ─> 후처리 5개 ─> 전송 대기/Merge ─> 전송 대기/08:50(Wait) ─> MM_*_BOT 5개 ─> 브리핑/Merge ─> 브리핑/조립 ─> 브리핑/GitHub 생성(실패 시 덮어쓰기)
                                                                                                         └(오류)─> MM_BRIEFING_ERROR (Mattermost)
Blog_Briefing(main) push ─> GitHub Actions sync ─> Neon briefings ─> 블로그 /briefing, 홈 제목
```
새 갈래가 실패해도 기존 5개 메시지는 나간다. MM 봇 5개는 `전송 대기/08:50` 하나에서 아이템 5개를 받으므로 "Execute Once"를 켜고, 메시지는 자기 `후처리`를 이름으로 읽는다(`={{ $('국내 뉴스 / 후처리').first().json.summary }}` 등).

수집 범위(2026-12-02 변경): 모든 소스 필터가 어제 00:00~24:00 KST(뉴스·공지·Exploit-DB·Ransomwatch는 `pubDate`, NVD는 공개/수정 시각, CISA KEV는 미국 날짜인 `dateAdded`가 KST 기준 그제 날짜와 같은 것: 00:10에 다 끝난 마지막 미국 날짜이고, 그날 등재는 대부분 KST 어제 새벽에 일어난다). 00:10에 수집·요약해 RSS가 약 24시간 치만 있어도 빠짐없이 모으고, `전송 대기/08:50`(Wait, 지난 시각이면 바로 진행)에서 기다렸다가 08:50에 Mattermost 5개와 브리핑을 보낸다. 실행은 그동안 "Waiting" 상태로 남는다. 브리핑 날짜는 실행일(KST)이므로 `12월 3일 보안 브리핑`은 12월 2일 하루 치를 담는다.

## 레포 구조 (private)
- `briefings/YYYY/YYYY-MM-DD.md`: 하루 한 파일. front matter 없음. 날짜의 유일한 출처는 경로다. 제목은 DB에 없고 `src/lib/briefing.js`의 `briefingTitle()`이 날짜에서 만든다(`12월 2일 보안 브리핑`).
- `scripts/sync.js`, `scripts/lib/`: 파일 -> Neon 미러. `n8n/`: 조립 코드(`assemble.js`)와 붙여 넣을 노드 JSON. `.github/workflows/sync.yml`.
- 레포는 반드시 private이다. public이면 GitHub 페이지가 색인돼 noindex 정책이 무력해진다.

## 파일 규칙과 sync
- 경로 `briefings/YYYY/YYYY-MM-DD.md`, 폴더 연도 = 파일 연도, 실제 달력 날짜, UTF-8, 비어 있지 않음, 512KB 이하. 하나라도 어긋나면 DB에 쓰지 않고 전체가 실패한다.
- `briefings/` 아래에는 일반 소문자 `.md` 파일만 둔다. README, `.gitkeep`, 심볼릭 링크, `.MD` 등 그 외 항목이 있으면 sync 전체가 실패한다.
- 파일 전체를 미러한다(md5 비교로 바뀐 것만 upsert, 파일이 없는 날짜의 행은 삭제, 트랜잭션 하나). 10건 초과 또는 50% 초과 삭제는 변수 `ALLOW_MASS_DELETE=1` 없이는 중단된다(끝나면 끈다).
- 트리거: `main`에 `briefings/**` push, 또는 수동 `workflow_dispatch`. secret `DATABASE_URL`은 `briefing_writer` 접속 문자열이다. 로컬 확인: `DATABASE_URL=... node scripts/sync.js --dry-run`.

## n8n 노드
MM 봇 `MM_*_BOT` 5개의 출력 -> `브리핑/Merge`(Merge v3, 입력 5개) -> `브리핑/조립`(Code, `assemble.js`) -> `브리핑/GitHub 생성`(같은 날 파일이 있으면 `브리핑/GitHub 덮어쓰기`). 조립은 h2 5개(국내 보안 뉴스, 국외 보안 뉴스, 국내 보안 공지, 취약점, 랜섬웨어)를 고정하고, AI 실패 문구는 `_오늘은 이 항목을 정리하지 못했습니다._`로 바꾸고, 포맷 경고 문단과 앞뒤 `---`, 코드 펜스 밖의 운영용 단독 줄(`⚠️ NVD …`, `⚠️ AI 정리 실패 …`)을 지우고, 내부 제목을 h3부터 오게 내린다.
- Merge를 `후처리`가 아니라 MM 봇 출력에 다는 이유: n8n 실행 순서(v1)는 한 노드의 분기를 캔버스 위쪽부터 하나씩 실행하므로, `후처리`에 달면 Merge -> 조립 -> GitHub가 해당 Mattermost 발송보다 먼저 돌 수 있다(발송이 늦어지면 안 된다). 조립은 요약을 `$('… 후처리')`로 이름을 지정해 읽어 Merge 입력 아이템에 의존하지 않는다. 비활성화된 MM 봇은 아이템을 통과시키므로 사본(MM 봇 비활성화)에서도 Merge에 도달한다. Workflow Settings의 Execution order가 v1인지 확인하고, 사본 실행 화면에서 MM 5개가 `브리핑/Merge`보다 먼저 실행됐는지 본다.
- 자격증명: GitHub fine-grained PAT(대상 레포 하나, Contents read/write만)와 Mattermost. 노드 JSON에는 자격증명이 없으니 붙여 넣은 뒤 직접 선택한다. PAT를 발급할 때 만료일을 기록해 둔다. 만료되면 `MM_BRIEFING_ERROR`가 매일 알리니 n8n 자격증명에서 PAT를 갱신한다.
- 적용 절차(사본 먼저): 운영 워크플로우 복제 -> 사본의 MM 봇 비활성화 -> `blog_briefing/n8n/briefing-nodes.json` 붙여 넣기 -> MM 봇 5개 출력을 Merge 입력 1-5에 연결 -> 자격증명 선택, GitHub 노드 파라미터 확인 -> 수동 실행으로 커밋, Actions, DB 행 확인 -> 같은 날 재실행으로 덮어쓰기 확인 -> 운영에 적용.
- 조립 규칙을 바꿀 때는 `assemble.js` 수정 -> `node n8n/build-nodes.mjs` -> `npm test` -> 운영의 `브리핑/조립` 노드 내용 교체.

## 수정·삭제
- 잘못된 브리핑: 해당 날짜 파일을 고치거나 지우고 push한다. 다음 sync에서 행이 갱신·삭제된다. 즉시 내리려면 엣지 캐시 Purge(`/briefing`, `/briefing/<날짜>`, `/api/briefings*`, 홈 `/`, 방법은 [seo.md](seo.md#2-캐시-퍼지)).
- 본문은 제3자 RSS를 AI가 요약한 신뢰할 수 없는 입력이다(DOMPurify만 거쳐 렌더). 링크는 새 탭 + `noopener noreferrer`.

## DB 권한
- 스키마와 권한: `docs/sql/briefings.sql`(사용자가 Neon SQL Editor에서 소유자로 실행. 비밀번호 자리는 비워 둔다). `app_reader`는 SELECT만, `briefing_writer`는 `briefings`에 SELECT/INSERT/UPDATE/DELETE만 갖고 `reports`/`categories` 권한은 없다.
- Neon Data API 역할 `anonymous`/`authenticated`가 `briefings`, `reports`, `categories` 전부에 권한을 갖고 있었고, `neondb_owner`의 기본 권한(default privileges: tables r, sequences S, functions f)으로 새 객체에도 자동 부여됐다. 이 사이트는 Data API를 쓰지 않는다(Functions + `app_reader`, Blog_Contents sync는 pg 연결 문자열). 의도한 상태는 `app_reader`(SELECT)와 `briefing_writer`(`briefings` 쓰기)만 접근 가능한 것이다. 2026-12-02에 아래로 정리했다(새 환경이면 다시 실행).
```sql
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anonymous, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anonymous, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anonymous, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public REVOKE ALL ON TABLES    FROM anonymous, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anonymous, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anonymous, authenticated;

-- 확인 1: 테이블별 권한 (anonymous/authenticated가 없어야 한다, 소유자 행은 정상)
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants WHERE table_schema = 'public'
GROUP BY table_name, grantee ORDER BY table_name, grantee;
-- 확인 2: 기본 권한
SELECT * FROM pg_default_acl;
```
`pg_default_acl`에는 `neondb_owner`의 tables 행 `{app_reader=r/neondb_owner}`만 남아야 한다(새 테이블을 `app_reader`가 읽게 하는 설정이니 유지). `cloud_admin` 행은 Neon이 관리하니 건드리지 않는다. Data API를 쓰지 않으면 Neon 콘솔에서 끄는 것이 추가 방어층이다.

## 장애 시 확인 순서
1. Mattermost 오류 알림(`MM_BRIEFING_ERROR`): n8n 조립 또는 GitHub 커밋 실패. n8n 실행 기록을 본다.
2. Blog_Briefing의 커밋이 생겼는지, GitHub Actions `sync` 로그(날짜와 건수만 출력, 검증 실패 파일 경로가 나온다).
3. Neon `briefings`에 해당 날짜 행이 있는지(`SELECT date, length(content_md), updated_at FROM briefings ORDER BY date DESC LIMIT 5`).
4. 행은 있는데 사이트에 안 보이면 엣지 캐시(최대 10분): Cloudflare Purge Cache.
