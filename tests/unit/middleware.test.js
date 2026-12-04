import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../../functions/_middleware.js';

const run = async (url, res = new Response('x', { status: 200, headers: { 'Cache-Control': 'public' } })) =>
  onRequest({ request: new Request(url), next: async () => res });

test('security headers on every response; status, body and existing headers kept', async () => {
  const r = await run('https://blog.example/posts/a', new Response('body', { status: 404, headers: { 'Cache-Control': 'c' } }));
  assert.equal(r.status, 404);
  assert.equal(await r.text(), 'body');
  assert.equal(r.headers.get('cache-control'), 'c');
  assert.equal(r.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
  for (const h of ['strict-transport-security', 'x-content-type-options', 'content-security-policy']) assert.equal(r.headers.get(h), null, h);
});

test('noindex on *.pages.dev and /api, not on the custom domain pages', async () => {
  for (const u of ['https://renewal.it-security-blog.pages.dev/', 'https://it-security-blog.pages.dev/posts/a', 'https://blog.example/api', 'https://blog.example/api/posts?limit=1']) {
    assert.equal((await run(u)).headers.get('x-robots-tag'), 'noindex', u);
  }
  for (const u of ['https://blog.example/', 'https://blog.example/posts/api-guide', 'https://blog.example/apis', 'https://blog.example/sitemap.xml']) {
    assert.equal((await run(u)).headers.get('x-robots-tag'), null, u);
  }
});

test('redirects pass through with Location', async () => {
  const r = await run('https://blog.example/categories/tech', new Response(null, { status: 301, headers: { Location: '/tech' } }));
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/tech');
});
