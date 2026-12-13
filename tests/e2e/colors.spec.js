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

test('post pages take their section accent (links, focus ring); the current menu item is the foreground color; other pages keep the default', async ({ page }) => {
  const { tech, essay } = await mockSite(page);
  await page.goto(postHref(tech.post.slug));
  await expect(page.locator('.post-crumb a').first()).toBeVisible();
  const base = await tokenIn(page, 'body', '--color-accent');
  const techAccent = await tokenIn(page, 'body', '--accent-tech');
  // v2 palette: the tech color is the default accent (DESIGN.md)
  await expect(page.locator('.post-crumb a').first()).toHaveCSS('color', techAccent);
  const fg = await tokenIn(page, 'body', '--color-fg');
  await expect(page.locator('.site-header__nav a[aria-current="page"]')).toHaveCSS('color', fg);
  await page.locator('.post-crumb a').first().focus();
  await expect(page.locator('.post-crumb a').first()).toHaveCSS('outline-color', techAccent);

  await page.goto(postHref(essay.post.slug));
  await expect(page.locator('.article.essay')).toBeVisible();
  const essayAccent = await tokenIn(page, 'body', '--accent-essays');
  expect(await tokenIn(page, '.post', '--color-accent')).toBe(essayAccent);
  await expect(page.locator('.site-header__nav a[aria-current="page"]')).toHaveCSS('color', fg);

  await page.goto('/');
  await expect(page.locator('.home-feature__title')).toBeVisible();
  expect(await tokenIn(page, '#main', '--color-accent')).toBe(base);
});

test('home feed names each post\'s section in Korean, in that section\'s color; no slug path', async ({ page }) => {
  await mockSite(page);
  await page.goto('/');
  const names = page.locator('.post-entry__sec');
  await expect(names.first()).toBeVisible();
  expect(await names.count()).toBeGreaterThan(3);
  for (const s of ['tech', 'trends', 'essays']) {
    const name = page.locator(`.post-entry[data-section="${s}"] .post-entry__sec`).first();
    await expect(name).toHaveText(LABEL[s]);
    expect(await name.evaluate((el) => getComputedStyle(el).color)).toBe(await page.evaluate((v) => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }, `--accent-${s}`));
  }
  await expect(page.locator('.post-entry__meta', { hasText: /\b(tech|trends|essays)\b/ })).toHaveCount(0);
});

test('section page: the active 전체 chip is filled with the foreground color, its text the background', async ({ page }) => {
  await mockSite(page);
  await page.goto('/tech');
  const all = page.locator('.chips .chip[aria-current="page"]');
  await expect(all).toHaveText(/^전체 \d+$/);
  await expect(all).toHaveCSS('background-color', await tokenIn(page, 'body', '--color-fg'));
  await expect(all).toHaveCSS('color', await tokenIn(page, 'body', '--color-bg'));
});

test('code blocks stay dark in the light theme too; their bar uses the code colors', async ({ page }) => {
  const { tech } = await mockSite(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(postHref(tech.post.slug));
  const block = page.locator('.article .code-block').first();
  await expect(block).toBeVisible();
  const lum = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  expect(lum(await block.evaluate((el) => getComputedStyle(el).backgroundColor))).toBeLessThan(60);
  await expect(block.locator('.code-block__copy')).toHaveCSS('color', await tokenIn(page, 'body', '--code-fg'));
});
