import { test, expect } from '@playwright/test';
import { mockSite } from './mock-api.js';
import { siteFooterHtml } from '../../src/lib/site-footer.js';

// Test pages are registered through the router module itself: the dev server serves
// the same module instance main.js uses, so no test hook ships in the app.
const setup = (page) =>
  page.evaluate(async () => {
    const { route } = await import('/src/router.js');
    const w = window;
    w.renders = 0;
    w.unmounts = [];
    const mk = (title, extra = {}) => ({
      render: (d) => (w.renders++, { title, html: `<h1>${title}</h1><a data-link href="/b">to b</a><a data-link href="#x">hash</a>${d ?? ''}` }),
      unmount: () => w.unmounts.push(title || 'home'),
      ...extra,
    });
    route('/', mk(''));
    route('/a', mk('A'));
    route('/b', mk('B'));
    route('/p/:id', { load: async (p) => `<p id="param">${p.id}</p>`, ...mk('P') });
    route('/s/*', { load: async (p) => `<p id="param">${p['*']}</p>`, ...mk('S') });
    route('/slow', { load: () => new Promise((r) => (w.releaseSlow = r)).then(() => '<p>slow-data</p>'), ...mk('Slow') });
    route('/boom', { load: async () => { throw new Error('<b>nope</b>'); }, ...mk('Boom') });
    const { navigate } = await import('/src/router.js');
    w.go = navigate;
    w.marker = 'same-document';
  });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.fulfill({ status: 500, body: '{}' }));
});

test('theme toggle persists across reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const btn = page.getByRole('button', { name: "다크 모드" });
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await btn.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: "다크 모드" })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: "다크 모드" }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('stored theme is applied before DOMContentLoaded (no flash)', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'dark');
    new MutationObserver((_, ob) => {
      if (document.documentElement.dataset.theme) {
        window.__setAt = document.readyState;
        ob.disconnect();
      }
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-theme'] }); // <html> may not exist yet
  });
  await page.goto('/');
  expect(await page.evaluate(() => window.__setAt)).toBe('loading');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('no stored theme leaves data-theme unset and follows OS', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBeUndefined();
  await expect(page.getByRole('button', { name: "다크 모드" })).toHaveAttribute('aria-pressed', 'true');
});

test('internal link click uses pushState, focuses #main, sets title', async ({ page }) => {
  await page.goto('/a');
  await setup(page);
  await page.evaluate(() => window.go('/a', { replace: true }));
  await expect(page).toHaveTitle('A - TheMan의 Patch Notes');
  await page.locator('#main a[href="/b"]').click();
  await expect(page).toHaveURL(/\/b$/);
  await expect(page.locator('#main h1')).toHaveText('B');
  await expect(page.locator('#main')).toBeFocused();
  await expect(page).toHaveTitle('B - TheMan의 Patch Notes');
  expect(await page.evaluate(() => window.marker)).toBe('same-document');
  expect(await page.evaluate(() => window.unmounts)).toEqual(['A']);
});

test('header links navigate and mark aria-current', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(async () => {
    const { route } = await import('/src/router.js');
    route('/briefing', { render: () => ({ title: 'Briefing', html: '<h1>Briefing</h1>' }) });
    route('/tech', { render: () => ({ title: 'Tech', html: '<h1>Tech</h1>' }) });
    window.go('/');
  });
  await expect(page).toHaveTitle('TheMan의 Patch Notes - IT Security Blog');
  const nav = page.locator('header nav');
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Home'); // the home page marks Home only
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
  await nav.getByRole('link', { name: 'Briefing' }).click();
  await expect(page).toHaveURL(/\/briefing$/);
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Briefing');
  await nav.getByRole('link', { name: 'Tech' }).click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Tech');
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
  expect(await nav.getByRole('link').allTextContents()).toEqual(['Home', 'Tech', 'Trends', 'Essays', 'Briefing']);
  await page.goBack();
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Briefing');
});

test('back/forward re-render without reload', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(() => window.go('/a'));
  await page.evaluate(() => window.go('/b'));
  await expect(page.locator('#main h1')).toHaveText('B');
  await page.goBack();
  await expect(page.locator('#main h1')).toHaveText('A');
  await page.goBack();
  await expect(page).toHaveTitle('TheMan의 Patch Notes - IT Security Blog');
  await page.goForward();
  await expect(page.locator('#main h1')).toHaveText('A');
  expect(await page.evaluate(() => window.marker)).toBe('same-document');
});

test('hash-only change does not re-render (click and back)', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(() => window.go('/a'));
  const before = await page.evaluate(() => window.renders);
  await page.locator('#main a[href="#x"]').click();
  await expect(page).toHaveURL(/\/a#x$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/a$/);
  expect(await page.evaluate(() => window.renders)).toBe(before);
  expect(await page.evaluate(() => window.marker)).toBe('same-document');
});

test('params and splat are decoded; splat is one slash-joined string', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(() => window.go('/p/a%20b'));
  await expect(page.locator('#param')).toHaveText('a b');
  await page.evaluate(() => window.go('/s/Security/Hack%20X/한글'));
  await expect(page.locator('#param')).toHaveText('Security/Hack X/한글');
});

test('stale async load never renders after a newer navigation', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(() => { window.go('/slow'); });
  await page.evaluate(() => window.go('/b'));
  await expect(page.locator('#main h1')).toHaveText('B');
  await page.evaluate(() => window.releaseSlow());
  await page.waitForTimeout(100);
  await expect(page.locator('#main h1')).toHaveText('B');
  await expect(page).toHaveTitle('B - TheMan의 Patch Notes');
  await expect(page.locator('#main')).not.toContainText('slow-data');
});

test('navigation and theme toggle cross-fade via View Transitions; reduced motion skips them', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await setup(page);
  await page.evaluate(() => {
    window.vt = 0;
    const orig = document.startViewTransition.bind(document);
    document.startViewTransition = (cb) => (window.vt++, orig(cb));
  });
  const html = page.locator('html');
  const toggle = page.locator('.theme-toggle');
  await page.evaluate(() => window.go('/a'));
  await expect(page.locator('#main h1')).toHaveText('A');
  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.vt)).toBe(2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.go('/b'));
  await expect(page.locator('#main h1')).toHaveText('B');
  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => window.vt)).toBe(2);
});

test('a transition overtaken by a newer navigation never mounts its page', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(async () => {
    const { route } = await import('/src/router.js');
    const w = window;
    w.mounts = [];
    const mk = (t) => ({ render: () => ({ title: t, html: `<h1>${t}</h1>` }), mount: () => w.mounts.push(t) });
    route('/va', mk('VA'));
    route('/vb', mk('VB'));
    // start /vb while /va's transition still waits to run its DOM update
    const orig = document.startViewTransition.bind(document);
    document.startViewTransition = (cb) => {
      const t = orig(cb);
      if (location.pathname === '/va') w.go('/vb');
      return t;
    };
  });
  await page.evaluate(() => { window.go('/va'); });
  await expect(page.locator('#main h1')).toHaveText('VB');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.mounts)).toEqual(['VB']);
  await expect(page).toHaveTitle('VB - TheMan의 Patch Notes');
});

test('load error renders escaped message and navigation keeps working', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(() => window.go('/boom'));
  await expect(page.locator('#main')).toContainText('<b>nope</b>');
  await expect(page.locator('#main b')).toHaveCount(0);
  await page.evaluate(() => window.go('/a'));
  await expect(page.locator('#main h1')).toHaveText('A');
});

test('unknown path shows 404; registered not-found page replaces it', async ({ page }) => {
  await page.goto('/nope/x');
  await expect(page.locator('#main')).toContainText('찾을 수 없');
  await setup(page);
  await page.evaluate(async () => {
    const { route } = await import('/src/router.js');
    route('*', { render: () => ({ title: '404', html: '<h1>custom 404</h1>' }) });
    window.go('/still/nope');
  });
  await expect(page.locator('#main h1')).toHaveText('custom 404');
});

test('shell landmarks: skip link, main, footer privacy link', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('a.skip-link')).toHaveAttribute('href', '#main');
  await expect(page.locator('main#main')).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('footer a[href="/privacy"]')).toBeVisible();
});

test('clicking a link to the current path does not push history; scrolls to top and focuses #main', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(async () => {
    await window.go('/a');
    document.getElementById('main').insertAdjacentHTML('beforeend', '<a data-link href="/a" id="self">self</a><div style="height:3000px"></div>');
  });
  await expect(page.locator('#main h1')).toHaveText('A');
  const len = await page.evaluate(() => history.length);
  await page.evaluate(() => window.scrollTo(0, 800));
  await page.locator('#self').click();
  expect(await page.evaluate(() => history.length)).toBe(len);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('#main')).toBeFocused();
  expect(await page.evaluate(() => window.renders)).toBe(1); // not re-rendered either
});

test('mount() that throws still unmounts the page', async ({ page }) => {
  await page.goto('/');
  await setup(page);
  await page.evaluate(async () => {
    const { route } = await import('/src/router.js');
    route('/bad-mount', {
      render: () => ({ title: 'Bad', html: '<h1>Bad</h1>' }),
      mount: () => { throw new Error('mount failed'); },
      unmount: () => window.unmounts.push('bad-mount'),
    });
    window.go('/bad-mount');
  });
  await expect(page.locator('#main [role="alert"]')).toHaveText('mount failed');
  await page.evaluate(() => window.go('/a'));
  await expect(page.locator('#main h1')).toHaveText('A');
  expect(await page.evaluate(() => window.unmounts)).toEqual(['bad-mount']);
});

test('OS theme change updates the toggle only when no theme is stored', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const btn = page.getByRole('button', { name: '다크 모드' });
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  // an explicit choice wins over later OS changes
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
});

test('OS theme change is ignored when a stored theme exists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('theme', 'light'));
  await page.goto('/');
  const btn = page.getByRole('button', { name: '다크 모드' });
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(150);
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
});

test('footer still mounts (within ~2s) when the page data request never answers', async ({ page }) => {
  await page.route('**/api/**', () => {}); // never fulfilled
  await page.goto('/');
  await expect(page.locator('footer a[href="/privacy"]')).toBeVisible({ timeout: 2000 });
});

// What the edge sends: the footer filled but `hidden`. The Vite dev server has no edge, so inject it into the document.
const edgeHiddenFooter = (page, path = '/about') =>
  page.route((url) => url.pathname === path, async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const res = await route.fetch();
    const html = (await res.text()).replace('<footer></footer>', `<footer class="site-footer" hidden>${siteFooterHtml()}</footer>`);
    if (!html.includes('<footer class="site-footer" hidden>')) return route.abort(); // index.html changed: fail goto loudly, not silently
    return route.fulfill({ response: res, body: html });
  });

test('edge-sent hidden footer: shown once after the first render, never duplicated', async ({ page }) => {
  await mockSite(page);
  await edgeHiddenFooter(page);
  await page.goto('/about');
  await expect(page.locator('footer a[href="/privacy"]')).toBeVisible();
  await expect(page.locator('footer a[href="/privacy"]')).toHaveCount(1);
  await expect(page.locator('footer[hidden]')).toHaveCount(0);
});

test('edge-sent hidden footer stays hidden, then shows within ~2s when the page data request never answers', async ({ page }) => {
  await page.route('**/api/**', () => {}); // never fulfilled; `/` loads data, so this exercises the 1.5s cap
  await edgeHiddenFooter(page, '/');
  await page.goto('/');
  await expect(page.locator('footer')).toBeHidden({ timeout: 500 }); // no `display` on .site-footer, or `hidden` would not hide it
  await expect(page.locator('footer a[href="/privacy"]')).toBeVisible({ timeout: 2000 });
});

test('webfont chunk aborted: no page error; retried once on `online`', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let aborted = 0;
  await page.route('**/fonts*.css*', (route) => (aborted++ ? route.continue() : route.abort()));
  await mockSite(page);
  await page.goto('/about');
  await expect(page.locator('footer a[href="/privacy"]')).toBeVisible();
  await expect.poll(() => aborted).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Pretendard')))).toBe(true);
  expect(errors).toEqual([]);
});

test('custom scrollbars: slim pill thumb on a transparent track (themed via tokens)', async ({ page }) => {
  await page.goto('/about');
  const g = await page.evaluate(() => {
    const cs = (p) => getComputedStyle(document.documentElement, p);
    return { w: cs('::-webkit-scrollbar').width, track: cs('::-webkit-scrollbar-track').backgroundColor, radius: cs('::-webkit-scrollbar-thumb').borderRadius,
      thumb: getComputedStyle(document.documentElement).getPropertyValue('--scrollbar-thumb').trim() };
  });
  expect(g.w).toBe('12px');
  expect(g.track).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  expect(g.radius).toBe('999px');
  expect(g.thumb).toContain('color-mix');
});
