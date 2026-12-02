import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefingNavHtml } from '../../src/components/briefing-nav.js';

const dates = ['2026-12-02', '2026-12-01', '2026-11-30', '2025-06-03'];

test('briefingNavHtml groups by month (newest first), opens the current month, marks the current link', () => {
  let h = briefingNavHtml(dates, '2026-12-01');
  assert.ok(h.startsWith('<nav class="sidenav" aria-label="브리핑 날짜">'));
  assert.match(h, /<details open><summary><span class="sidenav__name">2026년 12월<\/span><span class="sidenav__count">2<\/span>/);
  assert.match(h, /<details><summary><span class="sidenav__name">2026년 11월<\/span>/);
  assert.match(h, /href="\/briefing\/2026-12-01" aria-current="page">12월 1일</);
  assert.equal((h.match(/aria-current/g) ?? []).length, 1);
  assert.ok(h.indexOf('2026년 12월') < h.indexOf('2026년 11월') && h.indexOf('2026년 11월') < h.indexOf('2025년 6월'));
  h = briefingNavHtml(dates, '2025-06-03');
  assert.match(h, /<details open><summary><span class="sidenav__name">2025년 6월/);
  assert.equal((h.match(/<details open>/g) ?? []).length, 1);
  assert.equal((briefingNavHtml(dates, '').match(/<details open>/g) ?? []).length, 0);
});

test('briefingNavHtml escapes network values', () => {
  assert.ok(!briefingNavHtml(['<x>'], '').includes('<x>'));
  assert.ok(!briefingNavHtml(['2026-12-01'], '"><x>').includes('<x>'));
});
