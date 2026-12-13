import { escapeHtml as e } from '../lib/escape.js';
import { postHref } from '../lib/urls.js';
import { SECTIONS } from '../content/sections.js';
import { dotDate } from '../lib/dates.js';

const title = (p, cls) => `<a class="${cls}" data-link href="${e(postHref(p.slug))}">${e(p.title)}</a>`;

/** Section name in Korean ('' for an unknown section). */
export const sectionName = (p) => SECTIONS[p.section]?.title ?? '';
/** The category name when it is deeper than the section ('tech/ai' -> 'AI'), else ''. */
export const subCategory = (p) => (String(p.categoryPath ?? '').includes('/') && p.categoryName ? p.categoryName : '');

/** Entry (home feed, lists): meta line, title link (the whole entry is its hit area), 2-line excerpt. `meta` is trusted HTML. */
export const postEntryHtml = (p, meta) => `<article class="post-entry" data-section="${e(p.section)}">
  <p class="post-entry__meta">${meta}</p>
  <h3 class="post-entry__title">${title(p, 'post-entry__link')}</h3>
  ${p.excerpt ? `<p class="post-entry__excerpt">${e(p.excerpt)}</p>` : ''}
</article>`;

/** Home feed meta: section dot + name, sub-category, reading time on the right. Spaces between parts are for screen readers (the flex gap spaces them on screen). */
export const homeMetaHtml = (p) => {
  const cat = subCategory(p);
  return `<span class="dot"></span><span class="post-entry__sec">${sectionName(p)}</span> ${cat ? `<span class="post-entry__cat">${e(cat)}</span> ` : ''}<span class="post-entry__mins">${e(p.readingMinutes)}분</span>`;
};

/** List meta: category (section color), YYYY.MM.DD, minutes. */
export const listMetaHtml = (p) =>
  `<span class="post-entry__sec">${e(p.categoryName ?? sectionName(p))}</span> <time datetime="${e(p.date)}">${e(dotDate(p.date))}</time> <span>${e(p.readingMinutes)}분</span>`;
