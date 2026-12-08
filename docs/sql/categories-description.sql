-- categories.description: 카테고리 페이지(/categories/<경로>)의 메타 설명 (Blog_Contents `_category.md`의 `description`)
-- 실행: 사용자가 Neon SQL Editor에서 소유자 역할로 1회 실행한다. 이 레포의 코드는 DB에 쓰지 않는다.
-- 순서: (1) 이 SQL -> (2) Blog_Contents sync가 description을 쓰도록 push -> (3) 이 레포 코드(메타 설명에 사용) 병합.
--   (2)나 (3)이 먼저 나가면 없는 컬럼을 쓰거나 읽어서 sync가 실패하고 카테고리 페이지와 /api/categories가 500이 된다.
-- 호환: NULL 허용이라 지금의 sync와 두 사이트(새/옛)는 그대로 동작한다(컬럼을 지정해 읽고 쓴다).
-- 비용: NULL 허용 + 기본값 없음이라 테이블을 다시 쓰지 않는다.

ALTER TABLE categories ADD COLUMN description text;

COMMENT ON COLUMN categories.description IS
  '카테고리 페이지의 메타 설명. Blog_Contents _category.md description (하위 카테고리는 필수, 섹션은 NULL). NULL이면 사이트가 자동 문구를 쓴다';

-- 권한: app_reader는 categories에 테이블 단위 SELECT가 있어 새 컬럼도 읽힌다. Blog_Contents sync 역할도
-- 테이블 단위 INSERT/UPDATE면 GRANT가 필요 없다. 확인:
--   SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = 'categories';
--   SELECT grantee, privilege_type FROM information_schema.column_privileges
--     WHERE table_name = 'categories' AND column_name = 'name';   -- 여기에만 sync 역할이 보이면 열 단위 권한이므로 description도 GRANT해야 한다

-- 확인 (실행 후):
--   SELECT column_name, data_type, is_nullable FROM information_schema.columns
--   WHERE table_name = 'categories' AND column_name = 'description';      -- 1행: text, YES
--   SELECT count(*) FROM categories WHERE description IS NOT NULL;       -- 0 (sync 반영 전), 반영 후 11

-- 되돌리기: (2)(3)을 되돌린 뒤에만. 먼저 지우면 sync와 카테고리 페이지가 실패한다.
--   ALTER TABLE categories DROP COLUMN description;
