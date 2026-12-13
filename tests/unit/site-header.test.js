import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteHeaderHtml } from '../../src/lib/site-header.js';

const navHrefs = (h) => [...h.matchAll(/<a href="([^"]*)"[^>]* data-link/g)].map((m) => m[1]);
const current = (h) => [...h.matchAll(/<a href="([^"]*)"[^>]* aria-current="page"/g)].map((m) => m[1]);

test('site header: logo links home, four Korean menu links, theme toggle with no pressed state yet', () => {
  const h = siteHeaderHtml('/about');
  assert.match(h, /^<div class="site-header__inner">/);
  assert.match(h, /<a class="site-header__name" href="\/" data-link><svg class="site-logo"[^>]* aria-hidden="true"[^>]*>(<rect [^>]*\/>){4}<\/svg><span>TheMan의 Patch Notes<\/span><\/a>/);
  assert.ok(!h.includes('support-widget') && !h.includes('IT Blog'));
  const nav = h.slice(h.indexOf('<nav'), h.indexOf('</nav>'));
  assert.deepEqual(navHrefs(nav), ['/tech', '/trends', '/essays', '/briefing']);
  assert.deepEqual([...nav.matchAll(/>([^<>]+)<\/a>/g)].map((m) => m[1]), ['기술', '동향', '사유', '브리핑']);
  assert.ok(!nav.includes('data-accent')); // the current link is marked in the foreground color, not a section accent
  // aria-pressed is set in the browser (theme lives in localStorage); CSS hides both icons until then
  assert.ok(h.includes('<button type="button" class="theme-toggle" aria-label="다크 모드">') && !h.includes('aria-pressed'));
});

test('aria-current marks the section of the path, nothing elsewhere', () => {
  const cases = [
    ['/', []],
    ['/tech', ['/tech']],
    ['/posts/tech/security/x', ['/tech']],
    ['/posts/essays/y', ['/essays']],
    ['/categories/tech/security', ['/tech']],
    ['/categories/trends/ai', ['/trends']],
    ['/briefing', ['/briefing']],
    ['/briefing/2026-12-08', ['/briefing']],
    ['/about', []],
    ['/nope', []],
  ];
  for (const [path, want] of cases) assert.deepEqual(current(siteHeaderHtml(path)), want, path);
});
