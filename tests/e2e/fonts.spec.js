import { test, expect } from '@playwright/test';
import { mockPost, mockSite, postFixture } from './mock-api.js';

const tech = postFixture('post-tech');
const essay = postFixture('post-essay');
const href = (slug) => `/posts/${slug.split('/').map(encodeURIComponent).join('/')}`;
const ff = (loc) => loc.evaluate((el) => getComputedStyle(el).fontFamily);

test('fonts are same-origin: no external font hosts in the document or the requests', async ({ page }) => {
  const external = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:')) external.push(r.url()); });
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('h1')).toHaveText(tech.post.title);
  const html = await page.evaluate(() => document.documentElement.outerHTML);
  expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|rel="preconnect"/);
  // the @font-face CSS is loaded after the first render (src/main.js)
  const names = () => page.evaluate(() => [...document.fonts].map((f) => f.family.replace(/["']/g, '')));
  for (const fam of ['Pretendard Variable', 'Gowun Batang', 'JetBrains Mono']) await expect.poll(names).toContain(fam);
  expect(await names()).not.toContain('Noto Serif KR Variable');
  expect(external).toEqual([]);
});

test('tech post: body, headings and logo Pretendard, code JetBrains Mono, UI default Pretendard', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('h1')).toHaveText(tech.post.title);
  expect(await ff(page.locator('.article'))).toMatch(/^"Pretendard Variable"/);
  expect(await ff(page.locator('h1'))).toMatch(/^"Pretendard Variable"/);
  expect(await ff(page.locator('.site-header__name'))).toMatch(/^"Pretendard Variable"/);
  expect(await ff(page.locator('pre code').first())).toMatch(/^"JetBrains Mono"/);
  expect(await ff(page.locator('body'))).toMatch(/^"Pretendard Variable"/);
});

test('essay post: body and title Gowun Batang', async ({ page }) => {
  await mockPost(page, [essay]);
  await page.goto(href(essay.post.slug));
  await expect(page.locator('.article.essay')).toBeVisible();
  expect(await ff(page.locator('.article.essay'))).toMatch(/^"Gowun Batang"/);
  expect(await ff(page.locator('h1'))).toMatch(/^"Gowun Batang"/);
});

test('home: card and featured titles in Pretendard, essays too (시안 A: the serif is for the essay page)', async ({ page }) => {
  await mockSite(page);
  await page.goto('/');
  await expect(page.locator('.home-feature__title')).toBeVisible();
  expect(await ff(page.locator('.home-feature__title a'))).toMatch(/^"Pretendard Variable"/);
  expect(await ff(page.locator('.post-entry[data-section="tech"] .post-entry__link').first())).toMatch(/^"Pretendard Variable"/);
  expect(await ff(page.locator('.post-entry[data-section="essays"] .post-entry__link').first())).toMatch(/^"Pretendard Variable"/);
});
