import { getTheme, toggleTheme } from '../lib/theme.js';
import { spinIcon, withTransition } from '../lib/motion.js';
import { onNavigate } from '../router.js';
import { siteHeaderHtml, sectionOf } from '../lib/site-header.js';

export function mountHeader(el) {
  el.className = 'site-header';
  // The edge already sent the same markup (functions/_lib/shell.js); re-rendering it keeps the height, so nothing shifts.
  el.innerHTML = siteHeaderHtml(location.pathname);
  const links = [...el.querySelectorAll('nav a')];
  const btn = el.querySelector('.theme-toggle');
  const sync = () => btn.setAttribute('aria-pressed', String(getTheme() === 'dark'));
  sync();
  btn.addEventListener('click', () => {
    withTransition(() => (toggleTheme(), sync()));
    spinIcon(btn.querySelector('.theme-toggle__icon'));
  });
  // With an explicit data-theme getTheme() ignores the OS, so this only matters when none is set.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sync);
  onNavigate((pathname) => {
    const s = sectionOf(pathname);
    for (const a of links) {
      if (a.getAttribute('href') === `/${s}`) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  });
}
