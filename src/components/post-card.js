import '../styles/cards.css';
import { escapeHtml as e, titleHtml } from '../lib/escape.js';
import { postHref } from '../lib/urls.js';
import { SECTIONS } from '../content/sections.js';

const time = (date) => `<time class="post-date" datetime="${e(date)}">${e(date)}</time>`;
/** The post's section as a Korean chip in that section's accent, then its category when it is deeper than the section. */
export const sectionChipHtml = (p) => {
  const s = SECTIONS[p.section];
  const chip = s ? `<span class="post-chip" data-accent="${e(p.section)}">${s.title}</span>` : '';
  return chip + (String(p.categoryPath ?? '').includes('/') && p.categoryName ? `<span class="post-cat">${e(p.categoryName)}</span>` : '');
};
const title = (p, cls) => `<a class="${cls}" data-link href="${e(postHref(p.slug))}">${titleHtml(p.title)}</a>`;

/** Card: top rule, date + category path, title link, 2-line excerpt. */
export const postCardHtml = (p) => `<article class="post-card" data-section="${e(p.section)}">
  <p class="post-meta">${time(p.date)}${sectionChipHtml(p)}</p>
  <h3 class="post-card__title">${title(p, 'post-link')}</h3>
  <p class="post-excerpt">${e(p.excerpt)}</p>
</article>`;

/** List row: date · category, title link, excerpt, `#tag` spans (tags may be []). */
export const postRowHtml = (p) => `<article class="post-row" data-section="${e(p.section)}">
  <p class="post-meta">${time(p.date)}${sectionChipHtml(p)}</p>
  <h3 class="post-row__title">${title(p, 'post-link')}</h3>
  <p class="post-excerpt">${e(p.excerpt)}</p>
  ${p.tags?.length ? `<p class="post-row__tags">${p.tags.map((t) => `<span class="post-row__tag">#${e(t)}</span>`).join(' ')}</p>` : ''}
</article>`;

/** Essay: the excerpt as a large serif quote, small title link and date below. */
export const pullQuoteHtml = (p) => `<figure class="pull-quote" data-section="${e(p.section)}">
  <blockquote class="pull-quote__text"><p>${e(p.excerpt)}</p></blockquote>
  <figcaption class="pull-quote__by">${title(p, 'post-link')}${time(p.date)}</figcaption>
</figure>`;
