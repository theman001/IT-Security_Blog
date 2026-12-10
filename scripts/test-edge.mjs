// Real-HTTP edge check: build, run `wrangler pages dev dist`, assert 404s, meta injection, feeds.
// Needs DATABASE_URL in .dev.vars (else skips, exit 0). Never prints DATABASE_URL or post bodies.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';

const PORT = 8799;
const BASE = `http://localhost:${PORT}`;
const root = new URL('..', import.meta.url).pathname;
process.chdir(root);

if (!existsSync('.dev.vars') || !/^DATABASE_URL=\S+/m.test(readFileSync('.dev.vars', 'utf8'))) {
  console.log('SKIP test:edge: .dev.vars has no DATABASE_URL');
  process.exit(0);
}

const build = spawnSync('npm', ['run', 'build'], { stdio: 'pipe', encoding: 'utf8' });
if (build.status !== 0) { console.error(build.stdout + build.stderr); process.exit(1); }
// wrangler persists the Cache API here: HTML cached by an earlier build would be checked instead of this one.
rmSync('.wrangler/state/v3/cache', { recursive: true, force: true });

const dev = spawn('npx', ['wrangler', 'pages', 'dev', 'dist', '--port', String(PORT), '--compatibility-date=2026-11-01'],
  { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-dev.pid, 'SIGKILL'); } catch {} };
process.on('exit', stop);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stop(); process.exit(1); });

let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`); if (!ok) failed++; };
const get = async (p) => { const r = await fetch(BASE + p, { redirect: 'manual' }); return { r, t: await r.text() }; };
// h1 (post-header.js) escapes & < > " '; <title> (seo.js escapeText) only & < >
const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(BASE + '/robots.txt')).ok) break; } catch {}
    if (i > 120) throw new Error('wrangler did not become ready');
    await new Promise((r) => setTimeout(r, 500));
  }

  for (const p of ['/nope', '/deep/unknown/path', '/posts/does-not-exist', '/posts/', '/posts', '/categories/tech/does-not-exist', '/assets/nope.js', '/api', '/api/', '/api/nope']) {
    const { r } = await get(p);
    check(`${p} -> 404`, r.status === 404, String(r.status));
  }
  const nf = await get('/nope');
  check('/nope is the SPA shell with noindex', nf.t.includes('id="main"') && nf.t.includes('name="robots" content="noindex"'));
  check('/nope still has the prerendered site header', nf.t.includes('<nav class="site-header__nav" aria-label="주요 메뉴">'));
  // Hidden footer in every HTML (crawlers without JS follow its links); HTMLRewriter may serialize `hidden` or `hidden=""`.
  const footerOpen = (t) => /<footer class="site-footer" hidden(="")?>/.test(t);
  const footerTag = (t) => /<footer[^>]*>/.exec(t)?.[0] ?? 'no <footer>';
  check('/nope has the hidden prerendered footer', footerOpen(nf.t), footerTag(nf.t));

  const list = await get('/api/posts?limit=1');
  const post = JSON.parse(list.t).items?.[0];
  check('/api/posts?limit=1 returns a post', !!post);
  check('/api/* carries X-Robots-Tag: noindex (functions/_middleware.js)', list.r.headers.get('x-robots-tag') === 'noindex');
  if (post) {
    const path = '/posts/' + post.slug.split('/').map(encodeURIComponent).join('/');
    const { r, t } = await get(path);
    check(`${path} -> 200`, r.status === 200, String(r.status));
    check('post has og:title', t.includes('property="og:title"'));
    check('post has the absolute og:image + large twitter card', t.includes(`<meta property="og:image" content="${BASE}/og-default.png">`) && t.includes('content="summary_large_image"'));
    check('post has the security headers, no noindex on a non-pages.dev host', r.headers.get('x-frame-options') === 'DENY' && !!r.headers.get('referrer-policy') && !!r.headers.get('permissions-policy') && !r.headers.get('x-robots-tag'));
    check('post has JSON-LD', t.includes('application/ld+json'));
    const detail = JSON.parse((await get('/api' + path)).t).post; // reads reports.updated_at from the real DB
    check('post.updated is null or YYYY-MM-DD; JSON-LD dateModified = updated ?? date',
      (detail.updated === null || /^\d{4}-\d{2}-\d{2}$/.test(detail.updated)) && t.includes(`"dateModified":"${detail.updated ?? detail.date}"`), String(detail.updated));
    const main = t.slice(t.indexOf('<main'), t.indexOf('</main>'));
    check('post <main> has the prerendered <h1> with the title', main.includes(`<h1 class="post-title">${escHtml(post.title)}</h1>`), main.slice(0, 200));
    check('post <main> is wrapped in email_off (Cloudflare Email Obfuscation)', main.includes('<!--email_off-->') && t.includes('<!--email_on--></main>'), main.slice(0, 200));
    check('post <main> has the prerendered body', /<article class="article( essay)?" data-prerendered>\s*<(p|h[1-6]|ul|ol|pre|blockquote|div)\b/.test(main), main.slice(0, 200));
    const section = post.slug.split('/')[0];
    // the boxes the SPA fills at takeover are in the first HTML, so the body does not move (src/lib/post-header.js, functions/_lib/body.js)
    const article = main.slice(main.indexOf('<article'));
    const heads = (article.match(/<h[23] id="toc-heading-\d+"/g) ?? []).length;
    check(`post reserves the mobile TOC iff the body has >= 3 h2/h3, not essays (${section}, ${heads} h2/h3)`, main.includes('<details class="post-toc-mobile"><summary>') === (heads >= 3 && section !== 'essays'));
    const pres = (article.match(/<pre>/g) ?? []).length;
    check(`post code blocks arrive with their chrome, bar + label (${pres} blocks)`, pres === (article.match(/<div class="code-block__bar"><span class="code-block__lang">/g) ?? []).length);
    check('site header prerendered (no shift when the SPA mounts it), its section marked current',
      t.includes('<header class="site-header"><div class="site-header__inner">') && t.includes(`<a href="/${section}" data-link data-accent="${section}" aria-current="page">`) && (t.match(/aria-current="page"/g) ?? []).length === 1);
    check('post has canonical', /<link rel="canonical" href="[^"]+"/.test(t));
    check('post title escaped in <title>', t.includes(`<title>${escText(post.title)}</title>`));
    const lds = (t.match(/application\/ld\+json/g) ?? []).length; // BlogPosting, + BreadcrumbList when the post has a category path
    check('post JSON-LD: BlogPosting (+ BreadcrumbList)', lds === 1 || (lds === 2 && t.includes('"BreadcrumbList"')), String(lds));
    check('post has no raw <script> from data', (t.match(/<script/g) ?? []).length === (nf.t.match(/<script/g) ?? []).length + lds + 1); // JSON-LD + inlined payload
    check('inlined post payload is JSON with no raw "<"', (() => { try { const j = /<script type="application\/json" id="post-data">(.*?)<\/script>/s.exec(t)[1]; return !j.includes('<') && JSON.parse(j).post.slug === post.slug; } catch { return false; } })());
    check('single <title>', (t.match(/<title>/g) ?? []).length === 1);
    const sm = await get('/sitemap.xml');
    check('sitemap lists the post url', sm.t.includes(path.replace(/&/g, '&amp;')));
  }
  // Edge cache (Workers Cache API, emulated by wrangler): MISS then HIT; 404 cached too; 405 never stored.
  const edge = async (p, init) => (await fetch(BASE + p, { redirect: 'manual', ...init })).headers.get('x-edge-cache');
  const cp = `/tech?edge-check=${Date.now()}`;
  check('GET /tech first -> X-Edge-Cache: MISS', (await edge(cp)) === 'MISS');
  const second = await get(cp);
  check('GET /tech second -> X-Edge-Cache: HIT, original Cache-Control kept', second.r.headers.get('x-edge-cache') === 'HIT' && /s-maxage=600/.test(second.r.headers.get('cache-control') ?? '') && !second.r.headers.has('x-orig-cache-control'), `${second.r.headers.get('x-edge-cache')} ${second.r.headers.get('cache-control')}`);
  const np = `/nope-${Date.now()}`;
  check('404 first -> MISS', (await edge(np)) === 'MISS');
  const nf2 = await get(np);
  check('404 second -> HIT, still 404 + noindex', nf2.r.headers.get('x-edge-cache') === 'HIT' && nf2.r.status === 404 && nf2.t.includes('name="robots" content="noindex"'), `${nf2.r.headers.get('x-edge-cache')} ${nf2.r.status}`);
  const ap = `/api/posts?limit=1&edge-check=${Date.now()}`;
  await edge(ap);
  check('/api/posts second -> HIT', (await edge(ap)) === 'HIT');
  check('Cache-Control: no-cache request -> BYPASS', (await edge(cp, { headers: { 'Cache-Control': 'no-cache' } })) === 'BYPASS');
  check('HEAD -> BYPASS', (await edge(cp, { method: 'HEAD' })) === 'BYPASS');
  check('405 is never cached/tagged HIT', (await edge('/api/posts', { method: 'POST' })) !== 'HIT');
  check('/assets/* is not wrapped by the edge cache', (await edge('/assets/' + readdirSync('dist/assets').find((f) => f.endsWith('.js')))) === null);
  const lp = (u) => get('/api/link-preview?url=' + encodeURIComponent(u));
  check('/api/link-preview: private url -> 400, url in no post -> 404 (real DB lookup, nothing fetched)',
    (await lp('http://127.0.0.1/')).r.status === 400 && (await lp(`https://example.org/not-in-any-post-${Date.now()}`)).r.status === 404);
  const nav = await get('/api/nav');
  const navJson = nav.r.status === 200 ? JSON.parse(nav.t) : {};
  check('/api/nav -> {categories, posts[{slug,title}]} for every section, without bodies',
    Array.isArray(navJson.categories) && Array.isArray(navJson.posts) && navJson.posts.every((p) => Object.keys(p).sort().join() === 'slug,title'),
    `${nav.r.status}`);
  const about = await get('/about');
  check('/about has the prerendered body', about.t.includes('<article class="article static-page" data-prerendered>') && about.t.includes('<h1 id="toc-heading-0">About</h1>'), about.t.slice(about.t.indexOf('<main'), about.t.indexOf('<main') + 200));
  const [contact, privacy] = [await get('/contact'), await get('/privacy')];
  check('/contact and /privacy hold no address, only the mail slot', [contact, privacy].every((x) => !x.t.includes('@gmail.com') && x.t.includes('<span data-mail>')));
  const redirect = await get('/categories/tech');
  check('/categories/tech -> 301 /tech', redirect.r.status === 301 && redirect.r.headers.get('location') === '/tech', `${redirect.r.status} ${redirect.r.headers.get('location')}`);
  const post405 = await fetch(BASE + '/about', { method: 'POST' });
  check('POST /about -> 405 with Allow: GET, HEAD', post405.status === 405 && post405.headers.get('allow') === 'GET, HEAD', `${post405.status} ${post405.headers.get('allow')}`);
  for (const p of ['/', '/about', '/about/', '/privacy', '/contact', '/tech', '/trends', '/essays']) check(`${p} -> 200`, (await get(p)).r.status === 200);

  // List prerender: first HTML (no JS) carries the post links + inline payload; ?cursor= pages are noindex.
  const count = (t, s) => t.split(s).length - 1;
  const hv = await get('/');
  check('/ first HTML: >= 1 /posts/ link, one #home-data', hv.t.includes('href="/posts/') && count(hv.t, 'id="home-data"') === 1);
  check('/ has the hidden prerendered footer with /about, /privacy, /contact links', footerOpen(hv.t) && ['/about', '/privacy', '/contact'].every((h) => hv.t.includes(`href="${h}"`)), footerTag(hv.t));
  const tr = await get('/trends');
  check('/trends first HTML: >= 1 post-row, one #list-data, one <h1 class="list-title">', tr.t.includes('class="post-row"') && count(tr.t, 'id="list-data"') === 1 && count(tr.t, '<h1 class="list-title">') === 1);
  const tech = await get('/tech');
  const more = [tech, tr].map((x) => /href="([^"]*\?cursor=[^"]*)"/.exec(x.t)?.[1]).find(Boolean);
  if (more) {
    const cp2 = await get(more.replace(/&amp;/g, '&'));
    check(`first-page ?cursor= link -> 200 + noindex + post-row (${more.split('?')[0]})`, cp2.r.status === 200 && cp2.t.includes('<meta name="robots" content="noindex">') && cp2.t.includes('class="post-row"'), String(cp2.r.status));
  } else console.log('skip ?cursor= link check: /tech and /trends have no 더 보기 link (<= 20 posts)');
  check('/tech?cursor=zzz -> 404', (await get('/tech?cursor=zzz')).r.status === 404);

  // Briefing: the table may be empty (200 empty state) or filled; both must be 200 + noindex. Bodies are never printed.
  const NOINDEX = '<meta name="robots" content="noindex">';
  const br = await get('/briefing');
  check('/briefing -> 200 with noindex', br.r.status === 200 && br.t.includes(NOINDEX), String(br.r.status));
  const br404 = await get('/briefing/2000-01-01');
  check('/briefing/2000-01-01 -> 404 with noindex', br404.r.status === 404 && br404.t.includes(NOINDEX), String(br404.r.status));
  const bl = await get('/api/briefings?limit=1');
  check('/api/briefings?limit=1 -> 200 JSON with an items array', bl.r.status === 200 && (() => { try { return Array.isArray(JSON.parse(bl.t).items); } catch { return false; } })(), String(bl.r.status));

  const sm = await get('/sitemap.xml');
  check('/sitemap.xml 200 application/xml', sm.r.status === 200 && sm.r.headers.get('content-type').startsWith('application/xml'));
  const rss = await get('/rss.xml');
  check('/rss.xml 200 application/rss+xml', rss.r.status === 200 && rss.r.headers.get('content-type').startsWith('application/rss+xml'));
  const xml = spawnSync('xmllint', ['--noout', '-'], { input: sm.t + '', encoding: 'utf8' });
  const xml2 = spawnSync('xmllint', ['--noout', '-'], { input: rss.t, encoding: 'utf8' });
  if (xml.error) {
    check('xml well-formed (basic)', sm.t.startsWith('<?xml') && sm.t.trimEnd().endsWith('</urlset>') && rss.t.trimEnd().endsWith('</rss>'));
  } else {
    check('xmllint sitemap', xml.status === 0, xml.stderr.slice(0, 200));
    check('xmllint rss', xml2.status === 0, xml2.stderr.slice(0, 200));
  }
  const rb = await get('/robots.txt');
  check('/robots.txt static text/plain with an absolute Sitemap:', rb.r.status === 200 && /^text\/plain/.test(rb.r.headers.get('content-type')) && /^Sitemap: https:\/\/\S+\/sitemap\.xml$/m.test(rb.t));
  const home = (await get('/')).t;
  check('favicon hrefs absolute (Naver)', ['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png'].every((f) => new RegExp(`href="https?://[^"/]+${f.replace('.', '\\.')}"`).test(home)) && !/href="\/favicon/.test(home));

  const js = readdirSync('dist/assets').find((f) => f.endsWith('.js'));
  const a = await get('/assets/' + js);
  check(`/assets/${js} -> 200 js (not shell)`, a.r.status === 200 && /javascript/.test(a.r.headers.get('content-type')) && !a.t.includes('<html'));
  check('/assets/* served with immutable Cache-Control', /immutable/.test(a.r.headers.get('cache-control') ?? ''), String(a.r.headers.get('cache-control')));
  const leaked = readdirSync('dist/assets').filter((f) => f.endsWith('.js')).some((f) => /postgres(ql)?:\/\//.test(readFileSync('dist/assets/' + f, 'utf8')));
  check('dist JS has no postgresql://', !leaked);
  check('dist/_routes.json present', existsSync('dist/_routes.json'));
  const og = await fetch(BASE + '/og-default.png');
  check('/og-default.png -> 200 image/png', og.status === 200 && og.headers.get('content-type') === 'image/png', `${og.status} ${og.headers.get('content-type')}`);
  check('dist/_headers has the immutable /assets/* rule', existsSync('dist/_headers') && /^\/assets\/\*\n\s+Cache-Control: .*immutable/m.test(readFileSync('dist/_headers', 'utf8')));
} catch (e) {
  console.error('test:edge error:', e.message);
  failed++;
} finally {
  stop();
}
console.log(failed ? `\n${failed} FAILED` : '\nall edge checks passed');
process.exit(failed ? 1 : 0);
