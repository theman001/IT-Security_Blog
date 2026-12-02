import { escapeHtml as e } from '../lib/escape.js';
import { briefingHref } from '../lib/briefing.js';

/** Date sidebar for /briefing: one folder per month (input order, newest first); the month of `current` starts open. Reuses the post sidenav classes. */
export function briefingNavHtml(dates, current) {
  const months = new Map();
  for (const d of dates) {
    const k = String(d).slice(0, 7);
    if (!months.has(k)) months.set(k, []);
    months.get(k).push(d);
  }
  const items = [...months].map(([k, ds]) => {
    const [y, m] = k.split('-');
    const links = ds
      .map((d) => `<li><a class="sidenav__post" data-link href="${e(briefingHref(d))}"${d === current ? ' aria-current="page"' : ''}>${e(Number(m))}월 ${e(Number(String(d).slice(8)))}일</a></li>`)
      .join('');
    return `<li><details${ds.includes(current) ? ' open' : ''}><summary><span class="sidenav__name">${e(y)}년 ${e(Number(m))}월</span><span class="sidenav__count">${ds.length}</span></summary><ul>${links}</ul></details></li>`;
  });
  return `<nav class="sidenav" aria-label="브리핑 날짜"><ul class="sidenav__sections">${items.join('')}</ul></nav>`;
}
