// Home page markup and data shaping, pure (no DOM, CSS or fetch): the SPA page (src/pages/home.js) and the edge prerender share it.
import { escapeHtml as e } from './escape.js';
import { DEFAULT_DESCRIPTION, SITE, SITE_TAGLINE } from './site.js';
import { briefingHref, briefingTitle, BRIEFING_EMPTY } from './briefing.js';
import { postHref } from './urls.js';
import { monthDay, shortDate, weekday } from './dates.js';
import { SECTIONS } from '../content/sections.js';
import { homeMetaHtml, postEntryHtml } from '../components/post-card.js';
import { supportBoxHtml } from '../components/support-box.js';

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
const ARROW = '<svg class="home-brief__arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg>';
const BRIEF_LABEL = '오늘의 브리핑 · AI가 공개 RSS를 요약';

// briefing: { date } | null (none yet) | undefined (request failed)
const briefHtml = (b) =>
  b
    ? `<a class="home-brief" data-link href="${e(briefingHref(b.date))}"><span class="home-brief__text"><span class="home-brief__label">${BRIEF_LABEL}</span><span class="home-brief__title">${e(briefingTitle(b.date))}</span></span>${ARROW}</a>`
    : `<div class="home-brief"><span class="home-brief__text"><span class="home-brief__label">${BRIEF_LABEL}</span><span class="home-brief__empty">${e(b === undefined ? '브리핑을 불러오지 못했습니다.' : BRIEFING_EMPTY)}</span></span></div>`;

// feature: the latest essay | null (none yet) | undefined (request failed)
const featureHtml = (p) => `<section class="home-feature" data-section="essays" aria-labelledby="home-feature">
  <h2 id="home-feature" class="home-label"><span class="dot"></span>대표 사유</h2>
  ${
    p
      ? `<a class="home-feature__title" data-link href="${e(postHref(p.slug))}">${e(p.title)}</a>
  ${p.excerpt ? `<p class="home-feature__excerpt">${e(p.excerpt)}</p>` : ''}
  <p class="home-feature__meta"><span><time datetime="${e(p.date)}">${e(monthDay(p.date))}</time> · ${e(p.readingMinutes)}분</span><a class="home-feature__more" data-link href="${e(postHref(p.slug))}">읽어 보기 →</a></p>`
      : notice(p === undefined ? '불러오지 못했습니다.' : '아직 사유 글이 없습니다.')
  }
</section>`;

/** The feed of one tab: posts grouped by date (a date cell, then that day's entries). `list` null = the request failed. */
export function feedHtml(list, key = 'all') {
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
  <div class="home-day__posts">${d.items.map((p) => postEntryHtml(p, homeMetaHtml(p))).join('')}</div>
</div>`,
    )
    .join('');
}

/** Below the feed: the 더 보기 button while more may exist (a full first page), else the end line. `done` = the API said no more. */
export const moreHtml = (list, done = (list?.length ?? 0) < HOME_LIMIT) =>
  !list?.length ? '' : done ? '<p class="home-end">이 목록의 마지막 글이에요.</p>' : '<button type="button" class="home-more__btn">이전 글 더 보기</button>';

/** Each input is an item array, or null when that request failed (a notice, never a failed page). */
export function homeModel({ essays, recent, tech, trends, briefings }) {
  return {
    feature: essays ? (essays[0] ?? null) : undefined,
    briefing: briefings ? (briefings[0] ?? null) : undefined,
    feeds: { all: recent, tech, trends, essays },
  };
}

// The categories box is reserved here and filled by the SPA from /api/categories (src/pages/home.js).
export const homeHtml = ({ feature, briefing, feeds }) => `<div class="home-hero">
  <h1 class="home-hero__title"><span class="home-sr">${e(SITE)}: </span>${e(SITE_TAGLINE)}</h1>
  <p class="home-hero__intro">${e(DEFAULT_DESCRIPTION)}</p>
  ${briefHtml(briefing)}
</div>
<div class="home-layout">
  <div class="home-main">
    ${featureHtml(feature)}
    <section class="home-feed" aria-labelledby="home-feed">
      <h2 id="home-feed" class="home-feed__title">최근 글</h2>
      <div class="home-tabs" role="group" aria-label="섹션으로 거르기">${HOME_TABS.map(([k, label], i) => `<button type="button" class="home-tab" data-tab="${k}" aria-pressed="${i === 0}">${label}</button>`).join('')}<span class="home-tabs__bar" aria-hidden="true"></span></div>
      <div class="home-feed__list">${feedHtml(feeds.all)}</div>
      <div class="home-more">${moreHtml(feeds.all)}</div>
    </section>
  </div>
  <aside class="home-aside">
    <section class="home-cats" aria-labelledby="home-cats">
      <h2 id="home-cats" class="home-label">카테고리</h2>
      <div class="home-cats__cols"></div>
    </section>
    ${supportBoxHtml()}
  </aside>
</div>`;
