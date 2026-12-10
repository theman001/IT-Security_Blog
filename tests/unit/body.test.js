import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderBodyHtml, withCodeChrome } from '../../functions/_lib/body.js';

const O = { origin: 'https://e.com' };
const r = (md) => renderBodyHtml(md, O);
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const KITCHEN_SINK = read('../fixtures/kitchen-sink.md');
const TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'em', 'strong', 'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'br', 'div', 'span']);

test('raw HTML anywhere -> null', () => {
  const xss = JSON.parse(read('../fixtures/api/post-xss.json')).post.contentMd;
  for (const md of ['<div>x</div>', 'a <b>x</b>', '- <img src=x onerror=1>', '| a |\n|---|\n| <i>x</i> |', xss]) {
    assert.equal(r(md), null, md.slice(0, 200));
  }
});

test('char reference in a URL -> null', () => {
  for (const md of ['[a](java&#x09;script:alert(1))', '[b](javascript&colon;alert(1))', '[c](&#106;avascript:x)', '![d](https&colon;//x.com/i.png)', '![a &copy; b](https://x.com/i.png)']) {
    assert.equal(r(md), null, md);
  }
});

test('bad schemes lose the attribute, keep the text', () => {
  for (const md of ['[x](javascript:alert(1))', '[x](JaVaScRiPt:alert(1))', '[x](vbscript:x)', '[x](data:text/html,x)']) {
    const html = r(md);
    assert.ok(html.includes('<a>x</a>'), md);
    assert.ok(!html.includes('href='), md);
  }
});

test('ordinary URLs stay', () => {
  const html = r('[c](https://a.com/?x=1&y=2 "t")');
  assert.ok(html.includes('href="https://a.com/?x=1&amp;y=2"'), html);
  assert.ok(html.includes('title="t"'), html);
  assert.ok(html.includes('target="_blank" rel="noopener noreferrer"'), html);
  for (const md of ['[i](/posts/a)', '[s](https://e.com/a)', '[m](mailto:a@b.c)', '[h](#x)']) {
    const h = r(md);
    assert.ok(h.includes('href="'), md);
    assert.ok(!h.includes('target='), md);
  }
});

test('images', () => {
  for (const md of ['![a](http://x.com/i.png)', '![a](data:image/png;base64,AA)']) assert.ok(!r(md).includes('<img'), md);
  const js = r('![a](javascript:x)');
  assert.ok(js.includes('<img') && !js.includes('src='), js);
  const hint = r('![a](https://x.com/i.png "800x600")');
  assert.ok(hint.includes('width="800" height="600"'), hint);
  assert.ok(!hint.includes('title='), hint);
  assert.ok(hint.includes('loading="lazy" decoding="async"'), hint);
  const zero = r('![a](https://x.com/i.png "0x600")');
  assert.ok(!zero.includes('width=') && !zero.includes('title='), zero);
  assert.ok(r('![a](https://x.com/i.png "hello")').includes('title="hello"'));
  assert.ok(r('![a](/img/a.png)').includes('<img src="/img/a.png"'));
  assert.ok(r('![t](https://i.ytimg.com/vi/x/hqdefault.jpg)').includes('referrerpolicy="no-referrer"'));
});

test('breakout values dropped', () => {
  for (const md of ['![x--&gt;y](https://x.com/i.png)', '![x-->y](https://x.com/i.png)']) {
    const h = r(md);
    assert.ok(h.includes('<img') && !h.includes('alt='), md);
  }
  const t = r('[a](https://x.com "</title>")');
  assert.ok(t.includes('<a href=') && !t.includes('title='), t);
});

test('headings numbered per call from 0', () => {
  for (let i = 0; i < 2; i++) {
    const h = r('# a\n\n## b');
    assert.ok(h.includes('<h1 id="toc-heading-0">a</h1>'), h);
    assert.ok(h.includes('<h2 id="toc-heading-1">b</h2>'), h);
  }
});

test('tables wrapped', () => {
  const h = r('| a | b |\n|---|:-:|\n| 1 | 2 |');
  assert.ok(h.includes('<div class="table-wrap"><table>') && h.includes('</table></div>'), h);
});

test('task list has no checkbox', () => {
  const h = r('- [ ] a\n- [x] b');
  assert.ok(!h.includes('<input'), h);
  assert.equal(h.match(/<li>/g).length, 2);
});

test('only allowed tags', () => {
  const h = r(KITCHEN_SINK);
  assert.notEqual(h, null);
  for (const [, tag] of h.matchAll(/<\/?([^\s>/]+)/g)) assert.ok(TAGS.has(tag), tag);
});

test('fences: external links open in a new tab, bad urls stay code, breakout values refuse the document', () => {
  assert.ok(r('```link\nurl: https://o.org/a\n```').includes('target="_blank" rel="noopener noreferrer"'));
  assert.ok(!r('```link\nurl: /posts/a\n```').includes('target='));
  assert.ok(r('```link\nurl: javascript:x\n```').includes('<pre><code class="language-link">'));
  assert.ok(r('```youtube\nhttps://youtu.be/abcdefghijk\n```').includes('referrerpolicy="no-referrer"'));
  assert.equal(r('```youtube\nhttps://youtu.be/abcdefghijk\ntitle: a-->b\n```'), null);
  assert.equal(r('```a-->b\nx\n```'), null);
});

test('empty and errors', (t) => {
  const error = t.mock.method(console, 'error', () => {});
  assert.equal(r(''), '');
  assert.equal(renderBodyHtml(null, O), null);
  assert.equal(renderBodyHtml('a', { origin: 'not a url' }), null);
  assert.equal(renderBodyHtml('a'), null); // no options: no origin
  assert.deepEqual(error.mock.calls.map((c) => c.arguments[0]), ['body render failed', 'body render failed', 'body render failed']);
  assert.equal(renderBodyHtml('[s](https://e.com/a)', { origin: 'https://e.com/some/path/' }).includes('target='), false);
});

test('code-block chrome: the box src/render/code-blocks.js builds, around every block, same label', () => {
  const bar = (label) => `<div class="code-block"><div class="code-block__bar"><span class="code-block__lang">${label}</span></div>`;
  assert.equal(withCodeChrome(r('```js\nconst a = 1 < 2;\n```')), `${bar('js')}<pre><code class="language-js">const a = 1 &lt; 2;\n</code></pre></div>\n`);
  assert.equal(withCodeChrome(r('    indented')), `${bar('text')}<pre><code>indented\n</code></pre></div>\n`);
  // the client's label: /(?:^|\s)language-([\w-]+)/ on the class, else text
  for (const [info, label] of [['c++', 'c'], ['a&b', 'a'], ['x-y_z2 more words', 'x-y_z2'], ['&lt;b', 'text'], ['link', 'link']]) {
    assert.ok(withCodeChrome(r(`\`\`\`${info}\nx\n\`\`\``)).startsWith(bar(label)), info);
  }
  // code text that looks like the end of a block is escaped, so it cannot close the wrapper early
  const tricky = withCodeChrome(r('```\n</code></pre><div class="code-block">\n```'));
  assert.equal(tricky.match(/<div class="code-block">/g).length, 1, tricky);
  assert.ok(withCodeChrome(r('- item\n\n  ```js\n  x\n  ```')).includes(`<li><p>item</p>\n${bar('js')}<pre>`)); // nested blocks too
  assert.equal(withCodeChrome(null), null);
  assert.equal(withCodeChrome(''), '');
  const sink = withCodeChrome(r(KITCHEN_SINK));
  for (const [, tag] of sink.matchAll(/<\/?([^\s>/]+)/g)) assert.ok(TAGS.has(tag), tag);
  assert.equal(sink.match(/<pre>/g).length, sink.match(/<div class="code-block">/g).length); // no bare <pre> left
  assert.equal(sink.match(/<pre>/g).length, 4); // js, plain, the bad link fence, the bad youtube fence
});
