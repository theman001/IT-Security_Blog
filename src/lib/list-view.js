// Section/category list markup and data shaping, pure (no DOM, CSS or fetch): the SPA page (src/pages/section.js) and the edge prerender share it.
import { escapeHtml as e } from './escape.js';
import { categoryHref } from './urls.js';
import { listMetaHtml, postEntryHtml } from '../components/post-card.js';
import { SECTIONS } from '../content/sections.js';

export const LIST_LIMIT = 20;
export const LIST_END = '<p class="list-end">이 목록의 마지막 글이에요.</p>';
const nameOf = (c) => SECTIONS[c.path]?.title ?? c.name; // section roots in Korean
const cur = (c, path) => (c.path === path ? ' aria-current="page"' : '');

const parentPath = (c) => c.path.slice(0, Math.max(0, c.path.lastIndexOf('/')));
/** Crawlable "more" link: the same list with `?cursor=`. */
export const moreHref = (catPath, nextCursor) => `${categoryHref(catPath)}?cursor=${encodeURIComponent(nextCursor)}`;
/** Entry cards; `byPath` (the model's) names the categories on them. */
export const rowsHtml = (items, byPath) => items.map((p) => postEntryHtml(p, listMetaHtml(p, (k) => byPath?.get(k)?.name))).join('');

/** English path (시안 A): every segment of this list's path links to its own list (`TECH · SECURITY · MITRE-ATTACK`, upper case in CSS). */
function crumbsHtml(path) {
  const parts = path.split('/');
  return `<nav class="crumbs" aria-label="경로"><ol>${parts
    .map((seg, i) => {
      const p = parts.slice(0, i + 1).join('/');
      return `<li><a data-link href="${e(categoryHref(p))}"${p === path ? ' aria-current="page"' : ''}>${e(seg)}</a></li>`;
    })
    .join('')}</ol></nav>`;
}

/** 전체 (this page) + direct children, each with its post count. None for a leaf category. */
function chipsHtml(cat, kids) {
  if (!kids.length) return '';
  const chip = (c, text, current) =>
    `<a class="chip pill" data-link href="${e(categoryHref(c.path))}"${current ? ' aria-current="page"' : ''}>${text} <span class="chip__n">${e(c.totalPostCount)}</span></a>`;
  return `<nav class="chips" aria-label="하위 카테고리">${[chip(cat, '전체', true), ...kids.map((c) => chip(c, e(c.name), false))].join('')}</nav>`;
}

/** Flat tree: every level a link (the section as "전체 기술"); the children of the current category and of its ancestors are shown. */
function treeHtml(root, kidsOf, path) {
  const link = (c, name = c.name) => `<a class="cat-link" data-link href="${e(categoryHref(c.path))}"${cur(c, path)}><span>${e(name)}</span> <span class="cat-count">${e(c.totalPostCount)}</span></a>`;
  const list = (c) => {
    const kids = kidsOf(c);
    return kids.length ? `<ul>${kids.map((k) => `<li>${link(k)}${path === k.path || path.startsWith(`${k.path}/`) ? list(k) : ''}</li>`).join('')}</ul>` : '';
  };
  return `<div class="cat-tree">${link(root, `전체 ${nameOf(root)}`)}${list(root)}</div>`;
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
  const n = cat.totalPostCount;
  const tail = !posts.items.length
    ? '<p class="list-empty">아직 글이 없습니다. <a data-link href="/">홈으로</a></p>'
    : posts.nextCursor
      ? `<div class="list-more"><a class="list-more__btn" href="${e(moreHref(cat.path, posts.nextCursor))}">더 보기</a></div>`
      : LIST_END;
  const html = `<div class="list-page${tree ? ' list-page--tree' : ''}">
  <header class="list-head">
    ${crumbsHtml(cat.path)}
    <h1 class="list-title">${e(title)}</h1>
    ${desc ? `<p class="list-desc">${e(desc)}</p>` : ''}
  </header>
  <div class="list-grid">
    ${tree ? `<nav class="cat-side" aria-label="카테고리"><p class="cat-side__label">CATEGORIES</p>${treeHtml(root, kidsOf, cat.path)}</nav>` : ''}
    <div class="list-main">
      <div class="list-bar">
        <h2 class="list-posts"><span class="list-posts__n">${e(n)}</span> ${n === 1 ? 'POST' : 'POSTS'}</h2>
        ${chipsHtml(cat, kidsOf(cat))}
      </div>
      <div class="list-rows">${rowsHtml(posts.items, byPath)}</div>
      ${tail}
    </div>
  </div>
</div>`;
  // category tab title names its parents (`AI (동향)`), as the edge <title> does (functions/_lib/edge-handlers.js)
  const parts = cat.path.split('/');
  const parents = parts.slice(0, -1).map((seg, i) => (i ? byPath.get(parts.slice(0, i + 1).join('/'))?.name ?? seg : sec.title));
  return { title: isSection ? title : `${title} (${parents.join(' › ')})`, html };
}
