// Display forms of a 'YYYY-MM-DD' string (the API's date). Pure string math: never a local-time Date (the day would shift).
const parts = (date) => String(date).split('-').map(Number);

/** '2026-12-09' -> '12.09' */
export const shortDate = (date) => String(date).slice(5).replace('-', '.');
/** '2026-12-09' -> '12월 9일' */
export const monthDay = (date) => {
  const [, m, d] = parts(date);
  return `${m}월 ${d}일`;
};
/** '2026-12-09' -> '2026년 12월 9일' */
export const longDate = (date) => `${parts(date)[0]}년 ${monthDay(date)}`;
const day = (date) => {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
/** '2026-12-09' -> '수' */
export const dow = (date) => '일월화수목금토'[day(date)];
/** '2026-12-09' -> 'WED' */
export const dowEn = (date) => ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][day(date)];
/** '2026-12-09' -> '수요일' */
export const weekday = (date) => `${dow(date)}요일`;
