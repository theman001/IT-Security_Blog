// Site header markup: pure, shared by the SPA (components/header.js) and the edge (functions/_lib/shell.js),
// so the first HTML already holds the header and the page does not jump down when the SPA mounts it.
import { SITE } from './site.js';
import { BRIEFING_NAME } from './briefing.js';
import { SECTIONS as SECTION_COPY } from '../content/sections.js';

// The logo is the home link; the menu lists the three sections and the briefing (Korean names).
const MENU = [
  ['tech', SECTION_COPY.tech.title],
  ['trends', SECTION_COPY.trends.title],
  ['essays', SECTION_COPY.essays.title],
  ['briefing', BRIEFING_NAME],
];

// Moon while the theme is light (click = go dark), sun while dark; CSS picks one from aria-pressed, which the browser sets
// (the theme lives in localStorage). Strokes use currentColor, so the icon follows the theme tokens.
const ICONS = `<span class="theme-toggle__icon"><svg class="theme-toggle__moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg><svg class="theme-toggle__sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></span>`;

// /tech/..., /posts/tech/..., /categories/tech/... -> 'tech'; the home page has no segment ('')
export const sectionOf = (pathname) => {
  const [a, b] = pathname.split('/').filter(Boolean);
  return (a === 'posts' || a === 'categories' ? b : a) ?? '';
};

/** Inner HTML of `body > header.site-header`; the menu link of the path's section carries aria-current="page". */
export function siteHeaderHtml(pathname) {
  const s = sectionOf(pathname);
  const nav = MENU.map(([k, label]) => `<a href="/${k}" data-link${k === s ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<div class="site-header__inner">
  <a class="site-header__name" href="/" data-link>${SITE}</a>
  <nav class="site-header__nav" aria-label="주요 메뉴">${nav}</nav>
  <div class="site-header__tools"><button type="button" class="theme-toggle" aria-label="다크 모드">${ICONS}</button></div>
</div>`;
}
