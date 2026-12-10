// Support box (home sidebar, end of posts and essays): pure markup, shared by the SPA and the edge (home-view.js).
export const SUPPORT_URL = 'https://litt.ly/theman';

const CUP = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/></svg>';

/** `text`: the home sidebar keeps the short default; the end of a post passes its own sentence (fixed copy, not escaped). */
export const supportBoxHtml = (text = '글이 도움이 됐다면') => `<section class="support-box" aria-label="후원">
  <p class="support-box__text">${text}</p>
  <a class="support-box__btn" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer" aria-label="후원하기 (리틀리, 새 탭에서 열림)">${CUP}후원하기</a>
</section>`;
