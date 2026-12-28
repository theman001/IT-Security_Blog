// 8-point grid (DESIGN.md 3): the spacing scale holds only multiples of 8px, plus 4px and 12px for tight spots, and every
// var() used in the styles exists (a removed token would silently drop its declaration).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../../src/styles/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const files = readdirSync(dir).filter((f) => f.endsWith('.css'));

test('spacing tokens and control sizes sit on the 8-point grid', () => {
  const css = read('tokens.css');
  const px = (re) => [...css.matchAll(re)].map((m) => [m[1], parseFloat(m[2]) * 16]);
  const space = px(/(--space-[\w-]+):\s*([\d.]+)rem/g);
  assert.ok(space.length > 5);
  for (const [name, v] of space) assert.ok(v % 8 === 0 || v === 4 || v === 12, `${name} is ${v}px`);
  const sizes = px(/(--(?:logo|theme-btn|touch|dot|btn-height|pill-height|[\w-]+-width|day-col|container)):\s*([\d.]+)rem/g);
  assert.ok(sizes.length > 10);
  for (const [name, v] of sizes) assert.equal(v % 8, 0, `${name} is ${v}px`);
});

test('line heights go through --lh, which base.css rounds to 4px', () => {
  for (const f of files) {
    for (const [, v] of read(f).matchAll(/(?<![\w-])line-height:\s*([^;]+);/g)) {
      assert.ok(/^var\(--(?:lh|space-\d+)\)$|^round\(/.test(v), `${f}: line-height: ${v} (set --lh instead)`);
    }
  }
});

test('every custom property used in the styles is defined', () => {
  const all = files.map(read).join('\n');
  const defined = new Set([...all.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  defined.add('--rows').add('--len'); // set by src/render/briefing-layout.js and src/pages/post.js
  const missing = [...all.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]).filter((n) => !defined.has(n));
  assert.deepEqual([...new Set(missing)], []);
});
