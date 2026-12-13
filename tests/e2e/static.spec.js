import { mkdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { fixture, mockPosts, mockPost, mockBriefings } from './mock-api.js';

const normal = fixture('posts-normal');
const xss = fixture('posts-xss');
const NF = '페이지를 찾을 수 없습니다';
const SITE = 'TheMan의 Patch Notes';

test('/about renders the markdown inside .article with title About', async ({ page }) => {
  let dialog = false;
  page.on('dialog', (d) => { dialog = true; d.dismiss(); });
  await page.goto('/about');
  await expect(page.locator('#main .article h1')).toHaveCount(1);
  await expect(page.locator('#main .article h2')).toHaveCount(4);
  await expect(page.locator('#main .article h2').nth(1)).toHaveText('이렇게 읽어 주세요');
  await expect(page.locator('#main .article h2').nth(2)).toHaveText('AI 활용'); // AI disclosure (owner decision 2026-12-04)
  expect(await page.title()).toBe(`About - ${SITE}`);
  const rss = page.locator('#main .article a[href="/rss.xml"]');
  await expect(rss).toBeVisible();
  await expect(rss).not.toHaveAttribute('data-link', /.*/);
  await expect(page.locator('#main .article')).not.toContainText('연락처는 곧');
  await expect(page.locator('#main .article h2').filter({ hasText: '연락·구독' })).toHaveCount(0);
  const ext = page.locator('#main .article a[href="https://github.com/theman001"], #main .article a[href="https://litt.ly/theman"]');
  await expect(ext).toHaveCount(2);
  for (const a of await ext.all()) { await expect(a).toHaveAttribute('target', '_blank'); await expect(a).toHaveAttribute('rel', /noopener/); }
  await expect(page.locator('#main .article')).not.toContainText('TODO');
  // design copy (owner decision 2026-12-10): "기술 Tech" rows, short contact values, the support note under the list
  await expect(page.locator('#main .article a[href="/tech"]')).toHaveText('기술');
  await expect(page.locator('#main .article a[href="https://litt.ly/theman"]')).toHaveText('커피 한 잔으로 응원하기');
  await expect(page.locator('#main .article a[href="/briefing"]')).toHaveText('브리핑');
  await expect(page.locator('#main .article ul:has(a[href="/rss.xml"]) + p')).toHaveText('후원은 전적으로 자유이며, 글을 읽는 데 아무 조건도 없습니다.');
  // the brand name in the first line is set like the header logo (시안 A: Pretendard 800)
  const font = (loc) => loc.evaluate((el) => [getComputedStyle(el).fontFamily, getComputedStyle(el).fontWeight]);
  const brand = page.locator('#main .article h1 + p strong');
  await expect(brand).toHaveText('TheMan의 Patch Notes');
  expect(await font(brand)).toEqual(await font(page.locator('.site-header__name')));
  expect((await font(brand))[1]).toBe('800');
  expect(dialog).toBe(false);
});

test('/about/x is not the About page', async ({ page }) => {
  await mockPosts(page, []);
  await page.goto('/about/x');
  await expect(page.locator('h1')).toHaveText(NF);
});

test('unknown path -> not-found page with title, sentence, home link, 3 recent posts', async ({ page }) => {
  const calls = await mockPosts(page, normal);
  await page.goto('/nope/deeper');
  await expect(page.locator('#main h1')).toHaveText(NF);
  expect(await page.title()).toBe(`${NF} - ${SITE}`);
  await expect(page.locator('#main')).toContainText('주소가 바뀌었거나 삭제된 글일 수 있습니다.');
  await expect(page.locator('#main .nf-recent .post-entry')).toHaveCount(3);
  await expect(page.locator('#main .nf-recent h2')).toHaveText('최근 글');
  expect(calls).toEqual([{ limit: '3' }]);
  // home link navigates via pushState (no reload)
  await page.evaluate(() => { window.__marker = 1; });
  await page.locator('#main a[data-link][href="/"]').click();
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => window.__marker)).toBe(1);
});

test('failing /api/posts: still renders, no recent list', async ({ page }) => {
  await mockPosts(page, normal, { fail: ['all'] });
  await page.goto('/nope');
  await expect(page.locator('#main h1')).toHaveText(NF);
  await expect(page.locator('#main a[data-link][href="/"]')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('.nf-recent')).toHaveCount(0);
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
});

test('XSS: recent post titles are escaped', async ({ page }) => {
  let dialog = false;
  page.on('dialog', (d) => { dialog = true; d.dismiss(); });
  await mockPosts(page, xss);
  await page.goto('/nope');
  await expect(page.locator('.nf-recent .post-entry')).not.toHaveCount(0);
  await expect(page.locator('.nf-recent')).toContainText('<script>alert(1)</script>');
  expect(await page.locator('.nf-recent script').count()).toBe(0);
  expect(dialog).toBe(false);
});

test('stale mount: leaving before the request resolves adds nothing', async ({ page }) => {
  let release;
  const gate = new Promise((r) => { release = r; });
  await page.route('**/api/posts?*', async (route) => {
    await gate;
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: normal.slice(0, 3), nextCursor: null }) });
  });
  await page.goto('/nope');
  await page.evaluate(() => { history.pushState(null, '', '/about'); dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.locator('#main .article h1')).toBeVisible();
  release();
  await page.waitForTimeout(300);
  await expect(page.locator('.nf-recent')).toHaveCount(0);
});

test('post 404 and section-not-found use the shared view', async ({ page }) => {
  await mockPosts(page, normal);
  await mockPost(page, []);
  await page.goto('/posts/tech/none');
  await expect(page.locator('#main h1')).toHaveText(NF);
  await expect(page.locator('#main a[data-link][href="/"]')).toBeVisible();
  await expect(page.locator('.nf-recent .post-entry')).toHaveCount(3);
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [] }) }));
  await page.goto('/categories/other/x');
  await expect(page.locator('#main h1')).toHaveText(NF);
  await expect(page.locator('#main a[data-link][href="/"]')).toBeVisible();
  expect(await page.title()).toBe(`${NF} - ${SITE}`);
  await expect(page.locator('.nf-recent .post-entry')).toHaveCount(3);
});

test('route order: other routes still win over the wildcard', async ({ page }) => {
  await mockPosts(page, normal);
  await mockPost(page, []);
  await page.route('**/api/categories', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [] }) }));
  for (const [url, h1] of [['/about', 'About'], ['/tech', '기술'], ['/trends', '동향'], ['/essays', '사유']]) {
    await page.goto(url);
    await expect(page.locator('#main h1')).toHaveText(h1);
  }
  await page.goto('/');
  await expect(page.locator('.home-feature, [data-section="tech"]').first()).toBeVisible();
  await expect(page.locator('#main h1')).not.toHaveText(NF);
  await page.goto('/posts/tech/none');
  await expect(page.locator('#main h1')).toHaveText(NF); // post's own 404, not a route miss
  await page.goto('/categories/tech');
  await expect(page.locator('#main h1')).toHaveText('기술');
});

test('screenshots for review', async ({ page }) => {
  test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to write .superpowers/screens/*.png');
  mkdirSync('.superpowers/screens', { recursive: true });
  await mockPosts(page, normal);
  for (const [name, path, sel] of [['about', '/about', '.article h1'], ['not-found', '/nope', '.nf-recent .post-entry']]) {
    for (const [w, h] of [[1440, 1000], [390, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(path);
      await expect(page.locator(sel).first()).toBeVisible();
      await page.screenshot({ path: `.superpowers/screens/${name}-${w}.png`, fullPage: true });
    }
  }
});

test('/privacy renders the policy inside .article with title 개인정보처리방침', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.locator('#main .article h1')).toHaveText('개인정보처리방침');
  await expect(page.locator('#main .article h2').first()).toBeVisible();
  expect(await page.title()).toBe(`개인정보처리방침 - ${SITE}`);
});

test('footer: faint © 2026 ~ 2027 THEMAN on the left, About · 문의하기 · 개인정보처리방침 in the ink color on the right, no RSS', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/about');
  const links = page.locator('footer .site-footer__links a');
  await expect(links).toHaveText(['About', '문의하기', '개인정보처리방침']);
  await expect(page.locator('footer a[href="/rss.xml"]')).toHaveCount(0);
  const copy = page.locator('footer .site-footer__copy');
  await expect(copy).toHaveText('© 2026 ~ 2027 THEMAN');
  await expect(copy).toHaveCSS('font-family', /^"Pretendard Variable"/);
  const token = (t) => page.evaluate((v) => { const p = document.createElement('i'); p.style.color = `var(${v})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; }, t);
  await expect(copy).toHaveCSS('color', await token('--color-fg-faint'));
  for (const a of await links.all()) {
    await expect(a).toHaveCSS('color', await token('--color-fg'));
    await expect(a).toHaveCSS('font-weight', '600');
    expect((await a.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  const [cb, nb] = await Promise.all([copy.boundingBox(), page.locator('footer .site-footer__links').boundingBox()]);
  expect(cb.x + cb.width).toBeLessThan(nb.x); // copyright left, links right
  await links.nth(2).click();
  await expect(page).toHaveURL('/privacy');
  await expect(page.locator('#main .article h1')).toHaveText('개인정보처리방침');
  await page.locator('footer a[href="/contact"]').click();
  await expect(page).toHaveURL('/contact');
  await expect(page.locator('#main .article h1')).toHaveText('문의하기');
  expect(await page.title()).toBe(`문의하기 - ${SITE}`);
  await page.locator('footer a[href="/about"]').click();
  await expect(page).toHaveURL('/about');
});

test('header: 3px sky band, logo mark + name links home; menu 기술 · 동향 · 사유 · 브리핑, the current one bold ink with a 3px scarlet underline', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/');
  const links = page.locator('.site-header__nav a');
  await expect(links).toHaveText(['기술', '동향', '사유', '브리핑']);
  await expect(page.locator('.site-header__nav a[aria-current]')).toHaveCount(0);
  await expect(page.locator('.site-header__name')).toHaveAttribute('href', '/');
  await expect(page.locator('.site-header__name svg.site-logo')).toHaveAttribute('aria-hidden', 'true');
  expect((await page.locator('.site-header__name svg').boundingBox()).width).toBe(30);
  await expect(page.locator('header .support-widget')).toHaveCount(0);
  const token = (t) => page.evaluate((v) => { const p = document.createElement('i'); p.style.color = `var(${v})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; }, t);
  await expect(page.locator('body > header')).toHaveCSS('border-top', `3px solid ${await token('--color-sky')}`);
  await mockBriefings(page);
  await page.goto('/briefing');
  const cur = page.locator('.site-header__nav a[href="/briefing"]');
  await expect(cur).toHaveAttribute('aria-current', 'page');
  const st = await cur.evaluate((el) => { const c = getComputedStyle(el); return { color: c.color, shadow: c.boxShadow, fs: c.fontSize, fw: c.fontWeight }; });
  expect(st.color).toBe(await token('--color-fg'));
  expect(st.shadow).toBe(`${await token('--color-scarlet')} 0px -3px 0px 0px inset`);
  expect(st).toMatchObject({ fs: '15px', fw: '700' });
  await expect(links.first()).toHaveCSS('text-transform', 'none');
});

test('theme toggle: icon (not text), follows the theme colors, swaps moon/sun', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/about');
  const btn = page.getByRole('button', { name: '다크 모드' });
  await expect(btn).toHaveText('');
  // a 40px round button with a 1px card border inside a 44px hit area
  expect((await btn.boundingBox()).width).toBe(44);
  const circle = btn.locator('.theme-toggle__icon');
  expect((await circle.boundingBox()).width).toBe(40);
  await expect(circle).toHaveCSS('border-radius', '999px');
  await expect(circle).toHaveCSS('border-top-width', '1px');
  const look = () => btn.evaluate((el) => {
    const cs = getComputedStyle(el);
    const vis = (sel) => getComputedStyle(el.querySelector(sel)).display !== 'none';
    return { color: cs.color, bg: cs.backgroundColor, border: cs.borderTopColor, moon: vis('.theme-toggle__moon'), sun: vis('.theme-toggle__sun'), icon: getComputedStyle(el.querySelector('svg:not([style*="none"])')).stroke };
  });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  const light = await look();
  await btn.click(); // -> dark
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.mouse.move(0, 0); // un-hover so the resting (transparent) background is measured
  await expect.poll(async () => (await look()).bg).toMatch(/\/ 0\)$|rgba\(0, 0, 0, 0\)/);
  const dark = await look();
  expect(light).toMatchObject({ moon: true, sun: false });
  expect(light.bg).toMatch(/\/ 0\)$|rgba\(0, 0, 0, 0\)/);
  expect(dark).toMatchObject({ moon: false, sun: true });
  // the button recolors with the theme: text/icon/border differ between light and dark
  expect(dark.color).not.toBe(light.color);
  expect(dark.border).not.toBe(light.border);
  expect(dark.icon).toBe(dark.color);
  expect(light.icon).toBe(light.color);
});

test('privacy policy covers support/revenue, overseas transfer, officer and remedies', async ({ page }) => {
  await page.goto('/privacy');
  const a = page.locator('#main .article');
  await expect(a).toContainText('리틀리(litt.ly)');
  for (const h of ['후원과 수익에 관한 고지', '개인정보 처리 위탁과 국외 이전', '개인정보 보호책임자', '권익 침해 구제 방법', '콘텐츠 이용 안내']) {
    await expect(page.locator('#main .article h2').filter({ hasText: h })).toHaveCount(1);
  }
  await expect(a).toContainText('notion.personal@gmail.com');
  await expect(a).not.toContainText('곧 추가됩니다');
});

test('/contact shows the mail address as a mailto link and the support route', async ({ page }) => {
  await page.goto('/contact');
  await expect(page.locator('#main .article a[href="mailto:notion.personal@gmail.com"]')).toBeVisible();
  const s = page.locator('#main .article a[href="https://litt.ly/theman"]');
  await expect(s).toHaveAttribute('target', '_blank');
  await expect(page.locator('#main .article')).not.toContainText('준비 중');
});

test('header controls stay inside the viewport at in-between widths (name + nav + toggle)', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/about');
  for (const width of [320, 360, 390, 640, 641, 700, 860, 1000, 1100, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const boxes = await page.locator('.site-header__name, .site-header__nav a, .theme-toggle').evaluateAll((els) =>
      els.map((el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right) }; }));
    for (const b of boxes) {
      expect(b.l, `left @${width}`).toBeGreaterThanOrEqual(0);
      expect(b.r, `right @${width}`).toBeLessThanOrEqual(width);
    }
    // the nav itself must not be horizontally clipped
    const clipped = await page.locator('.site-header__nav').evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(clipped, `nav clipped @${width}`).toBe(false);
  }
});

test('brand: the header shows "TheMan의 Patch Notes" in Pretendard 19px 800 next to the logo, no sub-line; home h1 carries name + tagline', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/about');
  const brand = page.locator('.site-header__name');
  await expect(brand).toHaveAttribute('href', '/');
  await expect(brand).toHaveText('TheMan의 Patch Notes');
  await expect(brand).toHaveCSS('font-family', /^"Pretendard Variable"/);
  await expect(brand).toHaveCSS('font-size', '19px');
  await expect(brand).toHaveCSS('font-weight', '800');
  await expect(page.locator('.site-header__sub')).toHaveCount(0);
  await expect(page.locator('#main .article')).toContainText('기술을 읽고, 생각을 적는다');
  await page.goto('/');
  await expect(page.locator('#main h1')).toHaveText('TheMan의 Patch Notes: 기술을 읽고, 생각을 적는다');
});

test('compact header (<= 640px): static, two rows, the four menu cells split the width evenly; wider: sticky with an inline menu', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/about');
  for (const width of [320, 360, 390, 640]) {
    await page.setViewportSize({ width, height: 800 });
    const g = await page.locator('.site-header__nav').evaluate((nav) => {
      const n = nav.getBoundingClientRect();
      const inner = nav.parentElement.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(nav.parentElement).paddingLeft);
      const cells = [...nav.querySelectorAll('a')].map((a) => { const r = a.getBoundingClientRect(); return { w: r.width, h: r.height, tc: getComputedStyle(a).justifyContent }; });
      return { l: n.left - inner.left - pad, w: n.width, inner: inner.width - 2 * pad, top: n.top, cells, scroll: nav.scrollWidth > nav.clientWidth + 1 };
    });
    expect(Math.round(g.l), `nav left @${width}`).toBe(0);
    expect(Math.abs(g.w - g.inner), `nav width @${width}`).toBeLessThan(1);
    expect(g.cells).toHaveLength(4);
    for (const c of g.cells) {
      expect(Math.abs(c.w - g.w / 4), `cell width @${width}`).toBeLessThan(1);
      expect(c.h).toBeGreaterThanOrEqual(44);
      expect(c.tc).toBe('center');
    }
    expect(g.scroll, `nav clipped @${width}`).toBe(false);
    const centers = await page.evaluate(() => {
      const c = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
      return { icon: c(document.querySelector('.theme-toggle__icon')), cell: c(document.querySelectorAll('.site-header__nav a')[3]) };
    });
    expect(Math.abs(centers.icon - centers.cell), `theme button over 브리핑 @${width}`).toBeLessThan(1);
    const row1Bottom = await page.locator('.site-header__name').evaluate((el) => el.getBoundingClientRect().bottom);
    expect(g.top, `nav is on its own row @${width}`).toBeGreaterThanOrEqual(row1Bottom - 1);
    await expect(page.locator('body > header')).toHaveCSS('position', 'static');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  for (const width of [641, 1100]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator('body > header')).toHaveCSS('position', 'sticky');
    const d = await page.locator('.site-header__nav').evaluate((nav) => ({ top: nav.getBoundingClientRect().top, nameTop: document.querySelector('.site-header__name').getBoundingClientRect().top, w: nav.getBoundingClientRect().width }));
    expect(d.w).toBeLessThan(width / 2); // inline, not full-bleed
    expect(Math.abs(d.top - d.nameTop)).toBeLessThan(20); // same row as the name
  }
});

test('narrow phones (320px): the theme toggle stays on the name row and nav labels keep apart', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/about');
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded' && f.family.includes('Pretendard')))).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 340, 359, 360]) {
    await page.setViewportSize({ width, height: 800 });
    const g = await page.evaluate(() => {
      const name = document.querySelector('.site-header__name').getBoundingClientRect();
      const toggle = document.querySelector('.theme-toggle').getBoundingClientRect();
      const text = [...document.querySelectorAll('.site-header__nav a')].map((a) => {
        const r = document.createRange();
        r.selectNodeContents(a);
        const t = r.getBoundingClientRect();
        const c = a.getBoundingClientRect();
        return { l: t.left, r: t.right, inCell: t.left >= c.left && t.right <= c.right };
      });
      return { sameRow: toggle.top < name.bottom, gaps: text.slice(1).map((t, i) => t.l - text[i].r), inCell: text.every((t) => t.inCell) };
    });
    expect(g.sameRow, `toggle on the name row @${width}`).toBe(true);
    expect(Math.min(...g.gaps), `nav label gap @${width}`).toBeGreaterThanOrEqual(6);
    expect(g.inCell, `nav labels inside their cells @${width}`).toBe(true);
  }
});

test('About v2: 640px column, section and contact lists are rows; a click anywhere on a row follows its link', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/about');
  const art = page.locator('#main .article.static-page');
  expect(await art.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(640);
  expect(await art.locator('h1').evaluate((el) => getComputedStyle(el).fontSize)).toBe('36px');
  const dot = (path) => art.locator(`li:has(> p > strong > a[href="${path}"])`).evaluate((li) => {
    const s = getComputedStyle(li, '::before');
    return { bg: s.backgroundColor, ring: s.boxShadow };
  });
  const tech = await dot('/tech');
  expect(tech.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect((await dot('/trends')).bg).not.toBe(tech.bg); // each section in its own color
  expect((await dot('/essays')).ring).not.toBe('none'); // essays: a ring
  // the row's whole box is the link: the point at the row's right edge hits the anchor
  for (const href of ['/tech', '/rss.xml', 'https://github.com/theman001']) {
    const hit = await art.locator(`ul > li:has(a[href="${href}"])`).evaluate((li, h) => {
      li.scrollIntoView({ block: 'center' });
      const r = li.getBoundingClientRect();
      return document.elementFromPoint(r.right - 4, r.top + r.height / 2)?.closest('a')?.getAttribute('href') === h;
    }, href);
    expect(hit, href).toBe(true);
  }
  // new-tab links get the ↗ mark, in-site links the chevron
  const mask = (href) => art.locator(`ul > li:has(a[href="${href}"])`).evaluate((li) => getComputedStyle(li, '::after').maskImage);
  expect(await mask('https://github.com/theman001')).not.toBe(await mask('/rss.xml'));
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await art.locator('h1').evaluate((el) => getComputedStyle(el).fontSize)).toBe('28px');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await art.locator('li:has(> p > strong > a[href="/trends"])').click({ position: { x: 200, y: 30 } });
  await expect(page).toHaveURL('/trends');
});

test('a slow page load shows the top loading line, a fast one never does', async ({ page }) => {
  await mockPosts(page, normal);
  await page.goto('/about');
  await expect(page.locator('#main .article h1')).toBeVisible();
  let release;
  const gate = new Promise((r) => { release = r; });
  await page.route('**/api/posts?*', async (route) => { await gate; await route.fallback(); });
  await page.evaluate(() => {
    window.__loadingSeen = false;
    new MutationObserver(() => { if (document.documentElement.classList.contains('is-loading')) window.__loadingSeen = true; })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  });
  await page.locator('header a[data-link][href="/tech"]').first().click();
  await expect(page.locator('html')).toHaveClass(/is-loading/);
  expect(await page.evaluate(() => getComputedStyle(document.body, '::before').animationName)).toBe('loading-line');
  release();
  await expect(page.locator('#main .list-title')).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/is-loading/);
  await page.unroute('**/api/posts?*');
  await page.evaluate(() => { window.__loadingSeen = false; });
  await page.locator('footer a[data-link][href="/about"]').click(); // no request: renders at once
  await expect(page.locator('#main .article h1')).toBeVisible();
  expect(await page.evaluate(() => window.__loadingSeen)).toBe(false);
});

test('load errors: the message, then a way home, in the same column as the not-found page', async ({ page }) => {
  await mockPost(page, []);
  await page.goto('/posts/boom');
  const box = page.locator('#main .page-error');
  await expect(box.locator('[role="alert"]')).toBeVisible();
  await expect(box.locator('a[data-link][href="/"]')).toHaveText('홈으로');
  expect(await box.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(640);
});
