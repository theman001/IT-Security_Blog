import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOC_LABEL, TOC_MIN, TOC_SUMMARY, postHeaderHtml, postLayoutHtml, sectionOfSlug } from '../../src/lib/post-header.js';

const evil = '"><img src=x onerror=alert(1)>';
const post = (o = {}) => ({ title: 'T', slug: 'tech/a/b', date: '2026-01-02', readingMinutes: 4, tags: ['x'], categoryPath: 'tech/a', description: 'lead', ...o });

test('tech header: crumb (section name, slug segments, category name), h1, lead, date line', () => {
  const h = postHeaderHtml(post({ slug: 'tech/a/b/c', categoryPath: 'tech/a/b', categoryName: '비' }), { section: 'tech' });
  assert.match(h, /^<header class="post-head">/);
  assert.ok(h.includes('<nav class="post-crumb" aria-label="경로"><span class="dot"></span><ol><li><a class="post-crumb__sec" data-link href="/tech">기술</a></li><li><a data-link href="/categories/tech/a">a</a></li><li><a data-link href="/categories/tech/a/b">비</a></li></ol></nav>'), h);
  assert.ok(h.includes('<h1 class="post-title">T</h1>') && h.includes('<p class="post-lead">lead</p>'));
  assert.ok(h.includes('<p class="post-info"><time datetime="2026-01-02">2026년 1월 2일</time> <span class="post-info__mins">4분 분량</span></p>'), h);
  assert.ok(h.indexOf('post-lead') < h.indexOf('post-info') && !h.includes('post-tag'));
});
test('crumb: Korean names from the categories list for every level; a missing level falls back as before', () => {
  const p = post({ slug: 'tech/security/mitre/x', categoryPath: 'tech/security/mitre', categoryName: 'MITRE <ATT&CK>' });
  const categories = [{ path: 'tech/security', name: '보안' }, { path: 'tech/security/mitre', name: 'MITRE <ATT&CK>' }];
  const h = postHeaderHtml(p, { section: 'tech', categories });
  assert.ok(h.includes('<li><a data-link href="/categories/tech/security">보안</a></li><li><a data-link href="/categories/tech/security/mitre">MITRE &lt;ATT&amp;CK&gt;</a></li>'), h);
  const partial = postHeaderHtml(p, { section: 'tech', categories: [categories[1]] });
  assert.ok(partial.includes('>security</a></li><li><a data-link href="/categories/tech/security/mitre">MITRE &lt;ATT&amp;CK&gt;</a>'), partial);
  assert.ok(postLayoutHtml(p, { categories }).includes('>보안</a>'));
});
test('essay header: section-only crumb (even with a category), no lead, "날짜 · N분"; a tech post without a category path links its section', () => {
  const only = '<ol><li><a class="post-crumb__sec" data-link href="/essays">사유</a></li></ol>';
  for (const categoryPath of [null, 'essays/thoughts']) {
    const h = postHeaderHtml(post({ slug: 'essays/x', categoryPath, categoryName: 'thoughts' }), { section: 'essays' });
    assert.ok(!h.includes('post-lead') && h.includes(only) && !h.includes('thoughts'), h);
    assert.ok(h.includes('<p class="post-info"><time datetime="2026-01-02">2026년 1월 2일</time> · <span class="post-info__mins">4분</span></p>'), h);
  }
  const upd = postHeaderHtml(post({ slug: 'essays/x', updated: '2026-02-03' }), { section: 'essays' });
  assert.ok(upd.includes('2026년 1월 2일</time> · <span class="post-info__upd">수정 <time datetime="2026-02-03">2026년 2월 3일</time></span> · <span class="post-info__mins">4분</span></p>'), upd);
  const t = postHeaderHtml(post({ categoryPath: null }), { section: 'tech' });
  assert.ok(t.includes('<ol><li><a class="post-crumb__sec" data-link href="/tech">기술</a></li></ol>'), t);
});
test('tags come after the body as plain bordered words (no links, no #)', () => {
  const t = postLayoutHtml(post({ tags: ['x', 'y'] }), { tailHtml: '<nav></nav>' });
  assert.ok(t.includes('</article>\n</div>\n<p class="post-tags"><span class="post-tag">x</span> <span class="post-tag">y</span></p>\n<nav></nav>'), t);
  assert.ok(!postLayoutHtml(post({ tags: [] })).includes('post-tags'));
});
test('every field is escaped (title, tags, categoryPath, date, updated, readingMinutes, description)', () => {
  const p = post({ title: evil, tags: [evil], categoryPath: `tech/${evil}`, date: evil, updated: evil, readingMinutes: evil, description: evil });
  for (const html of [postHeaderHtml(p, { section: 'tech' }), postLayoutHtml({ ...p, slug: 'tech/x' }), postLayoutHtml({ ...p, slug: 'essays/x' }, { related: { slug: 'a/b', title: evil, excerpt: evil, date: evil } })]) {
    assert.ok(!html.includes('<img') && !html.includes(evil) && html.includes('&lt;img'), html);
  }
});
test('layout: wrapper classes, empty article, tail; same header as the standalone header', () => {
  const t = postLayoutHtml(post(), { tailHtml: '<nav></nav>' });
  assert.ok(t.startsWith('<div class="post post--tech" data-section="tech">') && t.includes('<article class="article"></article>') && t.includes('<nav></nav>'));
  assert.ok(t.includes(postHeaderHtml(post(), { section: 'tech' })) && t.includes('<div class="reading-progress" aria-hidden="true"></div>') && !t.includes('sidenav'));
  const e = postLayoutHtml(post({ slug: 'essays/y' }), { bodyHtml: '<p>b</p>' });
  assert.ok(e.startsWith('<div class="post post--essay" data-section="essays">') && e.includes('<article class="article essay"><p>b</p></article>') && e.includes('reading-progress'));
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

test('date line: revision date between the publish date and reading time, only when set', () => {
  assert.ok(postHeaderHtml(post({ updated: '2026-02-03' }), { section: 'tech' })
    .includes('<time datetime="2026-01-02">2026년 1월 2일</time> <span class="post-info__upd">수정 <time datetime="2026-02-03">2026년 2월 3일</time></span> <span class="post-info__mins">4분 분량</span>'));
  for (const updated of [undefined, null, '']) assert.ok(!postHeaderHtml(post({ updated }), { section: 'tech' }).includes('수정'));
});
test('mobile TOC <details> is reserved before the article when the body has >= TOC_MIN h2/h3 (tech/trends only)', () => {
  const slot = `<details class="post-toc-mobile"><summary>${TOC_SUMMARY}</summary></details><article`;
  const h = (n, tag = 'h2', attrs = '') => Array.from({ length: n }, (_, i) => `<${tag}${attrs} id="toc-heading-${i}">t</${tag}>`).join('');
  assert.equal(TOC_MIN, 3);
  assert.equal(TOC_LABEL, '이 글의 목차');
  assert.equal(TOC_SUMMARY, '목차');
  assert.ok(postLayoutHtml(post(), { bodyHtml: `${h(2)}<h3 id="toc-heading-2">c</h3>` }).includes(`<div class="post-body">\n  ${slot} class="article">`));
  assert.ok(postLayoutHtml(post({ slug: 'trends/x' }), { bodyHtml: h(3), prerendered: true }).includes(`${slot} class="article" data-prerendered>`));
  // the browser pipeline sets the id after any attribute a raw-HTML heading kept (src/render/markdown.js)
  assert.ok(postLayoutHtml(post(), { bodyHtml: h(3, 'h2', ' class="x" title="a &quot;b&quot;"') }).includes(slot));
  for (const bodyHtml of ['', h(2), h(3, 'h4'), h(3, 'h1'), '<pre><code>&lt;h2 id="toc-heading-0"&gt;</code></pre>'.repeat(3)]) {
    assert.ok(!postLayoutHtml(post(), { bodyHtml }).includes('post-toc-mobile'), bodyHtml);
  }
  assert.ok(!postLayoutHtml(post({ slug: 'essays/y' }), { bodyHtml: h(3) }).includes('post-toc-mobile')); // essays have no TOC
});
