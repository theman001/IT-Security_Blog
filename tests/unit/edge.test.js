import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAssetPath, handleBriefing, handlePost, handleCatchAll, handleSitemap, handleRss } from '../../functions/_lib/edge-handlers.js';
import { renderShell } from '../../functions/_lib/shell.js';
import { BRIEFING_EMPTY } from '../../src/lib/briefing.js';
import { siteHeaderHtml } from '../../src/lib/site-header.js';
import { siteFooterHtml } from '../../src/lib/site-footer.js';
import { STATIC_MD } from '../../functions/_lib/static-pages.js';
import { readFileSync } from 'node:fs';

// Fake HTMLRewriter: records handlers and applies them to tiny fake elements (head, main#main, body > header, body > footer).
class FakeHR {
  constructor() { this.on_ = []; }
  on(sel, h) { this.on_.push([sel, h]); return this; }
  transform(res) {
    const out = { removed: [], head: '', main: null, inner: {}, attrs: {} };
    for (const [sel, h] of this.on_) {
      h.element({
        remove: () => out.removed.push(sel),
        onEndTag: (cb) => cb({ before: (s) => (out.head += s) }),
        // out.main = the handler's content without the email_off wrapper (checked on its own below)
        setInnerContent: (s) => { out.inner[sel] = s; if (sel === 'main#main') out.main = s.replace(/^<!--email_off-->|<!--email_on-->$/g, ''); },
        setAttribute: (k, v) => ((out.attrs[sel] ??= {})[k] = v),
        getAttribute: (k) => (k === 'href' ? '/favicon.svg' : null),
      });
    }
    res.rewrite = out;
    return res;
  }
}
const HTMLRewriter = FakeHR;
const shellRes = () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
const mkEnv = (extra = {}) => {
  const fetched = [];
  return { fetched, ASSETS: { fetch: async (r) => (fetched.push(r), shellRes()) }, ...extra };
};
const mk = (path, { method = 'GET', params = {}, env = mkEnv() } = {}) => ({ request: new Request('http://x' + path, { method }), env, params });
const fakeDb = (...sets) => ({ query: async () => (sets.length > 1 ? sets.shift() : sets[0] ?? []) });
const deps = (db) => ({ getDb: () => db, HTMLRewriter });
const throwing = { getDb: () => { throw new Error('postgresql://secret@host/db'); }, HTMLRewriter };
const off = (s) => `<!--email_off-->${s}<!--email_on-->`;
const noindex = (r) => r.rewrite.head.includes('<meta name="robots" content="noindex">');

test('shell fetched from "/" (not /index.html); status/headers set', async () => {
  const env = mkEnv();
  const r = await renderShell(env, new Request('http://x/deep/path'), { status: 404, noindex: true }, FakeHR);
  assert.equal(new URL(env.fetched[0].url).pathname, '/');
  assert.equal(r.status, 404);
  assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(r.headers.get('cache-control'), 'public, max-age=0, s-maxage=60');
  assert.deepEqual(r.rewrite.removed, []); // nothing replaced on a 404 shell
});
test('every shell response prerenders the site header for its path (no layout shift when the SPA mounts it)', async () => {
  const r = await renderShell(mkEnv(), new Request('http://x/posts/tech/a'), {}, FakeHR);
  assert.deepEqual(r.rewrite.attrs['body > header'], { class: 'site-header' });
  assert.equal(r.rewrite.inner['body > header'], siteHeaderHtml('/posts/tech/a'));
  const nf = await handleCatchAll(mk('/nope'), deps(fakeDb()));
  assert.equal(nf.rewrite.inner['body > header'], siteHeaderHtml('/nope'));
  const home = await handleCatchAll(mk('/'), deps(fakeDb()));
  assert.equal(home.rewrite.inner['body > header'], siteHeaderHtml('/'));
});
test('every shell response prerenders the site footer, hidden until the SPA shows it', async () => {
  const r = await renderShell(mkEnv(), new Request('http://x/posts/tech/a'), {}, FakeHR);
  assert.deepEqual(r.rewrite.attrs['body > footer'], { class: 'site-footer', hidden: '' });
  assert.equal(r.rewrite.inner['body > footer'], siteFooterHtml());
  for (const p of ['/nope', '/']) {
    const x = await handleCatchAll(mk(p), deps(fakeDb()));
    assert.deepEqual(x.rewrite.attrs['body > footer'], { class: 'site-footer', hidden: '' }, p);
    assert.equal(x.rewrite.inner['body > footer'], siteFooterHtml(), p);
  }
});
test('main content is wrapped in email_off so Cloudflare Email Obfuscation leaves example addresses alone', async () => {
  const r = await renderShell(mkEnv(), new Request('http://x/posts/tech/a'), { mainHtml: '<pre><code>ssh-copy-id alice@server.example.com</code></pre>' }, FakeHR);
  assert.equal(r.rewrite.inner['main#main'], off('<pre><code>ssh-copy-id alice@server.example.com</code></pre>'));
});
test('200 shell cache header and default tags replaced', async () => {
  const r = await renderShell(mkEnv(), new Request('http://x/'), { headTags: '<title>t</title>' }, FakeHR);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=0, s-maxage=600, stale-while-revalidate=60');
  assert.ok(r.rewrite.removed.includes('title') && r.rewrite.removed.includes('link[rel="canonical"]'));
  assert.ok(r.rewrite.head.includes('<title>t</title>'));
});
test('NAVER_SITE_VERIFICATION: escaped when set, absent when unset/empty', async () => {
  const on = await handleCatchAll(mk('/about', { env: mkEnv({ NAVER_SITE_VERIFICATION: 'a"><script>x' }) }), deps(fakeDb()));
  assert.ok(on.rewrite.head.includes('<meta name="naver-site-verification" content="a&quot;&gt;&lt;script&gt;x">'));
  for (const v of [undefined, '', '  ']) {
    const off = await handleCatchAll(mk('/about', { env: mkEnv({ NAVER_SITE_VERIFICATION: v }) }), deps(fakeDb()));
    assert.ok(!off.rewrite.head.includes('naver'));
  }
  const nf = await handleCatchAll(mk('/nope', { env: mkEnv({ NAVER_SITE_VERIFICATION: 'z' }) }), deps(fakeDb()));
  assert.ok(nf.rewrite.head.includes('naver-site-verification')); // every shell response
});
test('catch-all: known pages 200, unknown 404 + noindex', async () => {
  for (const p of ['/', '/about', '/about/', '/privacy', '/privacy/', '/contact', '/tech', '/trends', '/essays']) {
    const r = await handleCatchAll(mk(p), deps(fakeDb()));
    assert.equal(r.status, 200, p);
    assert.ok(!noindex(r), p);
    assert.ok(r.rewrite.head.includes('<link rel="canonical"'), p);
  }
  const t = await handleCatchAll(mk('/tech/'), deps(fakeDb()));
  assert.ok(t.rewrite.head.includes('href="http://x/tech"'));
  assert.ok(t.rewrite.head.includes('<title>기술 - TheMan의 Patch Notes</title>'));
  for (const p of ['/nope', '/a/b/c', '/Tech', '/posts-x', '/categories', '/categories/', '/about/x', '/toString', '/__proto__']) {
    const r = await handleCatchAll(mk(p), deps(fakeDb()));
    assert.equal(r.status, 404, p);
    assert.ok(noindex(r), p);
  }
});
test('catch-all: /assets and file extensions pass through; html fallback is a 404', async () => {
  const asset = new Response('js', { headers: { 'content-type': 'text/javascript' } });
  const env = { ASSETS: { fetch: async () => asset } };
  assert.equal(await handleCatchAll(mk('/assets/x.js', { env }), deps(fakeDb())), asset);
  assert.equal(await handleCatchAll(mk('/favicon.ico', { env }), deps(fakeDb())), asset);
  const r = await handleCatchAll(mk('/assets/missing.js'), deps(fakeDb())); // fake ASSETS returns html
  assert.equal(r.status, 404);
  assert.ok(noindex(r));
});
test('catch-all: /api, /api/ and /api/* unknown -> JSON 404', async () => {
  for (const p of ['/api', '/api/', '/api/nope']) {
    const r = await handleCatchAll(mk(p), deps(fakeDb()));
    assert.equal(r.status, 404, p);
    assert.equal((await r.json()).error.code, 'not_found', p);
  }
  assert.equal((await handleCatchAll(mk('/apiary'), deps(fakeDb()))).status, 404); // still the HTML 404 shell
});
test('categories: a section root redirects 301 to the section list (no duplicate page, no DB hit)', async () => {
  for (const [p, to] of [['/categories/tech', '/tech'], ['/categories/essays/', '/essays'], ['/categories/trends', '/trends']]) {
    const r = await handleCatchAll(mk(p), throwing);
    assert.equal(r.status, 301, p);
    assert.equal(r.headers.get('location'), to, p);
    assert.match(r.headers.get('cache-control'), /s-maxage=/);
  }
  assert.equal((await handleCatchAll(mk('/categories/tech/web'), deps(fakeDb([])))).status, 404); // deeper ones are not redirected
});
test('static-pages mirror equals src/content', () => {
  for (const k of ['about', 'privacy', 'contact']) assert.equal(STATIC_MD[k] === readFileSync(`src/content/${k}.md`, 'utf8'), true, `${k}: run: node scripts/static-pages.mjs`);
});
test('catch-all: about/privacy/contact prerender the body (one h1, mail placeholder, no address); home h1 keeps its text; 404 main stays empty', async () => {
  const home = (await handleCatchAll(mk('/'), deps(fakeDb()))).rewrite.main;
  assert.equal(home.match(/<h1\b/g).length, 1);
  // prerendered markup: the h1 leads it; only the tagline shows, the site name is visually hidden but still its text
  assert.ok(home.startsWith('<div class="home-hero">\n  <div class="home-hero__text">\n    <p class="home-hero__eyebrow">IT · AI · SECURITY</p>\n    <h1 class="home-hero__title"><span class="home-sr">TheMan의 Patch Notes: </span>기술을 읽고, <br><span class="home-hero__hl">생각을 적는다</span></h1>'));
  const h1 = { '/about/': 'About', '/privacy': '개인정보처리방침', '/contact': '문의하기' };
  for (const [p, title] of Object.entries(h1)) {
    const main = (await handleCatchAll(mk(p), deps(fakeDb()))).rewrite.main;
    assert.ok(main.startsWith('<article class="article static-page" data-prerendered>'), p);
    assert.equal(main.match(/<h1\b/g).length, 1, p);
    assert.ok(main.includes(`<h1 id="toc-heading-0">${title}</h1>`), p);
    assert.ok(!main.includes('list-sr'), p);
    if (p !== '/about/') assert.ok(main.includes('<span data-mail>메일 주소</span>') && !main.includes('%MAIL%') && !main.includes('@gmail.com'), p);
  }
  assert.equal((await handleCatchAll(mk('/nope'), deps(fakeDb()))).rewrite.main, null);
});
test('categories: existing section-rooted 200 (name as title), missing/non-section 404', async () => {
  const db = fakeDb([
    { slug: 'tech/web', name: 'Web <x>', total_post_count: 3 }, { slug: 'tech/web/xss', name: 'XSS', total_post_count: 1 },
    { slug: 'trends/web', name: 'Web <x>', total_post_count: 2 }, { slug: 'Security/Hack', name: 'Old' },
  ]);
  const ok = await handleCatchAll(mk('/categories/tech/web'), deps(db));
  assert.equal(ok.status, 200);
  assert.ok(ok.rewrite.head.includes('<title>Web &lt;x&gt; (기술) - TheMan의 Patch Notes</title>'));
  // same name in two sections, and a nested one: titles name the parents
  const title = async (p) => (await handleCatchAll(mk(p), deps(db))).rewrite.head.match(/<title>([^<]*)<\/title>/)[1];
  assert.equal(await title('/categories/trends/web'), 'Web &lt;x&gt; (동향) - TheMan의 Patch Notes');
  assert.equal(await title('/categories/tech/web/xss'), 'XSS (기술 › Web &lt;x&gt;) - TheMan의 Patch Notes');
  // every category gets its own escaped description (breadcrumb + count + section copy), never the site default
  const desc = async (p) => (await handleCatchAll(mk(p), deps(db))).rewrite.head.match(/<meta name="description" content="([^"]*)">/)[1];
  const all = await Promise.all(['/categories/tech/web', '/categories/tech/web/xss', '/categories/trends/web'].map(desc));
  assert.equal(all[0], '기술 › Web &lt;x&gt; 분류의 글 3편. 취약점 분석, 리버싱, 인프라 보안 등 손으로 직접 확인한 기술 기록.');
  assert.ok(all[1].startsWith('기술 › Web &lt;x&gt; › XSS 분류의 글 1편.'));
  assert.equal(new Set(all).size, 3);
  // a written _category.md description wins (escaped); blank falls back to the generated one
  const written = fakeDb([{ slug: 'tech/web', name: 'Web', description: '웹 보안 <설명>', total_post_count: 1 }, { slug: 'tech/x', name: 'X', description: null, total_post_count: 0 }]);
  const head = async (p) => (await handleCatchAll(mk(p), deps(written))).rewrite.head;
  assert.ok((await head('/categories/tech/web')).includes('<meta name="description" content="웹 보안 &lt;설명&gt;">'));
  assert.ok((await head('/categories/tech/x')).includes('<meta name="description" content="기술 › X 분류의 글 0편.'));
  for (const p of ['/categories/tech/nope', '/categories/Security/Hack', '/categories/tech/%E0%A4', '/categories/tech/../x']) {
    const r = await handleCatchAll(mk(p), deps(db));
    assert.equal(r.status, 404, p);
    assert.ok(noindex(r), p);
  }
});
test('posts: found -> 200 with meta + escaped prerendered post header; missing/bad slug -> 404', async () => {
  const row = { id: 1, title: '<b>T</b>', slug: 'tech/a b', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 1, category_id: null, tags: [], content_md: 'x', category_name: null, category_path: null };
  const db = fakeDb([row], []);
  const r = await handlePost(mk('/posts/tech/a%20b', { params: { slug: ['tech', 'a%20b'] } }), deps(db));
  assert.equal(r.status, 200);
  assert.ok(r.rewrite.head.includes('og:title') && r.rewrite.head.includes('application/ld+json'));
  assert.ok(r.rewrite.head.includes('href="http://x/posts/tech/a%20b"'));
  assert.ok(!r.rewrite.head.includes('<b>T'));
  assert.ok(r.rewrite.main.includes('<h1 class="post-title">&lt;b&gt;T&lt;/b&gt;</h1>'));
  assert.ok(r.rewrite.main.includes('<p class="post-lead">d</p>') && r.rewrite.main.includes('<article class="article" data-prerendered><p>x</p>'));
  assert.ok(!r.rewrite.main.includes('<b>T'));
  const nf = await handlePost(mk('/posts/x', { params: { slug: ['x'] } }), deps(fakeDb([])));
  assert.equal(nf.status, 404);
  assert.ok(noindex(nf));
  for (const params of [{}, { slug: ['..'] }, { slug: ['%E0%A4'] }]) {
    const b = await handlePost(mk('/posts', { params }), deps(fakeDb([row])));
    assert.equal(b.status, 404);
  }
});
test('DB failure -> 500 shell, noindex, no-store, no leaked message', async () => {
  const log = console.error; console.error = () => {};
  try {
    const r = await handlePost(mk('/posts/x', { params: { slug: ['x'] } }), throwing);
    assert.equal(r.status, 500);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.ok(noindex(r));
    assert.ok(!JSON.stringify(r.rewrite).includes('secret'));
    const c = await handleCatchAll(mk('/categories/tech/x'), throwing);
    assert.equal(c.status, 500);
    for (const h of [handleSitemap, handleRss]) {
      const f = await h(mk('/x'), throwing);
      assert.equal(f.status, 500);
      assert.equal(f.headers.get('cache-control'), 'no-store');
      assert.ok(!JSON.stringify(await f.json()).includes('secret'));
    }
    // shell itself unavailable -> JSON 500
    const broken = { ASSETS: { fetch: async () => new Response('', { status: 500 }) } };
    const last = await handlePost(mk('/posts/x', { params: { slug: ['x'] }, env: broken }), throwing);
    assert.equal(last.status, 500);
    assert.equal(last.headers.get('cache-control'), 'no-store'); // guarded's final fallback
  } finally { console.error = log; }
});
test('non-GET -> 405 everywhere', async () => {
  for (const h of [handlePost, handleCatchAll, handleSitemap, handleRss]) {
    const r = await h(mk('/x', { method: 'POST' }), deps(fakeDb()));
    assert.equal(r.status, 405);
    assert.equal(r.headers.get('allow'), 'GET, HEAD');
  }
});
test('sitemap: static + deep categories + posts, application/xml', async () => {
  const db = fakeDb([{ slug: 'tech', name: 'T' }, { slug: 'tech/a b', name: 'A' }, { slug: 'Security/Hack', name: 'Old' }],
    [{ slug: 'tech/a b&c', date: '2026-01-02' }]);
  const r = await handleSitemap(mk('/sitemap.xml', { env: { SITE_URL: 'https://e.com/' } }), deps(db));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'application/xml; charset=utf-8');
  assert.match(r.headers.get('cache-control'), /s-maxage=600/);
  const x = await r.text();
  for (const loc of ['https://e.com/', 'https://e.com/about', 'https://e.com/privacy', 'https://e.com/contact', 'https://e.com/tech', 'https://e.com/trends', 'https://e.com/essays',
    'https://e.com/categories/tech/a%20b', 'https://e.com/posts/tech/a%20b%26c']) assert.ok(x.includes(`<loc>${loc}</loc>`), loc);
  assert.ok(!x.includes('Security') && !x.includes('/categories/tech<'));
  assert.ok(x.includes('<lastmod>2026-01-02</lastmod>'));
});
test('rss', async () => {
  const db = fakeDb([{ id: 1, title: 'T', slug: 'a/b', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 1, category_id: null, tags: [] }]);
  const r = await handleRss(mk('/rss.xml'), deps(db));
  assert.equal(r.headers.get('content-type'), 'application/rss+xml; charset=utf-8');
  assert.ok((await r.text()).includes('<link>http://x/posts/a/b</link>'));
});
test('robots.txt: a static file Functions skip, allows all, absolute https Sitemap, never blocks /api', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const txt = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8');
  const routes = JSON.parse(readFileSync(new URL('../../public/_routes.json', import.meta.url), 'utf8'));
  assert.ok(routes.exclude.includes('/robots.txt'));
  assert.ok(!existsSync(new URL('../../functions/robots.txt.js', import.meta.url)), 'the static file is the only source');
  assert.match(txt, /^User-agent: \*\nAllow: \/\n/);
  assert.match(txt, /^Sitemap: https:\/\/[a-z0-9.-]+\/sitemap\.xml$/m);
  assert.ok(!/Disallow/i.test(txt), 'Google must fetch /api to render the SPA');
});
test('favicon links become absolute on every shell response (Naver reads only absolute icon hrefs)', async () => {
  const href = async (env) => (await renderShell(env, new Request('http://x/tech'), {}, HTMLRewriter)).rewrite.attrs['link[rel*="icon"]'].href;
  assert.equal(await href(mkEnv()), 'http://x/favicon.svg');
  assert.equal(await href(mkEnv({ SITE_URL: 'https://e.com/' })), 'https://e.com/favicon.svg');
});

test('posts: essay prerender has the related card, progress bar and no lead; escapes every field', async () => {
  const row = { id: 1, title: 'E', slug: 'essays/x', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 3, category_id: null, tags: ['<i>'], content_md: 'x', category_name: null, category_path: 'essays/"><s>',
    rel_slug: 'tech/r', rel_title: '<u>R</u>', rel_description: 'rd', rel_date: '2025-01-01' };
  const r = await handlePost(mk('/posts/essays/x', { params: { slug: ['essays', 'x'] } }), deps(fakeDb([row], [])));
  const m = r.rewrite.main;
  assert.ok(m.startsWith('<div class="post post--essay" data-section="essays">') && m.includes('class="reading-progress"') && m.includes('class="related-card"'));
  assert.ok(m.includes('<article class="article essay" data-prerendered><p>x</p>') && !m.includes('post-lead'));
  assert.ok(!/<(i|s|u)>/.test(m), m);
});

test('posts: raw HTML body -> empty article without the marker, payload kept', async () => {
  const row = { id: 1, title: 'T', slug: 'tech/a', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 1, category_id: null, tags: [], content_md: 'a <b>x</b>', category_name: null, category_path: null };
  const m = (await handlePost(mk('/posts/tech/a', { params: { slug: ['tech', 'a'] } }), deps(fakeDb([row], [])))).rewrite.main;
  assert.ok(m.includes('<article class="article"></article>') && m.includes('id="post-data"') && !m.includes('data-prerendered'));
});

test('posts: the body comes with the code-block chrome and, with >= 3 h2/h3, the reserved mobile TOC', async () => {
  const row = { id: 1, title: 'T', slug: 'tech/a', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 1, category_id: null, tags: [], content_md: '## a\n\n## b\n\n### c\n\n```js\nx\n```', category_name: null, category_path: null };
  const m = (await handlePost(mk('/posts/tech/a', { params: { slug: ['tech', 'a'] } }), deps(fakeDb([row], [])))).rewrite.main;
  assert.ok(m.includes('<details class="post-toc-mobile"><summary>목차</summary></details><article class="article" data-prerendered><h2 id="toc-heading-0">a</h2>'), m.slice(0, 200));
  assert.ok(m.includes('<div class="code-block"><div class="code-block__bar"><span class="code-block__lang">js</span></div><pre><code class="language-js">x\n</code></pre></div>'));
});

test('posts: the crumb takes Korean names from the parallel categories query, which goes into the payload; a failed one keeps the page', async () => {
  const row = { id: 1, title: 'T', slug: 'tech/web/a', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 1, category_id: 2, tags: [], content_md: 'x', category_name: 'Web <x>', category_path: 'tech/web' };
  const cats = [catRow('tech', '기술'), catRow('tech/web', '웹 <보안>')];
  const db = (catsAnswer) => ({ query: async (text) => (/ORDER BY c\.slug/.test(text) ? catsAnswer() : /WHERE nb\.slug/.test(text) ? [row] : []) });
  const get = (d) => handlePost(mk('/posts/tech/web/a', { params: { slug: ['tech', 'web', 'a'] } }), deps(d));
  const ok = await get(db(() => cats));
  assert.equal(ok.status, 200);
  assert.ok(ok.rewrite.main.includes('<a data-link href="/categories/tech/web">웹 &lt;보안&gt;</a>'), ok.rewrite.main.slice(0, 400));
  const data = JSON.parse(ok.rewrite.main.match(/id="post-data">(.*)<\/script>$/s)[1]);
  assert.deepEqual(data.categories.map((c) => c.name), ['기술', '웹 <보안>']);
  const failed = await get(db(() => { throw new Error('x'); }));
  assert.equal(failed.status, 200);
  assert.ok(failed.rewrite.main.includes('>Web &lt;x&gt;</a>'));
  assert.ok(!('categories' in JSON.parse(failed.rewrite.main.match(/id="post-data">(.*)<\/script>$/s)[1])));
});

test('posts: inlines the API payload as JSON with "<" escaped (no </script> breakout)', async () => {
  const row = { id: 1, title: 'T', slug: 'tech/a', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 1, category_id: null, tags: [], content_md: 'x</script><img src=x onerror=alert(1)>', category_name: null, category_path: null };
  const r = await handlePost(mk('/posts/tech/a', { params: { slug: ['tech', 'a'] } }), deps(fakeDb([row], [])));
  const m = r.rewrite.main;
  const json = m.match(/<script type="application\/json" id="post-data">(.*)<\/script>$/s)[1];
  assert.ok(!json.includes('<') && !m.slice(0, m.indexOf('<script')).includes('onerror'));
  const data = JSON.parse(json);
  assert.equal(data.post.contentMd, row.content_md);
  assert.equal(data.post.slug, 'tech/a');
});

test('isAssetPath: files and /assets/* yes; pages and /categories/* with dots no', () => {
  for (const p of ['/assets/a.js', '/assets/x', '/favicon.ico', '/llms.txt', '/a/b.css']) assert.ok(isAssetPath(p), p);
  for (const p of ['/', '/tech', '/posts/tech/a', '/categories/tech/v1.2', '/about/']) assert.ok(!isAssetPath(p), p);
});

test('favicon: index.html links existing public files that Functions skip', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const routes = JSON.parse(readFileSync(new URL('../../public/_routes.json', import.meta.url), 'utf8'));
  for (const f of ['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png']) {
    assert.ok(html.includes(`href="${f}"`), `${f} linked`);
    assert.ok(existsSync(new URL(`../../public${f}`, import.meta.url)), `${f} exists`);
    assert.ok(routes.exclude.includes(f), `${f} excluded from Functions`);
  }
  assert.ok(!html.includes('href="data:,"'));
});

test('naver-site-verification meta lives in index.html (once) and the shell rewriter does not strip it', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const tags = html.match(/<meta name="naver-site-verification" content="[0-9a-f]{40}"/g) ?? [];
  assert.equal(tags.length, 1);
  assert.ok(tags[0].includes('ed69e7e76942b2dd7621551bf8d77204508537ce'));
  // the selectors renderShell removes from the shell never match this tag
  const shell = readFileSync(new URL('../../functions/_lib/shell.js', import.meta.url), 'utf8');
  const removed = shell.match(/const REPLACED = \[([^\]]*)\]/)[1];
  assert.ok(!/naver/.test(removed));
});

// ---- /briefing[/YYYY-MM-DD] ----
const BR = { date: '2026-12-02', content_md: 'x </script><x>', prev: '2026-12-01', next: null };
const countDb = (rows) => { const db = { n: 0, query: async () => (db.n++, rows) }; return db; };
test('briefing: latest (also with trailing slash) -> 200 noindex, title, canonical /briefing', async () => {
  for (const [p, params] of [['/briefing', {}], ['/briefing/', { date: [''] }]]) {
    const r = await handleBriefing(mk(p, { params }), deps(fakeDb([BR])));
    assert.equal(r.status, 200, p);
    assert.ok(noindex(r), p);
    assert.ok(r.rewrite.head.includes('<title>12월 2일 보안 브리핑 - TheMan의 Patch Notes</title>'), p);
    assert.ok(r.rewrite.head.includes('<link rel="canonical" href="http://x/briefing">'), p);
  }
});
test('briefing: dated (also with trailing slash) -> 200 noindex, canonical /briefing/<date>, inline payload escaped', async () => {
  for (const [p, params] of [['/briefing/2026-12-02', { date: ['2026-12-02'] }], ['/briefing/2026-12-02/', { date: ['2026-12-02', ''] }]]) {
    const r = await handleBriefing(mk(p, { params }), deps(fakeDb([BR])));
    assert.equal(r.status, 200, p);
    assert.ok(noindex(r), p);
    assert.ok(r.rewrite.head.includes('href="http://x/briefing/2026-12-02"'), p);
    assert.ok(r.rewrite.main.includes('id="briefing-data"'), p);
    assert.ok(r.rewrite.main.includes('<div class="briefing">'), p);
    assert.equal(r.rewrite.main.split('</script>').length, 2); // only the closing tag of the data script
    assert.ok(r.rewrite.main.includes('\\u003c/script>\\u003cx>'));
  }
});
test('briefing: invalid paths -> 404 noindex, db never queried', async () => {
  for (const [p, params] of [['/briefing/2026-02-30', { date: ['2026-02-30'] }], ['/briefing/x', { date: ['x'] }], ['/briefing/0000-01-01', { date: ['0000-01-01'] }], ['/briefing/2026-12-02/x', { date: ['2026-12-02', 'x'] }]]) {
    const db = countDb([BR]);
    const r = await handleBriefing(mk(p, { params }), deps(db));
    assert.equal(r.status, 404, p);
    assert.ok(noindex(r), p);
    assert.equal(db.n, 0, p);
  }
});
test('briefing: missing date -> 404 noindex; empty table latest -> 200 noindex with empty text', async () => {
  const r = await handleBriefing(mk('/briefing/2026-12-02', { params: { date: ['2026-12-02'] } }), deps(fakeDb([])));
  assert.equal(r.status, 404);
  assert.ok(noindex(r));
  const e = await handleBriefing(mk('/briefing'), deps(fakeDb([])));
  assert.equal(e.status, 200);
  assert.ok(noindex(e));
  assert.ok(e.rewrite.main.includes(BRIEFING_EMPTY));
});
test('briefing: db error -> 500 noindex no-store; POST -> 405', async (t) => {
  t.mock.method(console, 'error', () => {});
  const r = await handleBriefing(mk('/briefing'), throwing);
  assert.equal(r.status, 500);
  assert.ok(noindex(r));
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const p = await handleBriefing(mk('/briefing', { method: 'POST' }), deps(fakeDb([BR])));
  assert.equal(p.status, 405);
  assert.equal(p.headers.get('allow'), 'GET, HEAD');
});
test('briefing is not in sitemap or rss', async () => {
  const sm = await (await handleSitemap(mk('/sitemap.xml'), deps(fakeDb([{ slug: 'tech', name: 'T' }], [])))).text();
  assert.ok(!sm.includes('/briefing'));
  const rss = await (await handleRss(mk('/rss.xml'), deps(fakeDb([])))).text();
  assert.ok(!rss.includes('/briefing'));
});

// The fake DB answers by query text: briefings vs posts.
const homeDb = (posts, briefings = []) => ({ query: async (text) => (/FROM briefings/.test(text) ? briefings : posts) });
const postRow = (extra) => ({ id: 1, title: 'T', slug: 'tech/a', date: '2026-01-02', description: 'd', body_head: null, reading_minutes: 1, category_id: null, category_name: null, category_path: null, tags: [], author_type: 'admin', ...extra });
test('home: main has the shared markup with post links and #home-data (escaped)', async () => {
  const r = await handleCatchAll(mk('/'), deps(homeDb([postRow({ title: 'T<1>"', slug: 'essays/a' })], [{ date: '2026-01-03' }])));
  assert.equal(r.status, 200);
  const main = r.rewrite.main;
  assert.ok(main.includes('href="/posts/essays/a"'));
  assert.ok(main.includes('T&lt;1&gt;&quot;'));
  assert.ok(main.includes('href="/briefing/2026-01-03"'));
  assert.equal(main.match(/<h1 class="home-hero__title">/g).length, 1);
  const json = main.match(/<script type="application\/json" id="home-data">(.*?)<\/script>/s)[1];
  assert.ok(!json.includes('<'));
  const data = JSON.parse(json);
  assert.deepEqual(Object.keys(data).sort(), ['briefings', 'categories', 'essays', 'recent', 'tech', 'trends']);
  assert.equal(data.essays[0].title, 'T<1>"');
  assert.deepEqual(data.briefings, [{ date: '2026-01-03' }]);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=0, s-maxage=600, stale-while-revalidate=60');
});
test("home: any DB failure -> today's shell (hidden h1, no data), 200, no-store", async () => {
  const log = console.error; console.error = () => {};
  try {
    const hidden = '<h1 class="home-sr">TheMan의 Patch Notes: 기술을 읽고, 생각을 적는다</h1>';
    const oneRejects = { query: async (text) => { if (/FROM briefings/.test(text)) throw new Error('boom'); return []; } };
    for (const d of [throwing, deps(oneRejects)]) {
      const r = await handleCatchAll(mk('/'), d);
      assert.equal(r.status, 200);
      assert.equal(r.rewrite.main, hidden);
      assert.equal(r.headers.get('cache-control'), 'no-store');
      assert.ok(r.rewrite.head.includes('<link rel="canonical"'));
    }
  } finally { console.error = log; }
});

// ---- section and category lists ----
// Answers by query text: categories (ORDER BY c.slug) vs posts (ORDER BY r.created_at DESC).
const listDb = (cats, posts) => ({ query: async (text) => (/ORDER BY r\.created_at DESC/.test(text) ? posts : cats) });
const catRow = (slug, name, extra) => ({ id: 1, name, slug, description: null, parent_id: null, depth: slug.split('/').length, post_count: 1, total_post_count: 1, sub_category_count: 0, ...extra });
const listJson = (main) => JSON.parse(main.match(/<script type="application\/json" id="list-data">(.*?)<\/script>/s)[1]);
const treeScripts = (main) => main.match(/matchMedia\('\(min-width: 64em\)'\)/g)?.length ?? 0;
const cur = (date, id) => Buffer.from(JSON.stringify({ date, id })).toString('base64url');
test('section: main has list rows, visible h1, #list-data with path and cursor null', async () => {
  const r = await handleCatchAll(mk('/tech'), deps(listDb([catRow('tech', '기술')], [postRow({ title: 'A<b>' })])));
  assert.equal(r.status, 200);
  const m = r.rewrite.main;
  assert.ok(m.includes('<h1 class="list-title">기술</h1>') && m.includes('href="/posts/tech/a"') && m.includes('A&lt;b&gt;'));
  assert.ok(!m.includes('list-sr">기술') && !m.includes('class="home-sr"'));
  const d = listJson(m);
  assert.equal(d.path, 'tech');
  assert.equal(d.cursor, null);
  assert.equal(d.posts.items[0].title, 'A<b>');
  assert.equal(d.categories[0].path, 'tech');
  assert.ok(!m.match(/id="list-data">(.*?)<\/script>/s)[1].includes('<')); // '<' escaped in the payload
  assert.ok(r.rewrite.head.includes('<link rel="canonical" href="http://x/tech">') && !noindex(r));
});
test('section with nextCursor links 더 보기 to ?cursor=', async () => {
  const rows = Array.from({ length: 21 }, (_, i) => postRow({ id: 30 - i, slug: `tech/p${i}` }));
  const m = (await handleCatchAll(mk('/tech'), deps(listDb([catRow('tech', '기술')], rows)))).rewrite.main;
  assert.equal(m.match(/href="\/tech\?cursor=[^"]+"/g).length, 1);
  assert.equal(listJson(m).posts.items.length, 20);
});
test('cursor page: noindex, canonical with cursor, #list-data cursor set', async () => {
  const c = cur('2026-01-02', 5);
  const r = await handleCatchAll(mk(`/tech?cursor=${c}`), deps(listDb([catRow('tech', '기술')], [postRow()])));
  assert.equal(r.status, 200);
  assert.ok(noindex(r));
  assert.ok(r.rewrite.head.includes(`<link rel="canonical" href="http://x/tech?cursor=${c}">`));
  assert.ok(r.rewrite.head.includes(`<meta property="og:url" content="http://x/tech?cursor=${c}">`));
  assert.equal(listJson(r.rewrite.main).cursor, c);
  const cat = await handleCatchAll(mk(`/categories/tech/web?cursor=${c}`), deps(listDb([catRow('tech', '기술'), catRow('tech/web', 'Web')], [postRow()])));
  assert.ok(noindex(cat) && cat.rewrite.head.includes(`href="http://x/categories/tech/web?cursor=${c}"`));
  assert.equal(listJson(cat.rewrite.main).path, 'tech/web');
});
test('cursor page: bad cursor and empty result -> 404 noindex; empty first page is 200', async () => {
  const db = listDb([catRow('tech', '기술')], []);
  for (const q of ['?cursor=zzz', '?cursor=', `?cursor=${cur('2026-01-02', 5)}`]) {
    const r = await handleCatchAll(mk(`/tech${q}`), deps(db));
    assert.equal(r.status, 404, q);
    assert.ok(noindex(r), q);
  }
  const first = await handleCatchAll(mk('/tech'), deps(db));
  assert.equal(first.status, 200);
  assert.ok(first.rewrite.main.includes('list-empty'));
});
test('section with no category rows still renders (synthesized root)', async () => {
  const r = await handleCatchAll(mk('/essays'), deps(listDb([], [])));
  assert.equal(r.status, 200);
  assert.ok(r.rewrite.main.includes('<h1 class="list-title">사유</h1>'));
});
test('category: name escaped in list markup; missing -> 404; DB failure stays 500 no-store', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = listDb([catRow('tech', '기술'), catRow('tech/web', 'Web <x>')], [postRow()]);
  const r = await handleCatchAll(mk('/categories/tech/web'), deps(db));
  assert.equal(r.status, 200);
  assert.ok(r.rewrite.main.includes('<h1 class="list-title">Web &lt;x&gt;</h1>') && !r.rewrite.main.includes('Web <x>'));
  assert.equal((await handleCatchAll(mk('/categories/tech/nope'), deps(db))).status, 404);
  const f = await handleCatchAll(mk('/categories/tech/web'), throwing);
  assert.equal(f.status, 500);
  assert.equal(f.headers.get('cache-control'), 'no-store');
  const postsFail = { getDb: () => ({ query: async (text) => { if (/ORDER BY r\.created_at DESC/.test(text)) throw new Error('boom'); return [catRow('tech/web', 'W')]; } }), HTMLRewriter };
  assert.equal((await handleCatchAll(mk('/categories/tech/web'), postsFail)).status, 500);
});
test('section: DB failure -> hidden h1, 200, no-store (also on a cursor page, still noindex)', async (t) => {
  t.mock.method(console, 'error', () => {});
  const r = await handleCatchAll(mk('/tech'), throwing);
  assert.equal(r.status, 200);
  assert.equal(r.rewrite.main, '<h1 class="list-sr">기술</h1>');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const c = await handleCatchAll(mk(`/trends?cursor=${cur('2026-01-02', 5)}`), throwing);
  assert.equal(c.rewrite.main, '<h1 class="list-sr">동향</h1>');
  assert.ok(noindex(c));
});
test('no tree script: the v2 category tree is a plain sidebar (no disclosure to open before paint)', async () => {
  const withTree = await handleCatchAll(mk('/tech'), deps(listDb([catRow('tech', '기술'), catRow('tech/web', 'Web')], [postRow()])));
  assert.ok(withTree.rewrite.main.includes('<nav class="cat-side" aria-label="카테고리"'));
  assert.equal(treeScripts(withTree.rewrite.main), 0);
  const without = await handleCatchAll(mk('/essays'), deps(listDb([catRow('essays', '사유')], [postRow({ slug: 'essays/a' })])));
  assert.equal(treeScripts(without.rewrite.main), 0);
});
