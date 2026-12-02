/** Shared helpers for Edge Functions triggered by Database Webhooks. */

/** Constant-time comparison so the secret can't be guessed byte by byte. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Webhooks must send `Authorization: Bearer <WEBHOOK_SECRET>`. */
export function isAuthorized(req: Request, secret: string | undefined): boolean {
  if (!secret || secret.length < 16) return false;
  return safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`);
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
