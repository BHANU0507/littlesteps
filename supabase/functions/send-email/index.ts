// Supabase Edge Function: sends invitation emails.
//
// Consumer of the `events` table. Configure a Database Webhook:
//   table: events · event: INSERT · type: Supabase Edge Function → send-email
//   header: Authorization: Bearer <WEBHOOK_SECRET>
// It reacts to `invitation.insert` and `invitation.resent` and ignores everything else.
//
// Secrets (supabase secrets set …):
//   WEBHOOK_SECRET   shared with the webhook (min 16 chars)
//   RESEND_API_KEY   from resend.com
//   EMAIL_FROM       e.g. "LittleSteps <hello@yourdomain.com>" (domain verified in Resend)
//   APP_URL          admin/web app base URL, e.g. https://app.yourdomain.com  (invite page: /invite/<token>)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAuthorized, json } from '../_shared/webhook.ts';
import { renderInviteEmail, type InviteRole } from './template.ts';

const env = (k: string) => Deno.env.get(k);
const db = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

type EventRow = { id: number; type: string; subject_id: string | null; created_at: string };

Deno.serve(async (req) => {
  if (!isAuthorized(req, env('WEBHOOK_SECRET'))) return json({ error: 'unauthorized' }, 401);

  const payload = await req.json().catch(() => null);
  const ev: EventRow | undefined = payload?.record;
  if (!ev || !['invitation.insert', 'invitation.resent'].includes(ev.type) || !ev.subject_id) {
    return json({ skipped: true });
  }

  const { data: inv, error } = await db.from('invitations')
    .select('id, email, full_name, role, token, school_id, child_ids, expires_at, accepted_at, revoked_at, last_emailed_at, send_count')
    .eq('id', ev.subject_id).maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!inv || inv.accepted_at || inv.revoked_at) return json({ skipped: 'not pending' });
  // Webhooks can retry: don't send twice for the same event
  if (inv.last_emailed_at && new Date(inv.last_emailed_at) >= new Date(ev.created_at)) return json({ skipped: 'already sent' });

  let schoolName: string | null = null, accent: string | null = null, childNames: string[] = [];
  if (inv.school_id) {
    const { data: s } = await db.from('schools').select('name, school_settings(display_name, accent_color)').eq('id', inv.school_id).single();
    const settings = Array.isArray(s?.school_settings) ? s?.school_settings[0] : s?.school_settings;
    schoolName = settings?.display_name || s?.name || null;
    accent = settings?.accent_color ?? null;
    if (inv.role === 'parent' && inv.child_ids?.length) {
      const { data: kids } = await db.from('children').select('first_name').in('id', inv.child_ids).order('first_name');
      childNames = (kids ?? []).map((k) => k.first_name);
    }
  }

  const base = (env('APP_URL') ?? '').replace(/\/+$/, '');
  if (!base) return json({ error: 'APP_URL is not set' }, 500);
  const mail = renderInviteEmail({
    role: inv.role as InviteRole, fullName: inv.full_name, schoolName, accentColor: accent, childNames,
    link: `${base}/invite/${inv.token}`, expiresAt: inv.expires_at, isReminder: ev.type === 'invitation.resent',
  });

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env('RESEND_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env('EMAIL_FROM'), to: [inv.email], subject: mail.subject, html: mail.html, text: mail.text }),
  });
  const out = await res.json().catch(() => ({}));

  if (!res.ok) {
    await db.from('invitations').update({ email_error: String(out?.message ?? res.status).slice(0, 500) }).eq('id', inv.id);
    return json({ error: 'email provider error', detail: out?.message }, 502);
  }
  await db.from('invitations').update({
    last_emailed_at: new Date().toISOString(), email_error: null, send_count: (inv.send_count ?? 0) + 1,
  }).eq('id', inv.id);
  return json({ sent: true, id: out?.id });
});
