// The edge renders the post / static-page body into <article data-prerendered> (functions/_lib/body.js).
// Captured at boot and consumed once, like takeInlinePost in api.js: only the first render may adopt it.
let captured =
  typeof document === 'undefined'
    ? null
    : { html: document.querySelector('#main article[data-prerendered]')?.innerHTML ?? null, path: location.pathname };

/** The server-rendered body HTML for this path (an empty string is a real body), or null: render on the client. */
export function takeServerBody(pathname) {
  const c = captured;
  captured = null;
  return c && c.html !== null && c.path === pathname ? c.html : null;
}
