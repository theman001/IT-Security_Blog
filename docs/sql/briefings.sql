-- 데일리 보안 브리핑: Neon 스키마와 권한 (1회 실행용, 앱 코드에서 실행하지 않음)
--
-- (a) Neon SQL Editor에서 소유자 계정으로 실행한다.
-- (b) Neon 콘솔/API로 만든 role은 neon_superuser에 속해 권한이 넓다. 그래서 briefing_writer는 SQL로 만든다.
-- (c) 비밀번호는 Neon 요구 강도(엔트로피)에 맞춰 무작위로 생성하고, GitHub secret(DATABASE_URL)에만 저장한다.
--     CREATE ROLE의 비밀번호 자리는 실제 값으로 바꿔 실행하되 저장소에는 커밋하지 않는다.
-- (d) 실행 뒤 확인 쿼리:
--     SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = 'briefings';

CREATE TABLE briefings (
  date        date PRIMARY KEY,
  content_md  text NOT NULL CHECK (length(content_md) > 0),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON briefings TO app_reader;

-- 쓰기 전용 계정
CREATE ROLE briefing_writer WITH LOGIN PASSWORD '<CHANGE_ME>';
GRANT SELECT, INSERT, UPDATE, DELETE ON briefings TO briefing_writer;

-- (e) Neon Data API 기본 권한 정리 (2026-12-02 실행)
-- Data API 역할 anonymous/authenticated가 briefings, reports, categories 전부와 neondb_owner의 기본 권한을 갖고 있었다. 이 사이트는 Data API를 쓰지 않는다.
-- REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anonymous, authenticated;
-- REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anonymous, authenticated;
-- REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anonymous, authenticated;
-- ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public REVOKE ALL ON TABLES    FROM anonymous, authenticated;
-- ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anonymous, authenticated;
-- ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anonymous, authenticated;
-- 확인: pg_default_acl에는 neondb_owner tables 행 {app_reader=r/neondb_owner}만 남는다(유지). cloud_admin 행은 Neon 관리.
