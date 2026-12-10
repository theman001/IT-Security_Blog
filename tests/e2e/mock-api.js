import { readFileSync } from 'node:fs';

export const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/api/${name}.json`, import.meta.url), 'utf8')).items;

/**
 * Mock GET /api/posts like the real endpoint: filter by ?section, cut to ?limit, newest first as given; ?cursor is an offset.
 * `fail` = sections whose request answers 500 ('all' = the unfiltered recent request).
 * Also answers GET /api/categories with the deep fixture (the home sidebar); a later page.route overrides it.
 */
export async function mockPosts(page, items, { fail = [] } = {}) {
  const calls = [];
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: fixture('categories-deep') }) }));
  await page.route('**/api/posts?*', (route) => {
    const q = new URL(route.request().url()).searchParams;
    calls.push(Object.fromEntries(q));
    if (fail.includes(q.get('section') ?? 'all')) {
      return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"internal","message":"x"}}' });
    }
    const all = items.filter((p) => !q.get('section') || p.section === q.get('section'));
    const from = Number(q.get('cursor') ?? 0);
    const to = from + Number(q.get('limit') ?? 20);
    const body = { items: all.slice(from, to), nextCursor: to < all.length ? String(to) : null };
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  return calls;
}

const FILL = Array.from({ length: 14 }, (_, i) => `본문 문단 ${i + 1}번입니다. 읽기 흐름과 스크롤 길이를 만들기 위한 충분히 긴 문장이 이어진다.`).join('\n\n');

/** A post-detail fixture (`GET /api/posts/<slug>` body). `{{FILL}}` in contentMd becomes a tall block of paragraphs. */
export function postFixture(name) {
  const r = JSON.parse(readFileSync(new URL(`../fixtures/api/${name}.json`, import.meta.url), 'utf8'));
  r.post.contentMd = r.post.contentMd.replaceAll('{{FILL}}', FILL);
  return r;
}

/**
 * Mock GET /api/posts/<slug>. `responses` = post-detail bodies keyed by decoded slug (post.slug).
 * Unknown slug -> 404 in the API's error shape; slug starting with `boom` -> 500.
 * Returns the raw (still encoded) request pathnames.
 */
export async function mockPost(page, responses) {
  const bySlug = new Map(responses.map((r) => [r.post.slug, r]));
  const calls = [];
  // post-page sidebar (GET /api/nav): the deep category fixture + the served posts + a few fixed ones, all sections
  await page.route('**/api/nav', (route) => {
    const posts = [...bySlug.values()].map((r) => ({ slug: r.post.slug, title: r.post.title }));
    for (const p of [{ slug: 'tech/security/reversing/r1', title: '리버싱 글 1' }, { slug: 'tech/security/web/w1', title: '웹 글 <1>' }, { slug: 'trends/t1', title: '동향 글 1' }, { slug: 'essays/e1', title: '사유 글 1' }]) {
      if (!posts.some((x) => x.slug === p.slug)) posts.push(p);
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ categories: fixture('categories-deep'), posts }) });
  });
  await page.route('**/api/posts/**', (route) => {
    const { pathname } = new URL(route.request().url());
    calls.push(pathname);
    const slug = pathname.slice('/api/posts/'.length).split('/').map(decodeURIComponent).join('/');
    const hit = bySlug.get(slug);
    if (slug.startsWith('boom')) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"internal","message":"x"}}' });
    if (!hit) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"code":"not_found","message":"Post not found"}}' });
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(hit) });
  });
  return calls;
}

const readJson = (name) => JSON.parse(readFileSync(new URL(`../fixtures/api/${name}.json`, import.meta.url), 'utf8'));
const NOT_FOUND = '{"error":{"code":"not_found","message":"Not found"}}';

/**
 * Mock GET /api/briefings (list, cut to ?limit) and /api/briefings/<date|latest>.
 * prev = the next older date in the list, next = the next newer one. A date outside the list -> 404 (so is latest when `empty`); `fail` -> 500.
 * `content` overrides the fixture body markdown. Returns the request pathnames of the detail calls.
 */
export async function mockBriefings(page, { fail = false, empty = false, content } = {}) {
  const dates = empty ? [] : fixture('briefings').map((d) => d.date);
  const body = content ?? readJson('briefing-detail').content;
  const calls = [];
  const json = (route, status, data) => route.fulfill({ status, contentType: 'application/json', body: typeof data === 'string' ? data : JSON.stringify(data) });
  await page.route('**/api/briefings{,?*}', (route) => {
    if (fail) return json(route, 500, '{"error":{"code":"internal","message":"x"}}');
    const limit = Number(new URL(route.request().url()).searchParams.get('limit') ?? dates.length);
    return json(route, 200, { items: dates.slice(0, limit).map((date) => ({ date })) });
  });
  await page.route('**/api/briefings/**', (route) => {
    const { pathname } = new URL(route.request().url());
    calls.push(pathname);
    if (fail) return json(route, 500, '{"error":{"code":"internal","message":"x"}}');
    const arg = pathname.slice('/api/briefings/'.length);
    const date = arg === 'latest' ? dates[0] : arg;
    const i = dates.indexOf(date);
    if (i < 0) return json(route, 404, NOT_FOUND);
    return json(route, 200, { date, content: body, prev: dates[i + 1] ?? null, next: dates[i - 1] ?? null });
  });
  return calls;
}

/** Everything the site needs for a whole-site walk (a11y / screenshots): lists, categories, tech + essay posts, and the home lead essay's slug. */
export async function mockSite(page) {
  const posts = fixture('posts-normal');
  const lead = posts.find((p) => p.section === 'essays');
  const essay = postFixture('post-essay');
  const tech = postFixture('post-tech');
  await mockPosts(page, posts);
  await mockPost(page, [tech, essay, { ...essay, post: { ...essay.post, slug: lead.slug, title: lead.title } }]);
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: fixture('categories-deep') }) }));
  await mockBriefings(page);
  return { posts, lead, tech, essay };
}

export const postHref = (slug) => `/posts/${slug.split('/').map(encodeURIComponent).join('/')}`;

/**
 * Stand in for the edge: put `<script type="application/json" id=...>` before `</main>` of the document served at `path`.
 * `<` is escaped like the edge's inlineData, so a `</script>` in a title cannot end the element.
 */
export async function injectInline(page, path, id, data) {
  await page.route((url) => url.pathname === path, async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const res = await route.fetch();
    const tag = `<script type="application/json" id="${id}">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
    return route.fulfill({ response: res, body: (await res.text()).replace('</main>', `${tag}</main>`) });
  });
}
