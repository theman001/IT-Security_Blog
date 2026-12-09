import { test, expect } from '@playwright/test';
import { mockPost, mockSite, postFixture } from './mock-api.js';
import { renderBodyHtml } from '../../functions/_lib/body.js';
import { staticMainHtml } from '../../functions/_lib/edge-handlers.js';
import { postLayoutHtml } from '../../src/lib/post-header.js';

const ORIGIN = 'http://localhost:5173';
const tech = postFixture('post-tech');
const href = (slug) => `/posts/${slug.split('/').map(encodeURIComponent).join('/')}`;
const clone = (fx, post) => ({ ...fx, post: { ...fx.post, ...post } });
const nextTech = clone(tech, { slug: 'tech/security/next&two', title: '다음 글 제목', contentMd: '## 다음 개요\n\n다음 글 본문 문장.\n' });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// What the edge sends inside <main>. The Vite dev server has no edge, so swap the empty main of the document.
const edgeMain = (page, path, mainHtml) =>
  page.route((url) => url.pathname === path, async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const res = await route.fetch();
    const html = (await res.text()).replace('<main id="main" tabindex="-1"></main>', `<main id="main" tabindex="-1">${mainHtml}</main>`);
    if (!html.includes('data-prerendered') && mainHtml.includes('data-prerendered')) return route.abort(); // index.html changed: fail loudly
    return route.fulfill({ response: res, body: html });
  });

const postMain = (fx) => {
  const body = renderBodyHtml(fx.post.contentMd, { origin: ORIGIN });
  const payload = JSON.stringify(fx).replace(/</g, '\\u003c');
  return postLayoutHtml(fx.post, { related: fx.related, bodyHtml: body ?? '', prerendered: body !== null }) + `<script type="application/json" id="post-data">${payload}</script>`;
};

const countMarkdown = (page) => {
  const seen = [];
  page.on('request', (r) => r.url().includes('/src/render/markdown.js') && seen.push(r.url()));
  return seen;
};

const imageTech = clone(tech, { contentMd: `${tech.post.contentMd}\n\n![첫 사진](https://asset.taeuk.site/posts/a.png)\n` });

async function open(page, fxs, first = fxs[0]) {
  await page.route('https://asset.taeuk.site/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await mockPost(page, fxs);
  await edgeMain(page, href(first.post.slug), postMain(first));
  const md = countMarkdown(page);
  await page.goto(href(first.post.slug));
  return md;
}

test('first visit adopts the server body', async ({ page }) => {
  const md = await open(page, [imageTech, nextTech]);
  await expect(page.locator('.article .code-block__copy')).toHaveCount(1);
  await expect(page.locator('.post-toc nav[aria-label="이 글의 목차"]')).toBeVisible();
  await page.locator('.article img.zoomable').click();
  await expect(page.locator('dialog.image-zoom')).toBeVisible();
  expect(md).toEqual([]);
});

test('no layout shift on takeover', async ({ page }) => {
  // The Vite dev server injects the CSS from JS, so the unstyled document shifts once (body margin, ~0.22) before the SPA starts.
  // That is not the takeover: count only the shifts from the moment the SPA first rewrites <main> (the takeover itself).
  await page.addInitScript(() => {
    window.__cls = 0;
    window.__t0 = Infinity;
    addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => (window.__t0 = Math.min(window.__t0, performance.now()))).observe(document.getElementById('main'), { childList: true });
    });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => e.startTime >= window.__t0 && !e.hadRecentInput && (window.__cls += e.value))).observe({ type: 'layout-shift', buffered: true });
  });
  await page.route('**/*.woff2', (r) => r.abort());
  await open(page, [imageTech, nextTech]);
  await expect(page.locator('.article .code-block__copy')).toHaveCount(1);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => isFinite(window.__t0))).toBe(true); // the takeover really happened
  expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.01);
});

test('SPA navigation renders on the client, and back renders the first post again', async ({ page }) => {
  const md = await open(page, [tech, nextTech]);
  await expect(page.locator('.article .code-block__copy')).toHaveCount(1);
  await page.locator('a.post-nav__next').click();
  await expect(page.locator('h1.post-title')).toHaveText('다음 글 제목');
  await expect(page.locator('.article')).toContainText('다음 글 본문 문장.');
  expect(md.length).toBeGreaterThanOrEqual(1);
  await page.goBack();
  await expect(page.locator('h1.post-title')).toHaveText(tech.post.title);
  await expect(page.locator('.article')).toContainText('본문 문단 1번입니다');
});

test('first-load deep link lands on the heading', async ({ page }) => {
  await page.route('https://asset.taeuk.site/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await mockPost(page, [tech]);
  await edgeMain(page, href(tech.post.slug), postMain(tech));
  await page.goto(`${href(tech.post.slug)}#toc-heading-2`);
  await expect(page.locator('#toc-heading-2')).toBeInViewport();
});

test('raw-HTML post falls back to the client', async ({ page }) => {
  const raw = clone(tech, { contentMd: 'a <b>bold</b>' });
  expect(renderBodyHtml(raw.post.contentMd, { origin: ORIGIN })).toBeNull();
  const md = await open(page, [raw]);
  await expect(page.locator('.article b')).toHaveText('bold');
  expect(md.length).toBeGreaterThanOrEqual(1);
});

test('empty body is adopted', async ({ page }) => {
  const empty = clone(tech, { contentMd: '' });
  const md = await open(page, [empty]);
  await expect(page.locator('h1.post-title')).toBeVisible();
  await expect(page.locator('[role=alert]')).toHaveCount(0);
  expect(md).toEqual([]);
});

test('static pages adopt; mail slot becomes a link', async ({ page }) => {
  await mockSite(page);
  const md = countMarkdown(page);
  await edgeMain(page, '/about', staticMainHtml('about', ORIGIN));
  await page.goto('/about');
  await expect(page.locator('.static-page h1')).toHaveText('About');
  expect(md).toEqual([]);
  for (const key of ['contact', 'privacy']) {
    await edgeMain(page, `/${key}`, staticMainHtml(key, ORIGIN));
    await page.goto(`/${key}`);
    await expect(page.locator('.static-page a[href^="mailto:"]').first()).toBeVisible();
    await expect(page.locator('[data-mail]')).toHaveCount(0);
  }
  expect(md).toEqual([]);
});
