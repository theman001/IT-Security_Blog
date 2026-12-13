import { mkdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { fixture, injectInline } from './mock-api.js';

const deep = fixture('categories-deep');
const shallow = fixture('categories-shallow');
const xssCats = fixture('categories-xss');

const post = (i, categoryPath, over = {}) => ({
  id: i,
  title: `글 ${i}`,
  slug: `${categoryPath}/p${i}`,
  date: '2026-11-20',
  section: categoryPath.split('/')[0],
  readingMinutes: 3,
  excerpt: `요약 ${i}`,
  categoryId: 1,
  categoryName: categoryPath.split('/').pop(),
  categoryPath,
  tags: ['태그'],
  authorType: 'admin',
  ...over,
});
const many = (n, path, start = 1) => Array.from({ length: n }, (_, i) => post(start + i, path));
const deepPosts = [...many(25, 'tech/security/reversing'), ...many(1, 'tech/security/web', 100), ...many(1, 'tech/security', 200), ...many(2, 'trends', 300)];

/** Mock /api/categories and /api/posts (category filter incl. descendants, cursor = offset). */
async function mockList(page, cats, posts, { failMoreOnce = false } = {}) {
  const calls = [];
  let failed = false;
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: cats }) }));
  await page.route('**/api/posts?*', (r) => {
    const q = new URL(r.request().url()).searchParams;
    calls.push(Object.fromEntries(q));
    if (failMoreOnce && q.get('cursor') && !failed) {
      failed = true;
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"internal","message":"x"}}' });
    }
    const c = q.get('category');
    const all = posts.filter((p) => !c || p.categoryPath === c || p.categoryPath.startsWith(`${c}/`));
    const at = Number(q.get('cursor') ?? 0);
    const limit = Number(q.get('limit') ?? 20);
    const items = all.slice(at, at + limit);
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items, nextCursor: at + limit < all.length ? String(at + limit) : null }) });
  });
  return calls;
}

test('section page: header, description, N POSTS, rows', async ({ page }) => {
  const calls = await mockList(page, deep, deepPosts);
  await page.goto('/tech');
  await expect(page.locator('h1')).toHaveText('기술');
  await expect(page.locator('.list-desc')).not.toBeEmpty();
  await expect(page.locator('h2.list-posts')).toHaveText('27 POSTS');
  await expect(page.locator('.list-count')).toHaveCount(0); // "N개의 글" is gone (시안 A)
  await expect(page.locator('.post-entry')).toHaveCount(20);
  expect(await page.title()).toBe('기술 - TheMan의 Patch Notes');
  expect(calls[0]).toEqual({ category: 'tech', limit: '20' });
  await page.goto('/trends');
  await expect(page.locator('h1')).toHaveText('동향');
  await expect(page.locator('.post-entry')).toHaveCount(2);
  await page.goto('/essays');
  await expect(page.locator('h1')).toHaveText('사유');
  await expect(page.locator('.list-empty')).toHaveText('아직 글이 없습니다. 홈으로');
  await expect(page.locator('.list-empty a')).toHaveAttribute('href', '/');
  await expect(page.locator('.list-more__btn')).toHaveCount(0);
});

test('chips: direct children with counts, 전체 active; click navigates and loads that category', async ({ page }) => {
  const calls = await mockList(page, deep, deepPosts);
  await page.goto('/tech');
  const chips = page.locator('.chips .chip');
  await expect(chips).toHaveText(['전체 27', '보안 27', '인프라 0']); // name + count
  await expect(chips.first()).toHaveAttribute('aria-current', 'page');
  await expect(chips.nth(1)).not.toHaveAttribute('aria-current', 'page');
  await expect(chips.nth(1)).toHaveAttribute('href', '/categories/tech/security');
  await chips.nth(1).click();
  await expect(page).toHaveURL(/\/categories\/tech\/security$/);
  await expect(page.locator('h1')).toHaveText('보안');
  await expect(page.locator('.list-posts')).toHaveText('27 POSTS');
  expect(calls.at(-1)).toEqual({ category: 'tech/security', limit: '20' });
  await expect(page.locator('.crumbs a')).toHaveText(['tech', 'security']); // the English path (upper case in CSS), every segment a link
  await expect(page.locator('.crumbs [aria-current="page"]')).toHaveText('security');
  await expect(page.locator('.crumbs a').first()).toHaveCSS('text-transform', 'uppercase');
  expect(await page.title()).toBe('보안 (기술) - TheMan의 Patch Notes'); // same as the edge <title>
  await expect(page.locator('.list-desc')).toHaveText('보안 분석과 실습 기록'); // _category.md description
  await expect(page.locator('.chips .chip')).toHaveText(['전체 27', '리버싱 25', '웹 1']);
  // leaf category: no chips
  await page.locator('.chips .chip').nth(1).click();
  await expect(page.locator('h1')).toHaveText('리버싱');
  await expect(page.locator('.crumbs li')).toHaveText(['tech', 'security', 'reversing']);
  expect(await page.title()).toBe('리버싱 (기술 › 보안) - TheMan의 Patch Notes');
  await expect(page.locator('.crumbs a').nth(1)).toHaveAttribute('href', '/categories/tech/security');
  await expect(page.locator('.chips')).toHaveCount(0);
  await expect(page.locator('.list-desc')).toHaveCount(0); // no description: no empty line
});

test('tree: shown for a 3-level section with ancestors open and current marked; not for a section without subcategories', async ({ page }) => {
  await mockList(page, deep, deepPosts);
  await page.goto('/categories/tech/security/reversing');
  const tree = page.locator('.cat-tree');
  await expect(tree).toBeVisible();
  await expect(tree.locator('a[aria-current="page"]')).toHaveText(/리버싱/);
  await expect(tree.locator('a[aria-current="page"]')).toBeVisible();
  await expect(tree.locator('ul ul')).toHaveCount(1); // tech's children, and inside them tech/security's (reversing is a leaf)
  await expect(tree.getByRole('link', { name: /^웹/ })).toBeVisible(); // sibling shown inside open ancestor
  await expect(tree.locator('a[aria-current="page"]')).toHaveCSS('font-weight', '700');
  await page.goto('/trends');
  await expect(page.locator('.cat-tree')).toHaveCount(0); // trends has no subcategory in this fixture
  // navigate via tree
  await page.goto('/tech');
  await expect(page.locator('.cat-tree ul ul')).toHaveCount(0); // nothing below the top level is open on the section page
  await page.locator('.cat-link', { hasText: '보안' }).click();
  await expect(page.locator('h1')).toHaveText('보안');
});

test('tree also shows for a 2-level section (like trends) so all sections with subcategories look the same', async ({ page }) => {
  await mockList(page, shallow, many(3, 'tech/security'));
  await page.goto('/tech');
  await expect(page.locator('.chips .chip')).toHaveCount(2);
  await expect(page.locator('.list-page--tree .cat-tree')).toBeVisible();
  await expect(page.locator('.cat-tree a', { hasText: '보안' })).toBeVisible();
  await page.goto('/categories/tech/security');
  await expect(page.locator('.post-entry')).toHaveCount(3);
  await expect(page.locator('.cat-tree a[aria-current="page"]')).toHaveText(/보안/);
  await page.goto('/essays'); // no subcategory: no tree, single column
  await expect(page.locator('h1')).toHaveText('사유');
  await expect(page.locator('.cat-tree')).toHaveCount(0);
  await expect(page.locator('.list-page--tree')).toHaveCount(0);
});

test('tree is a sidebar above 860px and hidden at 860px and below (the chips stay)', async ({ page }) => {
  await mockList(page, deep, deepPosts);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tech');
  await expect(page.locator('.cat-side')).toBeVisible();
  await expect(page.locator('.cat-side__label')).toHaveText('CATEGORIES');
  await expect(page.locator('.cat-tree > .cat-link')).toHaveText('전체 기술 27');
  const [side, main] = await Promise.all([page.locator('.cat-side').boundingBox(), page.locator('.list-main').boundingBox()]);
  expect(Math.round(side.width)).toBe(240);
  expect(Math.round(main.x - side.x - side.width)).toBe(40);
  await page.setViewportSize({ width: 860, height: 800 });
  await expect(page.locator('.cat-side')).toBeHidden();
  await expect(page.locator('.chips .chip').first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.cat-side')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('list entries: section tag, Korean category path, MM.DD + weekday and minutes', async ({ page }) => {
  await mockList(page, deep, [post(1, 'tech/security/reversing', { date: '2026-01-05', categoryName: '리버싱', readingMinutes: 7 })]);
  await page.goto('/tech');
  const meta = page.locator('.post-entry__meta');
  await expect(meta).toHaveText('기술 보안 › 리버싱 01.05 월 7분');
  await expect(meta.locator('time')).toHaveAttribute('datetime', '2026-01-05');
  await expect(meta.locator('time')).toHaveCSS('font-family', /^"JetBrains Mono"/);
  await expect(page.locator('.list-posts')).toHaveText('27 POSTS'); // the category's count (singular: unit test)
  await expect(page.locator('.list-end')).toHaveText('이 목록의 마지막 글이에요.');
});

test('더 보기 loads the next page with nextCursor, then disappears; focus moves to first new row', async ({ page }) => {
  const calls = await mockList(page, deep, deepPosts);
  await page.goto('/categories/tech/security/reversing');
  await expect(page.locator('.post-entry')).toHaveCount(20);
  const more = page.getByRole('link', { name: '더 보기' });
  let release;
  const gate = new Promise((r) => { release = r; });
  await page.route('**/api/posts?*', async (r) => { await gate; await r.fallback(); });
  await more.click();
  await expect(more).toHaveAttribute('aria-busy', 'true'); // while it loads: a turning ring after the label
  expect(await more.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe('spin');
  release();
  await expect(page.locator('.post-entry')).toHaveCount(25);
  expect(calls.at(-1)).toEqual({ category: 'tech/security/reversing', limit: '20', cursor: '20' });
  await expect(page.locator('.list-more__btn')).toHaveCount(0);
  await expect(page.locator('.list-end')).toHaveText('이 목록의 마지막 글이에요.');
  await expect(page.locator('.post-entry').nth(20).locator('a')).toBeFocused();
});

test('더 보기 is a crawlable link to ?cursor= of the current list', async ({ page }) => {
  await mockList(page, deep, deepPosts);
  await page.goto('/categories/tech/security/reversing');
  const more = page.getByRole('link', { name: '더 보기' });
  await expect(more).toHaveAttribute('href', '/categories/tech/security/reversing?cursor=20');
  await expect(more).not.toHaveAttribute('data-link');
});

test('landing on ?cursor= lists the posts after it and keeps paging', async ({ page }) => {
  const calls = await mockList(page, deep, many(45, 'tech/security/reversing'));
  await page.goto('/categories/tech/security/reversing?cursor=20');
  await expect(page.locator('.post-entry')).toHaveCount(20);
  await expect(page.locator('.post-entry').first()).toContainText('글 21');
  expect(calls[0]).toEqual({ category: 'tech/security/reversing', limit: '20', cursor: '20' });
  const more = page.getByRole('link', { name: '더 보기' });
  await expect(more).toHaveAttribute('href', '/categories/tech/security/reversing?cursor=40');
  await more.click();
  await expect(page.locator('.post-entry')).toHaveCount(25);
  expect(calls.at(-1)).toEqual({ category: 'tech/security/reversing', limit: '20', cursor: '40' });
  await expect(page.locator('.list-more__btn')).toHaveCount(0);
});

test('a modified click on 더 보기 is left to the browser (no in-page load)', async ({ page }) => {
  const calls = await mockList(page, deep, deepPosts);
  await page.goto('/categories/tech/security/reversing');
  await expect(page.locator('.post-entry')).toHaveCount(20);
  await page.getByRole('link', { name: '더 보기' }).click({ modifiers: ['Control'] });
  await page.waitForTimeout(300);
  await expect(page.locator('.post-entry')).toHaveCount(20);
  expect(calls.some((c) => c.cursor)).toBe(false);
});

test('a malformed ?cursor= (API 400) shows the not-found view', async ({ page }) => {
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: deep }) }));
  await page.route('**/api/posts?*', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":{"code":"bad_request","message":"Invalid cursor"}}' }));
  await page.goto('/categories/tech/security/reversing?cursor=bad');
  await expect(page.locator('#main')).toContainText('페이지를 찾을 수 없습니다');
  await expect(page.locator('.list-rows')).toHaveCount(0);
});

test('a cursor page with no rows (past the end) shows the not-found view', async ({ page }) => {
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: deep }) }));
  await page.route('**/api/posts?*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.goto('/categories/tech/security/reversing?cursor=999');
  await expect(page.locator('#main')).toContainText('페이지를 찾을 수 없습니다');
  await expect(page.locator('.list-rows')).toHaveCount(0);
});

test('an empty ?cursor= shows the not-found view without fetching', async ({ page }) => {
  const calls = await mockList(page, deep, deepPosts);
  await page.goto('/tech?cursor=');
  await expect(page.locator('#main')).toContainText('페이지를 찾을 수 없습니다');
  await expect(page.locator('.list-rows')).toHaveCount(0);
  expect(calls.filter((c) => c.category)).toEqual([]); // no list fetch (other calls are the shell's)
});

test('더 보기 failure shows an inline error and retries', async ({ page }) => {
  await mockList(page, deep, deepPosts, { failMoreOnce: true });
  await page.goto('/categories/tech/security/reversing');
  await page.getByRole('link', { name: '더 보기' }).click();
  await expect(page.locator('.list-error')).toBeVisible();
  await expect(page.locator('.post-entry')).toHaveCount(20);
  const retry = page.getByRole('link', { name: '다시 시도' });
  await expect(retry).not.toHaveAttribute('aria-disabled', 'true');
  await expect(retry).not.toHaveAttribute('aria-busy', 'true');
  await retry.click();
  await expect(page.locator('.post-entry')).toHaveCount(25);
  await expect(page.locator('.list-error')).toHaveCount(0);
});

test('더 보기 retry that succeeds with more pages left restores the "더 보기" label', async ({ page }) => {
  const more = many(45, 'tech/security/reversing');
  await mockList(page, deep, more, { failMoreOnce: true });
  await page.goto('/categories/tech/security/reversing');
  await page.getByRole('link', { name: '더 보기' }).click();
  await expect(page.getByRole('link', { name: '다시 시도' })).toBeVisible();
  await page.getByRole('link', { name: '다시 시도' }).click();
  await expect(page.locator('.post-entry')).toHaveCount(40);
  await expect(page.getByRole('link', { name: '더 보기' })).toBeVisible();
  await expect(page.getByRole('link', { name: '다시 시도' })).toHaveCount(0);
});

test('empty category: one sentence with a home link', async ({ page }) => {
  await mockList(page, deep, deepPosts);
  await page.goto('/categories/tech/infra');
  await expect(page.locator('.post-entry')).toHaveCount(0);
  await expect(page.locator('.list-empty')).toHaveText('아직 글이 없습니다. 홈으로');
});

test('section without a DB row still renders its static header and empty state', async ({ page }) => {
  await mockList(page, deep.filter((c) => c.path !== 'essays'), deepPosts);
  await page.goto('/essays');
  await expect(page.locator('h1')).toHaveText('사유');
  await expect(page.locator('.list-desc')).not.toBeEmpty();
  await expect(page.locator('.list-posts')).toHaveText('0 POSTS');
  await expect(page.locator('.list-empty')).toHaveText('아직 글이 없습니다. 홈으로');
  expect(await page.title()).toBe('사유 - TheMan의 Patch Notes');
});

test('section root row missing but deeper categories exist: header, crumb, chips and tree survive', async ({ page }) => {
  await mockList(page, deep.filter((c) => c.path !== 'tech'), deepPosts);
  await page.goto('/tech');
  await expect(page.locator('h1')).toHaveText('기술');
  await expect(page.locator('.list-posts')).toHaveText('27 POSTS');
  await expect(page.locator('.chips .chip')).toHaveText(['전체 27', '보안 27', '인프라 0']);
  await expect(page.locator('.post-entry')).toHaveCount(20);
  await page.goto('/categories/tech/security/reversing');
  await expect(page.locator('.crumbs li')).toHaveText(['tech', 'security', 'reversing']);
  await expect(page.locator('.crumbs a').first()).toHaveAttribute('href', '/tech');
  await expect(page.locator('.cat-tree')).toBeVisible();
  await expect(page.locator('.cat-tree > .cat-link')).toContainText('전체 기술');
  await expect(page.locator('.cat-tree a[aria-current="page"]')).toHaveText(/리버싱/);
  await page.goto('/categories/tech/nope');
  await expect(page.locator('#main')).toContainText('페이지를 찾을 수 없습니다');
});

test('unknown category or section -> 페이지를 찾을 수 없습니다 with title', async ({ page }) => {
  await mockList(page, deep, deepPosts);
  for (const url of ['/categories/tech/nope', '/categories/other/x', '/categories/tech/security/reversing/deeper', '/categories/constructor/x', '/categories/__proto__/x', '/categories/toString']) {
    await page.goto(url);
    await expect(page.locator('#main')).toContainText('페이지를 찾을 수 없습니다');
    expect(await page.title()).toBe('페이지를 찾을 수 없습니다 - TheMan의 Patch Notes');
    await expect(page.locator('.list-rows')).toHaveCount(0);
  }
});

test('XSS strings render as text only', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (d) => (dialogs++, d.dismiss()));
  const bad = [
    post(1, 'tech/<img src=x onerror=alert(1)>', { title: '<script>alert(1)</script>', tags: ['"><svg onload=alert(1)>'], excerpt: '<b>x</b>', categoryName: '<i>c</i>' }),
  ];
  await mockList(page, xssCats, bad);
  await page.goto('/tech');
  await expect(page.locator('.chips .chip').nth(1)).toHaveText('<img src=x onerror=alert(1)> 1');
  await page.locator('.chips .chip').nth(1).click();
  await expect(page.locator('h1')).toHaveText('<img src=x onerror=alert(1)>');
  await expect(page.locator('.post-entry__link')).toHaveText('<script>alert(1)</script>');
  await expect(page.locator('.post-entry__cat')).toHaveText('<img src=x onerror=alert(1)>'); // the name from the categories list
  await expect(page.locator('.post-entry')).not.toContainText('#'); // no tags on list entries
  await expect(page.locator('#main img, #main svg, #main b, #main script')).toHaveCount(0);
  await expect(page.locator('.crumbs li')).toHaveText(['tech', '<img src=x onerror=alert(1)>']);
  expect(dialogs).toBe(0);
});

test('a path with spaces, &, : and Korean round-trips href -> request', async ({ page }) => {
  const path = 'tech/인프라 & ops:aws';
  const calls = await mockList(page, xssCats, [post(1, path, { title: '클라우드 글' })]);
  await page.goto('/tech');
  const chip = page.locator('.chips .chip').nth(2);
  await expect(chip).toHaveAttribute('href', '/categories/tech/%EC%9D%B8%ED%94%84%EB%9D%BC%20%26%20ops%3Aaws');
  await chip.click();
  await expect(page.locator('h1')).toHaveText('인프라 & ops:aws');
  await expect(page.locator('.post-entry')).toHaveCount(1);
  expect(calls.at(-1).category).toBe(path);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('인프라 & ops:aws');
  expect(calls.at(-1).category).toBe(path);
});

test('screenshots for review', async ({ page }) => {
  test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to write .superpowers/screens/*.png');
  mkdirSync('.superpowers/screens', { recursive: true });
  await mockList(page, deep, deepPosts);
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, url] of [['section', '/tech'], ['category-tree', '/categories/tech/security/reversing']]) {
      await page.goto(url);
      await expect(page.locator('h1')).toBeVisible();
      await page.screenshot({ path: `.superpowers/screens/list-${name}-${w}.png`, fullPage: true });
    }
  }
});

test('list: inline #list-data for the same path is used once; another path ignores it', async ({ page }) => {
  const api = [];
  page.on('request', (r) => new URL(r.url()).pathname.startsWith('/api/') && api.push(new URL(r.url()).pathname + new URL(r.url()).search));
  const items = many(3, 'tech/security');
  const inline = { path: 'tech', cursor: null, categories: deep, posts: { items, nextCursor: null } };
  await mockList(page, deep, deepPosts);
  await injectInline(page, '/tech', 'list-data', inline);
  await injectInline(page, '/trends', 'list-data', inline);
  await page.goto('/tech');
  await expect(page.locator('.list-rows > *')).toHaveCount(3);
  expect(api).toEqual([]);
  await page.goto('/trends');
  await expect(page.locator('.list-rows > *')).toHaveCount(2); // the two trends posts from the API, not the inlined tech rows
  expect(api).toContain('/api/posts?category=trends&limit=20');
});

test('list: inline data with "</script>" inside a title renders as text', async ({ page }) => {
  const evil = 'x</script><img src=x onerror=alert(1)>';
  await injectInline(page, '/tech', 'list-data', {
    path: 'tech',
    cursor: null,
    categories: deep,
    posts: { items: [post(1, 'tech/security', { title: evil })], nextCursor: null },
  });
  await page.goto('/tech');
  await expect(page.locator('.list-rows')).toContainText(evil);
  await expect(page.locator('main img')).toHaveCount(0);
});

test('list: the inline payload is used once; coming back to the same path in-app fetches', async ({ page }) => {
  const calls = await mockList(page, deep, deepPosts);
  await injectInline(page, '/tech', 'list-data', { path: 'tech', cursor: null, categories: deep, posts: { items: many(3, 'tech/security'), nextCursor: null } });
  await page.goto('/tech');
  await expect(page.locator('.list-rows > *')).toHaveCount(3);
  expect(calls).toEqual([]);
  await page.locator('.site-header a[href="/trends"][data-link]').click();
  await expect(page.locator('.list-rows > *')).toHaveCount(2);
  await page.locator('.site-header a[href="/tech"][data-link]').click();
  await expect(page.locator('.list-rows > *')).toHaveCount(20); // fetched, not the 3 inlined rows
  expect(calls).toEqual([{ category: 'trends', limit: '20' }, { category: 'tech', limit: '20' }]);
});

test('list: inline data only counts for the same cursor', async ({ page }) => {
  const calls = await mockList(page, deep, deepPosts);
  const inline = (cursor) => ({ path: 'tech', cursor, categories: deep, posts: { items: many(3, 'tech/security'), nextCursor: null } });
  await injectInline(page, '/tech', 'list-data', inline(null));
  await page.goto('/tech?cursor=20'); // inline has no cursor -> fetch with cursor
  await expect(page.locator('.list-rows > *')).toHaveCount(7);
  expect(calls).toEqual([{ category: 'tech', limit: '20', cursor: '20' }]);
  calls.length = 0;
  await injectInline(page, '/tech', 'list-data', inline('20'));
  await page.goto('/tech'); // inline is for ?cursor=20 -> fetch the first page
  await expect(page.locator('.list-rows > *')).toHaveCount(20);
  expect(calls).toEqual([{ category: 'tech', limit: '20' }]);
});
