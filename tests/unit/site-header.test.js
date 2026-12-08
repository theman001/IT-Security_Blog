import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteHeaderHtml } from '../../src/lib/site-header.js';

const navHrefs = (h) => [...h.matchAll(/<a href="([^"]*)"[^>]* data-link/g)].map((m) => m[1]);
const current = (h) => [...h.matchAll(/<a href="([^"]*)"[^>]* aria-current="page"/g)].map((m) => m[1]);

test('site header: brand, support link, five nav links, theme toggle with no pressed state yet', () => {
  const h = siteHeaderHtml('/about');
  assert.match(h, /^<div class="site-header__inner">/);
  assert.ok(h.includes('<span class="site-header__title">TheMan의 Patch Notes</span><span class="site-header__sub">IT Blog</span>'));
  assert.ok(h.includes('<a class="support-widget" href="https://litt.ly/theman" target="_blank" rel="noopener noreferrer"'));
  const nav = h.slice(h.indexOf('<nav'), h.indexOf('</nav>'));
  assert.deepEqual(navHrefs(nav), ['/', '/tech', '/trends', '/essays', '/briefing']);
  // aria-pressed is set in the browser (theme lives in localStorage); CSS hides both icons until then
  assert.ok(h.includes('<button type="button" class="theme-toggle" aria-label="다크 모드">') && !h.includes('aria-pressed'));
});

test('aria-current marks the section of the path, nothing elsewhere', () => {
  const cases = [
    ['/', ['/']],
    ['/tech', ['/tech']],
    ['/posts/tech/security/x', ['/tech']],
    ['/posts/essays/y', ['/essays']],
    ['/briefing', ['/briefing']],
    ['/briefing/2026-12-08', ['/briefing']],
    ['/about', []],
    ['/nope', []],
  ];
  for (const [path, want] of cases) assert.deepEqual(current(siteHeaderHtml(path)), want, path);
});

test('section links carry their accent (data-accent); Home and Briefing keep the default', () => {
  const nav = siteHeaderHtml('/tech');
  const accents = [...nav.matchAll(/<a href="([^"]*)"[^>]* data-link([^>]*)>/g)].map((m) => [m[1], m[2].match(/data-accent="([^"]*)"/)?.[1] ?? null]);
  assert.deepEqual(accents, [['/', null], ['/tech', 'tech'], ['/trends', 'trends'], ['/essays', 'essays'], ['/briefing', null]]);
});
