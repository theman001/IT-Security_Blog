import '../styles/article.css';
import '../styles/static.css';
import { withMail } from '../lib/mail.js';
import { takeServerBody } from '../lib/server-body.js';

export default {
  async load() {
    const server = takeServerBody(location.pathname); // first visit: the edge already rendered the text
    if (server !== null) return withMail(server);
    // dynamic: markdown/DOMPurify stay out of the main chunk; the text is repo-static
    const [{ default: md }, { renderMarkdown }] = await Promise.all([import('../content/privacy.md?raw'), import('../render/markdown.js')]);
    return withMail(await renderMarkdown(md));
  },
  render: (bodyHtml) => ({ title: '개인정보처리방침', html: `<article class="article static-page">${bodyHtml}</article>` }),
};
