import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOC_LABEL, TOC_MIN, postHeaderHtml, postLayoutHtml, sectionOfSlug } from '../../src/lib/post-header.js';

const evil = '"><img src=x onerror=alert(1)>';
const post = (o = {}) => ({ title: 'T', slug: 'tech/a/b', date: '2026-01-02', readingMinutes: 4, tags: ['x'], categoryPath: 'tech/a', description: 'lead', ...o });

test('tech header: crumb links, h1, meta, tags, lead', () => {
  const h = postHeaderHtml(post(), { section: 'tech' });
  assert.match(h, /^<header class="post-head">/);
  assert.ok(h.includes('<a data-link href="/tech">tech</a>') && h.includes('<a data-link href="/categories/tech/a">a</a>'));
  assert.ok(h.includes('<h1 class="post-title">T</h1>') && h.includes('<time datetime="2026-01-02">2026-01-02</time><span>4분</span>'));
  assert.ok(h.includes('<span class="post-tag">#x</span>') && h.includes('<p class="post-lead">lead</p>'));
});
test('essay header has no lead; empty tags/crumb omitted', () => {
  const h = postHeaderHtml(post({ tags: [], categoryPath: null }), { section: 'essays' });
  assert.ok(!h.includes('post-lead') && !h.includes('post-tags') && !h.includes('post-crumb'));
});
test('every field is escaped (title, tags, categoryPath, date, updated, readingMinutes, description)', () => {
  const p = post({ title: evil, tags: [evil], categoryPath: `tech/${evil}`, date: evil, updated: evil, readingMinutes: evil, description: evil });
  for (const html of [postHeaderHtml(p, { section: 'tech' }), postLayoutHtml({ ...p, slug: 'tech/x' }), postLayoutHtml({ ...p, slug: 'essays/x' }, { related: { slug: 'a/b', title: evil, excerpt: evil, date: evil } })]) {
    assert.ok(!html.includes('<img') && !html.includes(evil) && html.includes('&lt;img'), html);
  }
});
test('layout: wrapper classes, empty article, tail; same header as the standalone header', () => {
  const t = postLayoutHtml(post(), { tailHtml: '<nav></nav>' });
  assert.ok(t.startsWith('<div class="post post--tech" data-section="tech" data-accent="tech">') && t.includes('<article class="article"></article>') && t.includes('<nav></nav>'));
  assert.ok(t.includes(postHeaderHtml(post(), { section: 'tech' })) && !t.includes('reading-progress'));
  const e = postLayoutHtml(post({ slug: 'essays/y' }), { bodyHtml: '<p>b</p>' });
  assert.ok(e.startsWith('<div class="post post--essay" data-section="essays" data-accent="essays">') && e.includes('<article class="article essay"><p>b</p></article>') && e.includes('reading-progress'));
});
test('postLayoutHtml marks a prerendered article', () => {
  assert.ok(postLayoutHtml(post(), { bodyHtml: '<p>b</p>', prerendered: true }).includes('<article class="article" data-prerendered><p>b</p></article>'));
  assert.ok(postLayoutHtml(post({ slug: 'essays/y' }), { prerendered: true }).includes('<article class="article essay" data-prerendered></article>'));
  assert.ok(!postLayoutHtml(post()).includes('data-prerendered'));
});
test('sectionOfSlug', () => {
  assert.equal(sectionOfSlug('essays/a/b'), 'essays');
  assert.equal(sectionOfSlug(null), '');
});

test('meta line: revision date between the publish date and reading time, only when set', () => {
  assert.ok(postHeaderHtml(post({ updated: '2026-02-03' }), { section: 'tech' })
    .includes('<time datetime="2026-01-02">2026-01-02</time><span>수정 <time datetime="2026-02-03">2026-02-03</time></span><span>4분</span>'));
  for (const updated of [undefined, null, '']) assert.ok(!postHeaderHtml(post({ updated }), { section: 'tech' }).includes('수정'));
});
test('mobile sidebar <details> is reserved before the body (filled after /api/nav, so the body does not move)', () => {
  const t = postLayoutHtml(post());
  assert.ok(t.includes('</header>\n<details class="post-sidenav-mobile"><summary>카테고리와 글 둘러보기</summary></details>\n<div class="post-body">'), t);
});
test('mobile TOC <details> is reserved before the article when the body has >= TOC_MIN h2/h3 (tech/trends only)', () => {
  const slot = `<details class="post-toc-mobile"><summary>${TOC_LABEL}</summary></details><article`;
  const h = (n, tag = 'h2', attrs = '') => Array.from({ length: n }, (_, i) => `<${tag}${attrs} id="toc-heading-${i}">t</${tag}>`).join('');
  assert.equal(TOC_MIN, 3);
  assert.equal(TOC_LABEL, '이 글의 목차');
  assert.ok(postLayoutHtml(post(), { bodyHtml: `${h(2)}<h3 id="toc-heading-2">c</h3>` }).includes(`<div class="post-body">\n  ${slot} class="article">`));
  assert.ok(postLayoutHtml(post({ slug: 'trends/x' }), { bodyHtml: h(3), prerendered: true }).includes(`${slot} class="article" data-prerendered>`));
  // the browser pipeline sets the id after any attribute a raw-HTML heading kept (src/render/markdown.js)
  assert.ok(postLayoutHtml(post(), { bodyHtml: h(3, 'h2', ' class="x" title="a &quot;b&quot;"') }).includes(slot));
  for (const bodyHtml of ['', h(2), h(3, 'h4'), h(3, 'h1'), '<pre><code>&lt;h2 id="toc-heading-0"&gt;</code></pre>'.repeat(3)]) {
    assert.ok(!postLayoutHtml(post(), { bodyHtml }).includes('post-toc-mobile'), bodyHtml);
  }
  assert.ok(!postLayoutHtml(post({ slug: 'essays/y' }), { bodyHtml: h(3) }).includes('post-toc-mobile')); // essays have no TOC
});
