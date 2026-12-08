import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, titleHtml } from '../../src/lib/escape.js';

test('escapeHtml escapes & < > " \'', () => {
  assert.equal(escapeHtml('<a href="x">&\''), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
});
test('escapeHtml: null/undefined -> empty, non-strings stringified', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(0), '0');
  assert.equal(escapeHtml('<'.repeat(2)), '&lt;&lt;');
});

test('titleHtml: escaped, CVE IDs (with their parentheses) wrapped so they stay on one line when they fit', () => {
  assert.equal(titleHtml('usb2shell(CVE-2026-98232) 리눅스'), 'usb2shell<span class="cve">(CVE-2026-98232)</span> 리눅스');
  assert.equal(titleHtml('CVE-2024-3094 xz, CVE-2024-6387'), '<span class="cve">CVE-2024-3094</span> xz, <span class="cve">CVE-2024-6387</span>');
  assert.equal(titleHtml('<b>CVE-24-1</b> & MS17-010'), '&lt;b&gt;CVE-24-1&lt;/b&gt; &amp; MS17-010');
  assert.equal(titleHtml(null), '');
});
