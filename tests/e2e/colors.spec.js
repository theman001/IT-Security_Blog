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

test('post pages take their section accent (links, active nav, focus ring); other pages keep the default', async ({ page }) => {
  const { tech, essay } = await mockSite(page);
  await page.goto(postHref(tech.post.slug));
  await expect(page.locator('.post-crumb a').first()).toBeVisible();
  const base = await tokenIn(page, 'body', '--color-accent');
  const techAccent = await tokenIn(page, 'body', '--accent-tech');
  // v2 palette: the tech color is the default accent (DESIGN.md)
  await expect(page.locator('.post-crumb a').first()).toHaveCSS('color', techAccent);
  await expect(page.locator('.site-header__nav a[aria-current="page"]')).toHaveCSS('color', techAccent);
  await page.locator('.post-crumb a').first().focus();
  await expect(page.locator('.post-crumb a').first()).toHaveCSS('outline-color', techAccent);

  await page.goto(postHref(essay.post.slug));
  await expect(page.locator('.article.essay')).toBeVisible();
  const essayAccent = await tokenIn(page, 'body', '--accent-essays');
  expect(await tokenIn(page, '.post', '--color-accent')).toBe(essayAccent);
  await expect(page.locator('.site-header__nav a[aria-current="page"]')).toHaveCSS('color', essayAccent);

  await page.goto('/');
  await expect(page.locator('.home-lead__title')).toBeVisible();
  await expect(page.locator('.site-header__nav a[aria-current="page"]')).toHaveCSS('color', base);
  expect(await tokenIn(page, '#main', '--color-accent')).toBe(base);
});

test('lists name each post\'s section in a Korean chip with that section\'s accent; no slug path', async ({ page }) => {
  await mockSite(page);
  await page.goto('/');
  const chips = page.locator('.post-chip');
  await expect(chips.first()).toBeVisible();
  expect(await chips.count()).toBeGreaterThan(3);
  for (const chip of await chips.all()) {
    const s = await chip.getAttribute('data-accent');
    await expect(chip).toHaveText(LABEL[s]);
    expect(await tokenIn(page, `.post-chip[data-accent="${s}"]`, '--color-accent')).toBe(await tokenIn(page, 'body', `--accent-${s}`));
  }
  await expect(chips.first()).toHaveCSS('font-size', '11px');
  await expect(chips.first()).toHaveCSS('font-weight', '600');
  await expect(chips.first()).toHaveCSS('text-transform', 'none');
  await expect(page.locator('.post-meta', { hasText: /\b(tech|trends|essays)\// })).toHaveCount(0);
  await expect(page.locator('.home-recent .post-meta', { hasText: /\b(tech|trends|essays)\b/ })).toHaveCount(0);
});

test('section page: the active 전체 chip is filled with the default accent', async ({ page }) => {
  await mockSite(page);
  await page.goto('/tech');
  const all = page.locator('.chips .chip[aria-current="page"]');
  await expect(all).toHaveText('전체');
  await expect(all).toHaveCSS('background-color', await tokenIn(page, 'body', '--color-accent'));
  await expect(all).toHaveCSS('color', await tokenIn(page, 'body', '--color-on-accent'));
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
