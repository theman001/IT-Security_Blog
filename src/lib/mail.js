// The contact address is decoded at runtime, so the markdown and the JS bundle never hold "user@domain"
// and plain-text harvesters miss it. A scraper that runs JS still sees the rendered page (owner's chosen level, 2026-12-04).
// base64 + atob: the minifier folds literals, joins and String.fromCharCode back into one string, not atob.
const ADDRESS = atob('bm90aW9uLnBlcnNvbmFsQGdtYWlsLmNvbQ==');

/** Replaces every %MAIL% token in rendered markdown with a mailto link. */
export const withMail = (html) => html.replaceAll('%MAIL%', `<a href="mailto:${ADDRESS}">${ADDRESS}</a>`);
