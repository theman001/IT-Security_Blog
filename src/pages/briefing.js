import '../styles/article.css';
import '../styles/post.css';
import '../styles/briefing.css';
import { ApiError, getBriefing, getBriefings } from '../lib/api.js';
import { escapeHtml as e } from '../lib/escape.js';
import { BRIEFING_DAYS_LABEL, BRIEFING_EMPTY, BRIEFING_LABEL, briefingHref, briefingLayoutHtml, briefingTitle, isBriefingDate } from '../lib/briefing.js';
import { DAYS_STEP, briefingDaysHtml, firstCount } from '../components/briefing-nav.js';
import { enterIn, riseIn } from '../lib/motion.js';
import { mountNotFound, notFoundView } from './not-found.js';
import { yieldToMain } from '../lib/yield.js';

let cleanups = [];

// Date list: a sticky column from 901px, the reserved "다른 날짜 보기" box below. Filled after the first render (the body
// never waits for it); the newest week first (stretched to the open date), "이전 날짜 더 보기" adds a week to both copies.
function mountDays(root, current) {
  const col = root.querySelector('.b-days');
  const mobile = root.querySelector('.b-days-mobile');
  let dead = false;
  let more = null; // set once the dates are in
  const onClick = (ev) => {
    const btn = ev.target.closest('.b-days__more');
    if (btn && more) more(btn);
  };
  root.addEventListener('click', onClick);
  getBriefings()
    .then(({ items }) => {
      if (dead || !col?.isConnected) return;
      const dates = items.map((i) => i.date);
      let shown = firstCount(dates, current);
      const btn = shown < dates.length ? '<button type="button" class="b-days__more">이전 날짜 더 보기</button>' : '';
      const list = `<ul class="b-days__list">${briefingDaysHtml(dates.slice(0, shown), current)}</ul>${btn}`;
      col.innerHTML = `<nav class="b-days__nav" aria-label="${BRIEFING_DAYS_LABEL}"><p class="b-days__label" aria-hidden="true">${BRIEFING_DAYS_LABEL}</p>${list}</nav>`;
      mobile?.insertAdjacentHTML('beforeend', `<nav class="b-days__nav" aria-label="${BRIEFING_DAYS_LABEL}">${list}</nav>`); // reserved: no shift
      more = (clicked) => {
        const next = Math.min(dates.length, shown + DAYS_STEP);
        const html = briefingDaysHtml(dates.slice(shown, next), current);
        for (const ul of root.querySelectorAll('.b-days__list')) {
          const old = ul.children.length;
          ul.insertAdjacentHTML('beforeend', html);
          if (ul.parentElement !== clicked.parentElement) continue;
          const added = [...ul.children].slice(old);
          added[0]?.querySelector('a').focus(); // the button may be gone next: keep focus in the list
          riseIn(added);
        }
        shown = next;
        if (shown >= dates.length) root.querySelectorAll('.b-days__more').forEach((b) => b.remove());
      };
    })
    .catch(() => mobile?.remove()); // optional
  return () => {
    dead = true;
    root.removeEventListener('click', onClick);
  };
}

// Section chips above the body: one per h2 ("국내 뉴스" …), plain in-page links (the router reveals the skipped blocks)
const jumpHtml = (jumps) =>
  jumps.length < 2
    ? ''
    : `<nav class="b-jump" aria-label="이 브리핑의 구성"><ul>${jumps.map((j) => `<li><a href="#${e(j.id)}">${e(j.label)}</a></li>`).join('')}</ul></nav>`;

const navHtml = ({ prev, next }) => {
  const card = (date, rel, label) =>
    date
      ? `<a class="post-nav__${rel}" rel="${rel}" data-link href="${e(briefingHref(date))}"><span class="post-nav__label">${label}</span><span class="post-nav__title">${e(briefingTitle(date))}</span></a>`
      : '<span></span>';
  return `<nav class="post-nav" aria-label="이전·다음 브리핑">
  ${card(prev, 'prev', '<span aria-hidden="true">← </span>이전 브리핑')}
  ${card(next, 'next', '다음 브리핑<span aria-hidden="true"> →</span>')}
</nav>`;
};

export default {
  async load(params) {
    if (params.date != null && !isBriefingDate(params.date)) return { notFound: true };
    try {
      const [data, { renderMarkdown }, { enhanceCodeBlocks }, { arrangeBriefing }] = await Promise.all([
        getBriefing(params.date ?? null),
        import('../render/markdown.js'),
        import('../render/code-blocks.js'),
        import('../render/briefing-layout.js'),
      ]);
      const bodyHtml = await renderMarkdown(data.content, { images: false });
      await yieldToMain(); // the router inserts and mounts in a fresh task
      return { ...data, bodyHtml, enhanceCodeBlocks, arrangeBriefing };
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
    cleanups.push(mountDays(root, data.date));
    // v2 layout (same task as the insert, so before the first paint); a body in another shape stays as rendered
    let article = root.querySelector('.article');
    const backup = article.cloneNode(true);
    let jumps = [];
    try {
      jumps = data.arrangeBriefing(article);
    } catch {
      article.replaceWith(backup);
      article = backup;
    }
    article.parentElement.insertAdjacentHTML('beforebegin', jumpHtml(jumps));
    data.enhanceCodeBlocks(article);
    enterIn([...root.querySelector('.b-head').children, ...root.querySelectorAll('.b-jump, .article > *')]);
  },

  unmount() {
    cleanups.forEach((fn) => fn());
    cleanups = [];
  },
};
