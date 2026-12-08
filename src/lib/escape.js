const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape text for use in HTML text/attribute context. null/undefined -> ''. */
export function escapeHtml(value) {
  return value == null ? '' : String(value).replace(/[&<>"']/g, (c) => MAP[c]);
}

/**
 * A post title as HTML: escaped, CVE IDs (with their parentheses) in `.cve` (inline-block, base.css) so
 * `text-wrap: balance` cannot split `CVE-2026-` / `98232` when the ID fits on a line.
 */
export const titleHtml = (title) => escapeHtml(title).replace(/\(?CVE-\d{4}-\d{4,}\)?/g, '<span class="cve">$&</span>');
