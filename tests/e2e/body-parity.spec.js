import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { renderBodyHtml } from '../../functions/_lib/body.js';
import { postFixture } from './mock-api.js';
import { TOC_MIN, postLayoutHtml } from '../../src/lib/post-header.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const DOCS = {
  'post-tech': postFixture('post-tech').post.contentMd,
  'post-essay': postFixture('post-essay').post.contentMd,
  about: read('../../src/content/about.md'),
  privacy: read('../../src/content/privacy.md'),
  contact: read('../../src/content/contact.md'),
  'kitchen-sink': read('../fixtures/kitchen-sink.md'),
};

// The render harness is a Vite page that loads src/render/markdown.js and makes no /api calls, so nothing needs mocking.
test('edge body equals renderMarkdown after browser parsing', async ({ page }) => {
  await page.goto('/tests/fixtures/render-harness.html');
  await page.waitForFunction(() => window.__ready);
  for (const [name, md] of Object.entries(DOCS)) {
    const edge = renderBodyHtml(md, { origin: 'http://localhost:5173' });
    expect(edge, name).not.toBeNull();
    const [a, b] = await page.evaluate(async ([edgeHtml, src]) => {
      // parse in a template, put each element's attributes back in name order, serialize
      const norm = (html) => {
        const tpl = document.createElement('template');
        tpl.innerHTML = html;
        for (const el of tpl.content.querySelectorAll('*')) {
          const attrs = [...el.attributes].map((x) => [x.name, x.value]).sort(([x], [y]) => (x < y ? -1 : 1));
          for (const [k] of attrs) el.removeAttribute(k);
          for (const [k, v] of attrs) el.setAttribute(k, v);
        }
        return tpl.innerHTML;
      };
      const { renderMarkdown } = await import('/src/render/markdown.js');
      return [norm(edgeHtml), norm(await renderMarkdown(src))];
    }, [edge, md]);
    // report the first difference with a little context, never the whole body
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const at = (s) => JSON.stringify(s.slice(Math.max(0, i - 80), i + 120));
    expect(a === b ? '' : `${name} differs at ${i}\n edge:   ${at(a)}\n client: ${at(b)}`).toBe('');
  }
});

// postLayoutHtml reserves the mobile TOC from the body string; post.mount fills it when buildToc counts TOC_MIN headings.
// They must agree on the edge string and on the browser pipeline's string (raw-HTML headings keep attributes there).
test('the reserved TOC slot agrees with buildToc', async ({ page }) => {
  await page.goto('/tests/fixtures/render-harness.html');
  await page.waitForFunction(() => window.__ready);
  const docs = { ...DOCS, raw: '<h2 class="x" title="a">a</h2>\n\n## b\n\n<h3 id="spoof">c</h3>\n', two: '## a\n\n### b\n\n#### c\n' };
  const post = { slug: 'tech/x', title: 't', date: '2026-01-01', readingMinutes: 1, tags: [] };
  for (const [name, md] of Object.entries(docs)) {
    const client = await page.evaluate((src) => window.__h.renderMarkdown(src), md);
    for (const [kind, html] of [['edge', renderBodyHtml(md, { origin: 'http://localhost:5173' })], ['client', client]]) {
      if (html === null) continue; // raw HTML: the edge does not render it
      const count = await page.evaluate((h) => {
        const el = document.createElement('article');
        el.innerHTML = h;
        return window.__h.buildToc(el).count;
      }, html);
      expect(postLayoutHtml(post, { bodyHtml: html }).includes('post-toc-mobile'), `${name} ${kind}: ${count} headings`).toBe(count >= TOC_MIN);
    }
  }
});
