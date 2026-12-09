import '../styles/article.css';
import '../styles/post.css';
import { ApiError, getPost, getNav } from '../lib/api.js';
import { escapeHtml as e } from '../lib/escape.js';
import { categoryHref, postHref } from '../lib/urls.js';
import { TOC_MIN, postLayoutHtml, sectionOfSlug } from '../lib/post-header.js';
import { buildToc, observeToc } from '../components/toc.js';
import { relatedByHtml } from '../components/related-card.js';
import { SECTIONS } from '../content/sections.js';
import { sidenavHtml } from '../components/sidenav.js';
import { mountNotFound, notFoundView } from './not-found.js';
import { yieldToMain } from '../lib/yield.js';
import { takeServerBody } from '../lib/server-body.js';

let cleanups = [];

// Left column (>= 1280px) / collapsible list (below): all sections' categories and posts, the current section open. Filled after first render;
// both are reserved in the first HTML (empty .post-sidenav column, collapsed .post-sidenav-mobile) so the body never shifts.
function mountSideNav(root, slug) {
  const side = root.querySelector('.post-sidenav');
  if (!side) return () => {};
  let dead = false;
  getNav()
    .then((data) => {
      if (dead || !side.isConnected) return;
      const html = sidenavHtml(data, slug);
      side.innerHTML = html;
      root.querySelector('.post-sidenav-mobile')?.insertAdjacentHTML('beforeend', html);
      const nav = side.querySelector('.sidenav');
      const cur = nav?.querySelector('[aria-current="page"]');
      if (cur) nav.scrollTop = Math.max(0, cur.offsetTop - nav.clientHeight / 2); // keep the current post in view inside the sticky list
    })
    .catch(() => root.querySelector('.post-sidenav-mobile')?.remove()); // the sidebar is optional: the page works without it
  return () => {
    dead = true;
  };
}

const navHtml = ({ prev, next }, slug, essay) => {
  const word = essay ? '사유' : '글';
  const link = (p, rel, label) =>
    p
      ? `<a class="post-nav__${rel}" rel="${rel}" data-link href="${e(postHref(p.slug))}"><span class="post-nav__label">${label}</span><span class="post-nav__title">${e(p.title)}</span></a>`
      : '<span></span>';
  const up = slug.split('/').slice(0, -1).join('/');
  return `<nav class="post-nav" aria-label="이전·다음 ${word}">
  ${link(prev, 'prev', `이전 ${word}`)}
  <a class="post-nav__list" data-link href="${e(up ? categoryHref(up) : '/')}">목록</a>
  ${link(next, 'next', `다음 ${word}`)}
</nav>`;
};

export default {
  async load(params) {
    const server = takeServerBody(location.pathname); // first visit: the edge already rendered the body
    try {
      // dynamic: markdown/DOMPurify/Prism stay out of the main chunk (and markdown is skipped when the server body is adopted)
      const [data, md, { enhanceCodeBlocks }, { hydrateLinkCards }, { enableVideoEmbeds }, { enableImageZoom }] = await Promise.all([
        getPost(params['*']),
        server === null ? import('../render/markdown.js') : null,
        import('../render/code-blocks.js'),
        import('../render/link-cards.js'),
        import('../render/video-embeds.js'),
        import('../render/image-zoom.js'),
      ]);
      const bodyHtml = server ?? (await md.renderMarkdown(data.post.contentMd));
      await yieldToMain(); // the router inserts and mounts in a fresh task
      return { ...data, bodyHtml, enhanceCodeBlocks, hydrateLinkCards, enableVideoEmbeds, enableImageZoom };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return { notFound: true };
      throw err;
    }
  },

  render(data) {
    if (data.notFound) return notFoundView();
    const { post, related, relatedBy } = data;
    const essay = sectionOfSlug(post.slug) === 'essays';
    return {
      title: post.title,
      docTitle: post.title, // bare, like the edge <title> (functions/_lib/seo.js metaTags)
      html: postLayoutHtml(post, {
        related,
        bodyHtml: data.bodyHtml,
        tailHtml: `${essay ? '' : relatedByHtml(relatedBy, (sec) => SECTIONS[sec]?.title)}\n${navHtml(data, post.slug, essay)}`,
      }),
    };
  },

  mount(root, data) {
    if (data.notFound) {
      cleanups.push(mountNotFound(root));
      return;
    }
    const article = root.querySelector('.article');
    data.enhanceCodeBlocks(article);
    cleanups.push(data.hydrateLinkCards(article), data.enableVideoEmbeds(article), data.enableImageZoom(article));
    cleanups.push(mountSideNav(root, data.post.slug));

    const bar = root.querySelector('.reading-progress');
    if (bar) {
      let raf = 0;
      const update = () => {
        raf = 0;
        const max = document.documentElement.scrollHeight - innerHeight;
        bar.style.width = `${max > 0 ? Math.min(100, Math.max(0, (scrollY / max) * 100)) : 0}%`;
      };
      const onScroll = () => { raf ||= requestAnimationFrame(update); };
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onScroll);
      update();
      cleanups.push(() => {
        removeEventListener('scroll', onScroll);
        removeEventListener('resize', onScroll);
        cancelAnimationFrame(raf);
        bar.remove();
      });
      return; // essays have no table of contents
    }

    const toc = buildToc(article);
    const slot = root.querySelector('.post-toc-mobile'); // reserved by postLayoutHtml for the same headings, so the body does not move
    if (toc.count < TOC_MIN) {
      slot?.remove();
      return;
    }
    const body = article.parentElement;
    // two copies: the <details> shows below 1200px, the sticky column at >= 1200px (CSS hides the other)
    slot?.insertAdjacentHTML('beforeend', toc.html);
    // the sticky column is a child of .post (grid column spanning from the breadcrumb down), not of the body
    body.insertAdjacentHTML('afterend', `<aside class="post-toc">${toc.html}</aside>`);
    for (const nav of root.querySelectorAll('.post-toc-mobile nav, .post-toc nav')) cleanups.push(observeToc(article, nav));
  },

  unmount() {
    cleanups.forEach((fn) => fn());
    cleanups = [];
  },
};
