/**
 * Run a DOM update as a View Transitions cross-fade (duration in base.css), or directly when the
 * browser lacks the API or the user prefers reduced motion. Resolves once the update has run.
 */
export function withTransition(update) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return Promise.resolve(update());
  }
  return document.startViewTransition(update).updateCallbackDone;
}
