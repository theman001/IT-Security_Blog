import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, getPosts, getPost, getCategories, getCategoryPosts } from '../../src/lib/api.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
// Records the requests, except /api/categories: getPost asks for it alongside the post (the crumb's names); `cats.n` counts those.
const cats = { n: 0 };
function stub(res) {
  const calls = [];
  cats.n = 0;
  globalThis.fetch = async (url) => (String(url) === '/api/categories' ? cats.n++ : calls.push(String(url)), res.clone());
  return calls;
}

test('getPost encodes each slug segment, keeps slashes', async () => {
  const calls = stub(json({ post: {} }));
  await getPost('Security/Hack & 한글/a:b');
  assert.equal(calls[0], `/api/posts/Security/${encodeURIComponent('Hack & 한글')}/${encodeURIComponent('a:b')}`);
});
test('getCategoryPosts encodes segments and appends /posts', async () => {
  const calls = stub(json({}));
  await getCategoryPosts('tech/a b');
  assert.equal(calls[0], '/api/categories/tech/a%20b/posts');
});
test('getPosts skips empty/undefined params', async () => {
  const calls = stub(json({ items: [] }));
  await getPosts({ section: 'tech', category: '', cursor: undefined, limit: 20 });
  assert.equal(calls[0], '/api/posts?section=tech&limit=20');
  await getPosts();
  assert.equal(calls[1], '/api/posts');
});
test('getCategories hits /api/categories', async () => {
  const calls = stub(json({ items: [] }));
  assert.deepEqual(await getCategories(), { items: [] });
  assert.deepEqual([calls, cats.n], [[], 1]);
});
test('non-2xx -> ApiError with server code/message', async () => {
  stub(json({ error: { code: 'not_found', message: 'Post not found' } }, 404));
  await assert.rejects(getPost('x'), (e) => e instanceof ApiError && e.status === 404 && e.code === 'not_found' && e.message === 'Post not found');
});
test('non-2xx without JSON body -> ApiError with fallback', async () => {
  stub(new Response('<html>bad gateway</html>', { status: 502 }));
  await assert.rejects(getCategories(), (e) => e instanceof ApiError && e.status === 502 && e.code === 'http_error' && e.message === 'HTTP 502');
});
test('. and .. segments -> 404 ApiError without a network request', async () => {
  const calls = stub(json({}));
  for (const fn of [() => getPost('tech/../x'), () => getPost('..'), () => getPost('./a'), () => getCategoryPosts('tech/..')]) {
    await assert.rejects(fn(), (e) => e instanceof ApiError && e.status === 404 && e.code === 'not_found');
  }
  assert.deepEqual(calls, []);
  await getPost('a/..b/c.d'); // dots inside a segment are fine
  assert.equal(calls.length, 1);
  assert.equal(cats.n, 1); // the categories for the crumb, in parallel
});
test('getPost: a failed categories request leaves the post, with categories null', async () => {
  globalThis.fetch = async (url) => (String(url) === '/api/categories' ? json({ error: {} }, 500) : json({ post: { slug: 'a' } }));
  const data = await getPost('a');
  assert.equal(data.post.slug, 'a');
  assert.equal(data.categories, null);
});
test('200 with non-JSON body -> ApiError bad_response', async () => {
  stub(new Response('<html>captive portal</html>', { status: 200 }));
  await assert.rejects(getCategories(), (e) => e instanceof ApiError && e.status === 200 && e.code === 'bad_response' && e.message === 'Invalid response');
});

test('getPost uses the inlined edge payload only on the initial navigation (slug must match), never later', async () => {
  const el = (text) => ({ textContent: text, removed: false, remove() { this.removed = true; } });
  const boot = async (node, doc = { getElementById: (id) => (id === 'post-data' ? node : null) }) => {
    globalThis.document = doc; // the payload is captured when the module boots
    return import(`../../src/lib/api.js?boot=${Math.random()}`);
  };
  try {
    let node = el(JSON.stringify({ post: { slug: 'tech/a' } }));
    let calls = stub(json({ post: { slug: 'tech/b' } }));
    let api = await boot(node);
    assert.equal((await api.getPost('tech/a')).post.slug, 'tech/a');
    assert.equal(node.removed, true);
    assert.equal(calls.length + cats.n, 0); // the payload carries the categories too
    // a later navigation: an element with the same id (e.g. from a post body) is never read
    globalThis.document = { getElementById: () => el(JSON.stringify({ post: { slug: 'tech/c' } })) };
    assert.equal((await api.getPost('tech/c')).post.slug, 'tech/b');
    assert.equal(calls.length, 1);

    node = el(JSON.stringify({ post: { slug: 'tech/a' } })); // first navigation to another slug -> network, payload dropped
    calls = stub(json({ post: { slug: 'tech/b' } }));
    api = await boot(node);
    assert.equal((await api.getPost('tech/b')).post.slug, 'tech/b');
    assert.equal(node.removed, true);
    assert.equal((await api.getPost('tech/a')).post.slug, 'tech/b'); // not served from the stale payload either
    assert.equal(calls.length, 2);

    api = await boot(el('{broken')); // bad JSON -> network
    calls = stub(json({ post: { slug: 'tech/c' } }));
    await api.getPost('tech/c');
    assert.equal(calls.length, 1);
  } finally {
    delete globalThis.document;
  }
});

test('getBriefings / getBriefing URLs; invalid date -> 404 without a request', async () => {
  const api = await import(`../../src/lib/api.js?boot=${Math.random()}`);
  const calls = stub(json({ items: [] }));
  await api.getBriefings({ limit: 1 });
  await api.getBriefings();
  await api.getBriefing(null);
  await api.getBriefing('2026-12-01');
  assert.deepEqual(calls, ['/api/briefings?limit=1', '/api/briefings', '/api/briefings/latest', '/api/briefings/2026-12-01']);
  for (const d of ['..', '2026-02-30', 'latest', '']) {
    await assert.rejects(api.getBriefing(d), (e) => e instanceof api.ApiError && e.status === 404 && e.code === 'not_found');
  }
  assert.equal(calls.length, 4);
});

test('getBriefing uses the inlined #briefing-data once (null or same date), then removes it', async () => {
  const el = (text) => ({ textContent: text, removed: false, remove() { this.removed = true; } });
  const boot = async (node) => {
    globalThis.document = { getElementById: (id) => (id === 'briefing-data' ? node : null) };
    return import(`../../src/lib/api.js?boot=${Math.random()}`);
  };
  const payload = JSON.stringify({ date: '2026-12-02', content: 'x', prev: null, next: null });
  try {
    for (const arg of [null, '2026-12-02']) {
      const node = el(payload);
      const calls = stub(json({ date: '2026-12-01' }));
      const api = await boot(node);
      assert.equal((await api.getBriefing(arg)).date, '2026-12-02');
      assert.equal(node.removed, true);
      assert.equal(calls.length, 0);
      assert.equal((await api.getBriefing(arg)).date, '2026-12-01'); // second call -> network
      assert.equal(calls.length, 1);
    }
    const node = el(payload);
    const calls = stub(json({ date: '2026-12-01' }));
    const api = await boot(node);
    assert.equal((await api.getBriefing('2026-12-01')).date, '2026-12-01'); // other date -> network, payload dropped
    assert.equal(node.removed, true);
    assert.equal((await api.getBriefing(null)).date, '2026-12-01');
    assert.equal(calls.length, 2);
    const bad = await boot(el('{broken'));
    await bad.getBriefing(null);
    assert.equal(calls.length, 3);
  } finally {
    delete globalThis.document;
  }
});
