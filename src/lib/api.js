// Thin client for /api/* (contract: docs/api.md). Read-only GETs.
import { isBriefingDate } from './briefing.js';
import { HOME_QUERIES, HOME_BRIEFINGS_LIMIT } from './home-view.js';
import { LIST_LIMIT } from './list-view.js';
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// fetch() normalises `.`/`..` out of URLs, which would turn them into other endpoints.
const seg = (path) =>
  String(path)
    .split('/')
    .map((s) => {
      if (s === '.' || s === '..') throw new ApiError(404, 'not_found', 'Not found');
      return encodeURIComponent(s);
    })
    .join('/');

async function get(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) {
    const e = (await res.json().catch(() => null))?.error;
    throw new ApiError(res.status, e?.code ?? 'http_error', e?.message ?? `HTTP ${res.status}`);
  }
  try {
    return await res.json();
  } catch {
    throw new ApiError(res.status, 'bad_response', 'Invalid response');
  }
}

export function getPosts(params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, v);
  const qs = q.toString();
  return get(`/api/posts${qs ? `?${qs}` : ''}`);
}
// The edge inlines the /api/posts/<slug> payload in the first HTML (functions/posts/[[slug]].js): use it once, skip the round trip.
// Captured at boot and only for the first getPost: a post body that contains an element with this id must never be read as a payload.
let inline = typeof document === 'undefined' ? null : document.getElementById('post-data');
function takeInlinePost(slug) {
  const el = inline;
  inline = null;
  el?.remove();
  try {
    const data = el && JSON.parse(el.textContent);
    return data?.post?.slug === slug ? data : null;
  } catch {
    return null;
  }
}
export const getCategories = () => get('/api/categories');
/** The post payload plus `categories` (the crumb's Korean names; null when that request fails). */
export const getPost = async (slug) =>
  takeInlinePost(slug) ??
  Promise.all([get(`/api/posts/${seg(slug)}`), getCategories().then((r) => r.items, () => null)]).then(([data, categories]) => ({ ...data, categories }));
export const getCategoryPosts = async (path) => get(`/api/categories/${seg(path)}/posts`);

export function getBriefings({ limit } = {}) {
  return get(`/api/briefings${limit ? `?limit=${encodeURIComponent(limit)}` : ''}`);
}
// Same boot-time capture as the post payload: used at most once, by the first getBriefing, and only for the matching date.
let inlineBriefing = typeof document === 'undefined' ? null : document.getElementById('briefing-data');
function takeInlineBriefing(date) {
  const el = inlineBriefing;
  inlineBriefing = null;
  el?.remove();
  try {
    const data = el && JSON.parse(el.textContent);
    return data && (date == null || data.date === date) ? data : null;
  } catch {
    return null;
  }
}
export async function getBriefing(date) {
  if (date != null && !isBriefingDate(date)) throw new ApiError(404, 'not_found', 'Not found');
  return takeInlineBriefing(date) ?? get(`/api/briefings/${date ?? 'latest'}`);
}

// The edge also inlines the home (#home-data) and list (#list-data) payloads. Same rules as above: captured at boot, used at most once, bad JSON ignored.
const bootEl = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));
let inlineHome = bootEl('home-data');
let inlineList = bootEl('list-data');
function takeInline(el) {
  el?.remove();
  try {
    return el && JSON.parse(el.textContent);
  } catch {
    return null;
  }
}

// -> { essays, recent, tech, trends, briefings }, each Item[] or null (that request failed)
export async function getHomeData() {
  const data = takeInline(inlineHome);
  inlineHome = null;
  if (data) return data;
  const items = (p) => p.then((r) => r.items, () => null);
  const [essays, recent, tech, trends, briefings, categories] = await Promise.all([
    items(getPosts(HOME_QUERIES.essays)),
    items(getPosts(HOME_QUERIES.recent)),
    items(getPosts(HOME_QUERIES.tech)),
    items(getPosts(HOME_QUERIES.trends)),
    items(getBriefings({ limit: HOME_BRIEFINGS_LIMIT })),
    items(getCategories()),
  ]);
  return { essays, recent, tech, trends, briefings, categories };
}

// -> { categories, posts }; the inline payload only counts for the same path and cursor
export async function getListData(path, cursor) {
  const data = takeInline(inlineList);
  inlineList = null;
  if (data?.path === path && (data.cursor ?? null) === (cursor ?? null)) return { categories: data.categories, posts: data.posts };
  const [cats, posts] = await Promise.all([getCategories(), getPosts({ category: path, limit: LIST_LIMIT, cursor })]);
  return { categories: cats.items, posts };
}
