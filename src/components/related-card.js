import { escapeHtml as e, titleHtml } from '../lib/escape.js';
import { postHref } from '../lib/urls.js';

/** Bordered card: accent label (omitted when empty), title link, 2-line excerpt, date. */
export const relatedCardHtml = (r, label) => `<article class="related-card">
  ${label ? `<p class="related-card__label">${e(label)}</p>` : ''}
  <p class="related-card__title"><a data-link href="${e(postHref(r.slug))}">${titleHtml(r.title)}</a></p>
  <p class="related-card__excerpt">${e(r.excerpt)}</p>
  <time class="related-card__date" datetime="${e(r.date)}">${e(r.date)}</time>
</article>`;

/** "이 글에서 이어진 글" box, one card per post, each labelled with its section (titleOf(section), e.g. 기술/동향/사유); empty list -> ''. */
export const relatedByHtml = (list, titleOf = () => '') =>
  list?.length
    ? `<section class="related-by" aria-labelledby="related-by-h">
  <h2 id="related-by-h" class="related-card__label">이 글에서 이어진 글</h2>
  ${list.map((r) => relatedCardHtml(r, titleOf(r.section))).join('')}
</section>`
    : '';
