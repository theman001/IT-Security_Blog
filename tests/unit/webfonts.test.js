import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rangeHits } from '../../src/lib/webfonts.js';

const cps = (s) => [...new Set([...s].map((c) => c.codePointAt(0)))].sort((a, b) => a - b);

test('rangeHits: single code points and ranges, lower or upper case hex, with or without spaces', () => {
  assert.equal(rangeHits('U+41', cps('A')), true);
  assert.equal(rangeHits('U+ac00-ac7f', cps('가')), true); // 가 = U+AC00 (range start)
  assert.equal(rangeHits('U+F9CA-FA0B, U+AC00-AC7F', cps('\uAC7F')), true); // range end
  assert.equal(rangeHits('U+AC01-AC7F,U+42', cps('가A')), false);
});
test('rangeHits: wildcard ranges (U+4??) and empty text', () => {
  assert.equal(rangeHits('U+4??', cps('ѐ')), true);
  assert.equal(rangeHits('U+4??', cps('Ԁ')), false);
  assert.equal(rangeHits('U+0-10FFFF', []), false);
});
