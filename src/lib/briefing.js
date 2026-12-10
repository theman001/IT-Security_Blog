// Daily briefing helpers shared by the SPA and the edge (functions/). Pure: no DOM, no CSS, no browser globals.
import { escapeHtml as e } from './escape.js';
import { sidenavMobileSlot } from './post-header.js';

export const BRIEFING_EMPTY = '아직 브리핑이 없습니다.';
export const BRIEFING_LABEL = 'Briefing';
export const BRIEFING_NAME = '브리핑'; // shown in the menu and the crumb (BRIEFING_LABEL stays the English page title)
export const BRIEFING_DESCRIPTION = '국내외 보안 뉴스, 보안 공지, 취약점, 랜섬웨어 동향을 하루 한 번 정리한 브리핑.';
// AI disclosure under the title (owner decision 2026-12-04); the body is an AI summary of public RSS feeds.
export const BRIEFING_NOTE = 'AI가 공개 RSS 피드를 요약해 자동으로 올리는 브리핑입니다. 중요한 내용은 원문에서 확인해 주세요.';

/** Real calendar date in YYYY-MM-DD (rejects 2026-02-30; year >= 1000, Postgres has no year 0). */
export function isBriefingDate(s) {
  if (typeof s !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const briefingTitle = (date) => {
  const [, m, d] = String(date).split('-');
  return `${Number(m)}월 ${Number(d)}일 보안 브리핑`;
};

export const briefingHref = (date) => (date ? `/briefing/${date}` : '/briefing');

export const BRIEFING_SIDENAV_LABEL = '브리핑 날짜';

/** Same 3-column grid as a tech post: empty sidenav, header, body, then the caller's tail. */
export function briefingLayoutHtml(b, { bodyHtml = '', tailHtml = '' } = {}) {
  return `<div class="post post--tech post--briefing">
<div class="post-sidenav"></div>
<header class="post-head">
  <p class="post-crumb"><a data-link href="/briefing">${BRIEFING_LABEL}</a></p>
  <h1 class="post-title">${e(briefingTitle(b.date))}</h1>
  <p class="post-meta"><time datetime="${e(b.date)}">${e(b.date)}</time></p>
  <p class="post-lead">${BRIEFING_NOTE}</p>
</header>
${sidenavMobileSlot(BRIEFING_SIDENAV_LABEL)}
<div class="post-body">
  <article class="article">${bodyHtml}</article>
</div>
${tailHtml}
</div>`;
}
