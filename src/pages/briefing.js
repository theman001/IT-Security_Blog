import '../styles/article.css';
import '../styles/post.css';
import { ApiError, getBriefing, getBriefings } from '../lib/api.js';
import { escapeHtml as e } from '../lib/escape.js';
import { BRIEFING_EMPTY, BRIEFING_LABEL, briefingHref, briefingLayoutHtml, briefingTitle, isBriefingDate } from '../lib/briefing.js';
import { buildToc, observeToc } from '../components/toc.js';
import { briefingNavHtml } from '../components/briefing-nav.js';
import { mountNotFound, notFoundView } from './not-found.js';
import { yieldToMain } from '../lib/yield.js';

const TOC_MIN = 3;
const TOC_LABEL = '이 브리핑의 목차';
let cleanups = [];

// Date list (left column >= 1280px / collapsible list below), filled after first render; the body never waits for it.
function mountSideNav(root, current) {
  const side = root.querySelector('.post-sidenav');
  let dead = false;
  getBriefings()
    .then(({ items }) => {
      if (dead || !side?.isConnected) return;
      const html = briefingNavHtml(items.map((i) => i.date), current);
      side.innerHTML = html;
      root.querySelector('.post-sidenav-mobile')?.insertAdjacentHTML('beforeend', html); // reserved by briefingLayoutHtml: no shift
      const nav = side.querySelector('.sidenav');
      const cur = nav?.querySelector('[aria-current="page"]');
      if (cur) nav.scrollTop = Math.max(0, cur.offsetTop - nav.clientHeight / 2);
    })
    .catch(() => root.querySelector('.post-sidenav-mobile')?.remove()); // optional
  return () => {
    dead = true;
  };
}

const navHtml = ({ prev, next }) => {
  const link = (date, rel, label) =>
    date
      ? `<a class="post-nav__${rel}" rel="${rel}" data-link href="${e(briefingHref(date))}"><span class="post-nav__label">${label}</span><span class="post-nav__title">${e(briefingTitle(date))}</span></a>`
      : '<span></span>';
  return `<nav class="post-nav" aria-label="이전·다음 브리핑">
  ${link(prev, 'prev', '이전 브리핑')}
  ${link(next, 'next', '다음 브리핑')}
</nav>`;
};

export default {
  async load(params) {
    if (params.date != null && !isBriefingDate(params.date)) return { notFound: true };
    try {
      const [data, { renderMarkdown }, { enhanceCodeBlocks }] = await Promise.all([getBriefing(params.date ?? null), import('../render/markdown.js'), import('../render/code-blocks.js')]);
      const bodyHtml = await renderMarkdown(data.content, { images: false });
      await yieldToMain(); // the router inserts and mounts in a fresh task
      return { ...data, bodyHtml, enhanceCodeBlocks };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return params.date != null ? { notFound: true } : { empty: true };
      throw err;
    }
  },

  render(data) {
    if (data.notFound) return notFoundView();
    if (data.empty) return { title: BRIEFING_LABEL, html: `<p class="briefing-empty">${BRIEFING_EMPTY}</p>` };
    return { title: briefingTitle(data.date), html: briefingLayoutHtml(data, { bodyHtml: data.bodyHtml, tailHtml: navHtml(data) }) };
  },

  mount(root, data) {
    if (data.notFound) {
      cleanups.push(mountNotFound(root));
      return;
    }
    if (data.empty) return;
    cleanups.push(mountSideNav(root, data.date));
    const article = root.querySelector('.article');
    data.enhanceCodeBlocks(article);
    const toc = buildToc(article);
    if (toc.count < TOC_MIN) return;
    // two copies, as on posts: <details> below 1200px, sticky column at >= 1200px
    article.insertAdjacentHTML('beforebegin', `<details class="post-toc-mobile"><summary>${TOC_LABEL}</summary>${toc.html}</details>`);
    article.parentElement.insertAdjacentHTML('afterend', `<aside class="post-toc"><div class="post-toc__box">${toc.html}</div></aside>`);
    for (const nav of root.querySelectorAll('.post-toc-mobile nav, .post-toc nav')) cleanups.push(observeToc(article, nav));
  },

  unmount() {
    cleanups.forEach((fn) => fn());
    cleanups = [];
  },
};
