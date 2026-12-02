/** Invitation email: kid-friendly, works in every mail app (tables + inline styles). Pure function → easy to test. */

export type InviteRole = 'platform_admin' | 'school_admin' | 'teacher' | 'parent';

export interface InviteEmailInput {
  role: InviteRole;
  fullName: string;
  schoolName: string | null;
  accentColor?: string | null;
  childNames?: string[];
  link: string;
  expiresAt: string; // ISO
  isReminder?: boolean;
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Dark ink on light brand colours (e.g. yellow), white on dark ones: WCAG relative luminance. */
export function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#2B1740' : '#ffffff';
}

const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export function renderInviteEmail(i: InviteEmailInput): { subject: string; html: string; text: string } {
  const school = i.schoolName ?? 'LittleSteps';
  const first = i.fullName.split(' ')[0] || 'there';
  const kids = list(i.childNames ?? []);
  const accent = /^#[0-9a-fA-F]{6}$/.test(i.accentColor ?? '') ? i.accentColor! : '#6C3FC5';
  const expires = new Date(i.expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const onAccent = readableOn(accent);

  const copy: Record<InviteRole, { subject: string; headline: string; body: string; button: string }> = {
    parent: {
      subject: `${school} invited you to follow ${kids || 'your child'}'s day`,
      headline: kids ? `See ${kids}'s day at ${school}` : `Join ${school} on LittleSteps`,
      body: `Get check-in alerts, the daily diary, photos, homework and a direct line to the teacher, all in one app.`,
      button: 'Accept invitation',
    },
    teacher: {
      subject: `You're invited to teach at ${school} on LittleSteps`,
      headline: `Welcome to ${school}!`,
      body: `Take attendance, share the daily diary and photos, set homework and chat with families from your phone.`,
      button: 'Join your class',
    },
    school_admin: {
      subject: `Set up ${school} on LittleSteps`,
      headline: `${school} is ready for you`,
      body: `You've been made a school admin. Add your classes, children and teachers, then invite parents. It takes about 15 minutes.`,
      button: 'Set up my school',
    },
    platform_admin: {
      subject: `You're invited to help run LittleSteps`,
      headline: 'Welcome to the LittleSteps team',
      body: `You've been invited as a platform admin: you'll add and manage schools.`,
      button: 'Accept invitation',
    },
  };
  const c = copy[i.role];
  const subject = (i.isReminder ? 'Reminder: ' : '') + c.subject;
  const e = escapeHtml;

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#FFF8E7;font-family:Nunito,Segoe UI,Helvetica,Arial,sans-serif;color:#2B1740">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF8E7;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;overflow:hidden;border-bottom:6px solid #EADFF5">
<tr><td style="background:${accent};padding:28px 28px 22px;text-align:left">
  <div style="font-size:14px;color:${onAccent};opacity:.9;font-weight:700">${e(school)}</div>
  <div style="font-size:26px;line-height:1.2;color:${onAccent};font-weight:800;margin-top:6px">${e(c.headline)}</div>
</td></tr>
<tr><td style="padding:26px 28px 8px;font-size:16px;line-height:1.6">
  <p style="margin:0 0 14px">Hi ${e(first)},</p>
  <p style="margin:0 0 22px">${e(c.body)}</p>
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:16px;background:${accent}">
    <a href="${e(i.link)}" style="display:inline-block;padding:14px 26px;font-size:17px;font-weight:800;color:${onAccent};text-decoration:none;border-radius:16px">${e(c.button)}</a>
  </td></tr></table>
  <p style="margin:22px 0 0;font-size:13px;color:#7A6A88">This invitation is just for you and expires on ${e(expires)}. If the button doesn't work, copy this link into your browser:<br><a href="${e(i.link)}" style="color:#6C3FC5;word-break:break-all">${e(i.link)}</a></p>
</td></tr>
<tr><td style="padding:18px 28px 26px;font-size:12px;color:#7A6A88">Didn't expect this? You can ignore this email. Nobody can join without the link.<br>Sent by LittleSteps on behalf of ${e(school)}.</td></tr>
</table></td></tr></table></body></html>`;

  const text = `${subject}\n\nHi ${first},\n\n${c.headline}\n${c.body}\n\n${c.button}: ${i.link}\n\nThis invitation expires on ${expires}.\nDidn't expect this? Ignore this email.`;
  return { subject, html, text };
}
