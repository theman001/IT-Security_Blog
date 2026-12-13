import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import { onNavigate, route, start } from './router.js';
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
import { countView } from './lib/motion.js';

mountHeader(document.querySelector('body > header'));
onNavigate(countView); // the first view (server-painted) does not animate in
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
// No time cap (owner 2026-12-14): a capped wait showed it before a slow briefing render, which then pushed it down
// (CLS 0.149 on the preview). A failing API still ends the first render (the error view), so the footer still comes.
const loadFonts = () => import('./styles/fonts.css');
start().then(() => {
  mountFooter(document.querySelector('body > footer'));
  // Webfonts after the first paint: the page text shows in the fallback face first (font-display: swap),
  // so ~0.5MB of Korean subsets do not delay LCP. A failed chunk (offline) is retried once when the network returns.
  requestAnimationFrame(() =>
    setTimeout(() => loadFonts().catch(() => addEventListener('online', () => loadFonts().catch(() => {}), { once: true }))),
  );
});
