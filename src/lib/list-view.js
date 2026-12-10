// Section/category list markup and data shaping, pure (no DOM, CSS or fetch): the SPA page (src/pages/section.js) and the edge prerender share it.
import { escapeHtml as e } from './escape.js';
import { categoryHref } from './urls.js';
import { listMetaHtml, postEntryHtml } from '../components/post-card.js';
import { SECTIONS } from '../content/sections.js';

export const LIST_LIMIT = 20;
// The edge (functions/_lib/edge-handlers.js) still imports this for its old tree script, which it emits only when
// the markup has a `.cat-nav` disclosure; the v2 tree has none, so nothing uses it at runtime.
export const LIST_DESKTOP = '(min-width: 64em)';
export const LIST_END = '<p class="list-end">이 목록의 마지막 글이에요.</p>';
const nameOf = (c) => SECTIONS[c.path]?.title ?? c.name; // section roots in Korean
const cur = (c, path) => (c.path === path ? ' aria-current="page"' : '');

const parentPath = (c) => c.path.slice(0, Math.max(0, c.path.lastIndexOf('/')));
/** Crawlable "more" link: the same list with `?cursor=`. */
export const moreHref = (catPath, nextCursor) => `${categoryHref(catPath)}?cursor=${encodeURIComponent(nextCursor)}`;
export const rowsHtml = (items) => items.map((p) => postEntryHtml(p, listMetaHtml(p))).join('');

/** Section dot + section link, then the ancestors between the section and this category (`기술 › 보안`). */
function crumbsHtml(cat, byPath) {
  const parts = cat.path.split('/');
  const li = parts.slice(0, -1).length ? parts.slice(0, -1) : parts; // a section page shows itself (current)
  const items = li.map((_, i) => byPath.get(parts.slice(0, i + 1).join('/'))).filter(Boolean);
  return `<nav class="crumbs" aria-label="경로" data-section="${e(parts[0])}"><span class="dot"></span><ol>${items
    .map((c) => `<li><a data-link href="${e(categoryHref(c.path))}"${cur(c, cat.path)}>${e(nameOf(c))}</a></li>`)
    .join('')}</ol></nav>`;
}

/** 전체 (this page) + direct children, each with its post count. None for a leaf category. */
function chipsHtml(cat, kids) {
  if (!kids.length) return '';
  const chip = (c, text, current) =>
    `<a class="chip" data-link href="${e(categoryHref(c.path))}"${current ? ' aria-current="page"' : ''}>${text} <span class="chip__n">${e(c.totalPostCount)}</span></a>`;
  return `<nav class="chips" aria-label="하위 카테고리">${[chip(cat, '전체', true), ...kids.map((c) => chip(c, e(c.name), false))].join('')}</nav>`;
}

/** Flat tree: every level a link; the children of the current category and of its ancestors are shown. */
function treeHtml(root, kidsOf, path) {
  const link = (c) => `<a class="cat-link" data-link href="${e(categoryHref(c.path))}"${cur(c, path)}><span>${e(nameOf(c))}</span> <span class="cat-count">${e(c.totalPostCount)}</span></a>`;
  const list = (c) => {
    const kids = kidsOf(c);
    return kids.length ? `<ul>${kids.map((k) => `<li>${link(k)}${path === k.path || path.startsWith(`${k.path}/`) ? list(k) : ''}</li>`).join('')}</ul>` : '';
  };
  return `<div class="cat-tree">${link(root)}${list(root)}</div>`;
}

/** `categories` = API items, `posts` = { items, nextCursor }, `cursor` = raw `?cursor=` (null/undefined on the first page).
 * Returns { notFound: true } or what listView needs. A cursor page with no rows (past the end) is not found; an empty first page is not. */
export function listModel(path, categories, posts, cursor) {
  if (!Object.hasOwn(SECTIONS, path.split('/')[0])) return { notFound: true };
  if (cursor != null && !posts.items.length) return { notFound: true };
  const list = [...categories];
  const key = path.split('/')[0];
  // A section with no DB row (no folder yet) still exists: synthesize its root so header, crumb, tree and empty state work.
  if (!list.some((c) => c.path === key)) {
    const kids = list.filter((c) => parentPath(c) === key);
    list.unshift({ id: null, name: SECTIONS[key].title, path: key, parentId: null, depth: 1, postCount: 0, totalPostCount: kids.reduce((n, c) => n + c.totalPostCount, 0), subCategoryCount: kids.length, section: key });
  }
  const byPath = new Map(list.map((c) => [c.path, c]));
  const cat = byPath.get(path);
  if (!cat) return { notFound: true };
  return { cat, byPath, cats: categories, posts };
}

/** Not for { notFound: true } models (the page shows its not-found view instead). */
export function listView({ cat, byPath, cats, posts }) {
  const key = cat.path.split('/')[0];
  const sec = SECTIONS[key];
  const isSection = cat.depth === 1;
  const kidsOf = (p) => cats.filter((c) => parentPath(c) === p.path); // by path: a synthesized root has no id
  const root = byPath.get(key);
  const tree = root && kidsOf(root).length > 0; // any section with subcategories gets the tree (same layout for tech/trends)
  const title = isSection ? sec.title : cat.name;
  const desc = isSection ? sec.description : cat.description; // sub-categories: _category.md description (may be null)
  const tail = !posts.items.length
    ? '<p class="list-empty">아직 글이 없습니다. <a data-link href="/">홈으로</a></p>'
    : posts.nextCursor
      ? `<div class="list-more"><a class="list-more__btn" href="${e(moreHref(cat.path, posts.nextCursor))}">더 보기</a></div>`
      : LIST_END;
  const html = `<div class="list-page${tree ? ' list-page--tree' : ''}">
  <header class="list-head">
    ${crumbsHtml(cat, byPath)}
    <h1 class="list-title">${e(title)}</h1>
    ${desc ? `<p class="list-desc">${e(desc)}</p>` : ''}
    <p class="list-count">${e(cat.totalPostCount)}개의 글</p>
  </header>
  <div class="list-grid">
    ${tree ? `<nav class="cat-side" aria-label="카테고리" data-section="${e(key)}"><p class="cat-side__label">카테고리</p>${treeHtml(root, kidsOf, cat.path)}</nav>` : ''}
    <div class="list-main">
      ${chipsHtml(cat, kidsOf(cat))}
      <h2 class="list-sr">글 목록</h2>
      <div class="list-rows">${rowsHtml(posts.items)}</div>
      ${tail}
    </div>
  </div>
</div>`;
  // category tab title names its parents (`AI (동향)`), as the edge <title> does (functions/_lib/edge-handlers.js)
  const parts = cat.path.split('/');
  const parents = parts.slice(0, -1).map((seg, i) => (i ? byPath.get(parts.slice(0, i + 1).join('/'))?.name ?? seg : sec.title));
  return { title: isSection ? title : `${title} (${parents.join(' › ')})`, html };
}
