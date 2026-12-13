import { test, expect } from '@playwright/test';
import { fixture, mockPosts, mockBriefings, injectInline } from './mock-api.js';

const normal = fixture('posts-normal'); // 11 posts, one per day, newest first
const lead = normal.find((p) => p.section === 'essays'); // newest essay = the featured one
const feed = (page) => page.locator('.home-feed__list');
const entries = (page) => feed(page).locator('.post-entry');
const tab = (page, key) => page.locator(`.home-tab[data-tab="${key}"]`);
/** `n` posts, sections in turn: one on 11-28, then two per day (posts 19 and 20 share a day). */
const many = (n) =>
  Array.from({ length: n }, (_, i) => {
    const section = ['tech', 'trends', 'essays'][i % 3];
    const day = String(28 - Math.floor((i + 1) / 2)).padStart(2, '0');
    return { ...normal[0], id: 1000 + i, slug: `${section}/x/p${i}`, title: `글 ${i}`, section, date: `2026-11-${day}`, categoryPath: `${section}/x`, categoryName: `카테고리 ${section}` };
  });

// the home page always asks for the latest briefing; tests that care re-register (the most recent route wins)
test.beforeEach(({ page }) => mockBriefings(page));

test('title is exactly the site name; h1 shows only the tagline, the site name stays in its text', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  await expect(page.locator('.home-feature')).toBeVisible();
  expect(await page.title()).toBe('TheMan의 Patch Notes - IT Security Blog');
  const h1 = page.locator('#main h1');
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText('TheMan의 Patch Notes: 기술을 읽고, 생각을 적는다');
  expect(await h1.locator('.home-sr').evaluate((el) => el.getBoundingClientRect().width)).toBe(0); // the site name is not shown
  await expect(page.locator('.home-hero__intro')).toHaveText(/^IT·AI·보안의 새 소식과 기술을 직접 확인해 기록하고/);
});

test('requests: four 20-post lists, the latest briefing and the categories', async ({ page }) => {
  const calls = await mockPosts(page, normal);
  const other = [];
  page.on('request', (r) => /\/api\/(briefings|categories)/.test(r.url()) && other.push(new URL(r.url()).pathname + new URL(r.url()).search));
  await page.goto('/');
  await expect(entries(page)).toHaveCount(11);
  expect(calls).toHaveLength(4);
  expect(calls).toEqual(
    expect.arrayContaining([{ section: 'essays', limit: '20' }, { limit: '20' }, { section: 'tech', limit: '20' }, { section: 'trends', limit: '20' }]),
  );
  expect(other.sort()).toEqual(['/api/briefings?limit=1', '/api/categories']);
});

test('featured essay: the newest essay with section tag, badge, date · minutes, excerpt and a read link', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  const box = page.locator('.home-feature');
  await expect(box.locator('h2.home-feature__title')).toHaveText(lead.title);
  await expect(box.locator('.home-feature__title a')).toHaveAttribute('href', `/posts/${lead.slug}`);
  await expect(box.locator('.sec-tag')).toHaveText('사유');
  await expect(box.locator('.home-feature__badge')).toHaveText('대표 글');
  await expect(box.locator('.home-feature__date')).toHaveText(`11.26 · ${lead.readingMinutes}분`);
  await expect(box).toContainText(lead.excerpt);
  await expect(box.getByRole('link', { name: '글 읽기 →' })).toHaveAttribute('href', `/posts/${lead.slug}`);
  // 시안 A: card titles are sans, also for essays (the serif stays on the essay page)
  expect(await box.locator('.home-feature__title').evaluate((el) => getComputedStyle(el).fontFamily)).not.toMatch(/Gowun Batang/);
});

test('feed: every recent post (the featured essay too), grouped by date with MM.DD and weekday', async ({ page }) => {
  const posts = many(6);
  await mockPosts(page, posts);
  await page.goto('/');
  await expect(entries(page)).toHaveCount(6);
  await expect(feed(page).locator('.home-day')).toHaveCount(4);
  const first = feed(page).locator('.home-day').first();
  await expect(first.locator('.home-day__md')).toHaveText('11.28');
  await expect(first.locator('.home-day__dow')).toHaveText('토요일');
  await expect(first.locator('time')).toHaveAttribute('datetime', '2026-11-28');
  await expect(first.locator('.post-entry')).toHaveCount(1);
  await expect(feed(page).locator('.home-day').nth(1).locator('.post-entry')).toHaveCount(2);
  const e = entries(page).first();
  await expect(e.locator('.sec-tag')).toHaveText('기술');
  await expect(e.locator('.post-entry__cat')).toHaveText('카테고리 tech');
  await expect(e.locator('.post-entry__mins')).toHaveText(`${posts[0].readingMinutes}분`);
  await expect(e.locator('h3 a')).toHaveText('글 0');
  await expect(entries(page).nth(2)).toHaveAttribute('data-section', 'essays');
  // date groups off screen skip layout (TBT: the feed is most of the first layout)
  expect(await first.evaluate((el) => getComputedStyle(el).contentVisibility)).toBe('auto');
});

test('a section-root category is not shown as a sub-category', async ({ page }) => {
  await mockPosts(page, [{ ...normal[1], categoryPath: 'tech', categoryName: '기술' }]);
  await page.goto('/');
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page).locator('.post-entry__cat')).toHaveCount(0);
});

test('cards name the category path in Korean from the categories list, else the category alone', async ({ page }) => {
  await mockPosts(page, [
    { ...normal[1], slug: 'tech/security/reversing/a', categoryPath: 'tech/security/reversing', categoryName: '리버싱' },
    { ...normal[1], slug: 'tech/new/b', categoryPath: 'tech/new', categoryName: '새 분류' },
  ]);
  await page.goto('/');
  await expect(entries(page).locator('.post-entry__cat')).toHaveText(['보안 › 리버싱', '새 분류']);
});

test('tabs filter the feed by section; the pressed pill is filled', async ({ page }) => {
  await mockPosts(page, normal);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(entries(page)).toHaveCount(11);
  await expect(tab(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'tech').click();
  await expect(tab(page, 'tech')).toHaveAttribute('aria-pressed', 'true');
  await expect(tab(page, 'all')).toHaveAttribute('aria-pressed', 'false');
  await expect(entries(page)).toHaveCount(4);
  expect(await entries(page).evaluateAll((els) => els.every((el) => el.dataset.section === 'tech'))).toBe(true);
  const fill = (key) => tab(page, key).evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
  const btn = await page.evaluate(() => { const d = document.createElement('div'); d.style.color = 'var(--color-btn)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  await expect.poll(() => fill('tech')).toBe(btn); // after the color transition
  expect(await fill('all')).not.toBe(btn);
  // a 38px pill inside a 44px hit area
  expect(await tab(page, 'tech').evaluate((el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el, '::before').height)])).toEqual([44, 38]);
  await tab(page, 'essays').click();
  await expect(entries(page)).toHaveCount(4);
  await tab(page, 'all').click();
  await expect(entries(page)).toHaveCount(11);
});

test('mobile: no tabs; going narrow resets the feed to 전체', async ({ page }) => {
  await mockPosts(page, normal);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('.home-tabs')).toBeVisible();
  await expect(page.locator('.home-feed__title')).toHaveText('최근 글');
  await tab(page, 'trends').click();
  await expect(entries(page)).toHaveCount(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.home-tabs')).toBeHidden();
  await expect(page.locator('.home-feed__title')).toBeVisible();
  await expect(entries(page)).toHaveCount(11);
  await expect(page.locator('#main')).not.toContainText('20개');
});

test('이전 글 더 보기 appends the next page in place, then says the list ended', async ({ page }) => {
  const posts = many(25);
  const calls = await mockPosts(page, posts);
  // the counts on the button come from the categories (9 tech, 8 trends, 8 essays)
  const root = (section, n) => ({ id: 1, name: section, path: section, parentId: null, depth: 1, postCount: 0, totalPostCount: n, subCategoryCount: 0, section });
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [root('tech', 9), root('trends', 8), root('essays', 8)] }) }));
  await page.goto('/');
  await expect(entries(page)).toHaveCount(20);
  calls.length = 0;
  const btn = page.locator('.home-more__btn');
  await expect(btn).toHaveText('이전 글 더 보기 (5개)');
  await btn.click();
  await expect(entries(page)).toHaveCount(25);
  await expect(page.locator('.home-end')).toHaveText('이 목록의 마지막 글이에요.');
  await expect(btn).toHaveCount(0);
  await expect(entries(page).nth(20).locator('a')).toBeFocused();
  expect(calls).toEqual([{ limit: '20' }, { limit: '20', cursor: '20' }]);
  // one date group, not two, where the pages meet (posts 19 and 20 share a day)
  await expect(feed(page).locator('.home-day')).toHaveCount(13);
  // a tab keeps its own paging
  await tab(page, 'tech').click();
  await expect(entries(page)).toHaveCount(9);
  await expect(page.locator('.home-end')).toHaveText('이 목록의 마지막 글이에요.');
});

test('more: a failed request says so and offers a retry', async ({ page }) => {
  await mockPosts(page, many(25));
  await page.goto('/');
  await page.route('**/api/posts?*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"internal","message":"x"}}' }));
  await page.locator('.home-more__btn').click();
  await expect(page.locator('.home-error')).toHaveText('글을 불러오지 못했습니다.');
  await expect(page.locator('.home-more__btn')).toHaveText('다시 시도');
  await expect(entries(page)).toHaveCount(20);
});

test('fewer than 20 posts: no more button, the end line instead', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  await expect(page.locator('.home-more__btn')).toHaveCount(0);
  await expect(page.locator('.home-end')).toHaveText('이 목록의 마지막 글이에요.');
});

test('no sidebar: the support link is a hero button, no categories or support box', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  await expect(entries(page)).toHaveCount(11);
  const support = page.locator('.home-hero .btn--support');
  await expect(support).toHaveText('후원하기 ↗');
  await expect(support).toHaveAttribute('href', 'https://litt.ly/theman');
  await expect(support).toHaveAttribute('target', '_blank');
  await expect(support).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(support).toHaveAttribute('aria-label', '후원하기 (리틀리, 새 탭에서 열림)');
  await expect(page.locator('.home-hero .btn--fill')).toHaveText(['동향 읽기', '기술 읽기']);
  await expect(page.locator('#main .support-box, .home-cats, .home-aside')).toHaveCount(0);
});

test('a failed categories request keeps the page: leaf category names, no count on the button', async ({ page }) => {
  await mockPosts(page, many(25));
  await page.route('**/api/categories', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"internal","message":"x"}}' }));
  await page.goto('/');
  await expect(entries(page)).toHaveCount(20);
  await expect(entries(page).first().locator('.post-entry__cat')).toHaveText('카테고리 tech');
  await expect(page.locator('.home-more__btn')).toHaveText('이전 글 더 보기');
});

test('XSS strings render as text only', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (d) => (dialogs++, d.dismiss()));
  await mockPosts(page, fixture('posts-xss'));
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: fixture('categories-xss') }) }));
  await page.goto('/');
  await expect(page.locator('.home-feature')).toContainText('<script>alert(1)</script>');
  await expect(feed(page)).toContainText('<script>alert(1)</script>');
  await expect(feed(page)).toContainText('"><img src=x onerror=alert(1)>');
  await page.waitForLoadState('networkidle');
  expect(await page.locator('#main script, #main img, #main b, #main i').count()).toBe(0);
  expect(await page.locator('#main svg').evaluateAll((els) => els.every((el) => el.getAttribute('aria-hidden') === 'true'))).toBe(true);
  expect(dialogs).toBe(0);
  const href = await entries(page).locator('a').first().getAttribute('href');
  expect(href.startsWith('/posts/')).toBe(true);
  expect(href).not.toMatch(/["<> ]/);
});

test('failed essays request: featured notice differs from "no essays"; the feed still renders', async ({ page }) => {
  await mockPosts(page, normal, { fail: ['essays'] });
  await page.goto('/');
  await expect(page.locator('.home-feature .home-notice')).toHaveText('불러오지 못했습니다.');
  await expect(entries(page)).toHaveCount(11);
  await tab(page, 'essays').click();
  await expect(feed(page).locator('.home-notice')).toHaveText('사유 글을 불러오지 못했습니다.');
});

test('no essays at all: featured box holds a notice, the 사유 tab says so', async ({ page }) => {
  await mockPosts(page, normal.filter((p) => p.section !== 'essays'));
  await page.goto('/');
  await expect(page.locator('.home-feature .home-notice')).toHaveText('아직 사유 글이 없습니다.');
  await expect(page.locator('.home-feature__title')).toHaveCount(0);
  await expect(entries(page)).toHaveCount(7);
  await tab(page, 'essays').click();
  await expect(feed(page).locator('.home-notice')).toHaveText('아직 사유 글이 없습니다.');
});

test('everything failing still renders the page shell', async ({ page }) => {
  await mockPosts(page, normal, { fail: ['all', 'tech', 'trends', 'essays'] });
  await mockBriefings(page, { fail: true });
  await page.goto('/');
  await expect(page.locator('.home-notice')).toHaveCount(2); // featured + feed
  await expect(feed(page).locator('.home-notice')).toHaveText('최근 글을 불러오지 못했습니다.');
  await expect(page.locator('.home-brief--empty')).toHaveText('브리핑을 불러오지 못했습니다.');
  await expect(page.locator('.home-more')).toBeEmpty();
});

test('entry click navigates via pushState (no reload) to the encoded slug; the whole entry is the hit area', async ({ page }) => {
  await mockPosts(page, fixture('posts-xss').slice(1, 2).map((p) => ({ ...p, slug: 'tech/a b&c:한글/01', title: 'T' })));
  await page.goto('/');
  await page.evaluate(() => (window.marker = 'same-document'));
  const a = entries(page).locator('a').first();
  await expect(a).toHaveAttribute('data-link', '');
  await expect(a).toHaveAttribute('href', '/posts/tech/a%20b%26c%3A%ED%95%9C%EA%B8%80/01');
  const box = await entries(page).first().boundingBox();
  await entries(page).first().click({ position: { x: 4, y: box.height - 8 } }); // the excerpt area, not the title text
  await expect(page).toHaveURL(/\/posts\/tech\/a%20b%26c%3A%ED%95%9C%EA%B8%80\/01$/);
  expect(await page.evaluate(() => window.marker)).toBe('same-document');
});

test('navigating back to home moves focus to #main', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/tech');
  await page.locator('.site-header__name').click();
  await expect(page.locator('.home-feature')).toBeVisible();
  await expect(page.locator('#main')).toBeFocused();
});

test('long text does not overflow horizontally', async ({ page }) => {
  await mockPosts(page, fixture('posts-long'));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.home-feature')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
});

test('touch targets are at least 44px on mobile (an entry link counts its whole entry)', async ({ page }) => {
  await mockPosts(page, normal);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await expect(entries(page)).toHaveCount(11);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('#main a, #main button')]
      .filter((a) => a.getClientRects().length)
      .filter((a) => (a.closest('.post-entry') ?? a).getBoundingClientRect().height < 44 - 0.5)
      .map((a) => `${a.className} ${a.textContent.trim()}`),
  );
  expect(small).toEqual([]);
});

test('hero: two columns on wide screens (eyebrow = card top, buttons = briefing bar), one column at 860px and below', async ({ page }) => {
  await mockPosts(page, normal);
  const box = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('a.home-brief')).toBeVisible();
  const [eyebrow, feature, btns, brief, intro, support] = await Promise.all(['.home-hero__eyebrow', '.home-feature', '.home-hero__btns', '.home-brief', '.home-hero__intro', '.btn--support'].map(box));
  expect(feature.x).toBeGreaterThan(intro.r); // the right column
  expect(eyebrow.y).toBe(feature.y);
  expect([btns.b, support.r]).toEqual([brief.b, intro.r]);
  expect(brief.b - brief.y).toBe(52);
  await page.setViewportSize({ width: 860, height: 900 });
  const [btns2, feature2] = await Promise.all(['.home-hero__btns', '.home-feature'].map(box));
  expect(feature2.y).toBeGreaterThan(btns2.b); // under the buttons, full width
  expect(feature2.x).toBe(btns2.x);
});

test('briefing bar: title link and arrow, no label; failed and empty states are not links', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  const bar = page.locator('a.home-brief');
  await expect(bar).toHaveAttribute('href', '/briefing/2026-12-02');
  await expect(bar).toHaveText('12월 2일 보안 브리핑');
  await expect(bar.locator('svg[aria-hidden="true"]')).toHaveCount(1);
  await mockBriefings(page, { fail: true });
  await page.goto('/');
  await expect(page.locator('a.home-brief')).toHaveCount(0);
  await expect(page.locator('.home-brief--empty')).toHaveText('브리핑을 불러오지 못했습니다.');
  await expect(page.locator('.home-feature__title')).toBeVisible();
  await mockBriefings(page, { empty: true });
  await page.goto('/');
  await expect(page.locator('.home-brief--empty')).toHaveText('아직 브리핑이 없습니다.');
});


test('first view does not animate in; a tab switch does', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  await expect(entries(page)).toHaveCount(11);
  await page.waitForTimeout(100);
  expect(await entries(page).evaluateAll((els) => els.every((el) => el.style.opacity === ''))).toBe(true);
  await tab(page, 'tech').click();
  expect(await entries(page).first().evaluate((el) => el.style.opacity)).not.toBe('');
  await expect.poll(() => entries(page).last().evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
});

test('screenshots for review', async ({ page }) => {
  await mockPosts(page, normal);
  for (const [name, width, height] of [['home-1440', 1440, 1000], ['home-390', 390, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.locator('.home-feature')).toBeVisible();
    await page.screenshot({ path: `.superpowers/screens/${name}.png`, fullPage: true });
  }
});

test('inline #home-data renders without /api/posts or /api/briefings requests', async ({ page }) => {
  const api = [];
  page.on('request', (r) => new URL(r.url()).pathname.startsWith('/api/') && api.push(new URL(r.url()).pathname));
  await mockPosts(page, normal);
  const by = (section) => normal.filter((p) => p.section === section);
  await injectInline(page, '/', 'home-data', { essays: by('essays'), recent: normal, tech: by('tech'), trends: by('trends'), briefings: [{ date: '2026-12-08' }], categories: fixture('categories-deep') });
  await page.goto('/');
  await expect(page.locator('.home-feature').getByRole('link', { name: lead.title })).toBeVisible();
  await expect(entries(page)).toHaveCount(11);
  await expect(entries(page).nth(1).locator('.post-entry__cat')).toHaveText('보안'); // named from the inline categories
  await tab(page, 'tech').click();
  await expect(entries(page)).toHaveCount(4);
  await page.waitForLoadState('networkidle');
  expect(api).toEqual([]);
  await expect(page.locator('#home-data')).toHaveCount(0);
});

test('inline data with "</script>" inside a title renders as text', async ({ page }) => {
  const evil = 'x</script><img src=x onerror=alert(1)>';
  await mockPosts(page, []);
  await injectInline(page, '/', 'home-data', { essays: [{ ...lead, title: evil }], recent: [], tech: [], trends: [], briefings: [] });
  await page.goto('/');
  await expect(page.locator('.home-feature')).toContainText(evil);
  await expect(page.locator('main img')).toHaveCount(0);
});

test('inline #home-data is used once; a second in-app visit to home fetches', async ({ page }) => {
  const calls = await mockPosts(page, normal);
  const by = (s) => normal.filter((p) => p.section === s);
  await injectInline(page, '/', 'home-data', { essays: by('essays'), recent: normal, tech: by('tech'), trends: by('trends'), briefings: [{ date: '2026-12-08' }] });
  await page.goto('/');
  await expect(page.locator('.home-feature')).toBeVisible();
  expect(calls).toEqual([]);
  await page.locator('.site-header a[href="/tech"][data-link]').click();
  await expect(page.locator('.list-rows')).toBeVisible();
  expect(calls).toHaveLength(1); // the tech list page's own request
  await page.locator('a.site-header__name').click();
  await expect(page.locator('.home-feature')).toBeVisible();
  expect(calls).toHaveLength(5); // 1 (tech list) + 4 (home refetch)
});
