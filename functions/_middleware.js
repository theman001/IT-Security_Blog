// Runs around every Function response (not /assets/* or the icons, see public/_routes.json).
// Security headers: the owner's pick (2026-12-04). HSTS is set in the Cloudflare dashboard; CSP declined;
// nosniff on hold for later review (docs/backlog.md 4; Pages already sends it on static files).
const SECURITY = {
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// noindex: *.pages.dev (branch previews and the production alias duplicate the custom domain) and the JSON API.
// A header, not robots.txt: crawlers must still fetch /api to render the SPA.
const noindex = ({ hostname, pathname }) =>
  hostname.endsWith('.pages.dev') || pathname === '/api' || pathname.startsWith('/api/');

export async function onRequest({ request, next }) {
  const res = await next();
  const out = new Response(res.body, res); // cached/fetched responses have immutable headers
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  if (noindex(new URL(request.url))) out.headers.set('X-Robots-Tag', 'noindex');
  return out;
}
