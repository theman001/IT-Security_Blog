import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import { route, start } from './router.js';
import home from './pages/home.js';
import post from './pages/post.js';
import briefing from './pages/briefing.js';
import about from './pages/about.js';
import privacy from './pages/privacy.js';
import contact from './pages/contact.js';
import notFound from './pages/not-found.js';
import { sectionPage, categoryPage } from './pages/section.js';
import { mountHeader } from './components/header.js';
import { mountFooter } from './components/footer.js';

mountHeader(document.querySelector('body > header'));
route('/', home);
route('/posts/*', post);
for (const key of ['tech', 'trends', 'essays']) route(`/${key}`, sectionPage(key));
route('/categories/*', categoryPage);
route('/briefing', briefing);
route('/briefing/:date', briefing);
route('/about', about);
route('/privacy', privacy);
route('/contact', contact);
route('*', notFound);
// Footer after the first render: mounted earlier it sits in the viewport and jumps down (CLS) when content arrives.
// A stalled API must not hold it back, so the wait is capped.
const loadFonts = () =>
  Promise.all([import('./styles/fonts.css?inline'), import('./lib/webfonts.js')]).then(([css, { applyWebfonts }]) => applyWebfonts(css.default));
Promise.race([start(), new Promise((r) => setTimeout(r, 1500))]).then(() => {
  mountFooter(document.querySelector('body > footer'));
  // Webfonts after the first paint: the page text shows in the fallback face first, so ~0.5MB of Korean subsets do
  // not delay LCP; applyWebfonts swaps them in with one relayout (src/lib/webfonts.js). A failed chunk (offline) is retried once when the network returns.
  requestAnimationFrame(() =>
    setTimeout(() => loadFonts().catch(() => addEventListener('online', () => loadFonts().catch(() => {}), { once: true }))),
  );
});
