import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { renderBodyHtml } from '../../functions/_lib/body.js';
import { postFixture } from './mock-api.js';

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
