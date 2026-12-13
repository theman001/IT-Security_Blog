// Pure module shared by the SPA (components/footer.js) and the edge (functions/_lib/shell.js): no DOM, no CSS, no fetch.
// Copyright on the left, site links on the right (About · 문의하기 · 개인정보처리방침 · RSS). RSS is a file: no data-link.
export function siteFooterHtml() {
  return `<div class="site-footer__inner">
  <p class="site-footer__copy">© theman</p>
  <nav class="site-footer__links" aria-label="사이트 정보"><a href="/about" data-link>About</a><a href="/contact" data-link>문의하기</a><a class="site-footer__privacy" href="/privacy" data-link>개인정보처리방침</a><a href="/rss.xml">RSS</a></nav>
</div>`;
}
