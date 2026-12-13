import { test, expect } from '@playwright/test';
import { mockSite, postHref } from './mock-api.js';

// The color a token resolves to inside an element: a probe child inherits the element's custom properties.
const tokenIn = (page, sel, token) =>
  page.locator(sel).first().evaluate((el, t) => {
    const p = document.createElement('i');
    p.style.color = `var(${t})`;
    el.append(p);
    const c = getComputedStyle(p).color;
    p.remove();
    return c;
  }, token);
const LABEL = { tech: '기술', trends: '동향', essays: '사유' };

test('links are the sky link color and the focus ring is sky on every page (no section accent); the current menu item is the foreground color', async ({ page }) => {
  const { tech, essay } = await mockSite(page);
  const link = async () => tokenIn(page, 'body', '--color-link');
  for (const url of [postHref(tech.post.slug), postHref(essay.post.slug)]) {
    await page.goto(url);
    await expect(page.locator('.article p').first()).toBeVisible();
    // the fixtures have no inline links: add one to the body (styles are what is under test)
    await page.locator('.article p').first().evaluate((p) => p.insertAdjacentHTML('beforeend', ' <a id="probe-link" href="/tech">링크</a>'));
    const a = page.locator('#probe-link');
    await expect(a).toHaveCSS('color', await link());
    await a.focus();
    await expect(a).toHaveCSS('outline-color', await tokenIn(page, 'body', '--color-sky'));
    await expect(page.locator('.site-header__nav a[aria-current="page"]')).toHaveCSS('color', await tokenIn(page, 'body', '--color-fg'));
  }
});

test('home feed names each post\'s section in Korean on that section\'s tag colors; no slug path', async ({ page }) => {
  await mockSite(page);
  await page.goto('/');
  const names = page.locator('.home-feed .sec-tag');
  await expect(names.first()).toBeVisible();
  expect(await names.count()).toBeGreaterThan(3);
  const token = (v) => page.evaluate((v) => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }, v);
  for (const s of ['tech', 'trends', 'essays']) {
    const name = page.locator(`.post-entry[data-section="${s}"] .sec-tag`).first();
    await expect(name).toHaveText(LABEL[s]);
    expect(await name.evaluate((el) => getComputedStyle(el).color)).toBe(await token(`--color-tag-${s}`));
    expect(await name.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await token(`--color-tag-${s}-bg`));
  }
  await expect(page.locator('.post-entry__meta', { hasText: /\b(tech|trends|essays)\b/ })).toHaveCount(0);
});

test('section page: the active 전체 chip and the current tree item are solid, their text on-solid', async ({ page }) => {
  await mockSite(page);
  await page.goto('/tech');
  const all = page.locator('.chips .chip[aria-current="page"]');
  await expect(all).toHaveText(/^전체 \d+$/);
  expect(await all.evaluate((el) => getComputedStyle(el, '::before').backgroundColor)).toBe(await tokenIn(page, 'body', '--color-solid'));
  await expect(all).toHaveCSS('color', await tokenIn(page, 'body', '--color-on-solid'));
  const cur = page.locator('.cat-tree a[aria-current="page"]');
  await expect(cur).toHaveCSS('background-color', await tokenIn(page, 'body', '--color-solid'));
  await expect(cur).toHaveCSS('color', await tokenIn(page, 'body', '--color-on-solid'));
});

test('code blocks stay dark in the light theme too; their bar uses the code colors', async ({ page }) => {
  const { tech } = await mockSite(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(postHref(tech.post.slug));
  const block = page.locator('.article .code-block').first();
  await expect(block).toBeVisible();
  const lum = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  expect(lum(await block.evaluate((el) => getComputedStyle(el).backgroundColor))).toBeLessThan(60);
  await expect(block.locator('.code-block__copy')).toHaveCSS('color', await tokenIn(page, 'body', '--code-punct'));
});
