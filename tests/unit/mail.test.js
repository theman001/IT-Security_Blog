import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withMail } from '../../src/lib/mail.js';

const EMAIL = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i;

test('contact/privacy markdown and the mail module hold no plain address; %MAIL% becomes a mailto link', () => {
  for (const p of ['src/content/contact.md', 'src/content/privacy.md', 'src/lib/mail.js']) {
    const text = readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, EMAIL, p);
    if (p.endsWith('.md')) assert.ok(text.includes('%MAIL%'), p);
  }
  const html = withMail('<p><strong>%MAIL%</strong> or %MAIL%</p>');
  assert.equal(html.match(/<a href="mailto:[^"]+@gmail\.com">[^<]+@gmail\.com<\/a>/g).length, 2);
  assert.ok(!html.includes('%MAIL%'));
});
