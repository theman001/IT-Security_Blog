// Section/category list markup and data shaping, pure (no DOM, CSS or fetch): the SPA page (src/pages/section.js) and the edge prerender share it.
import { escapeHtml as e } from './escape.js';
import { categoryHref } from './urls.js';
import { postRowHtml } from '../components/post-card.js';
import { SECTIONS } from '../content/sections.js';

export const LIST_LIMIT = 20;
// 64em = the list.css 1024px breakpoint at the default font size (lint forbids px in JS strings)
export const LIST_DESKTOP = '(min-width: 64em)';
const label = (c) => SECTIONS[c.path]?.label ?? c.name; // section roots show Tech/Trends/Essays
const link = (c, text, cur, cls = '') =>
  `<a${cls ? ` class="${cls}"` : ''} data-link href="${e(categoryHref(c.path))}"${c.path === cur ? ' aria-current="page"' : ''}>${text}</a>`;

const parentPath = (c) => c.path.slice(0, Math.max(0, c.path.lastIndexOf('/')));
/** Crawlable "more" link: the same list with `?cursor=`. */
export const moreHref = (catPath, nextCursor) => `${categoryHref(catPath)}?cursor=${encodeURIComponent(nextCursor)}`;
export const rowsHtml = (items) => items.map(postRowHtml).join('');

function crumbsHtml(cat, byPath) {
  const parts = cat.path.split('/');
  if (parts.length < 2) return '';
  const li = parts.map((_, i) => {
    const c = byPath.get(parts.slice(0, i + 1).join('/'));
    if (!c) return '';
    return i === parts.length - 1 ? `<li><span aria-current="page">${e(label(c))}</span></li>` : `<li>${link(c, e(label(c)))}</li>`;
  });
  return `<nav class="crumbs" aria-label="경로"><ol>${li.join('')}</ol></nav>`;
}

function chipsHtml(cat, kids) {
  if (!kids.length) return '';
  const all = link(cat, '전체', cat.path, 'chip');
  const chips = kids.map((c) => link(c, `${e(c.name)}(${e(c.totalPostCount)})`, '', 'chip'));
  return `<nav class="chips" aria-label="하위 카테고리">${[all, ...chips].join('')}</nav>`;
}

function treeNode(c, kidsOf, cur) {
  const a = link(c, `${e(label(c))}<span class="cat-count">${e(c.totalPostCount)}</span>`, cur);
  const kids = kidsOf(c);
  if (!kids.length) return `<li>${a}</li>`;
  const open = cur === c.path || cur.startsWith(`${c.path}/`);
  return `<li><details${open ? ' open' : ''}><summary>${a}</summary><ul>${kids.map((k) => treeNode(k, kidsOf, cur)).join('')}</ul></details></li>`;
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
  const sec = SECTIONS[cat.path.split('/')[0]];
  const isSection = cat.depth === 1;
  const kidsOf = (p) => cats.filter((c) => parentPath(c) === p.path); // by path: a synthesized root has no id
  const root = byPath.get(cat.path.split('/')[0]);
  const tree = root && kidsOf(root).length > 0; // any section with subcategories gets the tree (same layout for tech/trends)
  const title = isSection ? sec.title : cat.name;
  const desc = isSection ? sec.description : cat.description; // sub-categories: _category.md description (may be null)
  const html = `<div class="list-page${tree ? ' list-page--tree' : ''}">
  <header class="list-head">
    ${crumbsHtml(cat, byPath)}
    <h1 class="list-title">${e(title)}</h1>
    ${desc ? `<p class="list-desc">${e(desc)}</p>` : ''}
    <p class="list-count">${e(cat.totalPostCount)}개의 글</p>
  </header>
  ${tree ? `<aside class="list-side"><details class="cat-nav"><summary>카테고리</summary><nav aria-label="카테고리"><ul class="cat-tree">${treeNode(root, kidsOf, cat.path)}</ul></nav></details></aside>` : ''}
  <div class="list-main">
    ${chipsHtml(cat, kidsOf(cat))}
    <h2 class="list-sr">글 목록</h2>
    <div class="list-rows">${rowsHtml(posts.items)}</div>
    ${posts.items.length ? '' : '<p class="list-empty">아직 글이 없습니다. <a data-link href="/">홈으로</a></p>'}
    ${posts.nextCursor ? `<div class="list-more"><a class="list-more__btn" href="${e(moreHref(cat.path, posts.nextCursor))}">더 보기</a></div>` : ''}
  </div>
</div>`;
  // category tab title names its parents (`AI (동향)`), as the edge <title> does (functions/_lib/edge-handlers.js)
  const parts = cat.path.split('/');
  const parents = parts.slice(0, -1).map((seg, i) => (i ? byPath.get(parts.slice(0, i + 1).join('/'))?.name ?? seg : sec.title));
  return { title: isSection ? title : `${title} (${parents.join(' › ')})`, html };
}
