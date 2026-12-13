import { escapeHtml as e } from '../lib/escape.js';
import { briefingHref } from '../lib/briefing.js';
import { dow, shortDate } from '../lib/dates.js';

export const DAYS_STEP = 7;

/** How many dates to show first: the newest DAYS_STEP, stretched to include the briefing being read. */
export const firstCount = (dates, current) => Math.max(DAYS_STEP, dates.indexOf(current) + 1);

/** One date link per briefing ("12.10" + weekday, "목요일" in the column, "목" in the collapsed box), newest first; `current` is marked. */
export const briefingDaysHtml = (dates, current) =>
  dates
    .map(
      (d) =>
        `<li><a class="b-day" data-link href="${e(briefingHref(d))}"${d === current ? ' aria-current="page"' : ''}>${e(shortDate(d))} <span class="b-day__dow">${e(dow(d))}<span class="b-day__long">요일</span></span></a></li>`,
    )
    .join('');
