/** True if a code point of `cps` (ascending) falls in a CSS unicode-range ("U+41, U+AC00-AC7F, U+4??"). */
export function rangeHits(unicodeRange, cps) {
  return unicodeRange.split(',').some((part) => {
    const [a, b = a] = part.trim().replace(/^U\+/i, '').split('-');
    const lo = parseInt(a.replace(/\?/g, '0'), 16);
    const hi = parseInt(b.replace(/\?/g, 'F'), 16);
    let l = 0;
    let h = cps.length;
    while (l < h) {
      const m = (l + h) >> 1;
      if (cps[m] < lo) l = m + 1;
      else h = m;
    }
    return l < cps.length && cps[l] <= hi;
  });
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);

/**
 * Code points (ascending) of the text under `root`, per webfont family in its element's font-family stack: all of them,
 * since a glyph missing from the first ("Cafe24 Syongsyong", "Pretendard Variable") falls through to the next.
 */
function textByFamily(root, families) {
  const chars = new Map();
  const famOf = new Map();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (SKIP.has(n.parentElement?.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    let fams = famOf.get(el);
    if (!fams) {
      fams = getComputedStyle(el).fontFamily.split(',').map((f) => f.replace(/["']/g, '').trim()).filter((f) => families.has(f));
      famOf.set(el, fams);
    }
    for (const fam of fams) {
      let set = chars.get(fam);
      if (!set) chars.set(fam, (set = new Set()));
      for (const c of n.data) set.add(c.codePointAt(0));
    }
  }
  return new Map([...chars].map(([fam, set]) => [fam, [...set].sort((x, y) => x - y)]));
}

/**
 * Webfonts in ONE relayout. With the @font-face rules in the document, each batch of the ~30 unicode-range subsets a long
 * page needs re-lays out the whole page as it arrives (3-4 relayouts of ~200ms at 4x CPU: most of the TBT). Instead:
 * FontFace objects from the CSS text, fetch only the subsets the text on the page needs (family by family), then add
 * every face at once. Faces added unloaded load later, the usual way, on pages that need them.
 */
export async function applyWebfonts(css, root = document.body) {
  if (!CSSStyleSheet.prototype.replaceSync) {
    document.head.append(Object.assign(document.createElement('style'), { textContent: css })); // pre-2023 browsers
    return;
  }
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const rules = [...sheet.cssRules].filter((r) => r instanceof CSSFontFaceRule).map(({ style: s }) => {
    const family = s.getPropertyValue('font-family').replace(/["']/g, ''); // FontFace#family comes back quoted: match on this one
    const range = s.getPropertyValue('unicode-range') || 'U+0-10FFFF';
    const face = new FontFace(family, s.getPropertyValue('src'), {
      style: s.getPropertyValue('font-style') || 'normal',
      weight: s.getPropertyValue('font-weight') || 'normal',
      display: s.getPropertyValue('font-display') || 'auto',
      unicodeRange: range,
    });
    return { family, range, face };
  });
  const text = textByFamily(root, new Set(rules.map((r) => r.family)));
  const needed = rules.filter((r) => text.has(r.family) && rangeHits(r.range, text.get(r.family)));
  await Promise.allSettled(needed.map((r) => r.face.load()));
  for (const r of rules) document.fonts.add(r.face);
}
