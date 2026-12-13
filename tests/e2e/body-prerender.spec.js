import { test, expect } from '@playwright/test';
import { mockPost, mockSite, postFixture } from './mock-api.js';
import { renderBodyHtml } from '../../functions/_lib/body.js';
import { postMainHtml, staticMainHtml } from '../../functions/_lib/edge-handlers.js';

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

const postMain = (fx) => postMainHtml(fx, ORIGIN);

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
  // the edge's code chrome is completed, not wrapped again; Prism still runs
  await expect(page.locator('.article .code-block__bar')).toHaveCount(1);
  await expect(page.locator('.article .code-block .code-block__lang')).toHaveText('js');
  await expect(page.locator('.article .code-block code .token').first()).toBeVisible();
  await expect(page.locator('.post-toc nav[aria-label="이 글의 목차"]')).toBeVisible();
  await expect(page.locator('.post-toc-mobile')).toHaveCount(1); // the reserved slot, filled
  await expect(page.locator('.post-toc-mobile nav')).toHaveCount(1);
  await page.locator('.article img.zoomable').click();
  await expect(page.locator('dialog.image-zoom')).toBeVisible();
  expect(md).toEqual([]);
});

// The takeover must leave the server-painted page where it is. The Layout Instability API cannot see this (the SPA
// re-creates the nodes), so compare positions: hold the takeover (post.load waits for code-blocks.js), measure the
// server-painted page, release, measure the mounted page.
const codeFirst = clone(tech, { contentMd: `도입 문단입니다. 바로 아래에 코드 블록이 있다.\n\n\`\`\`js\nconst token = await exchange(code);\n\`\`\`\n\n${tech.post.contentMd}` });
// Wait until the layout holds still for 5 frames (content-visibility renders the blocks near the viewport over a few frames).
const settled = (page) => page.evaluate(() => new Promise((done) => {
  let last = '';
  let same = 0;
  let n = 0;
  const step = () => {
    const kids = [...document.querySelectorAll('#main .article > *')];
    const i = kids.findIndex((b) => b.getBoundingClientRect().bottom > 0);
    const key = `${scrollY} ${i} ${kids[i]?.getBoundingClientRect().top} ${document.querySelector('#main .article pre').getBoundingClientRect().top}`;
    same = key === last ? same + 1 : 0;
    last = key;
    if (same >= 5 || ++n > 120) done();
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}));
// first body block, the first <pre> (moves when the code chrome is added above it), and the body blocks that were in the
// viewport before the takeover (`view` = their indices; null = find them now)
const tops = (page, view = null) => page.evaluate((idx) => {
  const kids = [...document.querySelectorAll('#main .article > *')];
  const top = (el) => el.getBoundingClientRect().top;
  idx ??= kids.flatMap((b, i) => (b.getBoundingClientRect().bottom > 0 && top(b) < innerHeight ? [i] : []));
  return { first: top(kids[0]), pre: top(document.querySelector('#main .article pre')), view: Object.fromEntries(idx.map((i) => [i, top(kids[i])])) };
}, view);
// Scrolled, only the blocks in view count: the router renders the blocks above them at their real height and scrolls
// by the difference, so the page above the viewport may move.
const near = (after, before, what, scrolled) => {
  for (const k of scrolled ? [] : ['first', 'pre']) expect(Math.abs(after[k] - before[k]), `${what}: ${k} ${before[k]} -> ${after[k]}`).toBeLessThanOrEqual(1);
  for (const i of Object.keys(before.view)) expect(Math.abs(after.view[i] - before.view[i]), `${what}: block ${i} ${before.view[i]} -> ${after.view[i]}`).toBeLessThanOrEqual(1);
};

for (const [width, height] of [[390, 844], [820, 1180], [1280, 720]]) {
  for (const scrolled of [false, true]) {
    test(`takeover keeps the server-painted layout at ${width}x${height}${scrolled ? ', scrolled' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route('**/*.woff2', (r) => r.abort()); // font swaps would move the text on their own
      let release;
      const gate = new Promise((r) => (release = r));
      let held;
      const holding = new Promise((r) => (held = r));
      await page.route((url) => url.pathname === '/src/render/code-blocks.js', async (route) => {
        held();
        await gate;
        await route.fallback();
      });
      await open(page, [codeFirst, nextTech]);
      await holding;
      await expect(page.locator('#main .article[data-prerendered] pre')).toHaveCount(2); // ours near the top + the fixture's
      await settled(page);
      if (scrolled) {
        // a reload in the middle of the post: the browser restores the scroll before the SPA takes over
        await page.evaluate(() => {
          const r = document.querySelector('#main .article').getBoundingClientRect();
          scrollTo(0, scrollY + r.top + (r.height * 2) / 3);
        });
        await settled(page);
      }
      const before = await tops(page);
      expect(await page.locator('.article .code-block__copy').count()).toBe(0); // still the server page
      release();
      await expect(page.locator('.article .code-block__copy')).toHaveCount(2);
      expect(await page.locator('.article h2 .heading-anchor').count()).toBe(await page.locator('.article h2').count()); // mount ran in full
      await settled(page);
      const after = await tops(page, Object.keys(before.view).map(Number));
      near(after, before, `${width}x${height}`, scrolled);
    });
  }
}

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
