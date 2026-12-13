// Post markup shared by the SPA (src/pages/post.js) and the edge prerender
// (functions/posts/[[slug]].js). Pure: no DOM, no CSS, no browser globals. Every field is escaped.
import { escapeHtml as e } from './escape.js';
import { categoryHref } from './urls.js';
import { longDate } from './dates.js';
import { relatedCardHtml } from '../components/related-card.js';
import { SECTIONS } from '../content/sections.js';

export const sectionOfSlug = (slug) => String(slug ?? '').split('/')[0];

// 기술 / 보안 / MITRE ATT&CK: the section (link color, bold), then each category level by its Korean name from the categories
// list (`nameOf`; without it a middle level shows its slug segment, the last one the post's category name); each links to its
// list. Essays show only the section (a ring and "사유").
const crumbHtml = (post, section, nameOf) => {
  const parts = section === 'essays' ? [] : String(post.categoryPath ?? '').split('/').filter(Boolean);
  if (!parts.length) parts.push(section);
  const last = parts.length - 1;
  const name = (p, i) =>
    i === 0 ? SECTIONS[section]?.title ?? p : nameOf?.(parts.slice(0, i + 1).join('/')) ?? (i === last ? post.categoryName ?? p : p);
  const items = parts.map(
    (p, i) => `<li><a${i === 0 ? ' class="post-crumb__sec"' : ''} data-link href="${e(categoryHref(parts.slice(0, i + 1).join('/')))}">${e(name(p, i))}</a></li>`,
  );
  return `<nav class="post-crumb" aria-label="경로"><span class="dot"></span><ol>${items.join('')}</ol></nav>`;
};

/** `<header class="post-head">`: crumb, h1, tech description lead, date line between two rules (essays: "날짜 · N분", centered).
 * `categories` (optional, the /api/categories items) names the crumb's category levels. */
export function postHeaderHtml(post, { section, categories }) {
  const byPath = categories ? new Map(categories.map((c) => [c.path, c.name])) : null;
  const essay = section === 'essays';
  const sep = essay ? ' · ' : ' ';
  const updated = post.updated ? `${sep}<span class="post-info__upd">수정 <time datetime="${e(post.updated)}">${e(longDate(post.updated))}</time></span>` : '';
  const minutes = essay ? `${e(post.readingMinutes)}분` : `${e(post.readingMinutes)}분 분량`;
  return `<header class="post-head">
  ${crumbHtml(post, section, byPath && ((p) => byPath.get(p)))}
  <h1 class="post-title">${e(post.title)}</h1>
  ${!essay && post.description ? `<p class="post-lead">${e(post.description)}</p>` : ''}
  <p class="post-info"><time datetime="${e(post.date)}">${e(longDate(post.date))}</time>${updated}${sep}<span class="post-info__mins">${minutes}</span></p>
</header>`;
}

/** Tags at the end of the post: bordered plain words, no links. */
const tagsHtml = (tags) =>
  tags?.length ? `<p class="post-tags">${tags.map((t) => `<span class="post-tag">${e(t)}</span>`).join(' ')}</p>` : '';

// Collapsed table of contents up to 1040px, reserved in the first HTML (post.mount fills it) when the body has TOC_MIN headings
// for buildToc (src/components/toc.js counts h2[id], h3[id]). Every rendered heading carries its toc-heading-N id: the edge
// writes it first; the browser pipeline adds it last, after any attribute a raw-HTML heading kept.
export const TOC_MIN = 3;
export const TOC_LABEL = '이 글의 목차';
export const TOC_SUMMARY = '목차';
const TOC_HEADING = /<h[23](?: [^\s"'>/=]+="[^"]*")* id="toc-heading-\d+"/g;
const tocMobileSlot = (bodyHtml) =>
  (bodyHtml.match(TOC_HEADING)?.length ?? 0) >= TOC_MIN ? `<details class="post-toc-mobile"><summary>${TOC_SUMMARY}</summary></details>` : '';

/**
 * The whole post layout. The client passes the rendered body and the trailing sections;
 * the edge passes the body when it could render it safely (`prerendered` marks that for the SPA) and no tail.
 */
export function postLayoutHtml(post, { related, categories, bodyHtml = '', tailHtml = '', prerendered = false } = {}) {
  const section = sectionOfSlug(post.slug);
  const essay = section === 'essays';
  // the section sets the tag colors and, for essays, the title font (tokens.css)
  return `<div class="post post--${essay ? 'essay' : 'tech'}" data-section="${e(section)}">
<div class="reading-progress" aria-hidden="true"></div>
${essay && related ? relatedCardHtml(related, '이 생각의 계기가 된 글') : ''}
${postHeaderHtml(post, { section, categories })}
<div class="post-body">
  ${essay ? '' : tocMobileSlot(bodyHtml)}<article class="article${essay ? ' essay' : ''}"${prerendered ? ' data-prerendered' : ''}>${bodyHtml}</article>
</div>
${tagsHtml(post.tags)}
${tailHtml}
</div>`;
}
