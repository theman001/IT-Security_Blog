import test from 'node:test';
import assert from 'node:assert/strict';

const post = (slug, extra = {}) => ({ slug, title: `t-${slug}`, excerpt: 'x', date: '2026-01-01', section: 'tech', readingMinutes: 1, tags: [], ...extra });

test('views: modules import under node (no DOM, no CSS)', async () => {
  await import('../../src/lib/home-view.js');
  await import('../../src/lib/list-view.js');
  await import('../../src/components/post-card.js');
});

test('homeModel: lead split, recent excludes lead (max 5), undefined vs null', async () => {
  const { homeModel } = await import('../../src/lib/home-view.js');
  const [e1, e2, e3] = ['e1', 'e2', 'e3'].map((s) => post(s, { section: 'essays' }));
  const r = [1, 2, 3, 4, 5, 6].map((n) => post(`r${n}`));
  const m = homeModel({ essays: [e1, e2, e3], recent: [e1, ...r], tech: [], trends: [], briefings: [{ date: '2026-01-01' }] });
  assert.equal(m.lead.slug, 'e1');
  assert.equal(m.recent.length, 5);
  assert.ok(!m.recent.some((p) => p.slug === 'e1'));
  assert.deepEqual(m.sections[2], [e2, e3]);
  assert.equal(m.briefing.date, '2026-01-01');
  const f = homeModel({ essays: null, recent: null, tech: null, trends: null, briefings: null });
  assert.equal(f.lead, undefined);
  assert.equal(f.sections[2], null);
  assert.equal(f.briefing, undefined);
  assert.equal(f.recent, null);
  assert.equal(homeModel({ essays: [], recent: [], tech: [], trends: [], briefings: [] }).lead, null);
  assert.equal(homeModel({ essays: [], recent: [], tech: [], trends: [], briefings: [] }).briefing, null);
});

test('listModel: section with no DB row is synthesized', async () => {
  const { listModel } = await import('../../src/lib/list-view.js');
  const posts = { items: [], nextCursor: null };
  const m = listModel('essays', [], posts);
  assert.ok(!m.notFound);
  assert.equal(m.cat.name, '사유');
  assert.deepEqual(listModel('nope', [], posts), { notFound: true });
  assert.deepEqual(listModel('tech/x', [{ id: 1, name: 'T', path: 'tech', depth: 1, totalPostCount: 0 }], posts), { notFound: true });
});

test('listModel: a cursor page with no rows is not found; an empty first page is not', async () => {
  const { listModel } = await import('../../src/lib/list-view.js');
  const empty = { items: [], nextCursor: null };
  assert.deepEqual(listModel('essays', [], empty, 'abc'), { notFound: true });
  assert.deepEqual(listModel('essays', [], empty, ''), { notFound: true });
  assert.ok(!listModel('essays', [], empty).notFound);
  assert.ok(!listModel('essays', [], empty, null).notFound);
  assert.ok(!listModel('essays', [], { items: [post('essays/a')], nextCursor: null }, 'abc').notFound);
});

test('listView escapes category names and titles', async () => {
  const { listModel, listView } = await import('../../src/lib/list-view.js');
  const cats = [
    { id: 1, name: 'Tech', path: 'tech', depth: 1, totalPostCount: 1 },
    { id: 2, name: 'Web <x>', path: 'tech/web', depth: 2, totalPostCount: 1, description: 'about <web>' },
    { id: 3, name: 'Net', path: 'tech/net', depth: 2, totalPostCount: 0, description: null },
  ];
  const posts = { items: [post('tech/web/a', { title: 'a"<b>' })], nextCursor: null };
  const { html, title } = listView(listModel('tech/web', cats, posts));
  assert.ok(html.includes('Web &lt;x&gt;'));
  assert.ok(html.includes('a&quot;&lt;b&gt;'));
  assert.ok(!html.includes('<x>'));
  assert.ok(title.includes('Web <x>'));
  assert.ok(html.includes('<p class="list-desc">about &lt;web&gt;</p>'));
  assert.ok(!listView(listModel('tech/net', cats, { items: [], nextCursor: null })).html.includes('list-desc'));
});

test('moreHref encodes the cursor and the path', async () => {
  const { moreHref } = await import('../../src/lib/list-view.js');
  assert.equal(moreHref('tech', 'a+b/c'), '/tech?cursor=a%2Bb%2Fc');
  assert.equal(moreHref('tech/a b', 'x'), '/categories/tech/a%20b?cursor=x');
});
