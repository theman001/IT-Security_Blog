// Daily briefing helpers shared by the SPA and the edge (functions/). Pure: no DOM, no CSS, no browser globals.
import { escapeHtml as e } from './escape.js';
import { dowEn, monthDay } from './dates.js';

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

export const BRIEFING_DAYS_LABEL = '브리핑 날짜';
export const BRIEFING_DAYS_MOBILE = '다른 날짜 보기';

const INFO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';

/**
 * Header (crumb, "DAILY BRIEFING · 2026.12.13 SUN", the title with its date highlighted, the AI note), the collapsed date
 * list for narrow screens (reserved here, so the body never moves when the dates arrive), then the date column (filled
 * after /api/briefings) beside the body and the caller's tail. The SPA puts the summary cards after the header. The edge
 * sends it with an empty body.
 */
export function briefingLayoutHtml(b, { bodyHtml = '', tailHtml = '' } = {}) {
  return `<div class="briefing">
<header class="b-head">
  <nav class="b-crumb" aria-label="경로"><a data-link href="/">홈</a><span aria-hidden="true">›</span><a data-link href="/briefing">${BRIEFING_NAME}</a></nav>
  <p class="b-eyebrow">DAILY BRIEFING · <time datetime="${e(b.date)}">${e(String(b.date).replaceAll('-', '.'))} ${e(dowEn(b.date))}</time></p>
  <h1 class="b-title"><span class="b-title__date">${e(monthDay(b.date))}</span> 보안 브리핑</h1>
  <p class="b-note">${INFO_ICON}<span>${BRIEFING_NOTE}</span></p>
</header>
<details class="b-days-mobile"><summary>${BRIEFING_DAYS_MOBILE}</summary></details>
<div class="b-grid">
<div class="b-days"></div>
<div class="b-main">
<div class="post-body">
  <article class="article">${bodyHtml}</article>
</div>
${tailHtml}
</div>
</div>
</div>`;
}
