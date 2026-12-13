/**
 * Run a DOM update as a View Transitions cross-fade (duration in base.css), or directly when the
 * browser lacks the API or the user prefers reduced motion. Resolves once the update has run.
 */
export function withTransition(update) {
  if (!document.startViewTransition || reduced()) {
    return Promise.resolve(update());
  }
  const t = document.startViewTransition(update);
  t.ready.catch(() => {}); // a quick second switch skips this one: `ready` rejects, the update still runs
  return t.updateCallbackDone;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const ms = (name) => parseFloat(token(name)) || 0;

// Page views so far (main.js counts them with router.onNavigate). The first view is the server-painted page:
// it never animates in, so its largest paint (LCP) is not held back by an entrance animation.
let views = 0;
export const countView = () => {
  views += 1;
};
const firstView = () => views <= 1;

let anime;
/** anime.js, loaded on first use (dynamic import: never in the first-paint bundle). Resolves null when it cannot load. */
export function loadAnime() {
  anime ??= import('./anime.js').catch(() => {
    anime = undefined; // retry next time
    return null;
  });
  return anime;
}

/**
 * List items rise in one after another (--duration-enter, --stagger between items), e.g. after a filter tab
 * switch. Skipped under reduced motion. The items are hidden right away, so they do not flash before anime.js has loaded.
 */
export function riseIn(els) {
  const items = [...els];
  if (!items.length || reduced()) return;
  for (const el of items) el.style.opacity = '0';
  loadAnime().then((A) => {
    if (!A) {
      for (const el of items) el.style.opacity = '';
      return;
    }
    A.animate(items, {
      opacity: [0, 1],
      translateY: [token('--rise'), 0],
      duration: ms('--duration-enter'),
      delay: A.stagger(ms('--stagger')),
      ease: 'outCubic',
      onComplete: () => items.forEach((el) => el.style.removeProperty('transform')),
    });
  });
}

/** Page entry: items rise in when a page opens in the SPA, never on the first (server-painted) view. */
export function enterIn(els) {
  if (!firstView()) riseIn(els);
}

/** A post/essay title block fades up when a page opens in the SPA (not on the first view). */
export function enterHead(el) {
  if (el) enterIn(el.children);
}

/** The theme icon turns as the theme changes (reduced motion: no turn). */
export function spinIcon(el) {
  if (!el || reduced()) return;
  loadAnime().then((A) => A?.animate(el, { rotate: [-90, 0], opacity: [0, 1], duration: ms('--duration-spin'), ease: 'outBack' }));
}

/** Slide an underline bar under `tab` (filter tabs). `instant` skips the animation (first layout, resize). */
export function slideBar(bar, tab, instant = false) {
  if (!bar || !tab) return;
  const x = `${tab.offsetLeft}px`;
  const w = `${tab.offsetWidth}px`;
  if (instant || reduced()) {
    bar.style.transform = `translateX(${x})`;
    bar.style.width = w;
    return;
  }
  loadAnime().then((A) => {
    if (A) A.animate(bar, { translateX: x, width: w, duration: ms('--duration-enter'), ease: 'outExpo' });
    else slideBar(bar, tab, true);
  });
}
