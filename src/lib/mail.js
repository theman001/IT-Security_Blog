// The contact address is decoded at runtime, so the markdown and the JS bundle never hold "user@domain"
// and plain-text harvesters miss it. A scraper that runs JS still sees the rendered page (owner's chosen level, 2026-12-04).
// base64 + atob: the minifier folds literals, joins and String.fromCharCode back into one string, not atob.
const ADDRESS = atob('bm90aW9uLnBlcnNvbmFsQGdtYWlsLmNvbQ==');

const LINK = `<a href="mailto:${ADDRESS}">${ADDRESS}</a>`;

/** Replaces every %MAIL% token (client render) and the edge's <span data-mail> slot (server body) with a mailto link. */
export const withMail = (html) => html.replaceAll('%MAIL%', LINK).replace(/<span data-mail(?:="")?>[^<]*<\/span>/g, LINK);
