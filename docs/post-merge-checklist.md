# 병합 후 체크리스트 (`renewal` -> `main`)

병합은 사용자가 한다. `main`에 병합되면 Cloudflare Pages가 프로덕션을 자동 배포한다. `<도메인>`은 운영 주소(`SITE_URL`).

> 외부 서비스의 화면·메뉴 이름과 URL(Cloudflare 대시보드, 카카오 디버거 등)은 일반 지식으로 적은 것이라 이 환경에서 확인하지 못했다. 서비스 개편으로 달라질 수 있으니 실제 화면에서 확인한다.

> **중요: 콘텐츠 DB는 이미 바뀌어 있다.** Blog_Contents sync가 운영 DB의 내용을 새 샘플 글(`sample-*`)로 교체했다. **옛(live) 프론트도 같은 DB를 읽는다.** 병합 전부터 옛 사이트에는 새 샘플 글이 보일 수 있다. 샘플 글 제거는 Blog_Contents에서 해당 파일을 삭제해 병합하면 sync가 행을 삭제한다. 런칭 전에 지울지 후에 지울지는 사용자가 결정한다. 이 레포에서 DB를 직접 고치지 않는다.

## 0-1. 카테고리 설명문 (2026-12-08, 순서 지킬 것)
- [ ] Neon SQL Editor(소유자)에서 `docs/sql/categories-description.sql` 실행, 파일 끝 확인 쿼리로 컬럼 확인
- [ ] 그다음 Blog_Contents `main` push(sync가 `_category.md` description을 기록), Actions 성공과 `SELECT count(*) FROM categories WHERE description IS NOT NULL` = 11 확인
- [ ] 그다음 이 레포 병합. `curl -s https://<도메인>/categories/trends/ai | grep 'name="description"'`가 `_category.md`의 문장인지 확인
- 순서가 바뀌면 sync 실패(없는 컬럼에 쓰기) 또는 카테고리 페이지·`/api/categories` 500(없는 컬럼 읽기)

## 0. 일일 브리핑 사용자 작업 ([briefing-repo.md](briefing-repo.md))
병합 전부터 진행해도 된다(sync는 병합과 무관하게 데이터를 쌓는다).
- [ ] Neon SQL Editor(소유자)에서 `docs/sql/briefings.sql` 실행(테이블, GRANT, `briefing_writer`), 이어서 Data API 역할 정리(모든 public 테이블/시퀀스/함수 + `neondb_owner` 기본 권한 REVOKE, SQL과 확인 쿼리는 [briefing-repo.md](briefing-repo.md#db-권한)) 후 `information_schema.role_table_grants`, `pg_default_acl` 조회로 확인(2026-12-02 실행 완료). Data API를 쓰지 않으면 Neon 콘솔에서 끄는 것도 좋다
- [ ] private 레포 `Blog_Briefing` 생성, push, secret `DATABASE_URL`(`briefing_writer`) 등록
- [ ] n8n 노드 적용: 운영 워크플로우 **복제본**(MM 봇 비활성화)에 먼저 붙여 넣어 수동 실행 -> 커밋, Actions, DB 행 확인 -> 운영에 적용
- [ ] 첫 브리핑이 사이트 `/briefing`에 보이고(병합 전에는 프리뷰 `https://renewal.it-security-blog.pages.dev/briefing`, 병합 후 운영 도메인), `curl -s https://<도메인>/briefing | grep noindex`로 noindex를 확인하며, 홈에 제목이 나온다
- [ ] 안 보이면 Cloudflare Purge Cache(`/briefing`, `/api/briefings*`, `/`)

## 1. 배포 전 환경변수 (Cloudflare Pages -> Settings -> Environment variables)
- [ ] Production: `DATABASE_URL`(읽기 전용 `app_reader`), `NODE_VERSION=22`
- [ ] Production: `SITE_URL=https://<도메인>` (끝 슬래시 없이. 없으면 pages.dev와 중복 색인 위험)
- [x] 네이버 소유확인 메타는 `index.html`에 들어 있다(`NAVER_SITE_VERIFICATION` 환경변수는 설정하지 않는다, 중복됨)
- [ ] 변수는 **다음 배포부터** 적용된다. 병합 전에 설정하거나, 설정 후 Deployments에서 재배포한다.

## 2. 병합 후 핵심 URL 확인
`curl -sI` 로 상태 코드와 헤더를, 브라우저로 화면을 본다.
- [ ] `/` 200, 홈이 렌더되고 최근 글이 보인다
- [ ] `/tech`, `/trends`, `/essays` 200
- [ ] 실제 글 하나(`/posts/<slug>`) 200, 본문·코드블록·목차, 글 소스 보기에 title/description/canonical/`og:*`/JSON-LD가 들어 있다
- [ ] `/nope` 은 **404** (`curl -I https://<도메인>/nope` -> `HTTP/2 404`), 화면은 404 안내. `/posts/없는글`, `/tech/없는카테고리`도 404
- [ ] `/categories/tech` 는 `301` -> `/tech` (`curl -I`)
- [ ] `/sitemap.xml` 200 `application/xml`, `<loc>`이 `https://<도메인>/...` (pages.dev가 아님)
- [ ] `/rss.xml` 200 `application/rss+xml`, 링크가 운영 도메인
- [ ] `/robots.txt` 200, `Sitemap: https://<도메인>/sitemap.xml`
- [ ] `/api/posts?limit=1` 200 JSON, `/api` 404 JSON
- [ ] 목록 프리렌더: `curl -s https://<도메인>/ | grep -c 'id="home-data"'` 가 `1`, `curl -s https://<도메인>/tech | grep -c 'id="list-data"'` 도 `1`. DB가 실패하면 엣지는 목록 없이 200(캐시 안 함)을 내고 SPA가 가려 주므로, 운영 DB/권한 문제는 이 확인이나 로그로만 드러난다
- [ ] 푸터 프리렌더: `curl -s https://<도메인>/about | grep -c 'class="site-footer" hidden'` 가 `1`
- [ ] Cloudflare 대시보드에서 `/`의 Functions CPU time(캐시 미스 기준)이 무료 플랜 한도 10 ms보다 한참 낮다

```bash
for p in / /tech /essays /nope /categories/tech /sitemap.xml /rss.xml /robots.txt /api; do
  printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "https://<도메인>$p"; done
```

## 3. 검색·공유
- [ ] 네이버 서치어드바이저 등록, `sitemap.xml`과 `rss.xml` 제출, Google Search Console도 동일 ([seo.md](seo.md))
- [ ] OG 미리보기: 카카오톡 공유 디버거(주소 확인 필요: https://developers.kakao.com/tool/debugger/sharing), Slack에 링크 붙여넣기, 필요하면 Facebook 공유 디버거. 글 URL로 제목·설명과 기본 공유 이미지(`og-default.png`)가 보이는지 확인. 이전 미리보기가 캐시돼 있으면 디버거에서 "캐시 초기화"를 한다. 시안 A(2026-12-13)로 `og-default.png`와 파비콘이 새 로고·팔레트로 바뀌었으니, 이 변경이 운영에 나간 뒤에는 캐시 초기화를 꼭 한다(브라우저 탭 아이콘도 캐시돼 하루쯤 옛 모양으로 보일 수 있다).

## 4. 캐시
- [ ] 엣지 캐시는 Workers Cache API 래퍼(`functions/_lib/cache.js`)다. `s-maxage`만으로는 Function 응답이 캐시되지 않는다. TTL은 200/301 600초, 404 60초, 5xx/405/400/`no-store`는 저장하지 않는다.
- [ ] 동작 확인: 같은 URL을 두 번 요청해 첫 응답 `X-Edge-Cache: MISS`, 둘째 `HIT`인지 본다. `curl -sI https://<도메인>/tech | grep -i -E 'x-edge-cache|cf-cache-status|age'` (프리뷰 `*.pages.dev`에서 항상 `MISS`면 그 호스트에서는 Cache API가 동작하지 않는 것이다. 운영 도메인에서 확인 필요).
- [ ] 옛 내용이 남아 보이면 Cloudflare Purge Cache(전체 또는 URL) ([seo.md](seo.md#2-캐시-퍼지)). Cache API 항목이 Zone 퍼지로 지워지는지는 확인 필요. 자연 만료는 최대 10분.

## 4-1. 본문 프리렌더 (2026-12-09)
- [ ] Cloudflare 대시보드 → Workers & Pages → it-security-blog → Metrics에서 글 페이지 CPU 시간을 확인한다.
- [ ] 오류 1102(CPU 한도 초과)가 보이면 Workers & Pages → it-security-blog → Deployments → 이전 배포 → Rollback 하고, 이어서 Purge Cache를 한다([seo.md](seo.md#2-캐시-퍼지)). 캐시된 HTML이 되돌린 배포에는 없는 asset 해시를 가리킬 수 있어서다. 그다음 이 작업을 되돌리는 커밋을 올린다.

## 5. 롤백
- 가장 빠른 방법: Cloudflare Pages -> 프로젝트 -> Deployments -> 이전의 정상 프로덕션 배포 -> "Rollback to this deployment"(버튼 이름은 확인 필요).
- 코드로 되돌리기: `git revert -m 1 <병합 커밋 SHA>` 후 PR로 `main`에 반영(다시 배포됨). 환경변수는 롤백되지 않는다.
- 롤백해도 DB 내용은 그대로다. 옛 프론트가 새 DB 구조(섹션 슬러그, 새 샘플 글)에서 어떻게 보이는지는 별도로 확인한다.

## 6. 알려진 사항
- 파비콘은 시안 A 로고(남색 둥근 사각형 안 막대 세 줄)다: `public/favicon.svg`(OS 다크 모드에 따라 사각형 색이 바뀜), `favicon.ico`(32px), `apple-touch-icon.png`(180px). 색은 `DESIGN.md`의 값을 SVG에 직접 적었다(SVG는 CSS 변수를 쓸 수 없음). 로고 색을 바꾸면 SVG를 고치고 ico/png를 다시 만든다(`docs/dev.md` 파비콘 절). 홈 화면 추가용 192/512 PNG와 manifest는 만들지 않았다.
- 기술 샘플 글(`sample-android-auth`)의 일반 링크 텍스트 "링크"는 Lighthouse SEO 감점 원인이다(콘텐츠 문제, [seo.md](seo.md) 6절). 샘플 글을 지우면 사라진다.

## 7. 권장(사용자 결정): `app_reader` 비밀번호 교체
> **2026-12-04 소유자 결정: 교체하지 않는다(위험 수용).** 공개 레포 히스토리의 옛 문자열로 누구나 SELECT와 Neon 컴퓨트 소모를 할 수 있다는 점을 알고 수용했다. 다시 판단하면 아래 절차대로 한다.

**병합과 새 프로덕션 배포 확인이 끝난 뒤에** 한다(그 전에 교체하면 옛 live 사이트가 깨진다).
- 이유: `app_reader` 접속 문자열이 옛 `main`의 브라우저 번들(`main:assets/js/api.js`)과 git 히스토리(origin/main, `renewal`의 이전 커밋)에 공개돼 있다. 병합 후 번들은 깨끗하지만 옛 문자열을 가진 사람은 Neon에 직접 접속해 `app_reader`가 읽을 수 있는 것을 조회(SELECT)하고 컴퓨트를 소모시킬 수 있다.
- 범위: SELECT 전용 계정이다. 앞서 사용자는 **소유자(OWNER) 계정** 비밀번호는 교체하지 않기로 했다. 이것은 별개의 계정이고, 교체 여부는 사용자가 결정한다.
- [ ] Neon에서 `app_reader` 비밀번호 재설정(Reset password)
- [ ] 새 접속 문자열을 Cloudflare Pages의 `DATABASE_URL`에 **Production과 Preview 둘 다** 반영하고, 로컬 `.dev.vars`도 갱신
- [ ] 환경변수는 다음 배포부터 적용되므로 **재배포**
- [ ] `curl -s "https://<도메인>/api/posts?limit=1"`가 200 JSON인지 다시 확인
- 비밀번호를 교체하면 히스토리에 남은 옛 문자열은 무효이므로 git 히스토리를 다시 고쳐 쓸 필요가 없다.
