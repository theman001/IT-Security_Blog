import { encodeCursor } from './cursor.js';
import { makeExcerpt } from './excerpt.js';
import { sectionOf } from './slug.js';

// Body is never selected in lists: only a 600-char head, and only when description is empty.
const SUMMARY_COLS = `r.id, r.title, r.slug, to_char(r.created_at, 'YYYY-MM-DD') AS date, r.description,
  CASE WHEN coalesce(btrim(r.description), '') = '' THEN left(r.content_md, 600) END AS body_head,
  GREATEST(1, CEIL(length(r.content_md) / 500.0))::int AS reading_minutes,
  r.category_id, c.name AS category_name, c.slug AS category_path, r.tags, r.author_type`;
const SUMMARY_FROM = `FROM reports r LEFT JOIN categories c ON c.id = r.category_id`;

const toSummary = (r) => ({
  id: r.id,
  title: r.title,
  slug: r.slug,
  date: r.date,
  section: sectionOf(r.slug),
  readingMinutes: r.reading_minutes,
  excerpt: makeExcerpt(r.description, r.body_head),
  categoryId: r.category_id ?? null,
  categoryName: r.category_name ?? null,
  categoryPath: r.category_path ?? null,
  tags: r.tags ?? [],
  authorType: r.author_type ?? null,
});

export async function listPosts(db, { section, category, limit, cursor }) {
  const params = [];
  const where = [];
  const bind = (v) => (params.push(v), `$${params.length}`);
  if (section) where.push(`split_part(r.slug, '/', 1) = ${bind(section)}`);
  if (category) {
    const p = bind(category); // the category itself or any descendant, exact path match
    where.push(`(c.slug = ${p} OR left(c.slug, length(${p}) + 1) = ${p} || '/')`);
  }
  if (cursor) where.push(`(r.created_at, r.id) < (${bind(cursor.date)}::timestamp, ${bind(cursor.id)}::int)`);
  const text = `SELECT ${SUMMARY_COLS} ${SUMMARY_FROM}
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY r.created_at DESC, r.id DESC LIMIT ${bind(limit + 1)}::int`;
  const rows = await db.query(text, params);
  const items = rows.slice(0, limit).map(toSummary);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > limit ? encodeCursor({ date: last.date, id: last.id }) : null };
}

export async function getPost(db, slug) {
  // prev/next: same category, created_at ASC, id ASC (window computed before the slug filter).
  const rows = await db.query(
    `SELECT ${SUMMARY_COLS}, r.content_md, to_char(r.updated_at, 'YYYY-MM-DD') AS updated,
       nb.prev_slug, nb.prev_title, nb.next_slug, nb.next_title,
       rel.slug AS rel_slug, rel.title AS rel_title, rel.description AS rel_description,
       CASE WHEN coalesce(btrim(rel.description), '') = '' THEN left(rel.content_md, 600) END AS rel_body_head,
       to_char(rel.created_at, 'YYYY-MM-DD') AS rel_date
     FROM (
       SELECT x.id, x.category_id, x.slug, x.title, x.created_at,
         LAG(x.slug) OVER w AS prev_slug, LAG(x.title) OVER w AS prev_title,
         LEAD(x.slug) OVER w AS next_slug, LEAD(x.title) OVER w AS next_title
       FROM reports x WINDOW w AS (PARTITION BY x.category_id ORDER BY x.created_at, x.id)
     ) nb
     JOIN reports r ON r.id = nb.id
     LEFT JOIN categories c ON c.id = r.category_id
     LEFT JOIN reports rel ON rel.slug = r.related_slug
     WHERE nb.slug = $1`,
    [slug],
  );
  const r = rows[0];
  if (!r) return null;
  const relatedBy = await db.query(
    `SELECT ${SUMMARY_COLS} ${SUMMARY_FROM} WHERE r.related_slug = $1 ORDER BY r.created_at DESC, r.id DESC LIMIT 10`,
    [slug],
  );
  return {
    post: { ...toSummary(r), updated: r.updated ?? null, contentMd: r.content_md ?? '', description: r.description ?? '' },
    // category-less posts share one NULL partition: their "neighbours" are unrelated, so no prev/next
    prev: r.category_id != null && r.prev_slug ? { slug: r.prev_slug, title: r.prev_title } : null,
    next: r.category_id != null && r.next_slug ? { slug: r.next_slug, title: r.next_title } : null,
    related: r.rel_slug
      ? { slug: r.rel_slug, title: r.rel_title, excerpt: makeExcerpt(r.rel_description, r.rel_body_head), date: r.rel_date, section: sectionOf(r.rel_slug) }
      : null,
    relatedBy: relatedBy.map(toSummary),
  };
}

const CATEGORY_SELECT = `SELECT c.id, c.name, c.slug, c.description, c.parent_id, c.depth,
  (SELECT count(*) FROM reports r WHERE r.category_id = c.id)::int AS post_count,
  (SELECT count(*) FROM reports r JOIN categories d ON d.id = r.category_id
     WHERE d.slug = c.slug OR left(d.slug, length(c.slug) + 1) = c.slug || '/')::int AS total_post_count,
  (SELECT count(*) FROM categories k WHERE k.parent_id = c.id)::int AS sub_category_count
  FROM categories c`;

const toCategory = (c) => ({
  id: c.id,
  name: c.name,
  path: c.slug,
  description: c.description ?? null, // _category.md description (sub-categories); null for sections
  section: sectionOf(c.slug),
  parentId: c.parent_id ?? null,
  depth: c.depth,
  postCount: c.post_count,
  totalPostCount: c.total_post_count,
  subCategoryCount: c.sub_category_count,
});

export async function listCategories(db) {
  return (await db.query(`${CATEGORY_SELECT} ORDER BY c.slug`, [])).map(toCategory);
}

export async function getCategoryPosts(db, path) {
  const [cat] = await db.query(`${CATEGORY_SELECT} WHERE c.slug = $1`, [path]);
  if (!cat) return null;
  const [children, posts] = await Promise.all([
    db.query(`${CATEGORY_SELECT} WHERE c.parent_id = $1 ORDER BY c.slug`, [cat.id]),
    db.query(`SELECT ${SUMMARY_COLS} ${SUMMARY_FROM} WHERE r.category_id = $1 ORDER BY r.created_at, r.id`, [cat.id]),
  ]);
  return { category: toCategory(cat), children: children.map(toCategory), posts: posts.map(toSummary) };
}

// Post-page sidebar: every category + every post as {slug, title} (no body, no excerpt, nothing to bind).
// A post's category is the folder part of its slug.
export async function getNav(db) {
  const [categories, posts] = await Promise.all([
    listCategories(db),
    db.query('SELECT r.slug, r.title FROM reports r ORDER BY r.created_at, r.id', []),
  ]);
  return { categories, posts: posts.map((p) => ({ slug: p.slug, title: p.title })) };
}

// Sitemap: slug + lastmod date (revision date, else publish date), no body, bound-free fixed query.
export const listSitemapEntries = (db) =>
  db.query(`SELECT slug, to_char(coalesce(updated_at, created_at), 'YYYY-MM-DD') AS date FROM reports ORDER BY created_at DESC, id DESC`, []);

// Link-preview allowlist: only URLs written in a published post may be fetched (no open proxy).
// content_md is searched, never selected.
export async function isUrlReferenced(db, url) {
  return (await db.query('SELECT 1 AS ok FROM reports WHERE strpos(content_md, $1) > 0 LIMIT 1', [url])).length > 0;
}

export const listBriefings = (db, { limit }) =>
  db.query(`SELECT to_char(date, 'YYYY-MM-DD') AS date FROM briefings ORDER BY date DESC LIMIT $1::int`, [limit]);

// date = null -> the latest briefing. prev/next: neighbouring briefing dates (or null).
export async function getBriefing(db, date) {
  const rows = await db.query(
    `SELECT to_char(b.date, 'YYYY-MM-DD') AS date, b.content_md,
       (SELECT to_char(max(p.date), 'YYYY-MM-DD') FROM briefings p WHERE p.date < b.date) AS prev,
       (SELECT to_char(min(n.date), 'YYYY-MM-DD') FROM briefings n WHERE n.date > b.date) AS next
     FROM briefings b
     WHERE b.date = COALESCE($1::date, (SELECT max(date) FROM briefings))`,
    [date],
  );
  const r = rows[0];
  return r ? { date: r.date, content: r.content_md, prev: r.prev ?? null, next: r.next ?? null } : null;
}
