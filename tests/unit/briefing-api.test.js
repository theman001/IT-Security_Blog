import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleBriefings } from '../../functions/_lib/handlers.js';
import { listBriefings, getBriefing } from '../../functions/_lib/queries.js';

const mk = (path, { method = 'GET', params = {} } = {}) => ({ request: new Request('http://x' + path, { method }), env: {}, params });
const fakeDb = (rows = []) => {
  const calls = [];
  return { calls, query: async (text, params) => (calls.push({ text, params }), rows) };
};
const deps = (db) => ({ getDb: () => db });
const ROW = { date: '2026-12-02', content_md: 'm', prev: null, next: '2026-12-03' };

test('non-GET -> 405 with Allow: GET', async () => {
  const r = await handleBriefings(mk('/api/briefings', { method: 'POST' }), deps(fakeDb()));
  assert.equal(r.status, 405);
  assert.equal(r.headers.get('allow'), 'GET');
});
test('bad limit -> 400, no db call; default 1000; explicit limit bound', async () => {
  for (const q of ['limit=0', 'limit=1001', 'limit=abc', 'limit=1.5', 'limit=']) {
    const db = fakeDb();
    const r = await handleBriefings(mk('/api/briefings?' + q), deps(db));
    assert.equal(r.status, 400, q);
    assert.equal(db.calls.length, 0, q);
  }
  let db = fakeDb([{ date: '2026-12-02' }]);
  let r = await handleBriefings(mk('/api/briefings'), deps(db));
  assert.deepEqual(await r.json(), { items: [{ date: '2026-12-02' }] });
  assert.deepEqual(db.calls[0].params, [1000]);
  db = fakeDb([]);
  await handleBriefings(mk('/api/briefings?limit=1'), deps(db));
  assert.deepEqual(db.calls[0].params, [1]);
});
test('detail: latest, dated, trailing-slash param, missing -> 404', async () => {
  let db = fakeDb([ROW]);
  let r = await handleBriefings(mk('/api/briefings/latest', { params: { date: ['latest'] } }), deps(db));
  assert.equal(r.status, 200);
  assert.deepEqual(db.calls[0].params, [null]);
  db = fakeDb([ROW]);
  r = await handleBriefings(mk('/api/briefings/2026-12-02', { params: { date: ['2026-12-02', ''] } }), deps(db));
  assert.deepEqual(await r.json(), { date: '2026-12-02', content: 'm', prev: null, next: '2026-12-03' });
  assert.deepEqual(db.calls[0].params, ['2026-12-02']);
  r = await handleBriefings(mk('/api/briefings/2026-12-02', { params: { date: '2026-12-02' } }), deps(fakeDb([])));
  assert.equal(r.status, 404);
  assert.equal((await r.json()).error.code, 'not_found');
});
test('invalid date -> 400 no db; extra segment -> 404', async () => {
  for (const d of ['2026-02-30', '..', '2026-1-2']) {
    const db = fakeDb();
    const r = await handleBriefings(mk('/api/briefings/' + d, { params: { date: [d] } }), deps(db));
    assert.equal(r.status, 400, d);
    assert.equal((await r.json()).error.code, 'bad_request');
    assert.equal(db.calls.length, 0, d);
  }
  const db = fakeDb([ROW]);
  const r = await handleBriefings(mk('/api/briefings/2026-12-02/x', { params: { date: ['2026-12-02', 'x'] } }), deps(db));
  assert.equal(r.status, 404);
  assert.equal(db.calls.length, 0);
});
test('db error -> 500 no-store, no leak', async (t) => {
  t.mock.method(console, 'error', () => {});
  const boom = { query: async () => { throw new Error('postgres://u:secret@h/db'); } };
  const r = await handleBriefings(mk('/api/briefings'), deps(boom));
  assert.equal(r.status, 500);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.doesNotMatch(JSON.stringify(await r.json()), /secret|postgres/);
});
test('queries: listBriefings / getBriefing', async () => {
  const db = fakeDb([{ date: '2026-12-02' }]);
  assert.deepEqual(await listBriefings(db, { limit: 5 }), [{ date: '2026-12-02' }]);
  assert.ok(db.calls[0].text.includes('to_char('));
  assert.ok(!db.calls[0].text.includes('content_md'));
  assert.deepEqual(db.calls[0].params, [5]);
  const g = fakeDb([ROW]);
  assert.deepEqual(await getBriefing(g, '2026-12-02'), { date: '2026-12-02', content: 'm', prev: null, next: '2026-12-03' });
  assert.ok(g.calls[0].text.includes('to_char('));
  assert.ok(!g.calls[0].text.includes('2026-12-02'));
  assert.deepEqual(g.calls[0].params, ['2026-12-02']);
  assert.equal(await getBriefing(fakeDb([]), null), null);
});
