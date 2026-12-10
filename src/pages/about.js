import '../styles/article.css';
import '../styles/static.css';
import { takeServerBody } from '../lib/server-body.js';

export default {
  async load() {
    const server = takeServerBody(location.pathname); // first visit: the edge already rendered the text
    if (server !== null) return server;
    // dynamic: markdown/DOMPurify stay out of the main chunk; the text is repo-static
    const [{ default: md }, { renderMarkdown }] = await Promise.all([import('../content/about.md?raw'), import('../render/markdown.js')]);
    return renderMarkdown(md);
  },
  render: (bodyHtml) => ({ title: 'About', html: `<article class="article static-page">${bodyHtml}</article>` }),
};
