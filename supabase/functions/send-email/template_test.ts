import { ok as assert, equal as assertEquals } from 'node:assert/strict';
const assertStringIncludes = (s: string, part: string) => assert(s.includes(part), `expected to include: ${part}`);
import { escapeHtml, readableOn, renderInviteEmail } from './template.ts';

const base = { fullName: 'Ritu Sen', schoolName: 'Sunflower Kids', link: 'https://app.example.com/invite/abc', expiresAt: '2026-12-16T00:00:00Z' };

Deno.test('parent email names the children', () => {
  const m = renderInviteEmail({ ...base, role: 'parent', childNames: ['Anya', 'Kabir'] });
  assertEquals(m.subject, "Sunflower Kids invited you to follow Anya and Kabir's day");
  assertStringIncludes(m.html, 'Hi Ritu,');
  assertStringIncludes(m.html, 'href="https://app.example.com/invite/abc"');
  assertStringIncludes(m.text, 'https://app.example.com/invite/abc');
});

Deno.test('three children are listed naturally', () => {
  const m = renderInviteEmail({ ...base, role: 'parent', childNames: ['A', 'B', 'C'] });
  assertStringIncludes(m.subject, 'A, B and C');
});

Deno.test('reminder prefix on resend', () => {
  assert(renderInviteEmail({ ...base, role: 'teacher', isReminder: true }).subject.startsWith('Reminder: '));
});

Deno.test('school admin copy', () => {
  assertStringIncludes(renderInviteEmail({ ...base, role: 'school_admin' }).subject, 'Set up Sunflower Kids');
});

Deno.test('names and school are HTML-escaped', () => {
  const m = renderInviteEmail({ ...base, role: 'teacher', fullName: '<script>x</script>', schoolName: 'A&B "School"' });
  assert(!m.html.includes('<script>'));
  assertStringIncludes(m.html, 'A&amp;B &quot;School&quot;');
});

Deno.test('bad accent colour falls back to brand purple', () => {
  const m = renderInviteEmail({ ...base, role: 'teacher', accentColor: 'red;background:url(x)' });
  assertStringIncludes(m.html, '#6C3FC5');
  assert(!m.html.includes('url(x)'));
});

Deno.test('escapeHtml', () => assertEquals(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'));

Deno.test('readable text on brand colours', () => {
  assertEquals(readableOn('#FFB400'), '#2B1740');   // yellow → dark ink
  assertEquals(readableOn('#6C3FC5'), '#ffffff');   // purple → white
});

Deno.test('expiry date is not shifted by timezone', () => {
  assertStringIncludes(renderInviteEmail({ ...base, role: 'teacher' }).text, 'December 16, 2026');
});
