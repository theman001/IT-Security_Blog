import { escapeAttr, siteOrigin } from './seo.js';
import { siteHeaderHtml } from '../../src/lib/site-header.js';
import { siteFooterHtml } from '../../src/lib/site-footer.js';

const CACHE = {
  ok: 'public, max-age=0, s-maxage=600, stale-while-revalidate=60',
  notFound: 'public, max-age=0, s-maxage=60',
  none: 'no-store',
};
// Default <head> tags the shell ships with; removed when a page supplies its own.
const REPLACED = ['title', 'meta[name="description"]', 'link[rel="canonical"]', 'meta[property^="og:"]', 'meta[name^="twitter:"]'];

// '/' not '/index.html': Pages 308-redirects the latter.
export async function fetchShell(env, request) {
  const res = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
  if (!res.ok) throw new Error('shell unavailable');
  return res;
}

export function headExtras(env, { noindex } = {}) {
  const naver = String(env?.NAVER_SITE_VERIFICATION ?? '').trim();
  return (noindex ? '<meta name="robots" content="noindex">' : '') +
    (naver ? `<meta name="naver-site-verification" content="${escapeAttr(naver)}">` : '');
}

// mainHtml/headTags must already be escaped by the caller (seo.js builders, post-header.js).
// HTMLRewriter (Workers global) is injectable for tests; everything else is plain.
export async function renderShell(env, request, { status = 200, headTags = '', noindex = false, cache, mainHtml } = {}, HR = globalThis.HTMLRewriter) {
  const shell = await fetchShell(env, request);
  const res = new Response(shell.body, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': CACHE[cache ?? (status === 200 ? 'ok' : 'notFound')] },
  });
  const inject = headTags + headExtras(env, { noindex });
  const rw = new HR();
  if (headTags) for (const sel of REPLACED) rw.on(sel, { element: (el) => el.remove() });
  rw.on('head', { element: (el) => el.onEndTag((end) => end.before(inject, { html: true })) });
  // Site header in the first HTML: when only the SPA filled it, it pushed the prerendered <main> down (CLS). Crawlers also get the nav links.
  rw.on('body > header', {
    element: (el) => {
      el.setAttribute('class', 'site-header');
      el.setInnerContent(siteHeaderHtml(new URL(request.url).pathname), { html: true });
    },
  });
  // Footer links (/about, /privacy, /contact) in the first HTML for crawlers that skip JS. `hidden` keeps it out of the first
  // paint (a footer drawn before the SPA's content would be pushed down: CLS); the SPA shows it after the first render.
  rw.on('body > footer', {
    element: (el) => {
      el.setAttribute('class', 'site-footer');
      el.setAttribute('hidden', '');
      el.setInnerContent(siteFooterHtml(), { html: true });
    },
  });
  // Naver reads the favicon only from an absolute href (searchadvisor.naver.com/guide/markup-favicon); index.html keeps
  // "/..." for the Vite dev server. rel*="icon" also matches apple-touch-icon.
  const origin = siteOrigin(env, request);
  rw.on('link[rel*="icon"]', {
    element: (el) => {
      const href = el.getAttribute('href');
      if (href?.startsWith('/') && !href.startsWith('//')) el.setAttribute('href', origin + href);
    },
  });
  // First-paint content (LCP + crawlers); the SPA replaces #main once its data has loaded.
  // email_off: the zone's Email Address Obfuscation turned example addresses in post code blocks into
  // "[email protected]" + a 404 /cdn-cgi link for no-JS crawlers. The contact address is never in server HTML.
  if (mainHtml) rw.on('main#main', { element: (el) => el.setInnerContent(`<!--email_off-->${mainHtml}<!--email_on-->`, { html: true }) });
  return rw.transform(res);
}
