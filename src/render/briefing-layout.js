// Rearranges a rendered briefing body (DOMPurify output, already in the page) into the 시안 A layout: one card <section> per
// h2 with a count in the heading; news/notice lists as title + one-line summary + source chip; each AI analysis part in an
// open box (its deeper headings and bold-only labels become subheads); vulnerability count chips, groups and CVE rows with
// a level dot; the ransomware table with group chips and KR marked. It only moves sanitized nodes and writes textContent: nothing is
// parsed again. Each part is checked before anything moves; a part that does not look like the daily format stays as
// rendered, and a body without h2 is left alone. Emoji come off headings, box labels and severity text.

const LEAD_EMOJI = /^[\p{Extended_Pictographic}️‍⃣\s]+/u; // pictographs + variation selector, joiner, keycap
const EMOJI = /[\p{Extended_Pictographic}️‍]/gu;
const AI_HEAD = /인사이트|동향|권고/;
const SOURCE = /^출처\s*:\s*/;
const SEPARATOR = /^[\s/·,|]+$/; // between two linked titles in one item
const CVE = /^CVE-\d{4}-\d+$/;
const COUNT = /^(.+?)\s*(\d+)건$/; // "신규 59건"
const SCORE = /(?:NVD|CNA)\s+(\d+(?:\.\d+)?)/g;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const blank = (n) => n.nodeType === Node.TEXT_NODE && !n.textContent.trim();
const isList = (n) => n?.tagName === 'UL' || n?.tagName === 'OL';
const heading = (tag, cls, part) => {
  const h = el(tag, cls, part.title);
  if (part.head?.id) h.id = part.head.id;
  return h;
};

function cleanHeading(h) {
  const t = h.firstChild;
  if (t?.nodeType === Node.TEXT_NODE) t.textContent = t.textContent.replace(LEAD_EMOJI, '');
  return h.textContent.trim();
}

// The nodes of a list item before its nested list; a loose list wraps them in one <p>.
function leadNodes(li) {
  const nodes = [...li.childNodes].filter((n) => !blank(n) && !isList(n));
  return nodes.length === 1 && nodes[0].tagName === 'P' ? [...nodes[0].childNodes].filter((n) => !blank(n)) : nodes;
}
const subItems = (li) => [...li.children].filter(isList).flatMap((l) => [...l.children]);

// "- [title](url)" (or two stories: "[a](x) / [b](y)") + sub-items "summary" and "출처: name" -> { lead, sums, src }
function parseNews(li) {
  const lead = leadNodes(li);
  const ok = (n) => n.tagName === 'A' || (n.nodeType === Node.TEXT_NODE && SEPARATOR.test(n.textContent));
  if (!lead.some((n) => n.tagName === 'A') || !lead.every(ok)) return null;
  const lines = subItems(li).map((s) => s.textContent.trim());
  return { lead, sums: lines.filter((l) => !SOURCE.test(l)), src: lines.find((l) => SOURCE.test(l))?.replace(SOURCE, '') };
}
function newsList(items) {
  const ul = el('ul', 'b-items');
  for (const { lead, sums, src } of items) {
    const li = el('li', 'b-item');
    const title = el('p', 'b-item__title');
    title.append(...lead);
    li.append(title, ...sums.map((s) => el('p', 'b-item__sum', s)));
    if (src) {
      const p = el('p', 'b-item__src');
      p.append(el('span', 'b-chip', src));
      li.append(p);
    }
    ul.append(li);
  }
  return ul;
}

// "🔴 NVD 9.8점 / CNA 10.0점 · 🔥KEV" -> "NVD 9.8 / CNA 10.0 · KEV" (owner, 2026-12-13); the dot follows the highest score:
// 9.0 and up crit, 7.0 and up high, else med. KEV without a score (the CISA list) is crit.
function severity(raw) {
  const text = raw.replace(EMOJI, '').replace(/(\d)점/g, '$1').replace(/\s+/g, ' ').trim();
  const scores = [...text.matchAll(SCORE)].map((m) => Number(m[1]));
  const top = scores.length ? Math.max(...scores) : /\bKEV\b/.test(text) ? 10 : 0;
  return { text, level: top >= 9 ? 'crit' : top >= 7 ? 'high' : 'med' };
}
// "[CVE-…](nvd) · 🔴 NVD 9.8점 · 🔥KEV · description" -> { a, sev, desc } (the last " · " part is the description)
function parseCve(a, rest) {
  if (a?.tagName !== 'A' || !CVE.test(a.textContent.trim())) return null;
  const parts = rest.split(' · ').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? { a, sev: severity(parts[0]), desc: '' } : { a, sev: severity(parts.slice(0, -1).join(' · ')), desc: parts.at(-1) };
}
const textAfter = (nodes, from) => nodes.slice(nodes.indexOf(from) + 1).map((n) => n.textContent).join('');
// "- **Vendor** — 4건" + one CVE per sub-item, or "- **Vendor** — [CVE-…](nvd) · …" on one line
function parseVendor(li) {
  const lead = leadNodes(li);
  if (lead[0]?.tagName !== 'STRONG') return null;
  const link = lead.find((n) => n.tagName === 'A');
  const cves = link ? [parseCve(link, textAfter(lead, link))] : subItems(li).map((s) => {
    const nodes = leadNodes(s);
    return parseCve(nodes[0], textAfter(nodes, nodes[0]));
  });
  if (!cves.length || cves.includes(null)) return null;
  return { name: lead[0].textContent.trim(), cves };
}
function vendorList(vendors) {
  const ul = el('ul', 'b-vendors');
  for (const v of vendors) {
    const li = el('li', 'b-vendor');
    const head = el('p', 'b-vendor__head');
    head.append(el('strong', null, v.name), ' ', el('span', 'b-vendor__n', `${v.cves.length}건`));
    const cves = el('ul', 'b-cves');
    for (const c of v.cves) {
      const row = el('li', 'b-cve');
      c.a.classList.add('b-cve__id');
      const sev = el('span', 'b-sev', c.sev.text);
      sev.dataset.level = c.sev.level;
      row.append(c.a, ' ', sev);
      if (c.desc) row.append(' ', el('span', 'b-cve__desc', c.desc));
      cves.append(row);
    }
    li.append(head, cves);
    ul.append(li);
  }
  // rows (vendor heads + CVE lines) size the list's estimate while it is skipped off screen (article.css)
  ul.style.setProperty('--rows', String(vendors.length + vendors.reduce((n, v) => n + v.cves.length, 0)));
  return ul;
}
// "어제 신규 공개 (HIGH/CRITICAL) — 제품 34개 · CVE 59건" -> title, scope, summary on the right. The spaces between the
// parts are for the accessible name only (a flex container drops them).
function groupHeading(part) {
  const h = heading('h3', 'b-sub', part);
  const at = part.title.indexOf(' — ');
  const left = at < 0 ? part.title : part.title.slice(0, at);
  const m = /^(.*?)\s*\((.+)\)$/.exec(left);
  h.textContent = m ? m[1] : left;
  if (m) h.append(' ', el('span', 'b-sub__scope', m[2]));
  if (at >= 0) h.append(' ', el('span', 'b-sub__sum', part.title.slice(at + 3)));
  return { h, scope: m?.[2] ?? '' };
}
// "신규 59건 · 업데이트 31건 · KEV 추가 1건 · Exploit-DB 0건" -> chips and { 신규: 59, … }; null when a part does not fit
function countChips(p) {
  const parts = p.textContent.trim().split(/\s*·\s*/).map((s) => COUNT.exec(s));
  if (!parts.length || parts.includes(null)) return null;
  const box = el('p', 'b-vcounts');
  for (const [, label, n] of parts) {
    const chip = el('span', 'b-vcount', label);
    chip.append(' ', el('span', 'b-vcount__n', n));
    box.append(chip);
  }
  return { box, counts: Object.fromEntries(parts.map(([, label, n]) => [label, Number(n)])) };
}

// every item of the only list in `nodes`, parsed; null when anything else is there or an item does not parse
function parseAll(nodes, parse) {
  if (nodes.length !== 1 || !isList(nodes[0])) return null;
  const items = [...nodes[0].children].map(parse);
  return items.length && !items.includes(null) ? items : null;
}

// "- **label**" with a nested list and nothing else -> a subhead (h4) and that list, as in the design
const isLabel = (li) => {
  const lead = leadNodes(li);
  return lead.length === 1 && lead[0].tagName === 'STRONG' && [...li.children].some(isList);
};
function liftLabels(nodes) {
  return nodes.flatMap((n) => {
    if (!isList(n) || ![...n.children].some(isLabel)) return [n];
    const out = [];
    let rest = null; // items between labels stay in a list of the same kind
    for (const li of [...n.children]) {
      if (isLabel(li)) {
        out.push(el('h4', 'b-ai__sub', leadNodes(li)[0].textContent.trim()), ...[...li.children].filter(isList));
        rest = null;
      } else {
        if (!rest) out.push((rest = el(n.tagName.toLowerCase())));
        rest.append(li);
      }
    }
    return out;
  });
}
// One AI part in an open box: its heading (h3, "AI" badge in CSS), its nodes, then its deeper parts under h4 subheads
function aiBox(part, subs) {
  const box = el('div', 'b-ai');
  box.append(heading('h3', 'b-ai__h', part), ...liftLabels(part.nodes));
  for (const s of subs) box.append(heading('h4', 'b-ai__sub', s), ...liftLabels(s.nodes));
  return box;
}

// One h2 area: its nodes split at h3-h6, each part turned into its 시안 A form or kept as it is. Rules (---) go: the
// cards are apart already. Returns the nodes and what the heading count and the summary cards need.
function arrangeArea(nodes) {
  const parts = [{ head: null, nodes: [] }];
  for (const n of nodes) {
    if (n.tagName === 'HR') continue;
    if (/^H[3-6]$/.test(n.tagName)) parts.push({ head: n, level: Number(n.tagName[1]), title: cleanHeading(n), nodes: [] });
    else parts.at(-1).nodes.push(n);
  }
  const out = [];
  const info = { items: 0, sources: new Set(), counts: null, rows: null, groups: 0, scopes: [], raw: false };
  let box = null; // the open AI part: deeper parts after it go into its box
  const close = () => {
    if (!box) return;
    const last = (box.subs.at(-1) ?? box.part).nodes;
    const notes = [];
    while (last.at(-1)?.tagName === 'BLOCKQUOTE') notes.unshift(last.pop()); // "> ※ …" closing an area: a note below the box
    out.push(aiBox(box.part, box.subs), ...notes.map((q) => (q.classList.add('b-note-q'), q)));
    box = null;
  };
  for (const p of parts) {
    if (!p.head) {
      out.push(...p.nodes); // text right under the h2, e.g. "어제 수집된 보안 공지가 없습니다."
      continue;
    }
    if (box && p.level > box.part.level) {
      box.subs.push(p);
      continue;
    }
    close();
    if (AI_HEAD.test(p.title)) {
      box = { part: p, subs: [] };
      continue;
    }
    let news, vendors, chips;
    if (!p.nodes.length && /요약$/.test(p.title)) continue; // "국외 보안 뉴스 요약" over groups: the h2 names them
    if ((news = parseAll(p.nodes, parseNews))) {
      if (!/요약$/.test(p.title)) out.push(heading('h3', 'b-sub', p)); // a news group ("긴급 패치 …"); "… 요약" is the h2 again
      out.push(newsList(news));
      info.items += news.length;
      for (const n of news) if (n.src) info.sources.add(n.src);
    } else if (/현황$/.test(p.title) && p.nodes.length === 1 && p.nodes[0].classList.contains('table-wrap')) {
      const wrap = p.nodes[0];
      const rows = [...wrap.querySelectorAll('tbody tr')];
      wrap.classList.add('b-rw');
      for (const tr of rows) {
        const cell = tr.cells[1];
        if (!cell) continue;
        const chip = el('span', 'b-chip');
        chip.append(...cell.childNodes);
        cell.append(chip);
        const country = tr.cells[2]; // Korean victims stand out
        if (country?.textContent.trim() === 'KR') country.replaceChildren(el('mark', null, 'KR'));
      }
      info.rows = rows.length;
      info.groups = new Set(rows.map((tr) => tr.cells[1]?.textContent.trim()).filter(Boolean)).size;
      out.push(wrap);
    } else if (/취약점 브리핑$/.test(p.title) && p.nodes.length === 1 && p.nodes[0].tagName === 'P') {
      if ((chips = countChips(p.nodes[0]))) {
        info.counts = chips.counts;
        out.push(chips.box);
      } else out.push(p.nodes[0]);
    } else if ((vendors = parseAll(p.nodes, parseVendor))) {
      const { h, scope } = groupHeading(p);
      info.scopes.push(scope);
      out.push(h, vendorList(vendors));
    } else {
      info.raw = true;
      out.push(p.head, ...p.nodes);
    }
  }
  close();
  return { out, info };
}

// The count after each h2 and the summary card of each known area: [label, number, sub line]
const COUNT_TEXT = {
  '취약점': (a) => (a.scopes.some((s) => s.startsWith('HIGH/CRITICAL')) ? 'HIGH · CRITICAL' : ''),
  '랜섬웨어': (a) => (a.rows != null ? `피해 ${a.rows}건` : ''),
};
const news = (a, sub) => (a.raw ? null : [a.title, a.items, sub]);
const STATS = {
  '국내 보안 뉴스': (a) => news(a, '기사'),
  '국외 보안 뉴스': (a) => news(a, '기사'),
  '국내 보안 공지': (a) => news(a, [...a.sources].join(' · ')),
  '취약점': (a) => (a.counts?.['신규'] != null ? ['신규 취약점', a.counts['신규'], `업데이트 ${a.counts['업데이트'] ?? 0} · KEV ${a.counts['KEV 추가'] ?? 0}`] : null),
  '랜섬웨어': (a) => (a.rows != null ? ['랜섬웨어 피해', a.rows, `활성 그룹 ${a.groups}개`] : null),
};

/** Rearranges `article` in place; returns the summary cards [{ id, label, n, sub }] (empty when the body has no h2). */
export function arrangeBriefing(article) {
  const h2s = [...article.children].filter((n) => n.tagName === 'H2');
  const stats = [];
  for (const h2 of h2s) {
    const nodes = [];
    for (let n = h2.nextElementSibling; n && n.tagName !== 'H2'; n = n.nextElementSibling) nodes.push(n);
    const sec = el('section', 'b-sec');
    h2.before(sec);
    const title = cleanHeading(h2);
    const { out, info } = arrangeArea(nodes);
    for (const n of nodes) if (n.parentElement === article) n.remove(); // replaced headings and lists (kept nodes come back with `out`)
    const a = { ...info, title };
    const count = COUNT_TEXT[title]?.(a) ?? (info.items ? `${info.items}건` : '');
    if (count) h2.append(' ', el('span', 'b-sec__n', count));
    sec.append(h2, ...out);
    const stat = h2.id && STATS[title]?.(a);
    if (stat) stats.push({ id: h2.id, label: stat[0], n: stat[1], sub: stat[2] });
  }
  return stats;
}
