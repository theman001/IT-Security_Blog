import test from 'node:test';
import assert from 'node:assert/strict';
import { siteFooterHtml } from '../../src/lib/site-footer.js';

test('site footer markup: copyright, then About · 문의하기 · 개인정보처리방침 (no RSS link)', () => {
  const h = siteFooterHtml();
  assert.match(h, /^<div class="site-footer__inner">/);
  assert.deepEqual(
    [...h.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]),
    [['/about', 'About'], ['/contact', '문의하기'], ['/privacy', '개인정보처리방침']],
  );
  assert.ok(h.includes('<p class="site-footer__copy">© 2026 ~ 2027 THEMAN</p>'));
  assert.ok(h.indexOf('site-footer__copy') < h.indexOf('<nav'));
  assert.ok(!h.includes('rss.xml')); // RSS lives in About and the <head> link
});
