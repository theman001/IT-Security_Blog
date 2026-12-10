import '../styles/home.css';
import '../styles/cards.css';
import { getCategories, getHomeData, getPosts } from '../lib/api.js';
import { escapeHtml as e } from '../lib/escape.js';
import { categoryHref } from '../lib/urls.js';
import { SECTIONS } from '../content/sections.js';
import { HOME_QUERIES, HOME_TABS, feedHtml, homeHtml, homeModel, moreHtml } from '../lib/home-view.js';
import { enterIn, riseIn, slideBar } from '../lib/motion.js';

const MOBILE = '(max-width: 40em)'; // the home.css mobile breakpoint // tabs hidden: the feed is always 전체
const QUERY = { all: HOME_QUERIES.recent, tech: HOME_QUERIES.tech, trends: HOME_QUERIES.trends, essays: HOME_QUERIES.essays };
const entries = (list) => list.querySelectorAll('.home-day__date, .post-entry');

/** Sidebar categories: the second level of 기술 and 동향, name and post count. */
const catsHtml = (items) =>
  ['tech', 'trends']
    .map(
      (s) => `<div class="home-cats__col" data-section="${s}">
  <p class="home-cats__sec"><span class="dot"></span>${SECTIONS[s].title}</p>
  <ul class="home-cats__list">${items
    .filter((c) => c.section === s && c.depth === 2)
    .map((c) => `<li><a data-link href="${e(categoryHref(c.path))}"><span>${e(c.name)}</span> <span class="home-cats__n">${e(c.totalPostCount)}</span></a></li>`)
    .join('')}</ul>
</div>`,
    )
    .join('');

let cleanup = null;

export default {
  async load() {
    return homeModel(await getHomeData());
  },
  render(model) {
    return { title: '', html: homeHtml(model) };
  },
  mount(root, model) {
    const ac = new AbortController();
    const { signal } = ac;
    const list = root.querySelector('.home-feed__list');
    const more = root.querySelector('.home-more');
    const tabs = root.querySelector('.home-tabs');
    const bar = tabs.querySelector('.home-tabs__bar');
    // per tab: items shown so far, the API cursor (undefined = not asked yet: the first page came without one), done
    const state = Object.fromEntries(HOME_TABS.map(([k]) => [k, { items: model.feeds[k], cursor: undefined, done: undefined }]));
    let tab = 'all';
    const pressed = () => tabs.querySelector(`[data-tab="${tab}"]`);

    const show = (key, from = 0) => {
      const s = state[key];
      list.innerHTML = feedHtml(s.items, key);
      more.innerHTML = moreHtml(s.items, s.done);
      return [...entries(list)].slice(from);
    };
    const pick = (key, animate = true) => {
      if (key === tab) return;
      tab = key;
      for (const b of tabs.querySelectorAll('.home-tab')) b.setAttribute('aria-pressed', String(b.dataset.tab === key));
      slideBar(bar, pressed(), !animate);
      const els = show(key);
      if (animate) riseIn(els);
    };

    enterIn(entries(list));
    getCategories()
      .then(({ items }) => {
        if (!signal.aborted) root.querySelector('.home-cats__cols').innerHTML = catsHtml(items);
      })
      .catch(() => root.querySelector('.home-cats')?.remove()); // the box is optional

    // The pressed tab has a CSS underline until the bar takes over (same place), so nothing moves when JS arrives.
    tabs.classList.add('home-tabs--bar');
    slideBar(bar, pressed(), true);
    const place = () => slideBar(bar, pressed(), true);
    addEventListener('resize', place, { signal }); // also back from the mobile layout, where the tabs were hidden
    document.fonts?.addEventListener('loadingdone', place, { signal }); // the webfont swap changes the tab widths
    tabs.addEventListener('click', (ev) => {
      const b = ev.target.closest('.home-tab');
      if (b) pick(b.dataset.tab);
    }, { signal });
    const mq = matchMedia(MOBILE);
    mq.addEventListener('change', () => mq.matches && pick('all', false), { signal });

    more.addEventListener(
      'click',
      async (ev) => {
        const btn = ev.target.closest('.home-more__btn');
        if (!btn || btn.getAttribute('aria-busy') === 'true') return;
        const key = tab;
        const s = state[key];
        more.querySelector('.home-error')?.remove();
        btn.setAttribute('aria-busy', 'true');
        try {
          // the first page came inline (or from getHomeData) without its cursor: ask for it once
          if (s.cursor === undefined) s.cursor = (await getPosts(QUERY[key])).nextCursor;
          const next = s.cursor ? await getPosts({ ...QUERY[key], cursor: s.cursor }) : { items: [], nextCursor: null };
          if (signal.aborted) return;
          const seen = new Set(s.items.map((p) => p.slug));
          const before = s.items.length;
          s.items = s.items.concat(next.items.filter((p) => !seen.has(p.slug)));
          s.cursor = next.nextCursor;
          s.done = !s.cursor;
          if (key !== tab) return;
          const fresh = show(key, entries(list).length);
          riseIn(fresh);
          if (s.items.length > before) fresh.find((el) => el.matches('.post-entry'))?.querySelector('a')?.focus();
          else {
            const end = more.querySelector('.home-end'); // the button is gone: keep focus nearby
            end?.setAttribute('tabindex', '-1');
            end?.focus();
          }
        } catch {
          if (signal.aborted) return;
          btn.removeAttribute('aria-busy');
          btn.textContent = '다시 시도';
          more.insertAdjacentHTML('afterbegin', '<p class="home-error" role="alert">글을 불러오지 못했습니다.</p>');
        }
      },
      { signal },
    );

    cleanup = () => ac.abort();
  },
  unmount() {
    cleanup?.();
    cleanup = null;
  },
};
