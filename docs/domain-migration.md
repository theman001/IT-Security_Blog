# 도메인 이전 절차 (taeuk.site → 새 도메인)

`taeuk.site`는 **2027년 1월에 만료**되고, 소유자는 만료 전에 새 도메인으로 옮기기로 했다(2026-12-04 결정, 새 도메인은 아직 미정). 사이트가 생긴 지 얼마 안 되어 쌓인 색인과 링크가 적은 지금이 옮기는 비용이 가장 적다. 아래에서 `<새>`는 새 도메인이다.

> Cloudflare, Search Console, 네이버 서치어드바이저의 메뉴 이름은 일반 지식으로 적었다. 실제 화면에서 확인한다.

## 왜 이미지 주소부터 옮기나
글 본문의 이미지는 모두 `https://asset.taeuk.site/...`를 가리킨다(Blog_Contents 마크다운에 주소가 그대로 들어 있다). 만료 뒤 다른 사람이 `taeuk.site`를 등록하면, **그 사람이 고른 이미지가 이 블로그 글 안에 뜬다.** 옛 링크로 들어오는 방문자도 그쪽으로 간다. 그래서 만료 전에 글 안의 주소를 새 도메인으로 바꾸는 것(2단계)은 옛 도메인 연장 여부와 상관없이 필수다.

## 순서

| 단계 | 할 일 | 주체 |
|---|---|---|
| 1 | 새 도메인 구입, Cloudflare에 zone 추가(네임서버 변경), SSL/TLS의 HSTS 설정을 옛 zone과 같게 켠다 | 사용자 |
| 2 | 이미지: `asset.taeuk.site`를 서빙하는 Cloudflare R2 버킷(Blog_Contents `scripts/sync_media_to_r2.js`가 올림)에 커스텀 도메인 `asset.<새>`를 연결하고, Blog_Contents 글 전체에서 `https://asset.taeuk.site/`를 `https://asset.<새>/`로 바꿔 병합(sync가 DB를 갱신) | 사용자(치환 PR은 Claude가 만들 수 있음) |
| 3 | 블로그: Pages 프로젝트 → Custom domains에 `blog.<새>` 추가, Production 환경변수 `SITE_URL=https://blog.<새>` → 재배포(환경변수는 다음 배포부터 적용) | 사용자 |
| 4 | 이 레포: `src/content/privacy.md`의 이미지 서버 도메인, `src/render/markdown.js` 주석, docs와 테스트의 도메인 표기, `index.html`의 네이버 인증 메타(새 사이트용 값), `public/robots.txt`의 `Sitemap:` 도메인(정적 파일이라 `SITE_URL`을 따르지 않음) | Claude(PR) |
| 5 | 옛 도메인 301(연장한 경우): 옛 zone에 Redirect Rule, `blog.taeuk.site/*` → `https://blog.<새>/$1`, `asset.taeuk.site/*` → `https://asset.<새>/$1`(경로와 쿼리 유지, 301). Pages Custom domains에서 `blog.taeuk.site`를 뺀다 | 사용자 |
| 6 | Google Search Console: 새 도메인 속성 추가(DNS TXT) → 옛 속성에서 "주소 변경" 도구 실행(5단계의 301이 걸려 있어야 함) → 새 `sitemap.xml` 제출 | 사용자 |
| 7 | 네이버 서치어드바이저: 새 사이트 등록과 소유확인(4단계 메타) → `sitemap.xml`, `rss.xml` 제출. 사이트 이전 신청 기능이 있는지 확인 | 사용자 |
| 8 | 검증(아래) | 함께 |

## 검증
```bash
curl -sI https://blog.taeuk.site/posts/<slug> | grep -i -E '^HTTP|^location'     # 301 -> https://blog.<새>/posts/<slug>
curl -sI https://asset.taeuk.site/posts/<이미지> | grep -i -E '^HTTP|^location'   # 301 -> https://asset.<새>/...
curl -s https://blog.<새>/ | grep -E 'canonical|naver-site-verification'          # canonical이 새 도메인
curl -s https://blog.<새>/sitemap.xml | head -5                                   # <loc>이 새 도메인
curl -s https://blog.<새>/robots.txt | grep Sitemap
curl -s "https://blog.<새>/api/posts/<이미지가 있는 slug>" | grep -c 'asset.taeuk.site'  # 0 (이미지 있는 글 몇 개로 확인)
```

## 옛 도메인을 연장하지 않는 경우
- 301을 걸 곳이 없어서, 옛 주소로 쌓인 검색 색인, 외부 링크, RSS 구독(`rss.xml` 주소)이 끊긴다. 새 도메인은 처음부터 다시 색인된다.
- 2단계(글 안 이미지 주소 교체)는 반드시 만료 전에 끝낸다.
- 가능하면 1년만이라도 연장해 301을 유지하는 편을 권장한다.
