// Section lists (/tech /trends /essays) and category lists (/categories/*), one module.
// Design: the Page contract has no pathname, so `makeListPage(fixedPath | null)` builds a Page:
// a fixed path for the three section routes, `null` = read the splat (`params['*']`).
// Exports: `sectionPage(key)` is makeListPage(key); `categoryPage` is makeListPage(null).
import '../styles/list.css';
import '../styles/cards.css';
import { ApiError, getListData, getPosts } from '../lib/api.js';
import { SECTIONS } from '../content/sections.js';
import { LIST_LIMIT, LIST_DESKTOP, listModel, listView, moreHref, rowsHtml } from '../lib/list-view.js';
import { mountNotFound, notFoundView } from './not-found.js';

export function makeListPage(fixed) {
  let cleanup = null;
  return {
    async load(params, searchParams) {
      const path = fixed ?? params['*'];
      if (!Object.hasOwn(SECTIONS, path.split('/')[0])) return { notFound: true }; // before any fetch
      const cursor = searchParams?.get('cursor') ?? undefined;
      if (cursor === '') return { notFound: true }; // empty cursor: the edge 404s it too
      try {
        const { categories, posts } = await getListData(path, cursor);
        return listModel(path, categories, posts, cursor);
      } catch (err) {
        if (err instanceof ApiError && err.status === 400) return { notFound: true }; // malformed cursor
        throw err;
      }
    },
    render(data) {
      return data.notFound ? notFoundView() : listView(data);
    },
    mount(root, data) {
      if (data.notFound) {
        cleanup = mountNotFound(root);
        return;
      }
      const ac = new AbortController();
      const { signal } = ac;
      // desktop: the tree is a permanent sidebar (open); below that it is a collapsed disclosure
      const nav = root.querySelector('.cat-nav');
      if (nav) {
        const mq = matchMedia(LIST_DESKTOP);
        const sync = () => {
          nav.open = mq.matches;
        };
        sync();
        mq.addEventListener('change', sync, { signal });
      }
      const box = root.querySelector('.list-more');
      if (box) {
        const rows = root.querySelector('.list-rows');
        const btn = box.querySelector('a');
        let cursor = data.posts.nextCursor;
        btn.addEventListener(
          'click',
          async (ev) => {
            if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; // new tab/window: let the href work
            ev.preventDefault(); // no JS (crawlers): the href loads the next page
            if (btn.getAttribute('aria-disabled') === 'true') return;
            box.querySelector('.list-error')?.remove();
            btn.setAttribute('aria-disabled', 'true');
            btn.setAttribute('aria-busy', 'true');
            try {
              const next = await getPosts({ category: data.cat.path, limit: LIST_LIMIT, cursor });
              if (signal.aborted) return;
              const before = rows.children.length;
              rows.insertAdjacentHTML('beforeend', rowsHtml(next.items));
              rows.children[before]?.querySelector('a')?.focus();
              btn.textContent = '더 보기';
              cursor = next.nextCursor;
              if (cursor) btn.href = moreHref(data.cat.path, cursor);
              else box.remove();
            } catch {
              if (signal.aborted) return;
              btn.textContent = '다시 시도';
              box.insertAdjacentHTML('afterbegin', '<p class="list-error" role="alert">글을 불러오지 못했습니다.</p>');
            }
            btn.removeAttribute('aria-disabled');
            btn.removeAttribute('aria-busy');
          },
          { signal },
        );
      }
      cleanup = () => ac.abort();
    },
    unmount() {
      cleanup?.();
      cleanup = null;
    },
  };
}

export const sectionPage = (key) => makeListPage(key);
export const categoryPage = makeListPage(null);
