import { siteFooterHtml } from '../lib/site-footer.js';

// The edge sends the footer with `hidden` (no shift before the first render); the SPA fills it again and shows it.
export function mountFooter(el) {
  el.className = 'site-footer';
  el.innerHTML = siteFooterHtml();
  el.hidden = false;
}
