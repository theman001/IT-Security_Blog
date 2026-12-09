import '../styles/home.css';
import '../styles/cards.css';
import { getHomeData } from '../lib/api.js';
import { homeModel, homeHtml } from '../lib/home-view.js';

export default {
  async load() {
    return homeModel(await getHomeData());
  },
  render(model) {
    return { title: '', html: homeHtml(model) };
  },
};
