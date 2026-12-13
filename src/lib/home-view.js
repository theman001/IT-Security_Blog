// Home page markup and data shaping, pure (no DOM, CSS or fetch): the SPA page (src/pages/home.js) and the edge prerender share it.
import { escapeHtml as e } from './escape.js';
import { SITE, SITE_TAGLINE } from './site.js';
import { briefingHref, briefingTitle, BRIEFING_EMPTY } from './briefing.js';
import { postHref } from './urls.js';
import { shortDate, weekday } from './dates.js';
import { SECTIONS } from '../content/sections.js';
import { homeMetaHtml, postEntryHtml, secTagHtml } from '../components/post-card.js';
import { SUPPORT_URL } from '../components/support-box.js';

export const HOME_LIMIT = 20;
/** The home page's list requests, in one place so the SPA and the edge ask for the same rows. */
export const HOME_QUERIES = {
  essays: { section: 'essays', limit: HOME_LIMIT }, // the featured essay (first) and the 사유 tab
  recent: { limit: HOME_LIMIT }, // the 전체 tab
  tech: { section: 'tech', limit: HOME_LIMIT },
  trends: { section: 'trends', limit: HOME_LIMIT },
};
export const HOME_BRIEFINGS_LIMIT = 1;

/** Feed filter tabs: key (a key of `model.feeds`) and label. */
export const HOME_TABS = [
  ['all', '전체'],
  ['tech', SECTIONS.tech.title],
  ['trends', SECTIONS.trends.title],
  ['essays', SECTIONS.essays.title],
];
const tabLabel = (key) => HOME_TABS.find(([k]) => k === key)?.[1] ?? '';

const notice = (text) => `<p class="home-notice">${e(text)}</p>`;
const ARROW = '<svg class="home-brief__arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
/** The hero sentence (시안 A). On screen only: the meta description stays DEFAULT_DESCRIPTION (owner decision 2026-12-13). */
export const HOME_INTRO = 'IT·AI·보안의 새 소식과 기술을 직접 확인해 기록하고, 그 위에 운영자의 생각을 덧붙이는 블로그입니다.';

// briefing: { date } | null (none yet) | undefined (request failed)
const briefHtml = (b) =>
  b
    ? `<a class="home-brief" data-link href="${e(briefingHref(b.date))}"><span class="home-brief__title">${e(briefingTitle(b.date))}</span>${ARROW}</a>`
    : `<p class="home-brief home-brief--empty">${e(b === undefined ? '브리핑을 불러오지 못했습니다.' : BRIEFING_EMPTY)}</p>`;

// feature: the latest essay | null (none yet) | undefined (request failed)
const featureHtml = (p) =>
  p
    ? `<section class="home-feature" data-section="essays" aria-labelledby="home-feature">
  <p class="home-feature__meta">${secTagHtml(p)} <span class="home-feature__badge">대표 글</span> <span class="home-feature__date"><time datetime="${e(p.date)}">${e(shortDate(p.date))}</time> · ${e(p.readingMinutes)}분</span></p>
  <h2 id="home-feature" class="home-feature__title"><a data-link href="${e(postHref(p.slug))}">${e(p.title)}</a></h2>
  ${p.excerpt ? `<p class="home-feature__excerpt">${e(p.excerpt)}</p>` : ''}
  <a class="home-feature__more" data-link href="${e(postHref(p.slug))}">글 읽기 →</a>
</section>`
    : `<div class="home-feature">${notice(p === undefined ? '불러오지 못했습니다.' : '아직 사유 글이 없습니다.')}</div>`;

/** The feed of one tab: posts grouped by date (a date cell, then that day's cards). `list` null = the request failed.
 * `nameOf(path)` names the categories on the cards. */
export function feedHtml(list, key = 'all', nameOf) {
  if (!list?.length) {
    const label = tabLabel(key);
    if (key === 'all') return notice(list ? '아직 글이 없습니다.' : '최근 글을 불러오지 못했습니다.');
    return notice(list ? `아직 ${label} 글이 없습니다.` : `${label} 글을 불러오지 못했습니다.`);
  }
  const days = [];
  for (const p of list) {
    if (days.at(-1)?.date !== p.date) days.push({ date: p.date, items: [] });
    days.at(-1).items.push(p);
  }
  return days
    .map(
      (d) => `<div class="home-day">
  <p class="home-day__date"><time datetime="${e(d.date)}"><span class="home-day__md">${e(shortDate(d.date))}</span> <span class="home-day__dow">${e(weekday(d.date))}</span></time></p>
  <div class="home-day__posts">${d.items.map((p) => postEntryHtml(p, homeMetaHtml(p, nameOf))).join('')}</div>
</div>`,
    )
    .join('');
}

/** Below the feed: the 더 보기 button while more may exist, else the end line. `done` = the API said no more;
 * `remaining` = posts not shown yet, from the category counts (null when they are unknown: no count on the button). */
export const moreHtml = (list, done = (list?.length ?? 0) < HOME_LIMIT, remaining = null) =>
  !list?.length
    ? ''
    : done || remaining === 0
      ? '<p class="home-end">이 목록의 마지막 글이에요.</p>'
      : `<button type="button" class="home-more__btn">이전 글 더 보기${remaining ? ` (${remaining}개)` : ''}</button>`;

/** Each input is an item array, or null when that request failed (a notice, never a failed page). `categories` (optional)
 * names the categories on the cards and counts each tab's posts. */
export function homeModel({ essays, recent, tech, trends, briefings, categories }) {
  const byPath = new Map((categories ?? []).map((c) => [c.path, c]));
  const total = (key) => byPath.get(key)?.totalPostCount ?? (categories ?? []).filter((c) => c.depth === 2 && c.path.startsWith(`${key}/`)).reduce((n, c) => n + c.totalPostCount, 0);
  const totals = categories ? { tech: total('tech'), trends: total('trends'), essays: total('essays') } : null;
  if (totals) totals.all = totals.tech + totals.trends + totals.essays;
  return {
    feature: essays ? (essays[0] ?? null) : undefined,
    briefing: briefings ? (briefings[0] ?? null) : undefined,
    feeds: { all: recent, tech, trends, essays },
    nameOf: (path) => byPath.get(path)?.name,
    totals,
  };
}

/** Posts of tab `key` not shown yet (`shown` = items on screen), or null when the counts are unknown. */
export const remainingOf = (model, key, shown) => (model.totals ? Math.max(0, model.totals[key] - shown) : null);

const [LEAD, LINE2] = SITE_TAGLINE.split(', '); // two lines, the second under the highlighter; the h1 text stays the tagline

export const homeHtml = (model) => {
  const { feature, briefing, feeds, nameOf } = model;
  return `<div class="home-hero">
  <div class="home-hero__text">
    <p class="home-hero__eyebrow">IT · AI · SECURITY</p>
    <h1 class="home-hero__title"><span class="home-sr">${e(SITE)}: </span>${e(LEAD)}, <br><span class="home-hero__hl">${e(LINE2)}</span></h1>
    <p class="home-hero__intro">${e(HOME_INTRO)}</p>
    <div class="home-hero__btns"><a class="btn btn--fill" data-link href="/trends">동향 읽기</a> <a class="btn btn--fill" data-link href="/tech">기술 읽기</a> <a class="btn btn--support" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer" aria-label="후원하기 (리틀리, 새 탭에서 열림)">후원하기 <span aria-hidden="true">↗</span></a></div>
  </div>
  <div class="home-hero__side">
    ${featureHtml(feature)}
    ${briefHtml(briefing)}
  </div>
</div>
<section class="home-feed" aria-labelledby="home-feed">
  <div class="home-feed__head">
    <div>
      <p class="home-feed__eyebrow"><span class="dot" aria-hidden="true"></span>LATEST</p>
      <h2 id="home-feed" class="home-feed__title">최근 글</h2>
      <p class="home-feed__desc">날짜별로 묶어 두었습니다. 제목과 요약으로 먼저 훑고, 필요한 글만 펼쳐 보세요.</p>
    </div>
    <div class="home-tabs" role="group" aria-label="섹션으로 거르기">${HOME_TABS.map(([k, label], i) => `<button type="button" class="home-tab pill" data-tab="${k}" aria-pressed="${i === 0}">${label}</button>`).join('')}</div>
  </div>
  <div class="home-feed__list">${feedHtml(feeds.all, 'all', nameOf)}</div>
  <div class="home-more">${moreHtml(feeds.all, undefined, remainingOf(model, 'all', feeds.all?.length ?? 0))}</div>
</section>`;
};
