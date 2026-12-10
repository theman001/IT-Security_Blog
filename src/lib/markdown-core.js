// Pure markdown core shared by the browser (src/render/markdown.js) and the edge (functions/_lib/body.js):
// marked options, the ```link / ```youtube fences, the image size hint and the external-link test.
// No DOM, no location, no document: it may import only marked, escape.js and youtube.js.
import { escapeHtml as e } from './escape.js';
import { parseYouTube } from './youtube.js';

// `![alt](url "800x600")` size hint (written by the Blog_Contents sync, or by hand).
export const IMAGE_HINT = /^(\d{1,5})x(\d{1,5})$/;

// Absolute http(s) / protocol-relative url that points off `origin`. Relative, mailto:, #hash and unparsable urls are not external.
export function isExternal(href, origin) {
  if (!/^(?:https?:)?\/\//i.test(href)) return false;
  try {
    return new URL(href, origin).origin !== origin;
  } catch {
    return false;
  }
}

const NEW_TAB = ' target="_blank" rel="noopener noreferrer"';

// ```link fence -> link card. Only `url:` -> title/description come from the page's own metadata, filled in
// later by hydrateLinkCards (src/render/link-cards.js); `title:`/`description:` write them by hand instead.
// url must be http(s) or a site path; anything else leaves the block as a normal code block.
const linkCard = ({ text, lang }, origin) => {
  if (lang?.trim() !== 'link') return false;
  const f = {};
  for (const line of text.split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) f[line.slice(0, i).trim().toLowerCase()] ??= line.slice(i + 1).trim();
  }
  const url = f.url ?? '';
  let host = '';
  if (/^https?:\/\//i.test(url)) {
    try {
      host = new URL(url).hostname;
    } catch {
      return false;
    }
  } else if (!/^\/(?!\/)/.test(url)) return false;
  return `<a class="link-card" href="${e(url)}"${isExternal(url, origin) ? NEW_TAB : ''}${host && !f.title && !f.description ? ' data-preview' : ''}>${host ? `<span class="link-card__host">${e(host)}</span>` : ''}<span class="link-card__title">${e(f.title || host || url)}</span>${f.description ? `<span class="link-card__desc">${e(f.description)}</span>` : ''}</a>\n`;
};

// ```youtube fence (`url:` or a bare url/id on the first line; optional `title:`) -> click-to-play placeholder with the
// video's thumbnail (i.ytimg.com, no Referer; disclosed in the privacy policy). The iframe is created on click by
// src/render/video-embeds.js; an invalid url stays a normal code block.
const videoEmbed = ({ text }, origin) => {
  const f = {};
  const lines = text.split('\n');
  for (const line of lines) {
    const i = line.indexOf(':');
    if (i > 0 && /^[a-z]+$/i.test(line.slice(0, i).trim())) f[line.slice(0, i).trim().toLowerCase()] ??= line.slice(i + 1).trim();
  }
  const v = parseYouTube(f.url ?? lines[0]);
  if (!v) return false;
  const label = e(f.title || 'YouTube 영상 재생');
  const alt = f.title ? `${e(f.title)} 썸네일` : 'YouTube 영상 썸네일';
  const href = `https://www.youtube.com/watch?v=${v.id}${v.start ? `&t=${v.start}` : ''}`;
  // Thumbnail alt is non-empty (Naver flags alt=""); the link's aria-label keeps its spoken name free of the alt.
  return `<div class="video-embed" data-video="${v.id}" data-start="${v.start}"><a class="video-embed__play" href="${href}"${isExternal(href, origin) ? NEW_TAB : ''} aria-label="${label} (youtube.com)"><img class="video-embed__thumb" src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="${alt}" width="480" height="270" referrerpolicy="no-referrer" loading="lazy" decoding="async"><span class="video-embed__icon" aria-hidden="true"></span><span class="video-embed__caption"><span class="video-embed__label">${label}</span><span class="video-embed__host">youtube.com</span></span></a></div>\n`;
};

const fences = new Map([['link', linkCard], ['youtube', videoEmbed]]);

// Options for `new Marked(...)`.
// No strikethrough: GFM turns a pair of single tildes into <del>, which swallows ranges like "1986~1987 ... 1992~1995".
// `del: () => undefined` = never produce a del token, so `~` and `~~` stay literal text. (Raw <del>/<s> html still works.)
export const markdownOptions = ({ origin }) => ({
  gfm: true,
  breaks: false,
  tokenizer: { del: () => undefined },
  renderer: { code: (tok) => fences.get(tok.lang?.trim())?.(tok, origin) ?? false },
});
