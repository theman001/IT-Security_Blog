// Markdown body -> the same HTML the browser pipeline (src/render/markdown.js: marked -> DOMPurify -> DOM pass) produces,
// for the first HTML of a page. Workers have no DOM for DOMPurify, so this is safe by construction instead:
// - markdown with raw HTML (any lexer `html` token) is refused, so every tag comes from marked or the markdown-core fences;
// - the heading/link/image/table/checkbox renderers apply DOMPurify's attribute rules and the DOM pass while the string is built;
// - the result is refused if it holds a tag outside the allowlist or an attribute value those rules would still have to change.
// null = not rendered here; the SPA renders the body in the browser as before. Synchronous, all state is per call.
import { Marked, Renderer } from 'marked';
import { markdownOptions, isExternal, IMAGE_HINT } from '../../src/lib/markdown-core.js';
import { escapeHtml as e } from '../../src/lib/escape.js';

// Copied verbatim from DOMPurify 3.5.0 (node_modules/dompurify/dist/purify.es.mjs).
const IS_ALLOWED_URI = /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;
const ATTR_WHITESPACE = /[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g;
const ATTR_VALUE_BREAKOUT = /((--!?|])>)|<\/(style|script|title|xmp|textarea|noscript|iframe|noembed|noframes)/i;

const TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'em', 'strong', 'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'br', 'div', 'span']);
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i; // as in src/render/markdown.js
const NEW_TAB = ' target="_blank" rel="noopener noreferrer"';

const REFUSED = Symbol('refused');
const refuse = () => {
  throw REFUSED;
};

// marked writes `&name;`, `&#n;` and `&#xh;` from the source as character references and escapes every other `&`.
// The browser decodes them, so a string check would miss `java&#x09;script:`. Only the five that marked and escapeHtml
// write themselves are decoded here; any other refuses the document.
const REF = /&(?:#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);/g;
const FIVE = new Map([['&amp;', '&'], ['&lt;', '<'], ['&gt;', '>'], ['&quot;', '"'], ['&#39;', "'"]]);
const unref = (s) => s.replace(REF, (ref) => FIVE.get(ref) ?? refuse());

// DOMPurify 3.5.0 _sanitizeAttributes for one attribute: the value the browser reads (marked's string decoded), trimmed;
// undefined = dropped. href/src must pass IS_ALLOWED_URI (or be empty); img src may also start with `data:` (DATA_URI_TAGS).
const uriOk = (v) => !v || IS_ALLOWED_URI.test(v.replace(ATTR_WHITESPACE, ''));
function attr(s, kind) {
  const v = unref(s).trim();
  if (ATTR_VALUE_BREAKOUT.test(v)) return undefined;
  if (kind === 'href' && !uriOk(v)) return undefined;
  if (kind === 'src' && !uriOk(v) && !v.startsWith('data:')) return undefined;
  return v;
}

// marked 18.3.0 helpers cleanUrl: null = marked renders the text alone.
function cleanUrl(href) {
  try {
    return encodeURI(href).replace(/%25/g, '%');
  } catch {
    return null;
  }
}

// marked 18.3.0 Renderer imageTextTokens: literal code and escaped punctuation survive the alt escaping.
const altTokens = (tokens) => tokens.map((t) => (t.type === 'codespan' || t.type === 'escape'
  ? { ...t, text: e(t.text) }
  : t.tokens ? { ...t, tokens: altTokens(t.tokens) } : t));

// Every `<` opens an allowed tag, every attribute value is one the rules above would keep as is
// (fence and code-language values are not rewritten here, so one that needs rewriting refuses the document).
function check(html) {
  let tags = 0;
  for (const [, name, attrs] of html.matchAll(/<\/?([a-z][a-z0-9]*)((?:\s[^<>]*)?)>/g)) {
    tags++;
    if (!TAGS.has(name)) refuse();
    for (const [, key, raw] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) {
      const v = unref(raw);
      if (ATTR_VALUE_BREAKOUT.test(v) || ((key === 'href' || key === 'src') && !uriOk(v))) refuse();
    }
  }
  if (tags !== html.split('<').length - 1) refuse();
  return html;
}

/** Markdown -> sanitized body HTML, or null (raw HTML, a character reference outside the five, a tag outside the allowlist, an error). */
export function renderBodyHtml(md, { origin } = {}) {
  try {
    origin = new URL(origin).origin;
    let headings = 0;
    const marked = new Marked(markdownOptions({ origin }), {
      renderer: {
        heading({ tokens, depth }) {
          return `<h${depth} id="toc-heading-${headings++}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
        },
        table(token) {
          return `<div class="table-wrap">${Renderer.prototype.table.call(this, token).replace(/\n$/, '')}</div>\n`;
        },
        checkbox: () => ' ', // DOMPurify drops the <input>, the space after it stays
        link({ href, title, text, tokens, autolink }) {
          const url = cleanUrl(href);
          if (url === null) return false;
          const h = attr(autolink ? e(url) : url, 'href'); // marked escapes every `&` of an autolink
          const t = title ? attr(title) : undefined;
          return `<a${h === undefined ? '' : ` href="${e(h)}"`}${t === undefined ? '' : ` title="${e(t)}"`}${h !== undefined && isExternal(h, origin) ? NEW_TAB : ''}>${autolink ? e(text) : this.parser.parseInline(tokens)}</a>`;
        },
        image({ href, title, text, tokens }) {
          const url = cleanUrl(href);
          if (url === null) return false;
          if (tokens) text = this.parser.parseInline(altTokens(tokens), this.parser.textRenderer);
          const src = attr(url, 'src');
          const alt = attr(text);
          let t = title ? attr(title) : undefined;
          // the DOM pass of renderMarkdown
          if (HAS_SCHEME.test(src ?? '') && !/^https:/i.test(src)) return ''; // https or relative only
          const hint = IMAGE_HINT.exec(t ?? '');
          if (hint) t = undefined;
          return `<img${src === undefined ? '' : ` src="${e(src)}"`}${alt === undefined ? '' : ` alt="${e(alt)}"`}${t === undefined ? '' : ` title="${e(t)}"`}${
            hint && +hint[1] > 0 && +hint[2] > 0 ? ` width="${hint[1]}" height="${hint[2]}"` : ''}${
            src?.startsWith('https://i.ytimg.com/') ? ' referrerpolicy="no-referrer"' : ''} loading="lazy" decoding="async">`;
        },
      },
    });
    const tokens = marked.lexer(md);
    marked.walkTokens(tokens, (t) => {
      if (t.type === 'html') refuse();
    });
    return check(marked.parser(tokens));
  } catch (err) {
    if (err !== REFUSED) console.error('body render failed', err?.name);
    return null;
  }
}

// The code-block chrome src/render/code-blocks.js builds around each `<pre><code>` (wrapper, bar, language label), in the
// first HTML: at takeover the SPA only adds the copy button to the bar, so nothing below moves. A separate step after
// renderBodyHtml (whose output stays equal to the browser's): there every code text is escaped, so `</code></pre>` only
// closes a block marked wrote. Same label as the client: the class's language-xxx, else text. null stays null.
const CODE_BLOCK = /<pre><code(?: class="([^"]*)")?>[\s\S]*?<\/code><\/pre>/g;
export const withCodeChrome = (html) =>
  html && html.replace(CODE_BLOCK, (block, cls = '') =>
    `<div class="code-block"><div class="code-block__bar"><span class="code-block__lang">${e(/(?:^|\s)language-([\w-]+)/.exec(cls)?.[1] ?? 'text')}</span></div>${block}</div>`);
