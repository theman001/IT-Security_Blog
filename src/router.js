// History API router.
//
// Page = { load?(params, query) -> data, render(data) -> { title, docTitle?, html } (docTitle overrides the "<title> - <site>" form), mount?(root, data), unmount?() }
// `html` is a trusted string (pages build it with escapeHtml); the router does not sanitize it.
// Patterns: `/p/:id` (decoded param) and a trailing `*` splat. The splat is ONE string of the
// remaining decoded segments joined with '/' (params['*'] === 'a/b/c'); it needs >= 1 segment.
// `route('*', page)` registers the not-found page. Routes match in registration order.
import { escapeHtml } from './lib/escape.js';
import { withTransition } from './lib/motion.js';

import { SITE, HOME_TITLE } from './lib/site.js';
const routes = [];
let notFoundPage = {
  render: () => ({
    title: '페이지를 찾을 수 없습니다',
    html: '<p>페이지를 찾을 수 없습니다.</p><p><a href="/" data-link>홈으로</a></p>',
  }),
};
let current = null; // mounted page
let navId = 0; // guards stale async loads
let lastKey = ''; // pathname + search of the last rendered location (hash ignored)
const listeners = [];
const LOADING_DELAY = 300; // ms before a slow page load shows the loading line (shell.css); a fast one never flashes it
const errorHtml = (err, home) =>
  `<div class="page-error"><p role="alert">${escapeHtml(err?.message || '문제가 발생했습니다.')}</p>${home ? '<p><a href="/" data-link>홈으로</a></p>' : ''}</div>`;

const segments = (path) => path.split('/').filter(Boolean);
const decode = (s) => decodeURIComponent(s); // throws URIError on bad input

export function route(pattern, page) {
  if (pattern === '*') notFoundPage = page;
  else routes.push({ segs: segments(pattern), page });
}

/** Subscribe to navigations (called at the start of each one with the new pathname). */
export const onNavigate = (fn) => listeners.push(fn);

function match(pathname) {
  let parts;
  try {
    parts = segments(pathname).map(decode);
  } catch {
    return { page: notFoundPage, params: {} };
  }
  for (const { segs, page } of routes) {
    const splat = segs.at(-1) === '*';
    const fixed = splat ? segs.slice(0, -1) : segs;
    if (splat ? parts.length <= fixed.length : parts.length !== fixed.length) continue;
    const params = {};
    if (fixed.every((s, i) => (s.startsWith(':') ? ((params[s.slice(1)] = parts[i]), true) : s === parts[i]))) {
      if (splat) params['*'] = parts.slice(fixed.length).join('/');
      return { page, params };
    }
  }
  return { page: notFoundPage, params: {} };
}

async function show(initial = false, animate = !initial) {
  const id = ++navId;
  const url = new URL(location.href);
  lastKey = url.pathname + url.search;
  current?.unmount?.();
  current = null;
  listeners.forEach((fn) => fn(url.pathname));

  let { page, params } = match(url.pathname);
  let data;
  let out;
  const slow = setTimeout(() => document.documentElement.classList.add('is-loading'), LOADING_DELAY);
  try {
    data = await page.load?.(params, url.searchParams);
    if (id !== navId) return;
    out = page.render(data);
  } catch (err) {
    if (id !== navId) return;
    page = null;
    out = { title: '오류', html: errorHtml(err, true) };
  } finally {
    clearTimeout(slow);
    if (id === navId) document.documentElement.classList.remove('is-loading'); // a newer navigation owns the line
  }
  const main = document.getElementById('main');
  const swap = () => {
    if (id !== navId) return; // a newer navigation started while the transition waited for its snapshot
    const kept = initial && !location.hash && scrollY > 0 ? blockInView(main) : null;
    main.innerHTML = out.html;
    document.title = out.docTitle ?? (out.title ? `${out.title} - ${SITE}` : HOME_TITLE);
    current = page;
    try {
      page?.mount?.(main, data);
    } catch (err) {
      try {
        page.unmount?.(); // release whatever mount() set up before it threw
      } catch {
        // already failing; keep showing the mount error
      }
      current = null;
      main.innerHTML = errorHtml(err, false);
    }
    if (kept) keepInView(main, kept);
    if (!initial) {
      main.focus();
      scrollTo(0, 0);
    }
    scrollToHash(); // after the reset above, so a deep link is not overwritten
  };
  if (animate) await withTransition(swap);
  else swap();
}

const byHash = (hash) => {
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
};

// content-visibility (article.css) keeps blocks that were never on screen at an estimated height. Render the blocks
// above an anchor target before jumping to it, or they settle after the jump and pull the target off screen.
function revealAbove(el) {
  const art = el?.closest('.article');
  if (!art) return;
  // the skipped blocks (article.css): the article's children, and in a briefing the blocks of each area and its news items
  for (const b of art.querySelectorAll(':scope > *, :scope > .b-sec > *, :scope > .b-sec > .b-items > *')) {
    if (el.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) break; // past the target (an ancestor precedes it)
    b.style.contentVisibility = 'visible';
  }
}

// A reload in the middle of a server-rendered post: the browser restored the scroll before the SPA took over, and the swap
// re-creates the body blocks, so those above the viewport fall back to their estimated height (content-visibility).
// Note the first block in view before the swap; after it, render the blocks above it and put it back at the same top.
function blockInView(main) {
  const blocks = [...(main.querySelector('.article')?.children ?? [])];
  const i = blocks.findIndex((b) => b.getBoundingClientRect().bottom > 0);
  return i < 0 ? null : { i, top: blocks[i].getBoundingClientRect().top };
}
function keepInView(main, { i, top }) {
  const el = main.querySelector('.article')?.children[i];
  revealAbove(el);
  if (el) scrollBy(0, el.getBoundingClientRect().top - top);
}

// Scroll to the element named by location.hash (the browser could not: the content did not exist yet).
function scrollToHash() {
  const el = byHash(location.hash);
  revealAbove(el);
  el?.scrollIntoView();
}

// A deep link jumps before the webfonts load (main.js loads them after the first render). Their swap rewraps the text
// above the target and scroll anchoring does not hold it (300-900px off on long posts), so jump again after each font
// batch until the reader takes over.
function holdHashThroughFonts() {
  const input = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  const stop = () => {
    document.fonts.removeEventListener('loadingdone', scrollToHash);
    input.forEach((t) => removeEventListener(t, stop, true));
  };
  document.fonts.addEventListener('loadingdone', scrollToHash);
  input.forEach((t) => addEventListener(t, stop, { capture: true, passive: true }));
}

export function navigate(path, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  return show();
}

export function start() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin) return;
    if (u.hash && u.pathname + u.search === location.pathname + location.search) {
      revealAbove(byHash(u.hash)); // in-page anchor (TOC): the browser scrolls, after this handler
      return;
    }
    if (!a.hasAttribute('data-link')) return;
    e.preventDefault();
    if (u.pathname + u.search === location.pathname + location.search) {
      // same page: no extra history entry, just return to the top
      document.getElementById('main').focus();
      scrollTo(0, 0);
      return;
    }
    navigate(u.pathname + u.search + u.hash);
  });
  addEventListener('popstate', (e) => {
    // skip our fade when the browser already animated the gesture (e.g. iOS swipe back)
    if (location.pathname + location.search !== lastKey) show(false, !e.hasUAVisualTransition);
  });
  if (location.hash) holdHashThroughFonts();
  return show(true);
}
