import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAYS_STEP, briefingDaysHtml, firstCount } from '../../src/components/briefing-nav.js';

const dates = ['2026-12-10', '2026-12-09', '2026-12-08'];

test('briefingDaysHtml: one link per date (MM.DD + weekday, "요일" hidden on phones), newest first, the current one marked', () => {
  const h = briefingDaysHtml(dates, '2026-12-09');
  assert.equal((h.match(/<li>/g) ?? []).length, 3);
  assert.ok(h.startsWith('<li><a class="b-day" data-link href="/briefing/2026-12-10">12.10 <span class="b-day__dow">목<span class="b-day__long">요일</span></span></a></li>'));
  assert.match(h, /href="\/briefing\/2026-12-09" aria-current="page">12\.09 <span class="b-day__dow">수<span class="b-day__long">요일<\/span><\/span>/);
  assert.equal((h.match(/aria-current/g) ?? []).length, 1);
  assert.equal((briefingDaysHtml(dates, '').match(/aria-current/g) ?? []).length, 0);
});

test('firstCount: the newest week, stretched to include the open date', () => {
  const many = Array.from({ length: 30 }, (_, i) => `2026-11-${String(30 - i).padStart(2, '0')}`);
  assert.equal(DAYS_STEP, 7);
  assert.equal(firstCount(many, many[0]), 7);
  assert.equal(firstCount(many, many[6]), 7);
  assert.equal(firstCount(many, many[11]), 12);
  assert.equal(firstCount(many, '2020-01-01'), 7);
});

test('briefingDaysHtml escapes network values', () => {
  assert.ok(!briefingDaysHtml(['<x>'], '').includes('<x>'));
  assert.ok(!briefingDaysHtml(['2026-12-01'], '"><x>').includes('<x>'));
});
