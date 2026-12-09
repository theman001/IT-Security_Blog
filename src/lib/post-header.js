// Post markup shared by the SPA (src/pages/post.js) and the edge prerender
// (functions/posts/[[slug]].js). Pure: no DOM, no CSS, no browser globals. Every field is escaped.
import { escapeHtml as e } from './escape.js';
import { categoryHref } from './urls.js';
import { relatedCardHtml } from '../components/related-card.js';

export const sectionOfSlug = (slug) => String(slug ?? '').split('/')[0];

// "tech/security/x" -> ["tech", "tech/security"]; each prefix is a category link
const crumbHtml = (path) => {
  const parts = String(path ?? '').split('/').filter(Boolean);
  if (!parts.length) return '';
  const links = parts.map((p, i) => `<a data-link href="${e(categoryHref(parts.slice(0, i + 1).join('/')))}">${e(p)}</a>`);
  return `<p class="post-crumb">${links.join('<span class="post-crumb__sep" aria-hidden="true"> / </span>')}</p>`;
};

/** `<header class="post-head">`: crumb, h1, meta line, tags, tech description lead. */
export function postHeaderHtml(post, { section }) {
  const essay = section === 'essays';
  const updated = post.updated ? `<span>수정 <time datetime="${e(post.updated)}">${e(post.updated)}</time></span>` : '';
  const meta = `<p class="post-meta"><time datetime="${e(post.date)}">${e(post.date)}</time>${updated}<span>${e(post.readingMinutes)}분</span></p>`;
  const tags = post.tags?.length ? `<p class="post-tags">${post.tags.map((t) => `<span class="post-tag">#${e(t)}</span>`).join(' ')}</p>` : '';
  return `<header class="post-head">
  ${crumbHtml(post.categoryPath)}
  <h1 class="post-title">${e(post.title)}</h1>
  ${meta}
  ${tags}
  ${!essay && post.description ? `<p class="post-lead">${e(post.description)}</p>` : ''}
</header>`;
}

// Collapsed sidebar copy below 1280px. Reserved in the first HTML (edge and SPA) and filled after /api/nav, so the body never moves down.
export const SIDENAV_MOBILE_LABEL = '카테고리와 글 둘러보기';
export const sidenavMobileSlot = (label) => `<details class="post-sidenav-mobile"><summary>${label}</summary></details>`;

// Collapsed table of contents below 1200px, reserved the same way (post.mount fills it) when the body has TOC_MIN headings
// for buildToc (src/components/toc.js counts h2[id], h3[id]). Every rendered heading carries its toc-heading-N id: the edge
// writes it first; the browser pipeline adds it last, after any attribute a raw-HTML heading kept.
export const TOC_MIN = 3;
export const TOC_LABEL = '이 글의 목차';
const TOC_HEADING = /<h[23](?: [^\s"'>/=]+="[^"]*")* id="toc-heading-\d+"/g;
const tocMobileSlot = (bodyHtml) =>
  (bodyHtml.match(TOC_HEADING)?.length ?? 0) >= TOC_MIN ? `<details class="post-toc-mobile"><summary>${TOC_LABEL}</summary></details>` : '';

/**
 * The whole post layout. The client passes the rendered body and the trailing sections;
 * the edge passes the body when it could render it safely (`prerendered` marks that for the SPA) and no tail.
 */
export function postLayoutHtml(post, { related, bodyHtml = '', tailHtml = '', prerendered = false } = {}) {
  const section = sectionOfSlug(post.slug);
  const essay = section === 'essays';
  // the section scopes the accent (links, crumb, TOC, buttons) and, for essays, the title font (tokens.css)
  return `<div class="post post--${essay ? 'essay' : 'tech'}" data-section="${e(section)}" data-accent="${e(section)}">
${essay ? '<div class="reading-progress" aria-hidden="true"></div>' : ''}
<div class="post-sidenav"></div>
${essay && related ? relatedCardHtml(related, '이 생각의 계기가 된 글') : ''}
${postHeaderHtml(post, { section })}
${sidenavMobileSlot(SIDENAV_MOBILE_LABEL)}
<div class="post-body">
  ${essay ? '' : tocMobileSlot(bodyHtml)}<article class="article${essay ? ' essay' : ''}"${prerendered ? ' data-prerendered' : ''}>${bodyHtml}</article>
</div>
${tailHtml}
</div>`;
}
