import { escapeHtml as e } from '../lib/escape.js';
import { postHref } from '../lib/urls.js';
import { SECTIONS } from '../content/sections.js';

const time = (date) => `<time class="post-date" datetime="${e(date)}">${e(date)}</time>`;
/** The post's section as a Korean chip in that section's accent, then its category when it is deeper than the section. */
export const sectionChipHtml = (p) => {
  const s = SECTIONS[p.section];
  const chip = s ? `<span class="post-chip" data-accent="${e(p.section)}">${s.title}</span>` : '';
  return chip + (String(p.categoryPath ?? '').includes('/') && p.categoryName ? `<span class="post-cat">${e(p.categoryName)}</span>` : '');
};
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

/** Home feed meta: section dot + name, sub-category, reading time on the right. */
export const homeMetaHtml = (p) => {
  const cat = subCategory(p);
  return `<span class="dot"></span><span class="post-entry__sec">${sectionName(p)}</span>${cat ? `<span class="post-entry__cat">${e(cat)}</span>` : ''}<span class="post-entry__mins">${e(p.readingMinutes)}분</span>`;
};

/** List row: date · category, title link, excerpt, `#tag` spans (tags may be []). */
export const postRowHtml = (p) => `<article class="post-row" data-section="${e(p.section)}">
  <p class="post-meta">${time(p.date)}${sectionChipHtml(p)}</p>
  <h3 class="post-row__title">${title(p, 'post-link')}</h3>
  <p class="post-excerpt">${e(p.excerpt)}</p>
  ${p.tags?.length ? `<p class="post-row__tags">${p.tags.map((t) => `<span class="post-row__tag">#${e(t)}</span>`).join(' ')}</p>` : ''}
</article>`;
