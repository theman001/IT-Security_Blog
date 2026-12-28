import { mkdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockPost, postFixture } from './mock-api.js';

const tech = postFixture('post-tech');
const essay = postFixture('post-essay');
const xss = postFixture('post-xss');

const href = (slug) => `/posts/${slug.split('/').map(encodeURIComponent).join('/')}`;
const TOC = 'nav[aria-label="이 글의 목차"]';
const clone = (fx, post, rest = {}) => ({ ...fx, ...rest, post: { ...fx.post, ...post } });
const nextTech = clone(tech, { slug: 'tech/security/next&two', title: '다음 글 제목' });

test('tech layout: 752px column, 17px body, sticky TOC column, progress line', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('h1')).toHaveText(tech.post.title);
  const art = page.locator('.article');
  await expect(art).not.toHaveClass(/essay/);
  expect(Math.round((await art.boundingBox()).width)).toBe(752); // the grid column at 1280px (under --post-width)
  const f = await art.evaluate((el) => ({ fs: getComputedStyle(el).fontSize, lh: getComputedStyle(el).lineHeight, ff: getComputedStyle(el).fontFamily }));
  expect(f).toMatchObject({ fs: '17px', lh: '32px' });
  expect(f.ff).toContain('Pretendard');
  // 3 h2 + 1 h3 -> TOC; the 1280px viewport shows the sticky column (label, links, back to top), not the <details>
  const toc = page.locator(`.post-toc ${TOC}`);
  await expect(toc).toBeVisible();
  await expect(toc.locator('li')).toHaveCount(4);
  await expect(toc.locator('li.toc-h3')).toHaveCount(1);
  expect(await page.locator('.post-toc__box').evaluate((n) => getComputedStyle(n).position)).toBe('sticky');
  await expect(page.locator('.post-toc__label')).toHaveText('이 글의 목차');
  await expect(page.locator('.post-toc__top')).toHaveText('↑ 맨 위로');
  await expect(page.locator('details.post-toc-mobile')).toBeHidden();
  await expect(page.locator('.reading-progress')).toHaveCount(1);
  // description lead is tech/trends only
  await expect(page.locator('.post-lead')).toHaveText(tech.post.description);
});

test('h2 numbers (01, 02, ...) are CSS only; every h2/h3 gets a mouse-only "#" link shown on hover', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  const h2 = page.locator('.article h2');
  await expect(h2.first().locator('.heading-anchor')).toHaveAttribute('href', `#${await h2.first().getAttribute('id')}`);
  expect(await page.locator('.article .heading-anchor').count()).toBe(await page.locator('.article :is(h2, h3)[id]').count());
  expect(await h2.nth(1).evaluate((h) => getComputedStyle(h, '::before').content)).toContain('counter(h2, decimal-leading-zero)');
  const anchor = h2.first().locator('.heading-anchor');
  // hidden from screen readers and Tab: the heading's accessible name is just its text
  await expect(anchor).toHaveAttribute('aria-hidden', 'true');
  await expect(anchor).toHaveAttribute('tabindex', '-1');
  const text = await h2.first().evaluate((h) => h.firstChild.textContent.trim());
  await expect(page.getByRole('heading', { level: 2, name: text, exact: true })).toHaveCount(1);
  await expect(anchor).toHaveCSS('opacity', '0');
  await h2.first().hover();
  await expect(anchor).toHaveCSS('opacity', '1');
  // the TOC keeps the plain heading text
  await expect(page.locator(`.post-toc ${TOC} a`).first()).toHaveText(await h2.first().evaluate((h) => h.firstChild.textContent.trim()));
});

test('tech narrow: TOC is a <details> above the body', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  const d = page.locator('details.post-toc-mobile');
  await expect(d).toBeVisible();
  await expect(d.locator('summary')).toHaveText('목차');
  await expect(page.locator(`.post-toc ${TOC}`)).toBeHidden();
  const order = await page.evaluate(() => document.querySelector('details.post-toc-mobile').compareDocumentPosition(document.querySelector('.article')));
  expect(order & 4).toBeTruthy(); // 4 = DOCUMENT_POSITION_FOLLOWING
  await d.locator('summary').first().click();
  await expect(d.locator('li')).toHaveCount(4);
});

test('fewer than 3 headings: no TOC, single column', async ({ page }) => {
  const few = clone(tech, { contentMd: '## a\n\n본문\n\n## b\n\n본문\n' });
  await mockPost(page, [few]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('.article h2')).toHaveCount(2);
  await expect(page.locator(TOC)).toHaveCount(0);
  await expect(page.locator('details.post-toc-mobile')).toHaveCount(0);
});

test('essay layout: centered 720px column, ring + 사유, serif 44px title, "날짜 · N분" + short scarlet rule, serif 19px/40px body, centered bold pull quote, no TOC', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockPost(page, [essay]);
  await page.goto(href(essay.post.slug));
  const art = page.locator('.article.essay');
  await expect(art).toBeVisible();
  const col = await page.locator('.post--essay').boundingBox();
  expect(Math.round(col.width)).toBe(720);
  expect(Math.abs(col.x + col.width / 2 - 640)).toBeLessThan(2); // centered in the viewport
  const crumb = page.locator('.post-crumb');
  await expect(crumb.locator('a')).toHaveText(['사유']); // section only, even with a category
  await expect(crumb.locator('a')).toHaveAttribute('href', '/essays');
  expect(await crumb.locator('.dot').evaluate((d) => getComputedStyle(d).backgroundColor)).toBe('rgba(0, 0, 0, 0)'); // a ring
  const h1 = page.locator('h1.post-title');
  expect(await h1.evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).textAlign, getComputedStyle(el).fontFamily])).toEqual(['44px', 'center', '"Gowun Batang", serif']);
  await expect(page.locator('.post-info')).toHaveText('2026년 11월 20일 · 7분');
  const rule = await page.locator('.post-head').evaluate((el) => { const s = getComputedStyle(el, '::after'); return [s.width, s.height, s.backgroundColor]; });
  expect(rule).toEqual(['40px', '3px', 'rgb(235, 47, 51)']); // --color-scarlet #EB2F33
  const f = await art.evaluate((el) => ({ fs: getComputedStyle(el).fontSize, lh: getComputedStyle(el).lineHeight, ff: getComputedStyle(el).fontFamily }));
  expect(f).toEqual({ fs: '19px', lh: '40px', ff: '"Gowun Batang", serif' });
  await expect(page.locator(TOC)).toHaveCount(0);
  await expect(page.locator('details.post-toc-mobile')).toHaveCount(0);
  await expect(page.locator('.post-lead')).toHaveCount(0);
  const quote = art.locator('blockquote');
  expect(await quote.evaluate((el) => [getComputedStyle(el).textAlign, getComputedStyle(el).borderLeftStyle, getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight])).toEqual(['center', 'none', '23px', '700']);
  await expect(page.locator('.reading-progress')).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await h1.evaluate((el) => getComputedStyle(el).fontSize)).toBe('32px');
  expect(await art.evaluate((el) => getComputedStyle(el).fontSize)).toBe('17.5px');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('reading progress: a 3px scarlet line scaled with the scroll, on tech posts and essays', async ({ page }) => {
  await mockPost(page, [tech, essay]);
  for (const [fx, h, color] of [[tech, '3px', '--color-scarlet'], [essay, '3px', '--color-scarlet']]) {
    await page.goto(href(fx.post.slug));
    const bar = page.locator('.reading-progress');
    const width = () => bar.evaluate((el) => el.getBoundingClientRect().width / innerWidth);
    await expect.poll(width).toBeLessThan(0.02);
    expect(await bar.evaluate((el) => getComputedStyle(el).height)).toBe(h);
    expect(await bar.evaluate((el, c) => {
      const probe = Object.assign(document.createElement('i'), { style: `color: var(${c})` });
      el.parentElement.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return getComputedStyle(el).backgroundColor === want;
    }, color)).toBe(true);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(width).toBeGreaterThan(0.98);
    // blocks skipped by content-visibility get their real height once on screen, so the page length can still change after
    // the jump: compare with the page's own read ratio, not with 0.5
    const read = () => page.evaluate(() => scrollY / (document.documentElement.scrollHeight - innerHeight));
    await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
    await expect.poll(read).toBeGreaterThan(0.2);
    await expect.poll(read).toBeLessThan(0.8);
    await expect.poll(async () => Math.abs((await width()) - (await read()))).toBeLessThan(0.02);
    expect(await bar.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s'); // follows the scroll, no easing
  }
});

test('related: null -> no card; present -> card at the very top of an essay', async ({ page }) => {
  await mockPost(page, [clone(essay, {}, { related: null })]);
  await page.goto(href(essay.post.slug));
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('.related-card')).toHaveCount(0);

  await page.unroute('**/api/posts/**');
  await mockPost(page, [essay]);
  await page.goto(href(essay.post.slug));
  const card = page.locator('.related-card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('이 생각의 계기가 된 글');
  await expect(card.locator('a')).toHaveAttribute('href', href(essay.related.slug));
  await expect(card).toContainText(essay.related.excerpt);
  await expect(card).toContainText(essay.related.date);
  const before = await page.evaluate(() => document.querySelector('.related-card').compareDocumentPosition(document.querySelector('h1')));
  expect(before & 4).toBeTruthy();
  expect(await card.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('solid');
});

test('related card title is a <p>, so an essay has no heading before its h1', async ({ page }) => {
  await mockPost(page, [essay]);
  await page.goto(href(essay.post.slug));
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('.related-card h3')).toHaveCount(0);
  await expect(page.locator('.related-card p.related-card__title a')).toHaveAttribute('href', href(essay.related.slug));
  const first = await page.evaluate(() => document.querySelector('#main h1, #main h2, #main h3')?.tagName);
  expect(first).toBe('H1');
});

test('crumb: section name in its color, then the Korean category name from /api/categories; separators have visible spacing', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  const links = page.locator('.post-crumb a');
  await expect(links).toHaveText(['기술', '보안']);
  expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['/tech', '/categories/tech/security']);
  const [a, b] = await Promise.all([links.nth(0).boundingBox(), links.nth(1).boundingBox()]);
  expect(b.x - (a.x + a.width)).toBeGreaterThan(12); // "/" + padding, not a collapsed ~7px
  await expect(links.nth(0)).toHaveCSS('font-weight', '700');
});

test('relatedBy: box after the body for tech, absent when empty', async ({ page }) => {
  await mockPost(page, [tech, clone(tech, { slug: 'tech/security/empty' }, { relatedBy: [] })]);
  await page.goto(href(tech.post.slug));
  const box = page.locator('.related-by');
  await expect(box).toBeVisible();
  await expect(box.getByRole('heading', { name: '이 글에서 이어진 글' })).toBeVisible();
  await expect(box.locator('.related-card')).toHaveCount(tech.relatedBy.length);
  await expect(box.locator('.related-card a')).toHaveAttribute('href', href(tech.relatedBy[0].slug));
  const after = await page.evaluate(() => document.querySelector('.article').compareDocumentPosition(document.querySelector('.related-by')));
  expect(after & 4).toBeTruthy();
  await page.goto(href('tech/security/empty'));
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('.related-by')).toHaveCount(0);
});

test('relatedBy: heading is neutral and every card carries its own section label (기술/동향/사유)', async ({ page }) => {
  const card = (slug, title) => ({ ...tech.relatedBy[0], slug, title });
  const mixed = clone(tech, {}, { relatedBy: [card('trends/ai/a', '동향 글'), card('tech/security/b', '기술 글'), card('essays/thoughts/c', '사유 글')].map((c) => ({ ...c, section: c.slug.split('/')[0] })) });
  await mockPost(page, [mixed]);
  await page.goto(href(tech.post.slug));
  const box = page.locator('.related-by');
  await expect(box.getByRole('heading', { name: '이 글에서 이어진 글' })).toBeVisible();
  await expect(box).not.toContainText('이어진 사유');
  await expect(box.locator('.related-card .related-card__label')).toHaveText(['동향', '기술', '사유']);
});

test('prev / next cards and "모두 보기" hrefs round-trip the encoding', async ({ page }) => {
  const calls = await mockPost(page, [tech, nextTech]);
  await page.goto(href(tech.post.slug));
  expect(calls).toContain('/api/posts/tech/security/a%20b%26c%3A%ED%95%9C%EA%B8%80');
  const nav = page.locator('.post-nav');
  await expect(nav.locator('a[rel="prev"]')).toHaveAttribute('href', '/posts/tech/security/prev%20one');
  await expect(nav.locator('a[rel="prev"] .post-nav__label')).toHaveText('← 이전 글');
  await expect(nav.locator('a[rel="next"] .post-nav__label')).toHaveText('다음 글 →');
  await expect(nav.locator('a[rel="next"]')).toHaveAttribute('href', '/posts/tech/security/next%26two');
  await expect(page.getByRole('link', { name: 'security 글 모두 보기' })).toHaveAttribute('href', '/categories/tech/security');
  await expect(page.locator('.post > .support-box .support-box__text')).toHaveText('이 글이 도움이 됐다면 커피 한 잔으로 응원해 주세요.');
  // side by side, also on a phone
  await page.setViewportSize({ width: 390, height: 844 });
  const [p, n] = await Promise.all([nav.locator('a[rel="prev"]').boundingBox(), nav.locator('a[rel="next"]').boundingBox()]);
  expect(Math.abs(p.y - n.y)).toBeLessThan(1);
  expect(n.x).toBeGreaterThan(p.x + p.width);
  await nav.locator('a[rel="next"]').click();
  await expect(page.locator('h1')).toHaveText('다음 글 제목');
  expect(new URL(page.url()).pathname).toBe('/posts/tech/security/next%26two');
  expect(calls.at(-1)).toBe('/api/posts/tech/security/next%26two');
  expect(await page.title()).toBe('다음 글 제목');
});

test('"모두 보기" target: the category, or the section for a post at the section root', async ({ page }) => {
  await mockPost(page, [clone(tech, { slug: 'tech/solo', categoryPath: 'tech', categoryName: 'tech' })]);
  await page.goto('/posts/tech/solo');
  await expect(page.getByRole('link', { name: '기술 글 모두 보기' })).toHaveAttribute('href', '/tech');
});

test('essay end: "다음 사유" is the essay written before (prev), then 목록 and the essay support sentence', async ({ page }) => {
  const older = clone(essay, { slug: 'essays/thoughts/older one', title: '맡기고 있다는 사실' }, { prev: null, next: { slug: essay.post.slug, title: essay.post.title } });
  await mockPost(page, [clone(essay, {}, { prev: { slug: older.post.slug, title: older.post.title } }), older]);
  await page.goto(href(essay.post.slug));
  const next = page.locator('nav.essay-next[aria-label="다음 사유"] a');
  await expect(next).toHaveAttribute('href', '/posts/essays/thoughts/older%20one');
  await expect(next.locator('.essay-next__label')).toHaveText('다음 사유');
  await expect(next.locator('.essay-next__title')).toHaveText('맡기고 있다는 사실');
  await expect(page.locator('.post-nav, .post-all')).toHaveCount(0); // no prev/next cards, no "모두 보기"
  await expect(page.locator('.essay-list a')).toHaveText('목록');
  await expect(page.locator('.essay-list a')).toHaveAttribute('href', '/essays');
  await expect(page.locator('.post > .support-box .support-box__text')).toHaveText('이 글이 생각할 거리가 됐다면 커피 한 잔으로 응원해 주세요.');
  const [n, l, s] = await Promise.all(['.essay-next', '.essay-list', '.post > .support-box'].map((q) => page.locator(q).boundingBox()));
  expect(n.y < l.y && l.y < s.y).toBe(true);
  await next.click();
  await expect(page.locator('h1')).toHaveText('맡기고 있다는 사실');
  // the oldest essay: a note instead of the link, the list link stays
  await expect(page.locator('nav.essay-next, .essay-next a')).toHaveCount(0);
  await expect(page.locator('p.essay-next')).toHaveText('다음 사유다음 사유가 아직 없어요.');
  await expect(page.locator('.essay-list a')).toHaveText('목록');
});

test('404 from the API renders the not-found message and title', async ({ page }) => {
  await mockPost(page, []);
  await page.goto('/posts/tech/none');
  await expect(page.locator('h1')).toHaveText('페이지를 찾을 수 없습니다');
  await expect(page.locator('#main a[data-link][href="/"]')).toBeVisible();
  expect(await page.title()).toBe('페이지를 찾을 수 없습니다 - TheMan의 Patch Notes');
});

test('other API errors reach the router error state', async ({ page }) => {
  await mockPost(page, []);
  await page.goto('/posts/boom');
  await expect(page.locator('[role="alert"]')).toBeVisible();
});

test('XSS: DB strings are text, body goes through the sanitizer', async ({ page }) => {
  let dialog = false;
  page.on('dialog', (d) => { dialog = true; d.dismiss(); });
  await mockPost(page, [xss, clone(essay, { slug: 'essays/xss', title: '<script>alert(1)</script>' }, { related: xss.related })]);
  await page.goto(href(xss.post.slug));
  await expect(page.locator('h1')).toHaveText('<script>alert(1)</script>');
  await expect(page.locator('.post-lead')).toHaveText('<img src=x onerror=alert(1)>');
  await expect(page.locator('.post-tags')).toContainText('"><img src=x onerror=alert(1)>');
  await expect(page.locator('.post-crumb')).toContainText('i>"><img src=x onerror=alert(1)>');
  await expect(page.locator('.post-all')).toContainText('i>"><img src=x onerror=alert(1)> 글 모두 보기');
  await expect(page.locator('.post-nav')).toContainText('<img src=x onerror=alert(1)>');
  await expect(page.locator('.related-by')).toContainText('<svg onload=alert(1)>');
  await page.goto(href('essays/xss'));
  await expect(page.locator('.related-card')).toContainText('<script>alert(1)</script>');
  await page.goto(href(xss.post.slug));
  await expect(page.locator('h1')).toBeVisible();
  // nothing was injected: no scripts, no handler attributes, no images outside the sanitized body
  await expect(page.locator('#main script, #main svg:not(.support-box__btn svg)')).toHaveCount(0);
  await expect(page.locator('#main [onerror], #main [onload]')).toHaveCount(0);
  await expect(page.locator('#main img:not(.article img)')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(dialog).toBe(false);
});

test('TOC click: hash only, no re-render, active heading follows', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => { window.__same = document.querySelector('.article'); });
  const links = page.locator(`.post-toc ${TOC} a`);
  await links.nth(1).click(); // 토큰 교환
  await expect(page).toHaveURL(/#toc-heading-1$/);
  await expect(links.nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(links.first()).not.toHaveAttribute('aria-current', 'true');
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200);
  expect(await page.evaluate(() => window.__same === document.querySelector('.article'))).toBe(true);
  const top = await page.locator('#toc-heading-1').evaluate((h) => h.getBoundingClientRect().top);
  expect(top).toBeLessThan(200);
});

test('deep link /posts/x#toc-heading-1 scrolls to that heading (initial load and client navigation)', async ({ page }) => {
  await mockPost(page, [tech]);
  const top = () => page.evaluate(() => Math.round(document.getElementById('toc-heading-1').getBoundingClientRect().top));
  await page.goto(`${href(tech.post.slug)}#toc-heading-1`);
  await expect(page.locator('#toc-heading-1')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  expect(await top()).toBeLessThan(200);
  // client-side navigation from another post URL keeps working too, and an unknown hash falls back to the top
  await page.evaluate(async (u) => (await import('/src/router.js')).navigate(u), `${href(tech.post.slug)}?x=1#toc-heading-2`);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  expect(await page.evaluate(() => Math.round(document.getElementById('toc-heading-2').getBoundingClientRect().top))).toBeLessThan(200);
  await page.evaluate(async (u) => (await import('/src/router.js')).navigate(u), `${href(tech.post.slug)}?x=2#nope`);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('code blocks get the copy button', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('.article .code-block .code-block__copy')).toHaveCount(1);
  await expect(page.locator('.article .code-block .token').first()).toBeVisible();
});

test('post -> post navigation leaves no stale progress line, listeners or observers', async ({ page }) => {
  await page.addInitScript(() => {
    window.__io = 0;
    const IO = window.IntersectionObserver;
    window.IntersectionObserver = class extends IO {
      constructor(...a) { super(...a); window.__io++; this._off = false; }
      disconnect() { if (!this._off) { this._off = true; window.__io--; } super.disconnect(); }
    };
    window.__scroll = 0;
    const add = window.addEventListener.bind(window);
    const rm = window.removeEventListener.bind(window);
    window.addEventListener = (t, ...r) => { if (t === 'scroll') window.__scroll++; return add(t, ...r); };
    window.removeEventListener = (t, ...r) => { if (t === 'scroll') window.__scroll--; return rm(t, ...r); };
  });
  await mockPost(page, [essay, tech]);
  const live = () => page.evaluate(() => ({ io: window.__io, scroll: window.__scroll, bars: document.querySelectorAll('.reading-progress').length }));
  await page.goto(href(essay.post.slug));
  await expect(page.locator('.reading-progress')).toHaveCount(1);
  expect(await live()).toEqual({ io: 0, scroll: 1, bars: 1 });
  await page.locator('.post--essay > .related-card a').click(); // essay -> tech (the post that prompted it)
  await expect(page.locator('h1')).toHaveText(tech.post.title);
  const t = await live();
  expect(t).toMatchObject({ scroll: 1, bars: 1 }); // the tech post's own line and listener, none left from the essay
  expect(t.io).toBeGreaterThan(0);
  await page.locator('.related-by .related-card a').click(); // tech -> essay
  await expect(page.locator('h1')).toHaveText(essay.post.title);
  expect(await live()).toEqual({ io: 0, scroll: 1, bars: 1 });
});

test('screenshots for review', async ({ page }) => {
  test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to write .superpowers/screens/*.png');
  mkdirSync('.superpowers/screens', { recursive: true });
  await mockPost(page, [tech, essay]);
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, fx] of [['tech', tech], ['essay', essay]]) {
      await page.goto(href(fx.post.slug));
      await expect(page.locator('h1')).toBeVisible();
      await page.screenshot({ path: `.superpowers/screens/post-${name}-${w}.png`, fullPage: true });
    }
  }
});

test('SPA navigation never reads a #post-data element that appears after boot as the inline payload', async ({ page }) => {
  const c = clone(tech, { slug: 'tech/c', title: 'C 제목' }, { prev: null, next: null });
  const b = clone(tech, { slug: 'tech/b', title: 'B 제목' }, { prev: null, next: { slug: 'tech/c', title: 'C 제목' } });
  const a = clone(tech, { slug: 'tech/a', title: 'A 제목' }, { prev: null, next: { slug: 'tech/b', title: 'B 제목' } });
  const calls = await mockPost(page, [a, b, c]);
  await page.goto(href('tech/a'));
  await page.locator('a.post-nav__next').click();
  await expect(page.locator('h1')).toHaveText('B 제목');
  // The sanitizer drops ids from post bodies, so simulate whatever could put one in the DOM later (script and div alike).
  await page.evaluate(() => {
    const payload = JSON.stringify({ post: { slug: 'tech/c', title: 'FROM BODY', contentMd: 'x' } });
    for (const [tag, type] of [['script', 'application/json'], ['div', null]]) {
      const el = document.createElement(tag);
      el.id = 'post-data';
      if (type) el.type = type;
      el.textContent = payload;
      document.getElementById('main').append(el);
    }
  });
  await page.locator('a.post-nav__next').click();
  await expect(page.locator('h1')).toHaveText('C 제목');
  expect(calls).toEqual(['/api/posts/tech/a', '/api/posts/tech/b', '/api/posts/tech/c']);
});

test('external link card in a post is filled from /api/link-preview (text only); failures keep the domain card', async ({ page }) => {
  const url = 'https://example.org/a?x=1&y=2';
  const md = `\`\`\`link\nurl: ${url}\n\`\`\`\n\n\`\`\`link\nurl: https://down.example.org/z\n\`\`\`\n\n\`\`\`link\nurl: https://hand.example.org/h\ntitle: 손으로 쓴 제목\n\`\`\``;
  await mockPost(page, [clone(essay, { contentMd: md })]);
  const asked = [];
  await page.route('**/api/link-preview?*', (route) => {
    const u = new URL(route.request().url()).searchParams.get('url');
    asked.push(u);
    if (u === url) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ title: '<img src=x onerror=alert(1)>메타 제목', description: '메타 설명 & 요약' }) });
    return route.fulfill({ status: 502, contentType: 'application/json', body: '{"error":{"code":"upstream_failed","message":"x"}}' });
  });
  await page.addInitScript(() => {
    const { fetch } = window;
    window.previews = [];
    window.fetch = async (...a) => {
      const r = await fetch(...a);
      if (String(a[0]).includes('/api/link-preview')) window.previews.push(r);
      return r;
    };
  });
  await page.goto(href(essay.post.slug));
  const cards = page.locator('.article a.link-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0).locator('.link-card__title')).toHaveText('<img src=x onerror=alert(1)>메타 제목'); // text, not markup
  await expect(cards.nth(0).locator('.link-card__desc')).toHaveText('메타 설명 & 요약');
  await expect(cards.nth(0).locator('img')).toHaveCount(0);
  await expect(cards.nth(1).locator('.link-card__title')).toHaveText('down.example.org'); // failed -> domain fallback
  await expect(cards.nth(1).locator('.link-card__desc')).toHaveCount(0);
  await expect(cards.nth(2).locator('.link-card__title')).toHaveText('손으로 쓴 제목');
  expect(asked.sort()).toEqual([url, 'https://down.example.org/z'].sort()); // hand-written card is never looked up
  // an unread error body leaves its request open in Chrome, so the page never goes idle
  await expect.poll(() => page.evaluate(() => window.previews.map((r) => r.bodyUsed))).toEqual([true, true]);
});

test('youtube fence: only the thumbnail loads before click, no iframe; click swaps in a youtube-nocookie iframe; modified click and bad ids do not', async ({ page }) => {
  const id = 'dQw4w9WgXcQ';
  const md = `\`\`\`youtube\nurl: https://youtu.be/${id}?t=1m5s\ntitle: 테스트 영상\n\`\`\`\n\n\`\`\`youtube\nhttps://www.youtube.com/watch?v=${id}\n\`\`\`\n\n\`\`\`youtube\nurl: https://evil.example/watch?v=${id}\n\`\`\`\n\n<iframe src="https://www.youtube.com/embed/${id}"></iframe>`;
  await mockPost(page, [clone(essay, { contentMd: md })]);
  const yt = [];
  page.on('request', (r) => /youtube|ytimg|google/.test(new URL(r.url()).hostname) && yt.push(r.url()));
  await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"/>' }));
  await page.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  await page.goto(href(essay.post.slug));
  const boxes = page.locator('.article .video-embed');
  await expect(boxes).toHaveCount(2);
  await expect(page.locator('.article iframe')).toHaveCount(0); // raw <iframe> in markdown is stripped, embeds are not iframes yet
  await expect(page.locator('.article pre')).toHaveCount(1); // the evil.example block stayed a code block
  await expect(boxes.nth(0).locator('img.video-embed__thumb')).toHaveAttribute('src', `https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
  await expect(boxes.nth(0).locator('img.video-embed__thumb')).toHaveAttribute('referrerpolicy', 'no-referrer');
  await expect(boxes.nth(0).locator('img.video-embed__thumb')).toHaveAttribute('alt', '테스트 영상 썸네일'); // never alt="" (Naver)
  await expect(boxes.nth(1).locator('img.video-embed__thumb')).toHaveAttribute('alt', 'YouTube 영상 썸네일');
  await expect(boxes.nth(0).getByRole('link')).toHaveAccessibleName('테스트 영상 (youtube.com)');
  await expect.poll(() => yt.length).toBeGreaterThan(0); // the thumbnail (same id twice = one request); never an iframe / nocookie request before a click
  expect(yt.every((u) => u.startsWith('https://i.ytimg.com/vi/'))).toBe(true);
  const first = boxes.nth(0).locator('a.video-embed__play');
  await expect(first).toHaveAttribute('href', `https://www.youtube.com/watch?v=${id}&t=65`); // no-JS / new-tab fallback
  await expect(first.locator('.video-embed__label')).toHaveText('테스트 영상');
  // ctrl-click is left to the browser (new tab), page unchanged
  await first.click({ modifiers: ['Control'], noWaitAfter: true }).catch(() => {});
  await expect(page.locator('.article iframe')).toHaveCount(0);
  await first.click();
  const f = page.locator('.article .video-embed iframe');
  await expect(f).toHaveCount(1);
  await expect(f).toHaveAttribute('src', `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&start=65`);
  await expect(f).toHaveAttribute('title', '테스트 영상');
  await expect(f).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  await expect(boxes.nth(1).locator('iframe')).toHaveCount(0); // other embeds stay untouched
});

test('youtube embed ignores a spoofed data-video (raw html in markdown) and cleans up on navigation', async ({ page }) => {
  await mockPost(page, [clone(essay, { contentMd: '<div class="video-embed" data-video="x&quot;><script>1</script>"><a class="video-embed__play" href="https://youtu.be/dQw4w9WgXcQ">x</a></div>' })]);
  await page.context().route(/youtu(\.be|be\.com|be-nocookie\.com)/, (r) => r.abort()); // also the popup a plain click opens
  await page.goto(href(essay.post.slug));
  const a = page.locator('.article a.video-embed__play');
  await a.click({ noWaitAfter: true }).catch(() => {});
  await expect(page.locator('.article iframe')).toHaveCount(0);
});

test('image zoom: click / Enter opens a modal dialog with the large image; Esc, click and the button close it; links and thumbnails are skipped', async ({ page }) => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await page.route('https://asset.taeuk.site/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(png.split(',')[1], 'base64') }));
  await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(png.split(',')[1], 'base64') }));
  const md = '![첫 사진](https://asset.taeuk.site/posts/a.png)\n\n[![링크 사진](https://asset.taeuk.site/posts/b.png)](https://example.org)\n\n![둘째](https://asset.taeuk.site/posts/c.png)\n\n```youtube\nhttps://youtu.be/dQw4w9WgXcQ\n```';
  await mockPost(page, [clone(essay, { contentMd: md })]);
  await page.goto(href(essay.post.slug));
  const zoomables = page.locator('.article img.zoomable');
  await expect(zoomables).toHaveCount(2); // the linked image and the youtube thumbnail are not zoomable
  await expect(zoomables.nth(0)).toHaveAttribute('role', 'button');
  await expect(zoomables.nth(0)).toHaveAttribute('aria-label', '이미지 크게 보기: 첫 사진');
  const dlg = page.locator('dialog.image-zoom');
  await expect(dlg).toHaveCount(0);
  await zoomables.nth(0).click();
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('img')).toHaveAttribute('src', 'https://asset.taeuk.site/posts/a.png');
  await expect(dlg.locator('img')).toHaveAttribute('alt', '첫 사진');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(zoomables.nth(0)).toBeFocused(); // focus returns to the image
  await page.keyboard.press('Enter'); // keyboard opens it too
  await expect(dlg).toBeVisible();
  await dlg.locator('.image-zoom__close').click();
  await expect(dlg).toHaveCount(0);
  await zoomables.nth(1).click();
  await expect(dlg.locator('img')).toHaveAttribute('src', 'https://asset.taeuk.site/posts/c.png');
  await dlg.locator('img').click(); // clicking the image closes
  await expect(dlg).toHaveCount(0);
  await page.locator('.article .video-embed__thumb').click({ noWaitAfter: true }); // thumbnail click = play, not zoom
  await expect(dlg).toHaveCount(0);
  // Ctrl-click leaves the image alone
  await zoomables.nth(0).click({ modifiers: ['Control'] });
  await expect(dlg).toHaveCount(0);
  await zoomables.nth(0).click();
  await expect(dlg).toBeVisible();
});

test('TOC: a sticky column right of the body from 981px, a collapsed <details> above the body up to 980px; no left sidebar', async ({ page }) => {
  await mockPost(page, [tech]);
  for (const width of [1440, 981]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(href(tech.post.slug));
    await expect(page.locator('.post-toc nav')).toBeVisible();
    await expect(page.locator('details.post-toc-mobile')).toBeHidden();
    const g = await page.evaluate(() => ({ head: document.querySelector('.post-head').getBoundingClientRect(), art: document.querySelector('.article').getBoundingClientRect(), toc: document.querySelector('.post-toc').getBoundingClientRect() }));
    expect(Math.abs(g.toc.top - g.head.top), `@${width}`).toBeLessThanOrEqual(1); // starts on the crumb row
    expect(g.toc.left).toBeGreaterThanOrEqual(g.art.right + 63); // 64px gap at least
    expect(Math.round(g.toc.width)).toBe(256);
  }
  await page.setViewportSize({ width: 980, height: 900 });
  await expect(page.locator('details.post-toc-mobile')).toBeVisible();
  await expect(page.locator('.post-toc')).toBeHidden();
  await expect(page.locator('.post-sidenav, .post-sidenav-mobile, .sidenav')).toHaveCount(0);
});

test('date line: publish date in Korean, revision date (edge prerender and SPA) only when the post has one, reading time', async ({ page }) => {
  const revised = clone(tech, { updated: '2026-11-25' });
  await mockPost(page, [revised]);
  await page.goto(href(tech.post.slug));
  const meta = page.locator('.post-head .post-info');
  await expect(meta.locator('time[datetime="2026-11-25"]')).toHaveText('2026년 11월 25일');
  await expect(meta).toHaveText(`2026년 11월 20일 수정 2026년 11월 25일 ${tech.post.readingMinutes}분 분량`);
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('.post-head .post-info')).not.toContainText('수정');
});

test('tags: after the body as bordered words without links or "#"', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  const tags = page.locator('.post-tags .post-tag');
  await expect(tags).toHaveText(tech.post.tags);
  await expect(page.locator('.post-tags a, .post-head .post-tags')).toHaveCount(0);
  const after = await page.evaluate(() => document.querySelector('.post-body').compareDocumentPosition(document.querySelector('.post-tags')));
  expect(after & 4).toBeTruthy();
  await expect(tags.first()).toHaveCSS('border-top-style', 'solid');
});

test('long tech article: off-screen blocks skip layout (content-visibility) with room for focus rings; code blocks and essays keep normal rendering', async ({ page }) => {
  await mockPost(page, [tech, essay]);
  await page.goto(href(tech.post.slug));
  const cv = (sel) => page.locator(sel).first().evaluate((el) => [getComputedStyle(el).contentVisibility, getComputedStyle(el).overflowClipMargin]);
  expect(await cv('.article > p')).toEqual(['auto', '8px']); // 2px ring + 4px offset fit inside the 8px clip margin
  // code blocks render normally: their dark background must be there for contrast checkers (axe saw the page color behind them)
  expect((await cv('.article > .code-block'))[0]).toBe('visible');
  await page.goto(href(essay.post.slug));
  await expect(page.locator('.article.essay')).toBeVisible();
  expect((await cv('.article.essay > p'))[0]).toBe('visible'); // the reading-progress bar reads scrollHeight
});

test('long tech article: blocks with links keep their real height off screen, so a link never lies over the next block (target-size)', async ({ page }) => {
  const text = Array.from({ length: 30 }, () => '화면 밖으로 밀어내는 문단이다.').join('\n\n');
  const link = (i) => `[참고 자료 ${i + 1}](https://example.com/${i + 1})`;
  const rows = Array.from({ length: 12 }, (_, i) => link(i));
  const table = ['| 자료 | 설명 |', '|---|---|', ...rows.map((r) => `| ${r} | 설명 |`)].join('\n');
  const long = `${'링크 앞에 놓인 긴 한국어 문장이다. '.repeat(20)}${link(0)}`;
  await mockPost(page, [clone(tech, { contentMd: [text, table, long, '사이 문단이다.', rows.map((r) => `- ${r}`).join('\n')].join('\n\n') })]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(href(tech.post.slug));
  await expect(page.locator('.post-all a')).toBeAttached();
  const over = await page.evaluate(() =>
    [...document.querySelectorAll('.article > *')].flatMap((b) => {
      const links = b.querySelectorAll('[href]');
      return links.length ? [[b.tagName, Math.max(0, Math.round([...links].at(-1).getBoundingClientRect().bottom - b.getBoundingClientRect().bottom))]] : [];
    }));
  expect(over).toEqual([['DIV', 0], ['P', 0], ['UL', 0]]); // the table, the long paragraph, the closing list
});

// Long Korean paragraphs, as in real posts, and webfonts that arrive after the jump, as on a real network: the swap
// rewraps the text above the target, so it changes height.
async function deepLinkBeforeFonts(page) {
  const long = Array.from({ length: 10 }, () => '글꼴이 바뀌면 줄바꿈 위치가 달라지고 문단의 높이도 함께 달라지는 긴 한국어 문장이다. '.repeat(6)).join('\n\n');
  await mockPost(page, [clone(tech, { contentMd: ['하나', '둘', '셋', '넷'].map((h) => `## ${h}\n\n${long}`).join('\n\n') })]);
  await page.route(/\.woff2(\?|$)/, async (r) => { await new Promise((res) => setTimeout(res, 800)); await r.continue(); });
  await page.setViewportSize({ width: 390, height: 844 });
  const top = () => page.evaluate(() => Math.round(document.getElementById('toc-heading-3').getBoundingClientRect().top));
  await page.goto(`${href(tech.post.slug)}#toc-heading-3`);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  const margin = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('toc-heading-3')).scrollMarginTop));
  await expect.poll(top).toBe(margin);
  const fontsIn = () => expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded' && f.family.includes('Pretendard'))), { timeout: 10000 }).toBe(true);
  return { top, margin, fontsIn };
}

test('deep link to the last heading lands on it and stays there while the blocks around it render and the webfonts swap in', async ({ page }) => {
  const { top, margin, fontsIn } = await deepLinkBeforeFonts(page);
  await fontsIn();
  await page.waitForTimeout(500);
  expect(await top()).toBe(margin);
});

test('deep link: once the reader scrolls, the webfont swap does not pull the page back to the heading', async ({ page }) => {
  const { top, margin, fontsIn } = await deepLinkBeforeFonts(page);
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, -600);
  await expect.poll(top).toBeGreaterThan(margin + 300);
  await fontsIn();
  await page.waitForTimeout(500);
  expect(Math.abs((await top()) - margin)).toBeGreaterThan(100);
});

test('TOC click to the last heading (blocks in between never rendered) lands on it and stays there', async ({ page }) => {
  await mockPost(page, [tech]);
  await page.goto(href(tech.post.slug));
  await expect(page.locator('h1')).toBeVisible();
  // a reader clicks after the webfonts are in (a swap right after a jump rewraps the text above it; deep links have their own hold)
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded' && f.family.includes('Pretendard')))).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  const top = () => page.evaluate(() => Math.round(document.getElementById('toc-heading-3').getBoundingClientRect().top));
  await page.locator(`.post-toc ${TOC} a`).last().click();
  await expect(page).toHaveURL(/#toc-heading-3$/);
  const margin = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('toc-heading-3')).scrollMarginTop));
  await expect.poll(top).toBe(margin);
  await page.waitForTimeout(500);
  expect(await top()).toBe(margin);
});
