// Pure SEO builders (no Workers globals): head tags, sitemap, RSS.
import { SITE, SITE_EN, SITE_TAGLINE, AUTHOR, AUTHOR_SAME_AS, HOME_TITLE, DEFAULT_DESCRIPTION } from '../../src/lib/site.js';
import { categoryHref } from '../../src/lib/urls.js';
export { SITE, DEFAULT_DESCRIPTION };

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeText = (s) => String(s ?? '').replace(/[&<>]/g, (c) => MAP[c]);
export const escapeAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAP[c]);
export const xmlEscape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (c === "'" ? '&apos;' : MAP[c]));

export const encodePath = (path) => String(path).split('/').map(encodeURIComponent).join('/');
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const abs = (origin, path) => origin + (path === '/' ? '/' : encodePath(path));

// One share card for every page: public/og-default.png (1200x630, source scripts/og-image.html, docs/dev.md).
const OG_IMAGE = '/og-default.png';
const ogImage = (origin) => ({ 'og:image': origin + OG_IMAGE, 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': `${SITE} - ${SITE_TAGLINE}` });
const TWITTER_CARD = 'summary_large_image'; // X falls back to og:image

export function siteOrigin(env, request) {
  const v = String(env?.SITE_URL ?? '').trim();
  try {
    if (['http:', 'https:'].includes(new URL(v).protocol)) return v.replace(/\/+$/, '');
  } catch { /* unset or malformed: fall back to the request origin */ }
  return new URL(request.url).origin;
}

export function metaTags(input, origin) {
  const p = input.post ?? input; // accepts getPost() output or its .post
  const title = p.title; // no site suffix on posts (owner decision 2026-12-04): Google shows the site name from WebSite JSON-LD
  const description = flat(p.description) || flat(p.excerpt);
  const url = origin + '/posts/' + encodePath(p.slug);
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: p.title,
    datePublished: p.date,
    dateModified: p.updated ?? p.date, // reports.updated_at (front matter `updated`), else the publish date
    description,
    url,
    mainEntityOfPage: url,
    image: origin + OG_IMAGE,
    author: { '@type': 'Person', name: AUTHOR, url: origin + '/about', sameAs: AUTHOR_SAME_AS }, // one author (not stored per post)
    keywords: (p.tags ?? []).join(', '),
    articleSection: p.categoryName ?? p.section,
  }).replace(/</g, '\\u003c');
  return {
    title,
    description,
    canonical: url,
    og: {
      'og:type': 'article',
      'og:title': p.title, // share cards show og:site_name separately
      'og:description': description,
      'og:url': url,
      'og:site_name': SITE,
      'article:published_time': p.date,
      ...ogImage(origin),
    },
    twitter: { 'twitter:card': TWITTER_CARD, 'twitter:title': p.title, 'twitter:description': description },
    jsonLd,
    breadcrumbLd: breadcrumbLd(p, origin, url),
  };
}

// Same trail as the visible crumb (post-header.js: one link per categoryPath segment), then the post.
function breadcrumbLd(p, origin, url) {
  const parts = String(p.categoryPath ?? '').split('/').filter(Boolean);
  if (!parts.length) return '';
  const items = parts.map((name, i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + categoryHref(parts.slice(0, i + 1).join('/')) }));
  items.push({ '@type': 'ListItem', position: items.length + 1, name: p.title, item: url });
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items }).replace(/</g, '\\u003c');
}

export function pageMeta({ title, description, path }, origin) {
  const full = path === '/' ? HOME_TITLE : `${title} - ${SITE}`;
  const url = abs(origin, path);
  return {
    title: full,
    description,
    canonical: url,
    og: { 'og:type': 'website', 'og:title': full, 'og:description': description, 'og:url': url, 'og:site_name': SITE, ...ogImage(origin) },
    twitter: { 'twitter:card': TWITTER_CARD, 'twitter:title': full, 'twitter:description': description },
    // the home page tells search engines the site name (Google site names read WebSite name + alternateName)
    jsonLd: path === '/' ? JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, alternateName: [SITE_EN], url, inLanguage: 'ko' }).replace(/</g, '\\u003c') : '',
  };
}

export function headTagsHtml(m) {
  const t = [`<title>${escapeText(m.title)}</title>`, `<meta name="description" content="${escapeAttr(m.description)}">`, `<link rel="canonical" href="${escapeAttr(m.canonical)}">`];
  for (const [k, v] of Object.entries(m.og)) t.push(`<meta property="${escapeAttr(k)}" content="${escapeAttr(v)}">`);
  for (const [k, v] of Object.entries(m.twitter)) t.push(`<meta name="${escapeAttr(k)}" content="${escapeAttr(v)}">`);
  for (const ld of [m.jsonLd, m.breadcrumbLd]) if (ld) t.push(`<script type="application/ld+json">${ld.replace(/</g, '\\u003c')}</script>`);
  return t.join('\n');
}

// entries: [{path: '/posts/a b', date?: 'YYYY-MM-DD'}] with decoded paths.
export function buildSitemap(entries, origin) {
  const urls = entries.slice(0, 50000).map((e) => // sitemap protocol limit per file
    `<url><loc>${xmlEscape(abs(origin, e.path))}</loc>${e.date ? `<lastmod>${xmlEscape(e.date)}</lastmod>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

// items: post summaries {title, slug, date, excerpt}.
export function buildRss(items, origin) {
  const rows = items.map((i) => {
    const link = xmlEscape(origin + '/posts/' + encodePath(i.slug));
    return `<item><title>${xmlEscape(i.title)}</title><link>${link}</link><guid isPermaLink="true">${link}</guid>` +
      `<pubDate>${new Date(i.date + 'T00:00:00+09:00').toUTCString()}</pubDate><description>${xmlEscape(i.excerpt)}</description></item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${xmlEscape(SITE)}</title><link>${xmlEscape(origin + '/')}</link>` +
    `<description>${xmlEscape(DEFAULT_DESCRIPTION)}</description><language>ko</language>\n${rows.join('\n')}\n</channel></rss>\n`;
}
