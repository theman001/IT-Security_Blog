import test from 'node:test';
import assert from 'node:assert/strict';
import { Marked } from 'marked';
import { markdownOptions, isExternal, IMAGE_HINT } from '../../src/lib/markdown-core.js';

const O = 'https://e.com';
const p = new Marked(markdownOptions({ origin: O }));

test('markdown-core: imports under node (no DOM)', () => {
  assert.equal(typeof markdownOptions, 'function');
  assert.equal(typeof globalThis.document, 'undefined');
});

test('isExternal', () => {
  assert.equal(isExternal('https://e.com/x', O), false);
  assert.equal(isExternal('https://o.org/x', O), true);
  assert.equal(isExternal('//o.org/x', O), true);
  for (const h of ['/x', 'mailto:a@b.c', '#h', 'http://[']) assert.equal(isExternal(h, O), false, h);
});

test('IMAGE_HINT', () => {
  assert.ok(IMAGE_HINT.test('800x600'));
  assert.ok(!IMAGE_HINT.test('800x600 x'));
  assert.ok(!IMAGE_HINT.test('123456x1'));
});

test('fences: link card opens external urls in a new tab', () => {
  const html = p.parse('```link\nurl: https://o.org/a\n```');
  assert.match(html, /class="link-card"/);
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
});

test('fences: same-site link cards have no target', () => {
  assert.doesNotMatch(p.parse('```link\nurl: /posts/x\n```'), /target=/);
  assert.doesNotMatch(p.parse('```link\nurl: https://e.com/a\n```'), /target=/);
});

test('fences: unsafe link url stays a code block', () => {
  assert.match(p.parse('```link\nurl: javascript:x\n```'), /<pre><code class="language-link">/);
});

test('fences: youtube placeholder carries link and thumbnail attributes', () => {
  const html = p.parse('```youtube\nhttps://youtu.be/dQw4w9WgXcQ\n```');
  for (const s of ['referrerpolicy="no-referrer"', 'loading="lazy"', 'decoding="async"', 'target="_blank"']) assert.ok(html.includes(s), s);
});

test('tilde stays literal', () => {
  assert.doesNotMatch(p.parse('1986~1987 a 1992~1995'), /<del>/);
});
