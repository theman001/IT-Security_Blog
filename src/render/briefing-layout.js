// Rearranges a rendered briefing body (DOMPurify output, already in the page) into the v2 layout: one <section> per h2;
// news/notice lists as title + one-line summary + source; AI analysis in a collapsed "AI 요약 · …" box; vulnerabilities
// grouped by vendor with CVE badges. It only moves sanitized nodes and writes textContent: nothing is parsed again.
// Each part is checked before anything moves; a part that does not look like the daily format stays as rendered, and a
// body without h2 is left alone. Emoji come off headings and box labels only (list text keeps them, e.g. CVE severity).

const LEAD_EMOJI = /^[\p{Extended_Pictographic}\uFE0F\u200D\u20E3\s]+/u; // pictographs + variation selector, joiner, keycap
const AI_HEAD = /인사이트|동향|권고/;
const SOURCE = /^출처\s*:\s*/;
const SEPARATOR = /^[\s/·,|]+$/; // between two linked titles in one item
const CVE = /^CVE-\d{4}-\d+$/;
// chip labels for the jump bar; any other h2 keeps its own text
const JUMP = { '국내 보안 뉴스': '국내 뉴스', '국외 보안 뉴스': '국외 뉴스', '국내 보안 공지': '보안 공지' };

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const blank = (n) => n.nodeType === Node.TEXT_NODE && !n.textContent.trim();
const isList = (n) => n?.tagName === 'UL' || n?.tagName === 'OL';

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
    const main = el('div', 'b-item__main');
    main.append(...lead, ...sums.map((s) => el('p', 'b-item__sum', s)));
    li.append(main);
    if (src) li.append(el('span', 'b-item__src', src));
    ul.append(li);
  }
  return ul;
}

// "[CVE-…](nvd) · 🔴 NVD 9.8점 · 🔥KEV · description" -> { a, sev: "🔴 NVD 9.8점 · 🔥KEV", desc } (the last " · " part is the description)
function parseCve(a, rest) {
  if (a?.tagName !== 'A' || !CVE.test(a.textContent.trim())) return null;
  const parts = rest.split(' · ').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? { a, sev: parts[0], desc: '' } : { a, sev: parts.slice(0, -1).join(' · '), desc: parts.at(-1) };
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
  const count = link ? '' : textAfter(lead, lead[0]).replace(/^[\s—–-]+/, '').trim();
  return { name: lead[0].textContent.trim(), count, cves };
}
function vendorList(vendors) {
  const ul = el('ul', 'b-vendors');
  for (const v of vendors) {
    const li = el('li', 'b-vendor');
    const head = el('p', 'b-vendor__head');
    head.append(el('strong', null, v.name));
    if (v.count) head.append(' ', el('span', 'b-vendor__n', v.count));
    const cves = el('ul', 'b-cves');
    for (const c of v.cves) {
      const row = el('li', 'b-cve');
      c.a.classList.add('b-badge');
      row.append(c.a, ' ', el('span', 'b-cve__sev', c.sev));
      if (c.desc) row.append(' · ', el('span', 'b-cve__desc', c.desc));
      cves.append(row);
    }
    li.append(head, cves);
    ul.append(li);
  }
  // rows (vendor heads + CVE lines) size the list's estimate while it is skipped off screen (article.css)
  ul.style.setProperty('--rows', String(vendors.length + vendors.reduce((n, v) => n + v.cves.length, 0)));
  return ul;
}

// every item of the only list in `nodes`, parsed; null when anything else is there or an item does not parse
function parseAll(nodes, parse) {
  if (nodes.length !== 1 || !isList(nodes[0])) return null;
  const items = [...nodes[0].children].map(parse);
  return items.length && !items.includes(null) ? items : null;
}

function aiBox(parts) {
  const box = el('details', 'b-ai');
  box.append(el('summary', null, `AI 요약 · ${parts.map((p) => p.title).join(' · ')}`));
  const inner = el('div', 'b-ai__inner');
  for (const p of parts) {
    const h = el('h3', 'b-ai__h', p.title);
    if (p.head.id) h.id = p.head.id;
    inner.append(h, ...p.nodes);
  }
  box.append(inner);
  return box;
}

// One h2 area: its nodes split at h3-h6, each part turned into its v2 form or kept as it is. Rules (---) go: the
// sections are spaced apart already.
function arrangeArea(nodes) {
  const parts = [{ head: null, nodes: [] }];
  for (const n of nodes) {
    if (n.tagName === 'HR') continue;
    if (/^H[3-6]$/.test(n.tagName)) parts.push({ head: n, title: cleanHeading(n), nodes: [] });
    else parts.at(-1).nodes.push(n);
  }
  const out = [];
  let ai = [];
  const flush = () => {
    if (ai.length) out.push(aiBox(ai));
    ai = [];
  };
  for (const p of parts) {
    if (!p.head) {
      out.push(...p.nodes); // text right under the h2, e.g. "어제 수집된 보안 공지가 없습니다."
      continue;
    }
    if (AI_HEAD.test(p.title)) {
      ai.push(p);
      continue;
    }
    flush();
    let news, vendors;
    if (/요약$/.test(p.title) && (news = parseAll(p.nodes, parseNews))) out.push(newsList(news)); // the h2 already names the list
    else if (/현황$/.test(p.title) && p.nodes.length === 1 && p.nodes[0].classList.contains('table-wrap')) out.push(p.nodes[0]);
    else if (/취약점 브리핑$/.test(p.title) && p.nodes.length === 1 && p.nodes[0].tagName === 'P') {
      p.nodes[0].classList.add('b-count');
      out.push(p.nodes[0]);
    } else if ((vendors = parseAll(p.nodes, parseVendor))) {
      const h = el('h3', 'b-sub', p.title);
      if (p.head.id) h.id = p.head.id;
      out.push(h, vendorList(vendors));
    } else out.push(p.head, ...p.nodes);
  }
  flush();
  return out;
}

/** Rearranges `article` in place; returns the jump bar entries [{id, label}] (empty when the body has no h2). */
export function arrangeBriefing(article) {
  const h2s = [...article.children].filter((n) => n.tagName === 'H2');
  for (const h2 of h2s) {
    const nodes = [];
    for (let n = h2.nextElementSibling; n && n.tagName !== 'H2'; n = n.nextElementSibling) nodes.push(n);
    const sec = el('section', 'b-sec');
    h2.before(sec);
    cleanHeading(h2);
    const out = arrangeArea(nodes);
    for (const n of nodes) if (n.parentElement === article) n.remove(); // replaced headings and lists (kept nodes come back with `out`)
    sec.append(h2, ...out);
  }
  return h2s.filter((h) => h.id).map((h) => ({ id: h.id, label: JUMP[h.textContent.trim()] ?? h.textContent.trim() }));
}
