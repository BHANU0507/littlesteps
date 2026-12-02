'use client';
import { friendlyMessage } from '@littlesteps/api';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Tiny data hook: load on mount / when deps change, with reload(). Errors become friendly messages. */
export function useData<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const n = ++seq.current;
    setLoading(true);
    try {
      const d = await load();
      if (n === seq.current) { setData(d); setError(null); }
    } catch (e) {
      if (n === seq.current) setError(friendlyMessage(e));
    } finally {
      if (n === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

/** Wraps an action: tracks busy state and turns errors into { message, field }. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field: string | null } | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true); setError(null);
    try { return await fn(); }
    catch (e) {
      const { toApiError } = await import('@littlesteps/api');
      const ae = toApiError(e);
      setError({ message: ae.message, field: ae.field });
      return undefined;
    } finally { setBusy(false); }
  }, []);
  return { busy, error, setError, run };
}

/** Throws the Supabase error from a `{ data, error }` result, else returns data. */
export function must<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data as T;
}
