import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockSite, mockBriefings } from './mock-api.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../fixtures/api/${name}.json`, import.meta.url), 'utf8')).content;
const xss = read('briefing-xss');
const daily = read('briefing-daily'); // the real daily shape (synthetic text)
const SECTIONS = ['국내 보안 뉴스', '국외 보안 뉴스', '국내 보안 공지', '취약점', '랜섬웨어'];
const EMOJI = /\p{Extended_Pictographic}/u;
const days = (n) => Array.from({ length: n }, (_, i) => `2026-11-${String(30 - i).padStart(2, '0')}`);

test.beforeEach(async ({ page }) => {
  await mockSite(page); // lists, posts and /api/briefings* defaults
});

test('desktop: header, ARCHIVE column, no TOC, header menu state and prev/next without reload', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/briefing');
  await expect(page.locator('h1')).toHaveText('12월 2일 보안 브리핑');
  await expect(page.locator('h1 .b-title__date')).toHaveText('12월 2일');
  expect(await page.title()).toMatch(/^12월 2일 보안 브리핑/);
  await expect(page.locator('.b-crumb a')).toHaveText(['홈', '브리핑']);
  await expect(page.locator('.b-eyebrow')).toHaveText('DAILY BRIEFING · 2026.12.02 WED');
  await expect(page.locator('.b-eyebrow time')).toHaveAttribute('datetime', '2026-12-02');
  await expect(page.locator('.b-note')).toContainText('AI가 공개 RSS 피드를 요약해');
  await expect(page.locator('.b-days nav[aria-label="브리핑 날짜"]')).toBeVisible();
  await expect(page.locator('.b-days .b-days__label')).toHaveText('ARCHIVE');
  await expect(page.locator('.b-days .b-day')).toHaveCount(3);
  await expect(page.locator('.b-days a[aria-current="page"]')).toHaveAttribute('href', '/briefing/2026-12-02');
  await expect(page.locator('.b-days a[aria-current="page"]')).toHaveText('12.02 수요일');
  await expect(page.locator('.b-days__more')).toHaveCount(0); // 3 dates: all shown
  await expect(page.locator('.b-days-mobile')).toBeHidden();
  await expect(page.locator('.post-toc, .post-toc-mobile')).toHaveCount(0);
  const [col, main] = await Promise.all([page.locator('.b-days').boundingBox(), page.locator('.b-main').boundingBox()]);
  expect(Math.round(col.width)).toBe(200);
  expect(Math.round(main.x - col.x - col.width)).toBe(32);
  expect(Math.round(main.width)).toBe(840); // 1120px page - 2 x 24px padding - 200 - 32
  await expect(page.locator('.site-header__nav a[href="/briefing"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('footer a[href="/about"]')).toBeVisible();
  await expect(page.locator('.post-nav__prev .post-nav__label')).toHaveText('← 이전 브리핑');
  await expect(page.locator('.post-nav__prev .post-nav__title')).toHaveText('12월 1일 보안 브리핑');
  // the newest briefing: no next link, a dashed box says so
  await expect(page.locator('a.post-nav__next')).toHaveCount(0);
  const none = page.locator('p.post-nav__next.post-nav__none');
  await expect(none).toHaveText('다음 브리핑오늘이 최신 브리핑이에요');
  expect(await none.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('dashed');
  const marker = await page.evaluate(() => (window.__same = 1));
  await page.locator('a.post-nav__prev').click();
  await expect(page).toHaveURL('/briefing/2026-12-01');
  await expect(page.locator('h1')).toHaveText('12월 1일 보안 브리핑');
  await expect(page.locator('.b-days a[aria-current="page"]')).toHaveAttribute('href', '/briefing/2026-12-01');
  expect(await page.evaluate(() => window.__same)).toBe(marker);
});

test('daily format: summary cards, one card per area with its count, news lists, open AI boxes, vulnerability groups, ransomware table', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBriefings(page, { content: daily });
  await page.goto('/briefing');
  const secs = page.locator('.article > section.b-sec');
  await expect(secs).toHaveCount(5);
  const h2 = page.locator('.b-sec > h2');
  expect(await h2.evaluateAll((hs) => hs.map((h) => h.firstChild.textContent))).toEqual(SECTIONS);
  await expect(h2).toHaveText(['국내 보안 뉴스 2건', '국외 보안 뉴스 3건', '국내 보안 공지', '취약점 HIGH · CRITICAL', '랜섬웨어 피해 2건']);

  // summary cards: one per known area, each a link to its heading
  const stats = page.locator('nav.b-stats[aria-label="오늘의 브리핑 요약"] a.b-stat');
  await expect(stats).toHaveText([
    '국내 보안 뉴스 2건 기사', '국외 보안 뉴스 3건 기사', '국내 보안 공지 0건', '신규 취약점 3건 업데이트 1 · KEV 1', '랜섬웨어 피해 2건 활성 그룹 2개',
  ]);
  for (let i = 0; i < 5; i++) await expect(stats.nth(i)).toHaveAttribute('href', `#${await h2.nth(i).getAttribute('id')}`);
  expect(await stats.evaluateAll((as) => new Set(as.map((a) => Math.round(a.getBoundingClientRect().top))).size)).toBe(1); // one row of 5

  // news: title link + summary line + source chip; the "… 요약" heading is gone (the h2 names the list)
  const kr = secs.nth(0).locator('.b-item');
  await expect(kr).toHaveCount(2);
  const title = kr.first().locator('.b-item__title a');
  await expect(title).toHaveText('가상 기업, 클라우드 설정 오류로 고객 정보 노출');
  await expect(title).toHaveAttribute('href', 'https://example.com/kr/1');
  await expect(title).toHaveAttribute('rel', /noopener/);
  await expect(kr.first().locator('.b-item__sum')).toHaveText('저장소가 공개 상태로 남아 있었다는 요약 문장입니다.');
  await expect(kr.first().locator('.b-item__src .b-chip')).toHaveText('예시뉴스');
  const en = secs.nth(1).locator('.b-item'); // loose list (blank lines, "*"), then a rule
  await expect(en).toHaveCount(3);
  await expect(en.nth(1).locator('.b-chip')).toHaveText('Sample Security');
  await expect(en.last().locator('.b-item__title a')).toHaveText(['First story', 'Second story']); // two stories in one item
  await expect(en.last().locator('.b-item__title')).toContainText('First story / Second story');
  await expect(secs.nth(1).locator('hr')).toHaveCount(0);
  expect(await page.locator('.article h3').allTextContents()).not.toContain('국내 보안 뉴스 요약');

  // AI analysis: an open box per part, its heading (id kept) after an "AI" badge that stays out of the accessible name
  const ai = secs.nth(0).locator('div.b-ai');
  await expect(ai).toHaveCount(2);
  await expect(ai.locator('h3.b-ai__h')).toHaveText(['보안 인사이트', '위협 동향']);
  await expect(ai.first().locator('h3')).toHaveAttribute('id', /.+/);
  await expect(ai.first()).toBeVisible();
  await expect(ai.first()).toContainText('공개 저장소를 주기적으로 확인해야 합니다.');
  expect(await ai.first().locator('h3').evaluate((h) => getComputedStyle(h, '::before').content)).toContain('"AI"');
  await expect(page.locator('details.b-ai')).toHaveCount(0);

  // no notices: the line stays, no box
  await expect(secs.nth(2).locator('p')).toHaveText('어제 수집된 보안 공지가 없습니다.');
  await expect(secs.nth(2).locator('.b-ai, .b-items')).toHaveCount(0);

  // vulnerabilities: count chips, group heads (title, scope, summary), vendor counts, CVE rows with a level dot
  const vul = secs.nth(3);
  await expect(vul.locator('.b-vcount')).toHaveText(['신규 3', '업데이트 1', 'KEV 추가 1', 'Exploit-DB 0']);
  await expect(vul.locator('.b-vcount__n')).toHaveText(['3', '1', '1', '0']);
  const groups = vul.locator('h3.b-sub');
  await expect(groups).toHaveText(['어제 신규 공개 HIGH/CRITICAL 제품 2개 · CVE 3건', '어제 업데이트 HIGH/CRITICAL 제품 1개 · CVE 1건']);
  await expect(groups.locator('.b-sub__scope')).toHaveText(['HIGH/CRITICAL', 'HIGH/CRITICAL']);
  await expect(groups.locator('.b-sub__sum')).toHaveText(['제품 2개 · CVE 3건', '제품 1개 · CVE 1건']);
  const vendors = vul.locator('.b-vendor');
  await expect(vendors).toHaveCount(3);
  await expect(vendors.first().locator('strong')).toHaveText('Example Mail Server');
  await expect(vendors.locator('.b-vendor__n')).toHaveText(['2건', '1건', '1건']);
  const cve = vendors.first().locator('.b-cve').first();
  await expect(cve.locator('a.b-cve__id')).toHaveText('CVE-2026-100001');
  await expect(cve.locator('a.b-cve__id')).toHaveAttribute('href', 'https://nvd.nist.gov/vuln/detail/CVE-2026-100001');
  // owner notation (2026-12-13): no emoji, no "점"; the dot follows the highest score (9.0+ crit, 7.0+ high)
  await expect(vendors.locator('.b-sev')).toHaveText(['NVD 9.8 / CNA 10.0 · KEV', 'NVD 7.5', 'NVD 7.8', 'CNA 9.1']);
  expect(await vendors.locator('.b-sev').evaluateAll((s) => s.map((e) => e.dataset.level))).toEqual(['crit', 'high', 'high', 'crit']);
  expect(await cve.locator('.b-sev').evaluate((e) => getComputedStyle(e).color)).toBe('rgb(179, 38, 30)');
  expect(await cve.locator('.b-sev').evaluate((e) => getComputedStyle(e, '::before').backgroundColor)).toBe('rgb(179, 38, 30)');
  await expect(cve.locator('.b-cve__desc')).toHaveText('원격 코드 실행');
  await expect(vendors.nth(1).locator('.b-cve')).toHaveCount(1); // vendor and CVE on one line
  await expect(vendors.nth(1).locator('.b-cve__desc')).toHaveText('종료 경로의 use-after-free');
  // a skipped vendor list is estimated from its rows (vendor heads + CVE lines), not one small block: links in a long list
  // would otherwise overflow onto the blocks below (Lighthouse target-size flagged the footer links)
  const list = vul.locator('.b-vendors').first();
  const rows = (await list.locator('.b-vendor').count()) + (await list.locator('.b-cve').count());
  expect(await list.evaluate((el) => el.style.getPropertyValue('--rows'))).toBe(String(rows));
  expect(await list.evaluate((el) => getComputedStyle(el).containIntrinsicBlockSize)).toBe(`auto ${rows * 48}px`);
  await expect(vul.locator('.b-ai__h')).toHaveText(['인사이트']);

  // ransomware: the table in a box, group chips
  const rw = secs.nth(4);
  await expect(rw.locator('.b-rw th')).toHaveText(['피해 조직', '그룹', '국가', '업종']);
  await expect(rw.locator('.b-rw td .b-chip')).toHaveText(['payload', 'akira']);
  await expect(rw.locator('.b-rw td mark')).toHaveText(['KR']); // only Korean victims are highlighted
  await expect(rw.locator('.b-ai__h')).toHaveText(['주요 동향', '대응 권고']);

  // emoji leave headings, box labels and severity text
  for (const t of await page.locator('.article h2, .article h3, .article h4, .b-sev').allTextContents()) expect(t).not.toMatch(EMOJI);

  // off-screen blocks skip layout block by block inside each area, not area by area, and news lists item by item (the
  // first area is long: TBT)
  const cv = (sel) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).contentVisibility);
  expect(await cv('.article > .b-sec')).toBe('visible');
  expect(await cv('.b-sec > .b-items')).toBe('visible');
  expect(await cv('.b-items > .b-item')).toBe('auto');
  expect(await cv('.b-sec > .b-ai')).toBe('auto');

  // summary card -> the area's card top 24px under the sticky header (blocks skipped by content-visibility are revealed first)
  await stats.nth(3).click();
  await expect(page).toHaveURL(/#/);
  await expect.poll(() => secs.nth(3).evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(96); // 3px band + 68px header + 1px rule + 24px
  expect(await secs.first().locator('.b-item').last().evaluate((el) => el.style.contentVisibility)).toBe('visible');
  expect(await secs.nth(1).locator('.b-ai').last().evaluate((el) => el.style.contentVisibility)).toBe('visible');
});

test('another shape stays as rendered: unknown h3 parts, lists without links, bodies without h2', async ({ page }) => {
  await page.goto('/briefing'); // default fixture: "### … 항목 N" + paragraphs + a CVE table
  await expect(page.locator('.b-sec')).toHaveCount(5);
  await expect(page.locator('.b-sec h3').first()).toHaveText('국내 보안 뉴스 항목 1');
  await expect(page.locator('.b-sec').nth(3).locator('.table-wrap table')).toHaveCount(1);
  await expect(page.locator('.b-items, .b-vendors, .b-ai, nav.b-stats')).toHaveCount(0);

  await mockBriefings(page, { content: '## 국내 보안 뉴스\n\n### 📰 국내 보안 뉴스 요약\n\n- 링크 없는 항목\n  - 요약 줄\n' });
  await page.goto('/briefing');
  await expect(page.locator('.b-sec h3')).toHaveText('국내 보안 뉴스 요약');
  await expect(page.locator('.b-sec ul').first()).toContainText('링크 없는 항목');
  await expect(page.locator('nav.b-stats')).toHaveCount(0); // an area as rendered: no summary card

  await mockBriefings(page, { content: '그냥 문단입니다.\n\n- 목록' });
  await page.goto('/briefing');
  await expect(page.locator('.article > p')).toHaveText('그냥 문단입니다.');
  await expect(page.locator('.b-sec, nav.b-stats')).toHaveCount(0);
});

test('date list: the newest week first (stretched to the open date), "이전 날짜 더 보기" adds a week', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const dates = days(16);
  await mockBriefings(page, { dates });
  await page.goto('/briefing');
  const col = page.locator('.b-days');
  await expect(col.locator('.b-day')).toHaveCount(7);
  await expect(col.locator('.b-days__label')).toHaveText('ARCHIVE');
  await col.locator('.b-days__more').click();
  await expect(col.locator('.b-day')).toHaveCount(14);
  await expect(col.locator('.b-day').nth(7)).toBeFocused();
  await col.locator('.b-days__more').click();
  await expect(col.locator('.b-day')).toHaveCount(16);
  await expect(page.locator('.b-days__more')).toHaveCount(0);
  await expect(page.locator('.b-days-mobile .b-day')).toHaveCount(16); // both copies grow

  await page.goto(`/briefing/${dates[9]}`);
  await expect(col.locator('.b-day')).toHaveCount(10);
  await expect(col.locator('a[aria-current="page"]')).toHaveAttribute('href', `/briefing/${dates[9]}`);
});

test('oldest briefing has no prev link but a next link', async ({ page }) => {
  await page.goto('/briefing/2026-11-30');
  await expect(page.locator('h1')).toHaveText('11월 30일 보안 브리핑');
  await expect(page.locator('a.post-nav__prev')).toHaveCount(0);
  await expect(page.locator('a.post-nav__next')).toHaveAttribute('href', '/briefing/2026-12-01');
  await expect(page.locator('.post-nav__next .post-nav__label')).toHaveText('다음 브리핑 →');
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
  const empty = page.locator('.briefing-empty');
  await expect(empty).toHaveText('아직 브리핑이 없습니다.');
  expect(await page.title()).toMatch(/^Briefing/);
  // the shared empty state (also the list's "아직 글이 없습니다"): a quiet surface box, the line centered
  expect(await empty.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  expect(await empty.evaluate((el) => getComputedStyle(el).textAlign)).toBe('center');
});

test('390px: cards in two columns, dates collapse into "다른 날짜 보기" (two columns, short weekday) above the body, no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBriefings(page, { content: daily });
  await page.goto('/briefing');
  await expect(page.locator('h1')).toHaveText('12월 2일 보안 브리핑');
  await expect(page.locator('.b-days')).toBeHidden();
  const box = page.locator('details.b-days-mobile');
  await expect(box.locator('summary')).toHaveText('다른 날짜 보기');
  expect(await box.evaluate((d) => !!(d.compareDocumentPosition(document.querySelector('.article')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  const tops = await page.locator('a.b-stat').evaluateAll((as) => as.map((a) => Math.round(a.getBoundingClientRect().top)));
  expect(tops[0]).toBe(tops[1]);
  expect(tops[2]).toBeGreaterThan(tops[1]);
  await box.locator('summary').click();
  await expect(box.locator('a[aria-current="page"]')).toBeVisible();
  const [d0, d1] = await Promise.all([box.locator('.b-day').nth(0).boundingBox(), box.locator('.b-day').nth(1).boundingBox()]);
  expect(d0.y).toBe(d1.y);
  await expect(box.locator('.b-day__long').first()).toBeHidden();
  await expect(page.locator('.b-sec').first().locator('h2')).toHaveText('국내 보안 뉴스 2건');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('date list API failure: the collapsed box goes away, the body still renders', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/briefings{,?*}', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"internal","message":"x"}}' }));
  await page.goto('/briefing');
  await expect(page.locator('h1')).toHaveText('12월 2일 보안 브리핑');
  await expect(page.locator('.b-days-mobile')).toHaveCount(0);
  await expect(page.locator('.b-sec').first()).toBeVisible();
});

test('XSS fixture: nothing executes and nothing dangerous survives sanitizing', async ({ page }) => {
  await mockBriefings(page, { content: xss });
  await page.goto('/briefing');
  await expect(page.locator('.article h2').first()).toBeVisible();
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

test('320px: all four menu links fit the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/briefing');
  await expect(page.locator('h1')).toBeVisible();
  const rights = await page.locator('.site-header__nav a').evaluateAll((as) => as.map((a) => a.getBoundingClientRect().right));
  expect(rights).toHaveLength(4);
  for (const r of rights) expect(r).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
