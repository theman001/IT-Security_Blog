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
  await expect(page.locator('.home-hero__intro')).toHaveText(/^IT·AI·보안의 이슈와 새 기술을 소개하고/);
});

test('requests: four 20-post lists, the latest briefing and the categories', async ({ page }) => {
  const calls = await mockPosts(page, normal);
  const other = [];
  page.on('request', (r) => /\/api\/(briefings|categories)/.test(r.url()) && other.push(new URL(r.url()).pathname + new URL(r.url()).search));
  await page.goto('/');
  await expect(page.locator('.home-cats__list a').first()).toBeVisible();
  expect(calls).toHaveLength(4);
  expect(calls).toEqual(
    expect.arrayContaining([{ section: 'essays', limit: '20' }, { limit: '20' }, { section: 'tech', limit: '20' }, { section: 'trends', limit: '20' }]),
  );
  expect(other.sort()).toEqual(['/api/briefings?limit=1', '/api/categories']);
});

test('featured essay: the newest essay with label, excerpt, date · minutes and a read link', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  const box = page.locator('.home-feature');
  await expect(box.locator('h2')).toHaveText('대표 사유');
  await expect(box.locator('.home-feature__title')).toHaveText(lead.title);
  await expect(box.locator('.home-feature__title')).toHaveAttribute('href', `/posts/${lead.slug}`);
  await expect(box).toContainText(lead.excerpt);
  await expect(box.locator('.home-feature__meta')).toContainText(`11월 26일 · ${lead.readingMinutes}분`);
  await expect(box.getByRole('link', { name: '읽어 보기 →' })).toHaveAttribute('href', `/posts/${lead.slug}`);
  expect(await box.locator('.home-feature__title').evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Gowun Batang/);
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
  await expect(e.locator('.post-entry__sec')).toHaveText('기술');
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

test('tabs filter the feed by section, the bar follows the pressed tab', async ({ page }) => {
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
  const under = () =>
    page.evaluate(() => {
      const bar = document.querySelector('.home-tabs__bar').getBoundingClientRect();
      const t = document.querySelector('.home-tab[aria-pressed="true"]').getBoundingClientRect();
      return Math.abs(bar.left - t.left) < 1 && Math.abs(bar.width - t.width) < 1;
    });
  await expect.poll(under).toBe(true);
  await tab(page, 'essays').click();
  await expect(entries(page)).toHaveCount(4);
  await expect.poll(under).toBe(true);
  await tab(page, 'all').click();
  await expect(entries(page)).toHaveCount(11);
});

test('mobile: no tabs, a visible "최근 글" title; going narrow resets the feed to 전체', async ({ page }) => {
  await mockPosts(page, normal);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('.home-tabs')).toBeVisible();
  expect(await page.locator('.home-feed__title').evaluate((el) => el.getBoundingClientRect().width)).toBe(0);
  await tab(page, 'trends').click();
  await expect(entries(page)).toHaveCount(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.home-tabs')).toBeHidden();
  await expect(page.locator('.home-feed__title')).toBeVisible();
  await expect(page.locator('.home-feed__title')).toHaveText('최근 글');
  await expect(entries(page)).toHaveCount(11);
  await expect(page.locator('#main')).not.toContainText('20개');
});

test('이전 글 더 보기 appends the next page in place, then says the list ended', async ({ page }) => {
  const posts = many(25);
  const calls = await mockPosts(page, posts);
  await page.goto('/');
  await expect(entries(page)).toHaveCount(20);
  calls.length = 0;
  const btn = page.locator('.home-more__btn');
  await expect(btn).toHaveText('이전 글 더 보기');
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

test('sidebar: 기술 and 동향 second-level categories with counts, then the support box', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  const cols = page.locator('.home-cats__col');
  await expect(cols).toHaveCount(2);
  await expect(cols.nth(0).locator('.home-cats__sec')).toHaveText('기술');
  await expect(cols.nth(1).locator('.home-cats__sec')).toHaveText('동향');
  const tech = cols.nth(0).locator('a');
  await expect(tech).toHaveCount(2); // tech/infra, tech/security (depth 2 only)
  const security = tech.filter({ hasText: '보안' });
  await expect(security).toHaveAttribute('href', '/categories/tech/security');
  await expect(security.locator('.home-cats__n')).toHaveText('27');
  await expect(cols.nth(1).locator('a')).toHaveCount(0);
  await expect(page.locator('.home-aside .support-box')).toContainText('글이 도움이 됐다면');
});

test('sidebar: a failed categories request removes only that box', async ({ page }) => {
  await mockPosts(page, normal);
  await page.route('**/api/categories', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"internal","message":"x"}}' }));
  await page.goto('/');
  await expect(entries(page)).toHaveCount(11);
  await expect(page.locator('.home-cats')).toHaveCount(0);
  await expect(page.locator('.home-aside .support-box')).toBeVisible();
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
  await expect(page.locator('.home-brief__empty')).toHaveText('브리핑을 불러오지 못했습니다.');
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
  await expect(page.locator('.home-cats__list a').first()).toBeVisible();
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('#main a, #main button')]
      .filter((a) => a.getClientRects().length)
      .filter((a) => (a.closest('.post-entry') ?? a).getBoundingClientRect().height < 44 - 0.5)
      .map((a) => `${a.className} ${a.textContent.trim()}`),
  );
  expect(small).toEqual([]);
});

test('two columns with a sidebar on wide screens, one column at 960px and below', async ({ page }) => {
  await mockPosts(page, normal);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('.home-feature')).toBeVisible();
  const x = () => page.evaluate(() => ['.home-main', '.home-aside'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
  let [m, a] = await x();
  expect(a.left).toBeGreaterThan(m.right - 1);
  expect(Math.round(a.width)).toBe(300);
  await page.setViewportSize({ width: 960, height: 900 });
  [m, a] = await x();
  expect(a.top).toBeGreaterThan(m.bottom - 1);
});

test('briefing strip: label, title link and arrow; failed and empty states', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  const strip = page.locator('a.home-brief');
  await expect(strip).toHaveAttribute('href', '/briefing/2026-12-02');
  await expect(strip.locator('.home-brief__label')).toHaveText('오늘의 브리핑 · AI가 공개 RSS를 요약');
  await expect(strip.locator('.home-brief__title')).toHaveText('12월 2일 보안 브리핑');
  await mockBriefings(page, { fail: true });
  await page.goto('/');
  await expect(page.locator('a.home-brief')).toHaveCount(0);
  await expect(page.locator('.home-brief__empty')).toHaveText('브리핑을 불러오지 못했습니다.');
  await expect(page.locator('.home-feature__title')).toBeVisible();
  await mockBriefings(page, { empty: true });
  await page.goto('/');
  await expect(page.locator('.home-brief__empty')).toHaveText('아직 브리핑이 없습니다.');
});

test('briefing card: right column above the categories on wide screens, under the intro at 960px and below', async ({ page }) => {
  await mockPosts(page, normal);
  const box = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), b: Math.round(r.bottom) }; });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('a.home-brief')).toBeVisible();
  const [brief, aside, intro, title] = [await box('.home-brief'), await box('.home-aside'), await box('.home-hero__intro'), await box('.home-hero__title')];
  expect([brief.x, brief.w]).toEqual([aside.x, aside.w]); // the sidebar's column
  expect(brief.b).toBeLessThan(aside.y); // above the categories
  expect(brief.y).toBeLessThan(intro.b); // beside the title block, not under it
  expect(brief.b).toBeGreaterThan(title.y);
  await page.setViewportSize({ width: 960, height: 900 });
  const [brief2, intro2] = [await box('.home-brief'), await box('.home-hero__intro')];
  expect(brief2.y).toBeGreaterThan(intro2.b); // under the intro, full width
  expect(brief2.x).toBe(intro2.x);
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
  await injectInline(page, '/', 'home-data', { essays: by('essays'), recent: normal, tech: by('tech'), trends: by('trends'), briefings: [{ date: '2026-12-08' }] });
  await page.goto('/');
  await expect(page.locator('.home-feature').getByRole('link', { name: lead.title })).toBeVisible();
  await expect(entries(page)).toHaveCount(11);
  await tab(page, 'tech').click();
  await expect(entries(page)).toHaveCount(4);
  await expect(page.locator('.home-cats__list a').first()).toBeVisible();
  expect(api).toEqual(['/api/categories']);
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
