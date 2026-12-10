import test from 'node:test';
import assert from 'node:assert/strict';

const post = (slug, extra = {}) => ({ slug, title: `t-${slug}`, excerpt: 'x', date: '2026-01-01', section: 'tech', readingMinutes: 1, tags: [], ...extra });

test('views: modules import under node (no DOM, no CSS)', async () => {
  await import('../../src/lib/home-view.js');
  await import('../../src/lib/list-view.js');
  await import('../../src/components/post-card.js');
});

test('homeModel: featured = newest essay, feeds per tab, undefined (failed) vs null (none)', async () => {
  const { homeModel } = await import('../../src/lib/home-view.js');
  const [e1, e2] = ['e1', 'e2'].map((s) => post(s, { section: 'essays' }));
  const r = [e1, post('r1'), e2];
  const m = homeModel({ essays: [e1, e2], recent: r, tech: [], trends: null, briefings: [{ date: '2026-01-01' }] });
  assert.equal(m.feature.slug, 'e1');
  assert.deepEqual(m.feeds, { all: r, tech: [], trends: null, essays: [e1, e2] }); // the featured essay stays in the feed
  assert.equal(m.briefing.date, '2026-01-01');
  const f = homeModel({ essays: null, recent: null, tech: null, trends: null, briefings: null });
  assert.equal(f.feature, undefined);
  assert.equal(f.briefing, undefined);
  assert.equal(f.feeds.all, null);
  const n = homeModel({ essays: [], recent: [], tech: [], trends: [], briefings: [] });
  assert.equal(n.feature, null);
  assert.equal(n.briefing, null);
});

test('feedHtml groups consecutive posts by date; moreHtml shows the button only for a full page', async () => {
  const { feedHtml, moreHtml, HOME_LIMIT } = await import('../../src/lib/home-view.js');
  const html = feedHtml([post('a', { date: '2026-12-09' }), post('b', { date: '2026-12-09' }), post('c', { date: '2026-12-08', title: '<x>' })]);
  assert.equal(html.match(/class="home-day"/g).length, 2);
  assert.ok(html.includes('<span class="home-day__md">12.09</span> <span class="home-day__dow">수요일</span>'));
  assert.ok(html.includes('&lt;x&gt;') && !html.includes('<x>'));
  assert.ok(feedHtml(null, 'tech').includes('기술 글을 불러오지 못했습니다.'));
  assert.ok(feedHtml([], 'essays').includes('아직 사유 글이 없습니다.'));
  const full = Array.from({ length: HOME_LIMIT }, (_, i) => post(`p${i}`));
  assert.ok(moreHtml(full).includes('home-more__btn'));
  assert.ok(moreHtml(full, true).includes('이 목록의 마지막 글이에요.'));
  assert.ok(moreHtml(full.slice(1)).includes('home-end'));
  assert.equal(moreHtml([]), '');
  assert.equal(moreHtml(null), '');
});

test('dates: display forms without local-time shifts', async () => {
  const { shortDate, dotDate, monthDay, longDate, weekday } = await import('../../src/lib/dates.js');
  assert.equal(shortDate('2026-01-05'), '01.05');
  assert.equal(dotDate('2026-01-05'), '2026.01.05');
  assert.equal(monthDay('2026-01-05'), '1월 5일');
  assert.equal(longDate('2026-12-10'), '2026년 12월 10일');
  assert.deepEqual(['2026-12-06', '2026-12-10', '2027-01-01'].map(weekday), ['일요일', '목요일', '금요일']);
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
