// Brand constants: the single source for the browser (router, header) and the edge (functions/_lib/seo.js).
// index.html and public/404.html are static copies: tests/unit/site.test.js keeps them in sync.
export const SITE = 'TheMan의 Patch Notes'; // title suffix, og:site_name, RSS title
export const SITE_EN = "TheMan's Patch Notes"; // WebSite JSON-LD alternateName
export const SITE_SUBTITLE = 'IT Blog'; // header sub-line
export const SITE_TAGLINE = '기술을 읽고, 생각을 적는다';
export const AUTHOR = 'TheMan'; // JSON-LD author
export const AUTHOR_SAME_AS = ['https://github.com/theman001']; // JSON-LD author.sameAs
// Home title keeps the old subtitle on purpose (owner decision 2026-12-04): not derived from SITE_SUBTITLE.
export const HOME_TITLE = `${SITE} - IT Security Blog`;
export const DEFAULT_DESCRIPTION = 'IT·AI·보안의 이슈와 새 기술을 소개하고, 그 가운데 몇 가지를 붙잡아 운영자의 관점으로 사유하는 TheMan의 블로그입니다.';
/** Browser/search title of a post: shorter suffix than other pages, so long titles survive truncation. */
export const postDocTitle = (title) => `${title} | Patch Notes`;
