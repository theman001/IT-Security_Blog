import { fail } from './http.js';
import { decodeSlug } from './slug.js';
import { getBriefing, getPost, listBriefings, listCategories, listPosts, listSitemapEntries } from './queries.js';
import { renderShell } from './shell.js';
import { renderBodyHtml, withCodeChrome } from './body.js';
import { STATIC_MD } from './static-pages.js';
import { postLayoutHtml } from '../../src/lib/post-header.js';
import { BRIEFING_DESCRIPTION, BRIEFING_EMPTY, briefingHref, briefingLayoutHtml, briefingTitle, isBriefingDate } from '../../src/lib/briefing.js';
import { SECTIONS } from './sections.js';
import { escapeHtml } from '../../src/lib/escape.js';
import { SITE_TAGLINE } from '../../src/lib/site.js';
import { decodeCursor } from './cursor.js';
import { LIST_LIMIT, listModel, listView } from '../../src/lib/list-view.js';
import { HOME_BRIEFINGS_LIMIT, HOME_QUERIES, homeHtml, homeModel } from '../../src/lib/home-view.js';
import { DEFAULT_DESCRIPTION, SITE, buildRss, buildSitemap, headTagsHtml, metaTags, pageMeta, siteOrigin } from './seo.js';

const ok = (body, type, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=60' } });
const NOT_ALLOWED = () => fail(405, 'method_not_allowed', 'Only GET is supported', { headers: { Allow: 'GET, HEAD' } });
const INTERNAL = () => fail(500, 'internal', 'Internal error', { cache: 'none' });
const asParts = (p) => (p == null ? [] : Array.isArray(p) ? p : [p]);
const notFound = (ctx, deps) => renderShell(ctx.env, ctx.request, { status: 404, noindex: true }, deps.HTMLRewriter);
const page = (ctx, deps, meta, extra) =>
  renderShell(ctx.env, ctx.request, { headTags: headTagsHtml(meta), mainHtml: extra?.mainHtml, noindex: extra?.noindex, cache: extra?.cache }, deps.HTMLRewriter);
// The page heading in the first HTML, for crawlers that skip JS. Hidden with the class the SPA page uses, so the
// SPA's visible heading replaces it without a layout shift. `text` may come from the DB: escaped.
const h1 = (text, cls = 'list-sr') => ({ mainHtml: `<h1 class="${cls}">${escapeHtml(text)}</h1>` });

// /about, /privacy, /contact body for the first HTML. The mail address never reaches the server HTML: the SPA fills the placeholder.
export function staticMainHtml(key, origin) {
  const body = renderBodyHtml(STATIC_MD[key], { origin });
  return body === null ? null : `<article class="article static-page" data-prerendered>${body.replaceAll('%MAIL%', '<span data-mail>메일 주소</span>')}</article>`;
}
const STATIC_PAGES = {
  about: ['About', `${SITE} 소개: 기술을 읽고, 생각을 적는 블로그와 운영자.`],
  privacy: ['개인정보처리방침', `${SITE} 개인정보처리방침.`],
  contact: ['문의하기', `${SITE} 문의 안내.`],
};
function staticPage(ctx, deps, key, origin) {
  const [title, description] = STATIC_PAGES[key];
  const mainHtml = staticMainHtml(key, origin);
  return page(ctx, deps, pageMeta({ title, description, path: `/${key}` }, origin), mainHtml === null ? h1(title) : { mainHtml });
}

// GET/HEAD only; any thrown error -> opaque 500 (HTML shell for pages, JSON for feeds), never the message.
async function guarded(ctx, deps, run, onError) {
  if (!['GET', 'HEAD'].includes(ctx.request.method)) return NOT_ALLOWED();
  try {
    return await run(new URL(ctx.request.url));
  } catch (e) {
    console.error('edge error', e?.name, e?.code); // never log message (may hold connection info)
    try {
      return await onError();
    } catch {
      return INTERNAL();
    }
  }
}
const shell500 = (ctx, deps) => () => renderShell(ctx.env, ctx.request, { status: 500, noindex: true, cache: 'none' }, deps.HTMLRewriter);

// Same payload as /api/posts/<slug>, so the SPA can skip that request. `<` escaped: no </script> breakout.
const inlineData = (out, id = 'post-data') => `<script type="application/json" id="${id}">${JSON.stringify(out).replace(/</g, '\\u003c')}</script>`;

// DB failure on a page whose data is optional (home, section lists): today's response (meta + hidden h1, no data),
// 200 but never cached, so the next request retries the DB. Logs name/code only.
const degraded = (ctx, deps, meta, e, heading, extra) => {
  console.error('edge error', e?.name, e?.code);
  return page(ctx, deps, meta, { ...heading, ...extra, cache: 'none' });
};

// `?cursor=` raw value (null on the first page) and its decoded form (null when absent or invalid).
const cursorOf = (url) => { const raw = url.searchParams.get('cursor'); return { raw, cursor: raw === null ? null : decodeCursor(raw) }; };
// A cursor page is its own URL, but never indexed.
const withCursor = (meta, raw) => {
  if (raw === null) return meta;
  const u = `${meta.canonical}?cursor=${encodeURIComponent(raw)}`;
  return { ...meta, canonical: u, og: { ...meta.og, 'og:url': u } };
};
// Section and category list: same markup as the SPA page (src/lib/list-view.js) + the payload the SPA reuses once.
function listPage(ctx, deps, meta, listPath, raw, categories, posts) {
  const model = listModel(listPath, categories, posts, raw);
  if (model.notFound) return notFound(ctx, deps); // unknown path, or a cursor past the end
  const { html } = listView(model);
  return page(ctx, deps, withCursor(meta, raw), { noindex: raw !== null, mainHtml: html + inlineData({ path: listPath, cursor: raw, categories, posts }, 'list-data') });
}

// A post's <main>: the layout with the body (code-block chrome included), or an empty article when the body cannot be
// rendered here (raw HTML etc.: the SPA renders it), and the payload the SPA reuses.
/** `categories` (optional) names the crumb; it rides in #post-data so the SPA takes the page over with the same names. */
export function postMainHtml(out, origin, categories = null) {
  const bodyHtml = withCodeChrome(renderBodyHtml(out.post.contentMd, { origin }));
  const layout = postLayoutHtml(out.post, { related: out.related, categories, bodyHtml: bodyHtml ?? '', prerendered: bodyHtml !== null });
  return layout + inlineData(categories ? { ...out, categories } : out);
}

export const handlePost = (ctx, deps) =>
  guarded(ctx, deps, async () => {
    const slug = decodeSlug(asParts(ctx.params?.slug));
    if (!slug) return notFound(ctx, deps);
    const db = deps.getDb(ctx.env);
    // the categories name the crumb in Korean (optional: without them it shows slug segments, as before)
    const [out, categories] = await Promise.all([getPost(db, slug), listCategories(db).catch(() => null)]);
    if (!out) return notFound(ctx, deps);
    const origin = siteOrigin(ctx.env, ctx.request);
    return page(ctx, deps, metaTags(out, origin), { mainHtml: postMainHtml(out, origin, categories) });
  }, shell500(ctx, deps));

// /briefing[/YYYY-MM-DD]: always noindex (not in sitemap/RSS). Latest canonical is /briefing.
export const handleBriefing = (ctx, deps) =>
  guarded(ctx, deps, async () => {
    const parts = asParts(ctx.params?.date).filter(Boolean); // Pages may append '' for a trailing slash
    if (parts.length > 1 || (parts.length && !isBriefingDate(parts[0]))) return notFound(ctx, deps);
    const latest = !parts.length;
    const out = await getBriefing(deps.getDb(ctx.env), latest ? null : parts[0]);
    if (!out) {
      if (!latest) return notFound(ctx, deps);
      const meta = pageMeta({ title: 'Briefing', description: BRIEFING_DESCRIPTION, path: '/briefing' }, siteOrigin(ctx.env, ctx.request));
      return page(ctx, deps, meta, { noindex: true, mainHtml: `<p class="briefing-empty">${BRIEFING_EMPTY}</p>` });
    }
    const meta = pageMeta({ title: briefingTitle(out.date), description: BRIEFING_DESCRIPTION, path: latest ? '/briefing' : briefingHref(out.date) }, siteOrigin(ctx.env, ctx.request));
    return page(ctx, deps, meta, { noindex: true, mainHtml: briefingLayoutHtml(out) + inlineData(out, 'briefing-data') });
  }, shell500(ctx, deps));

// Static-file lookups (served by Pages, never edge-cached by us); `/categories/*` may contain dots.
export const isAssetPath = (raw) =>
  raw.startsWith('/assets/') || (!raw.startsWith('/categories/') && /\.[A-Za-z0-9]{1,8}$/.test(raw.slice(raw.lastIndexOf('/') + 1)));

// Trailing slashes: `/about/` == `/about` (200, canonical without slash); the SPA router ignores them too.
export const handleCatchAll = (ctx, deps) =>
  guarded(ctx, deps, async (url) => {
    const raw = url.pathname;
    if (raw === '/api' || raw.startsWith('/api/')) return fail(404, 'not_found', 'Not found');
    if (isAssetPath(raw)) {
      const res = await ctx.env.ASSETS.fetch(ctx.request);
      // Pages falls back to index.html (200) for missing files: that is a soft 404.
      return res.status === 200 && /text\/html/i.test(res.headers.get('content-type') ?? '') ? notFound(ctx, deps) : res;
    }
    const path = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
    const origin = siteOrigin(ctx.env, ctx.request);
    if (path === '/') {
      const meta = pageMeta({ title: '', description: DEFAULT_DESCRIPTION, path }, origin);
      try {
        const db = deps.getDb(ctx.env);
        const posts = async (q) => (await listPosts(db, q)).items;
        // categories name the cards' category trail and count each tab (optional: without them the cards show the leaf name)
        const [essays, recent, tech, trends, briefings, categories] = await Promise.all([
          posts(HOME_QUERIES.essays), posts(HOME_QUERIES.recent), posts(HOME_QUERIES.tech), posts(HOME_QUERIES.trends),
          listBriefings(db, { limit: HOME_BRIEFINGS_LIMIT }), listCategories(db).catch(() => null),
        ]);
        const data = { essays, recent, tech, trends, briefings, categories };
        return page(ctx, deps, meta, { mainHtml: homeHtml(homeModel(data)) + inlineData(data, 'home-data') });
      } catch (e) {
        return degraded(ctx, deps, meta, e, h1(`${SITE}: ${SITE_TAGLINE}`, 'home-sr'));
      }
    }
    if (path === '/about' || path === '/privacy' || path === '/contact') return staticPage(ctx, deps, path.slice(1), origin);
    const key = path.slice(1);
    if (Object.hasOwn(SECTIONS, key)) {
      const { raw, cursor } = cursorOf(url);
      if (raw !== null && !cursor) return notFound(ctx, deps);
      const meta = pageMeta({ title: SECTIONS[key].title, description: SECTIONS[key].description, path }, origin);
      try {
        const db = deps.getDb(ctx.env);
        const [categories, posts] = await Promise.all([listCategories(db), listPosts(db, { category: key, limit: LIST_LIMIT, cursor })]);
        return listPage(ctx, deps, meta, key, raw, categories, posts);
      } catch (e) {
        return degraded(ctx, deps, withCursor(meta, raw), e, h1(SECTIONS[key].title), { noindex: raw !== null });
      }
    }
    if (path.startsWith('/categories/')) {
      const cat = decodeSlug(path.slice('/categories/'.length).split('/'));
      if (!cat || !Object.hasOwn(SECTIONS, cat.split('/')[0])) return notFound(ctx, deps); // the SPA only lists section-rooted categories
      // The section root is the section list page: one URL per page (permanent, so the duplicate leaves the index).
      if (Object.hasOwn(SECTIONS, cat)) return new Response(null, { status: 301, headers: { Location: `/${cat}`, 'Cache-Control': 'public, max-age=0, s-maxage=600' } });
      const { raw, cursor } = cursorOf(url);
      if (raw !== null && !cursor) return notFound(ctx, deps);
      const db = deps.getDb(ctx.env);
      const cats = await listCategories(db);
      const hit = cats.find((c) => c.path === cat);
      if (!hit) return notFound(ctx, deps);
      // One title and description per category (Naver flags pages that share one): `AI (동향)`, and the
      // written _category.md description, else breadcrumb + post count + section copy. src/pages/section.js
      // builds the same document title.
      const [key, ...rest] = cat.split('/');
      const crumbs = [SECTIONS[key].title, ...rest.map((seg, i) => cats.find((c) => c.path === [key, ...rest.slice(0, i + 1)].join('/'))?.name ?? seg)];
      const title = `${hit.name} (${crumbs.slice(0, -1).join(' › ')})`;
      const description = hit.description || `${crumbs.join(' › ')} 분류의 글 ${hit.totalPostCount}편. ${SECTIONS[key].description}`;
      const posts = await listPosts(db, { category: cat, limit: LIST_LIMIT, cursor });
      return listPage(ctx, deps, pageMeta({ title, description, path: `/categories/${cat}` }, origin), cat, raw, cats, posts);
    }
    return notFound(ctx, deps);
  }, shell500(ctx, deps));

export const handleSitemap = (ctx, deps) =>
  guarded(ctx, deps, async () => {
    const db = deps.getDb(ctx.env);
    const [cats, posts] = await Promise.all([listCategories(db), listSitemapEntries(db)]);
    const entries = [
      { path: '/' }, { path: '/about' }, { path: '/privacy' }, { path: '/contact' },
      ...Object.keys(SECTIONS).map((k) => ({ path: `/${k}` })),
      // deeper section-rooted categories only (what the SPA can render); roots are the sections above
      ...cats.filter((c) => c.path.includes('/') && Object.hasOwn(SECTIONS, c.path.split('/')[0])).map((c) => ({ path: `/categories/${c.path}` })),
      ...posts.map((p) => ({ path: `/posts/${p.slug}`, date: p.date })),
    ];
    return ok(buildSitemap(entries, siteOrigin(ctx.env, ctx.request)), 'application/xml; charset=utf-8');
  }, async () => INTERNAL());

export const handleRss = (ctx, deps) =>
  guarded(ctx, deps, async () => {
    const { items } = await listPosts(deps.getDb(ctx.env), { limit: 20 });
    return ok(buildRss(items, siteOrigin(ctx.env, ctx.request)), 'application/rss+xml; charset=utf-8');
  }, async () => INTERNAL());
