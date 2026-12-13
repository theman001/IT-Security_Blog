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

// Logo mark (시안 A): a rounded square with three left-aligned bars, sky 16 / cloud white 12 / scarlet 8 wide. The colors
// come from shell.css (tokens); width/height hold its 30px box before CSS. Hidden from screen readers: the link name is the text.
const LOGO = '<svg class="site-logo" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false"><rect class="site-logo__bg" width="32" height="32" rx="8"/><rect class="site-logo__b1" x="8" y="9" width="16" height="3" rx="1.5"/><rect class="site-logo__b2" x="8" y="14.5" width="12" height="3" rx="1.5"/><rect class="site-logo__b3" x="8" y="20" width="8" height="3" rx="1.5"/></svg>';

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
  <a class="site-header__name" href="/" data-link>${LOGO}<span>${SITE}</span></a>
  <nav class="site-header__nav" aria-label="주요 메뉴">${nav}</nav>
  <div class="site-header__tools"><button type="button" class="theme-toggle" aria-label="다크 모드">${ICONS}</button></div>
</div>`;
}
