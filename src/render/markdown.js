import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import { markdownOptions, isExternal, IMAGE_HINT } from '../lib/markdown-core.js';
import { yieldToMain } from '../lib/yield.js';

const FAILED = '<p>Markdown rendering failed.</p>';
// The html profile still passes content-injection vectors: global <style>, style= overlays,
// off-site <form>/<input> phishing, name= DOM clobbering, srcset/poster/media bypassing the
// https-only image rule. Markdown has no use for any of them.
const FORBID_TAGS = ['style', 'form', 'input', 'button', 'textarea', 'select', 'option',
  'video', 'audio', 'source', 'picture', 'track'];
const FORBID_ATTR = ['style', 'name', 'srcset', 'poster'];
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const parser = new Marked(markdownOptions({ origin: location.origin }));

/**
 * Markdown -> sanitized HTML string. marked -> DOMPurify (no hooks, so no global state
 * leaks between calls) -> a DOM pass that only ADDS safe attributes, so content can't spoof them.
 * Async: marked and DOMPurify each run in their own task (yieldToMain), so a long post never blocks input in one piece (TBT).
 */
export async function renderMarkdown(src, { images = true } = {}) { // images: false = drop every <img> (untrusted briefing bodies must not load third-party files)
  try {
    await yieldToMain(); // the caller's task already evaluated this chunk (marked, DOMPurify)
    const html = parser.parse(src);
    await yieldToMain();
    const clean = DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS,
      FORBID_ATTR,
    });
    const tpl = document.createElement('template'); // inert: nothing loads or runs
    tpl.innerHTML = clean;
    const root = tpl.content;

    // Content-supplied ids could spoof/clobber page elements: drop them all, then assign ours.
    // (marked emits no heading ids, so this only affects raw HTML inside the markdown.)
    root.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    root.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((h, i) => (h.id = `toc-heading-${i}`));

    root.querySelectorAll('table').forEach((t) => {
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      t.replaceWith(wrap);
      wrap.append(t);
    });

    root.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (!isExternal(href, location.origin)) return; // relative / mailto / #hash / same-origin untouched
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    });

    root.querySelectorAll('img').forEach((img) => {
      if (!images) return img.remove();
      const src = img.getAttribute('src') ?? '';
      // relative or https only (asset.taeuk.site is https); drops data:, http:, anything else
      if (HAS_SCHEME.test(src) && !/^https:/i.test(src)) return img.remove();
      if (src.startsWith('https://i.ytimg.com/')) img.referrerPolicy = 'no-referrer'; // DOMPurify drops the attribute from markup; privacy policy: no Referer to Google
      // `![alt](url "800x600")`: the size hint (written by the Blog_Contents sync, or by hand) becomes width/height so the
      // browser reserves the box before the file arrives (no layout shift). It is not a tooltip, so the title goes away.
      const hint = IMAGE_HINT.exec(img.getAttribute('title') ?? '');
      if (hint) {
        img.removeAttribute('title');
        if (!img.hasAttribute('width') && !img.hasAttribute('height') && +hint[1] > 0 && +hint[2] > 0) {
          img.setAttribute('width', hint[1]);
          img.setAttribute('height', hint[2]);
        }
      }
      img.loading = 'lazy';
      img.decoding = 'async';
    });

    const out = document.createElement('div');
    out.append(root);
    return out.innerHTML;
  } catch {
    return FAILED;
  }
}
