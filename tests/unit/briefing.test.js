import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBriefingDate, briefingTitle, briefingHref, briefingLayoutHtml, BRIEFING_EMPTY, BRIEFING_LABEL, BRIEFING_DESCRIPTION, BRIEFING_NOTE } from '../../src/lib/briefing.js';

test('isBriefingDate accepts real calendar dates only', () => {
  assert.equal(isBriefingDate('2026-12-02'), true);
  for (const s of ['2026-02-30', '2026-1-2', '2026-12-02x', '', null, undefined, 20261202, '../x', '2026-13-01', '0000-01-01', '0999-01-01']) assert.equal(isBriefingDate(s), false, String(s));
});
test('title and href', () => {
  assert.equal(briefingTitle('2026-12-02'), '12월 2일 보안 브리핑');
  assert.equal(briefingTitle('2026-01-10'), '1월 10일 보안 브리핑');
  assert.equal(briefingHref(), '/briefing');
  assert.equal(briefingHref('2026-12-02'), '/briefing/2026-12-02');
});
test('fixed strings', () => {
  assert.equal(BRIEFING_EMPTY, '아직 브리핑이 없습니다.');
  assert.equal(BRIEFING_LABEL, 'Briefing');
  assert.equal(BRIEFING_DESCRIPTION, '국내외 보안 뉴스, 보안 공지, 취약점, 랜섬웨어 동향을 하루 한 번 정리한 브리핑.');
});
test('layout: date column, header (crumb, title, long date + weekday, AI note), reserved mobile date box, body, tail; escaping', () => {
  const html = briefingLayoutHtml({ date: '2026-12-09' }, { bodyHtml: '<p>b</p>', tailHtml: '<nav>t</nav>' });
  const parts = ['<div class="briefing">', '<div class="b-days"></div>', '<p class="b-crumb"><a data-link href="/briefing">브리핑</a></p>',
    '<h1 class="b-title">12월 9일 보안 브리핑</h1>', '<time datetime="2026-12-09">2026년 12월 9일 수요일</time>', `<span>${BRIEFING_NOTE}</span>`,
    '<details class="b-days-mobile"><summary>다른 날짜 보기</summary></details>', '<article class="article"><p>b</p></article>', '<nav>t</nav>'];
  let at = -1;
  for (const c of parts) {
    assert.ok(html.indexOf(c) > at, c); // present, in this order
    at = html.indexOf(c);
  }
  assert.ok(BRIEFING_NOTE.includes('AI'), 'AI disclosure in the header');
  assert.equal((html.match(/<h1/g) ?? []).length, 1);
  assert.ok(!briefingLayoutHtml({ date: '<x>' }).includes('<x>'));
});
