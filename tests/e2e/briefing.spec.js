import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockSite, mockBriefings } from './mock-api.js';

const SECTIONS = ['국내 보안 뉴스', '국외 보안 뉴스', '국내 보안 공지', '취약점', '랜섬웨어'];
const xss = JSON.parse(readFileSync(new URL('../fixtures/api/briefing-xss.json', import.meta.url), 'utf8')).content;

test.beforeEach(async ({ page }) => {
  await mockSite(page); // lists, posts and /api/briefings* defaults
});

test('desktop: latest briefing with toc, month sidebar, header state and prev/next without reload', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/briefing');
  await expect(page.locator('h1')).toHaveText('12월 2일 보안 브리핑');
  expect(await page.title()).toMatch(/^12월 2일 보안 브리핑/);
  const toc = page.locator('.post-toc nav > ol > li:not(.toc-h3)');
  await expect(toc).toHaveCount(5);
  expect(await toc.allTextContents()).toEqual(expect.arrayContaining(SECTIONS));
  for (const [i, name] of SECTIONS.entries()) await expect(toc.nth(i)).toContainText(name);
  await expect(page.locator('.post-sidenav details[open] summary')).toContainText('2026년 12월');
  await expect(page.locator('.post-sidenav a[aria-current="page"]')).toHaveAttribute('href', '/briefing/2026-12-02');
  await expect(page.locator('.site-header__nav a[href="/briefing"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.site-header__nav a[href="/about"]')).toHaveCount(0);
  await expect(page.locator('footer a[href="/about"]')).toBeVisible();
  const marker = await page.evaluate(() => (window.__same = 1));
  await page.locator('a.post-nav__prev').click();
  await expect(page).toHaveURL('/briefing/2026-12-01');
  await expect(page.locator('h1')).toHaveText('12월 1일 보안 브리핑');
  expect(await page.evaluate(() => window.__same)).toBe(marker);
});

test('oldest briefing has no prev link but a next link', async ({ page }) => {
  await page.goto('/briefing/2026-11-30');
  await expect(page.locator('h1')).toHaveText('11월 30일 보안 브리핑');
  await expect(page.locator('a.post-nav__prev')).toHaveCount(0);
  await expect(page.locator('a.post-nav__next')).toHaveAttribute('href', '/briefing/2026-12-01');
});

test('invalid date: not-found view without calling the API; unknown date (API 404): not-found view', async ({ page }) => {
  const calls = await mockBriefings(page);
  await page.goto('/briefing/2026-13-01');
  await expect(page.locator('.nf h1')).toBeVisible();
  expect(calls).toEqual([]);
  await page.goto('/briefing/2026-10-01');
  await expect(page.locator('.nf h1')).toBeVisible();
});

test('empty table: /briefing shows the empty-state line', async ({ page }) => {
  await mockBriefings(page, { empty: true });
  await page.goto('/briefing');
  await expect(page.locator('.briefing-empty')).toHaveText('아직 브리핑이 없습니다.');
  expect(await page.title()).toMatch(/^Briefing/);
});

test('390px: sidebar and toc collapse above the article, no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/briefing');
  await expect(page.locator('h1')).toHaveText('12월 2일 보안 브리핑');
  await expect(page.locator('details.post-sidenav-mobile > summary')).toHaveText('브리핑 날짜');
  await expect(page.locator('details.post-toc-mobile > summary')).toHaveText('이 브리핑의 목차');
  const order = await page.evaluate(() => {
    const a = document.querySelector('.article');
    const before = (sel) => !!(document.querySelector(sel).compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
    return [before('details.post-sidenav-mobile'), before('details.post-toc-mobile')];
  });
  expect(order).toEqual([true, true]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('XSS fixture: nothing executes and nothing dangerous survives sanitizing', async ({ page }) => {
  await mockBriefings(page, { content: xss });
  await page.goto('/briefing');
  await expect(page.locator('.article h2')).toBeVisible();
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  await expect(page.locator('.article script, .article [onerror]')).toHaveCount(0);
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
  await expect(page.locator('.article img')).toHaveCount(0); // no third-party images from AI-generated bodies
});

test('code blocks get Prism highlighting and the copy button, as on posts', async ({ page }) => {
  await mockBriefings(page, { content: '## 취약점\n\n```js\nconst a = 1;\n```\n' });
  await page.goto('/briefing');
  await expect(page.locator('.article .code-block .code-block__copy')).toHaveCount(1);
  await expect(page.locator('.article .code-block .token').first()).toBeVisible();
});

test('320px: all five header links fit the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/briefing');
  await expect(page.locator('h1')).toBeVisible();
  const rights = await page.locator('.site-header__nav a').evaluateAll((as) => as.map((a) => a.getBoundingClientRect().right));
  expect(rights).toHaveLength(5);
  for (const r of rights) expect(r).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
