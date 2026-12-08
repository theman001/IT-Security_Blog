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
test('layout structure, tail and escaping', () => {
  const html = briefingLayoutHtml({ date: '2026-12-02' }, { bodyHtml: '<p>b</p>', tailHtml: '<nav>t</nav>' });
  for (const c of ['class="post post--tech post--briefing"', '<div class="post-sidenav"></div>', '<h1 class="post-title">12월 2일 보안 브리핑</h1>',
    '<a data-link href="/briefing">Briefing</a>', '<time datetime="2026-12-02">2026-12-02</time>', '<article class="article"><p>b</p></article>', '<nav>t</nav>']) assert.ok(html.includes(c), c);
  assert.ok(html.includes(`<p class="post-lead">${BRIEFING_NOTE}</p>`) && BRIEFING_NOTE.includes('AI'), 'AI disclosure in the header');
  assert.ok(html.indexOf('post-sidenav') < html.indexOf('post-head') && html.indexOf('post-head') < html.indexOf('post-body') && html.indexOf('post-body') < html.indexOf('<nav>t</nav>'));
  assert.ok(!briefingLayoutHtml({ date: '<x>' }).includes('<x>'));
});
test('briefing: mobile date list <details> is reserved before the body (no shift when the dates arrive)', () => {
  const html = briefingLayoutHtml({ date: '2026-12-02', content_md: '' });
  assert.ok(/<\/header>\n<details class="post-sidenav-mobile"><summary>브리핑 날짜<\/summary><\/details>\n<div class="post-body">/.test(html), html);
});
