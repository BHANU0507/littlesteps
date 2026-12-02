/**
 * Turns database errors into something an app can show and act on.
 * Server functions raise SQLSTATE codes (see supabase/migrations/*_api.sql):
 *   42501 forbidden · 22023 invalid input (hint = field) · 23505 duplicate
 *   P0002 not found · P0001 + hint plan_limit
 */
export type ApiErrorKind = 'forbidden' | 'invalid' | 'duplicate' | 'not_found' | 'plan_limit' | 'network' | 'unknown';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly field: string | null;
  readonly code: string | null;

  constructor(kind: ApiErrorKind, message: string, field: string | null = null, code: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.field = field;
    this.code = code;
  }
}

interface PgLikeError { code?: string | null; message?: string; hint?: string | null; details?: string | null }

const GENERIC: Record<ApiErrorKind, string> = {
  forbidden: "You don't have permission to do that.",
  invalid: 'Please check the highlighted field.',
  duplicate: 'That already exists.',
  not_found: "We couldn't find that. It may have been removed.",
  plan_limit: "Your school's plan limit has been reached. Contact LittleSteps to upgrade.",
  network: 'No connection. Check your internet and try again.',
  unknown: 'Something went wrong. Please try again.',
};

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const e = (err ?? {}) as PgLikeError;
  const code = e.code ?? null;
  const hint = e.hint ?? null;
  const msg = (e.message ?? '').trim();

  if (!code && /fetch|network|Failed to fetch|NetworkError/i.test(msg)) return new ApiError('network', GENERIC.network);

  let kind: ApiErrorKind;
  if (code === '42501') kind = 'forbidden';
  else if (code === 'P0001' && hint === 'plan_limit') kind = 'plan_limit';
  else if (code === '22023' || code === '23514' || code === '22P02' || code === '22007' || code === '22008') kind = 'invalid';
  else if (code === '23505') kind = 'duplicate';
  else if (code === 'P0002' || code === 'PGRST116') kind = 'not_found';
  else kind = 'unknown';

  // Our own functions write human messages; raw Postgres/PostgREST messages are replaced by generic ones.
  const ours = !!msg && !/violates|relation|column|syntax|permission denied for|function .* does not exist|PGRST/i.test(msg);
  return new ApiError(kind, ours ? msg : GENERIC[kind], kind === 'plan_limit' ? null : hint, code);
}

export const friendlyMessage = (err: unknown) => toApiError(err).message;
