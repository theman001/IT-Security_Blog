import { escapeHtml as e } from '../lib/escape.js';
import { postHref } from '../lib/urls.js';
import { SECTIONS } from '../content/sections.js';
import { dow, shortDate } from '../lib/dates.js';

const title = (p, cls) => `<a class="${cls}" data-link href="${e(postHref(p.slug))}">${e(p.title)}</a>`;

/** Section name in Korean ('' for an unknown section). */
export const sectionName = (p) => SECTIONS[p.section]?.title ?? '';
/** The category name when it is deeper than the section ('tech/ai' -> 'AI'), else ''. */
export const subCategory = (p) => (String(p.categoryPath ?? '').includes('/') && p.categoryName ? p.categoryName : '');

/**
 * Category names below the section, top down ('tech/security/mitre-attack' -> ['보안', 'MITRE ATT&CK']). `nameOf(path)` reads
 * the categories list; without it, or when a level is missing there, only the post's own category name is known.
 */
export function catTrail(p, nameOf) {
  const parts = String(p.categoryPath ?? '').split('/').filter(Boolean);
  if (parts.length < 2) return [];
  const names = parts.slice(1).map((_, i) => nameOf?.(parts.slice(0, i + 2).join('/')));
  if (names.every(Boolean)) return names;
  const leaf = subCategory(p);
  return leaf ? [leaf] : [];
}

/** Section tag: the section's name on its own tag colors (data-section on an ancestor sets them). */
export const secTagHtml = (p) => `<span class="sec-tag">${sectionName(p)}</span>`;

/** Entry card (home feed, lists, 404): meta line, title link (the whole card is its hit area), 2-line excerpt. `meta` is trusted HTML. */
export const postEntryHtml = (p, meta) => `<article class="post-entry" data-section="${e(p.section)}">
  <p class="post-entry__meta">${meta}</p>
  <h3 class="post-entry__title">${title(p, 'post-entry__link')}</h3>
  ${p.excerpt ? `<p class="post-entry__excerpt">${e(p.excerpt)}</p>` : ''}
</article>`;

const trailHtml = (p, nameOf) => {
  const t = catTrail(p, nameOf);
  return t.length ? `<span class="post-entry__cat">${e(t.join(' › '))}</span> ` : '';
};

/** Home feed meta (no date: the date column has it): section tag, category trail, reading time. Spaces between parts are for screen readers. */
export const homeMetaHtml = (p, nameOf) => `${secTagHtml(p)} ${trailHtml(p, nameOf)}<span class="post-entry__mins">${e(p.readingMinutes)}분</span>`;

/** List meta: like the home's, plus the date (MM.DD and weekday; the list has no date column). */
export const listMetaHtml = (p, nameOf) =>
  `${secTagHtml(p)} ${trailHtml(p, nameOf)}<time class="post-entry__date" datetime="${e(p.date)}">${e(shortDate(p.date))} ${e(dow(p.date))}</time> <span class="post-entry__mins">${e(p.readingMinutes)}분</span>`;
