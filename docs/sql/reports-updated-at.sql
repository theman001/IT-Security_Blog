-- reports.updated_at: 글의 수정일 (front matter `updated: YYYY-MM-DD`)
-- 실행: 사용자가 Neon SQL Editor에서 소유자 역할로 1회 실행한다. 이 레포의 코드는 DB에 쓰지 않는다.
-- 순서: (1) 이 SQL -> (2) Blog_Contents sync가 updated_at을 쓰도록 병합 -> (3) 이 레포 코드(dateModified, sitemap lastmod, 화면 표시) 병합.
-- 호환: 컬럼이 비어 있는(NULL) 동안은 지금의 sync와 두 사이트(새/옛)가 그대로 동작한다(둘 다 SELECT * 없이 컬럼을 지정해 읽고 쓴다).
-- 비용: NULL 허용 + 기본값 없음이라 테이블을 다시 쓰지 않는다. CHECK 검사는 기존 28행을 한 번 훑는다.

BEGIN;

ALTER TABLE reports ADD COLUMN updated_at date;

-- 수정일은 작성일보다 앞설 수 없다(같은 날은 허용). 둘 중 하나가 NULL이면 통과.
ALTER TABLE reports ADD CONSTRAINT reports_updated_at_check
  CHECK (updated_at IS NULL OR updated_at >= created_at::date);

COMMENT ON COLUMN reports.updated_at IS
  '글의 수정일. Blog_Contents front matter updated (작성자가 적은 날짜, 행 갱신 시각 아님). NULL = 수정 없음';

COMMIT;

-- app_reader 권한: reports에 테이블 단위 SELECT가 있어 새 컬럼도 자동으로 읽힌다. GRANT 불필요.

-- 확인 (실행 후):
--   SELECT column_name, data_type, is_nullable FROM information_schema.columns
--   WHERE table_name = 'reports' AND column_name = 'updated_at';                 -- 1행: date, YES
--   SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'reports_updated_at_check';
--   SELECT count(*) FROM reports WHERE updated_at IS NOT NULL;                   -- 0 (sync 반영 전)

-- 되돌리기: (2) Blog_Contents sync 변경을 병합하기 전에만. 병합 뒤에 지우면 sync가 실패한다.
--   ALTER TABLE reports DROP COLUMN updated_at;   -- 제약도 함께 지워진다
