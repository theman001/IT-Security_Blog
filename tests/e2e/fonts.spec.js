import { test, expect } from '@playwright/test';
import { mockPost, postFixture } from './mock-api.js';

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
  for (const fam of ['Pretendard Variable', 'Noto Serif KR Variable', 'JetBrains Mono']) await expect.poll(names).toContain(fam);
  expect(external).toEqual([]);
});

test('tech post: body Pretendard, headings serif, code mono, UI default Pretendard', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('h1')).toHaveText(tech.post.title);
  expect(await ff(page.locator('.article'))).toMatch(/^"Pretendard Variable"/);
  expect(await ff(page.locator('h1'))).toMatch(/^"Noto Serif KR Variable"/);
  expect(await ff(page.locator('pre code').first())).toMatch(/^"JetBrains Mono"/);
  expect(await ff(page.locator('body'))).toMatch(/^"Pretendard Variable"/);
});

test('essay post: body Noto Serif KR', async ({ page }) => {
  await mockPost(page, [essay]);
  await page.goto(href(essay.post.slug));
  await expect(page.locator('.article.essay')).toBeVisible();
  expect(await ff(page.locator('.article.essay'))).toMatch(/^"Noto Serif KR Variable"/);
});

test('webfonts apply in one step: every subset the page needs is loaded before any face joins document.fonts (one relayout, not one per batch)', async ({ page }) => {
  await page.addInitScript(() => {
    const WEB = /Pretendard Variable|Noto Serif KR Variable|JetBrains Mono/; // fonts.css (the small Cafe24 label face lives in shell.css)
    // each `loadingdone` with webfont faces = a batch of subsets that arrived while in use = one full relayout
    window.__fontBatches = 0;
    document.fonts.addEventListener('loadingdone', (ev) => { if (ev.fontfaces.some((f) => WEB.test(f.family))) window.__fontBatches++; });
  });
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('h1')).toHaveText(tech.post.title);
  const loaded = () => page.evaluate(() => [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))].sort());
  await expect.poll(loaded).toEqual(expect.arrayContaining(['JetBrains Mono', 'Noto Serif KR Variable', 'Pretendard Variable']));
  expect(await page.evaluate(() => window.__fontBatches)).toBe(0);
  // the text on screen is covered: nothing left to fetch for it
  expect(await page.evaluate(() => document.fonts.check('16px "Pretendard Variable"', document.querySelector('.article p').textContent))).toBe(true);
});
