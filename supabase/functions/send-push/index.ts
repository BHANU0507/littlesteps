// Supabase Edge Function: delivers rows from notification_outbox via Expo Push.
//
// Triggered two ways:
//   1. Database Webhook on INSERT into notification_outbox (instant)
//      → body: { type: 'INSERT', record: { id, user_id, title, body, data } }
//   2. Scheduled / manual call with {} → retries any unsent rows from the last 24h
//
// Required secrets (supabase secrets set ...):
//   PUSH_WEBHOOK_SECRET   shared secret; the webhook must send "Authorization: Bearer <secret>"
//   (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically)
import { createClient } from 'npm:@supabase/supabase-js@2';

type Outbox = { id: string; user_id: string; title: string; body: string; data: Record<string, unknown> };

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('unauthorized', { status: 401 });
  }

  const payload = await req.json().catch(() => ({}));
  let rows: Outbox[];
  if (payload?.record?.id) {
    rows = [payload.record as Outbox];
  } else {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { data, error } = await db.from('notification_outbox')
      .select('id, user_id, title, body, data').is('sent_at', null).gte('created_at', since).limit(500);
    if (error) return new Response(error.message, { status: 500 });
    rows = data ?? [];
  }
  if (!rows.length) return Response.json({ sent: 0 });

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const { data: tokens } = await db.from('push_tokens').select('token, user_id').in('user_id', userIds);
  const byUser = new Map<string, string[]>();
  for (const t of tokens ?? []) byUser.set(t.user_id, [...(byUser.get(t.user_id) ?? []), t.token]);

  // Unread badge count per user
  const badge = new Map<string, number>();
  for (const u of userIds) {
    const { count } = await db.from('notification_outbox').select('id', { count: 'exact', head: true })
      .eq('user_id', u).is('read_at', null);
    badge.set(u, count ?? 0);
  }

  const messages = rows.flatMap((r) =>
    (byUser.get(r.user_id) ?? []).map((to) => ({
      to, title: r.title, body: r.body, sound: 'default', badge: badge.get(r.user_id),
      data: { ...r.data, outbox_id: r.id }, channelId: 'default',
    })),
  );

  const deadTokens: string[] = [];
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) { // Expo accepts up to 100 per request
    const chunk = messages.slice(i, i + 100);
    const res = await fetch(EXPO_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(chunk),
    });
    const json = await res.json().catch(() => ({ data: [] }));
    (json.data ?? []).forEach((ticket: { status: string; details?: { error?: string } }, j: number) => {
      if (ticket.status === 'ok') sent++;
      else if (ticket.details?.error === 'DeviceNotRegistered') deadTokens.push(chunk[j].to);
    });
  }

  if (deadTokens.length) await db.from('push_tokens').delete().in('token', deadTokens);
  await db.from('notification_outbox').update({ sent_at: new Date().toISOString() }).in('id', rows.map((r) => r.id));

  return Response.json({ rows: rows.length, sent, removedTokens: deadTokens.length });
});
