import '../styles/article.css';
import '../styles/post.css';
import { ApiError, getPost } from '../lib/api.js';
import { escapeHtml as e } from '../lib/escape.js';
import { categoryHref, postHref } from '../lib/urls.js';
import { TOC_LABEL, TOC_MIN, postLayoutHtml, sectionOfSlug } from '../lib/post-header.js';
import { buildToc, observeToc } from '../components/toc.js';
import { relatedByHtml } from '../components/related-card.js';
import { SECTIONS } from '../content/sections.js';
import { supportBoxHtml } from '../components/support-box.js';
import { enterHead } from '../lib/motion.js';
import { mountNotFound, notFoundView } from './not-found.js';
import { yieldToMain } from '../lib/yield.js';
import { takeServerBody } from '../lib/server-body.js';

let cleanups = [];
const SUPPORT_TEXT = '이 글이 도움이 됐다면 커피 한 잔으로 응원해 주세요.';
const ESSAY_SUPPORT_TEXT = '이 글이 생각할 거리가 됐다면 커피 한 잔으로 응원해 주세요.';

// End of an essay: "다음 사유" = the essay written just before this one (the API's prev, older), or a note when there is none,
// the essay list, support
const essayEndHtml = ({ prev }) => `<div class="essay-end">
${prev ? `<nav class="essay-next" aria-label="다음 사유"><a data-link href="${e(postHref(prev.slug))}"><span class="essay-next__label">다음 사유</span><span class="essay-next__title">${e(prev.title)}</span></a></nav>` : '<p class="essay-next"><span class="essay-next__label">다음 사유</span><span class="essay-next__none">다음 사유가 아직 없어요.</span></p>'}
<p class="essay-list"><a data-link href="${e(categoryHref('essays'))}">목록</a></p>
</div>
${supportBoxHtml(ESSAY_SUPPORT_TEXT)}`;

// End of a post: prev/next cards side by side (a dashed note where there is none), a link to the whole category, the support box
const NAV_NONE = { prev: '이전 글이 없어요. 이 카테고리의 첫 글이에요.', next: '다음 글이 없어요. 가장 최근 글이에요.' };
const navHtml = ({ prev, next }, post) => {
  const card = (p, rel, label) =>
    p
      ? `<a class="post-nav__${rel}" rel="${rel}" data-link href="${e(postHref(p.slug))}"><span class="post-nav__label">${label}</span><span class="post-nav__title">${e(p.title)}</span></a>`
      : `<p class="post-nav__${rel} post-nav__none"><span class="post-nav__label">${label}</span><span>${NAV_NONE[rel]}</span></p>`;
  const path = post.categoryPath || sectionOfSlug(post.slug);
  const name = path.includes('/') ? post.categoryName ?? path.split('/').pop() : SECTIONS[path]?.title ?? path;
  return `<nav class="post-nav" aria-label="이전·다음 글">
  ${card(prev, 'prev', '<span aria-hidden="true">← </span>이전 글')}
  ${card(next, 'next', '다음 글<span aria-hidden="true"> →</span>')}
</nav>
<p class="post-all"><a data-link href="${e(categoryHref(path))}">${e(name)} 글 모두 보기</a></p>
${supportBoxHtml(SUPPORT_TEXT)}`;
};

// Reading progress: a fixed line at the top, scaled to how far the page is read. The page also grows without a scroll
// (blocks skipped by content-visibility take their real height on screen, webfonts rewrap): the post's size counts too.
function mountProgress(bar) {
  let raf = 0;
  const update = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0})`;
  };
  const onScroll = () => {
    raf ||= requestAnimationFrame(update);
  };
  const ro = new ResizeObserver(onScroll);
  ro.observe(bar.parentElement);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();
  return () => {
    ro.disconnect();
    removeEventListener('scroll', onScroll);
    removeEventListener('resize', onScroll);
    cancelAnimationFrame(raf);
    bar.remove();
  };
}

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
        categories: data.categories,
        bodyHtml: data.bodyHtml,
        tailHtml: essay ? essayEndHtml(data) : `${relatedByHtml(relatedBy, (sec) => SECTIONS[sec]?.title)}\n${navHtml(data, post)}`,
      }),
    };
  },

  mount(root, data) {
    if (data.notFound) {
      cleanups.push(mountNotFound(root));
      return;
    }
    const article = root.querySelector('.article');
    enterHead(root.querySelector('.post-head'));
    data.enhanceCodeBlocks(article);
    cleanups.push(data.hydrateLinkCards(article), data.enableVideoEmbeds(article), data.enableImageZoom(article));
    const bar = root.querySelector('.reading-progress');
    if (bar) cleanups.push(mountProgress(bar));
    if (sectionOfSlug(data.post.slug) === 'essays') return; // essays have no table of contents
    // for the height estimate of a block with links while it is skipped off screen (article.css); before the "#" links below
    for (const b of article.querySelectorAll(':scope > :has([href])')) {
      b.style.setProperty('--len', b.textContent.length);
      b.style.setProperty('--rows', b.querySelectorAll('tr').length);
    }

    const toc = buildToc(article);
    // "#" link on each heading, shown on hover, for mouse users only: hidden from screen readers and Tab, so a heading's
    // name stays its text (keyboard users have the TOC). After buildToc, which reads the heading text.
    for (const h of article.querySelectorAll('h2[id], h3[id]')) {
      h.insertAdjacentHTML('beforeend', `<a class="heading-anchor" href="#${e(h.id)}" aria-hidden="true" tabindex="-1">#</a>`);
    }
    const slot = root.querySelector('.post-toc-mobile'); // reserved by postLayoutHtml for the same headings, so the body does not move
    if (toc.count < TOC_MIN) {
      slot?.remove();
      return;
    }
    // two copies: the <details> up to 1040px, the sticky column above (CSS hides the other)
    slot?.insertAdjacentHTML('beforeend', toc.html);
    // the column is a child of .post (grid column 2, spanning from the crumb down), not of the body
    article.parentElement.insertAdjacentHTML(
      'afterend',
      `<aside class="post-toc"><div class="post-toc__box"><p class="post-toc__label" aria-hidden="true">${TOC_LABEL}</p>${toc.html}<a class="post-toc__top" href="#top">↑ 맨 위로</a></div></aside>`,
    );
    for (const nav of root.querySelectorAll('.post-toc-mobile nav, .post-toc nav')) cleanups.push(observeToc(article, nav));
  },

  unmount() {
    cleanups.forEach((fn) => fn());
    cleanups = [];
  },
};
