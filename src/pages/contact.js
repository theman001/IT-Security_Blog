import '../styles/article.css';
import '../styles/static.css';
import { withMail } from '../lib/mail.js';

export default {
  async load() {
    // dynamic: markdown/DOMPurify stay out of the main chunk; the text is repo-static
    const [{ default: md }, { renderMarkdown }] = await Promise.all([import('../content/contact.md?raw'), import('../render/markdown.js')]);
    return withMail(await renderMarkdown(md));
  },
  render: (bodyHtml) => ({ title: '문의하기', html: `<article class="article static-page">${bodyHtml}</article>` }),
};
