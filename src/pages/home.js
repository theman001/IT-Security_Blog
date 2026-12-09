import '../styles/home.css';
import '../styles/cards.css';
import { getPosts, getBriefings } from '../lib/api.js';
import { HOME_QUERIES, HOME_BRIEFINGS_LIMIT, homeModel, homeHtml } from '../lib/home-view.js';

// null = request failed (shown as a notice, never fails the page)
const items = (p) => p.then((r) => r.items, () => null);

export default {
  async load() {
    const [essays, recent, tech, trends, briefings] = await Promise.all([
      items(getPosts(HOME_QUERIES.essays)),
      items(getPosts(HOME_QUERIES.recent)),
      items(getPosts(HOME_QUERIES.tech)),
      items(getPosts(HOME_QUERIES.trends)),
      items(getBriefings({ limit: HOME_BRIEFINGS_LIMIT })),
    ]);
    return homeModel({ essays, recent, tech, trends, briefings });
  },
  render(model) {
    return { title: '', html: homeHtml(model) };
  },
};
