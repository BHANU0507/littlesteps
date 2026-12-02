'use client';
import type { MyContext, MySchool } from '@littlesteps/api';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, supabase } from './supabase';

interface SessionState {
  ready: boolean;                 // stored session read + context loaded
  session: Session | null;
  me: MyContext | null;
  refresh: () => Promise<MyContext | null>;
  signOut: () => Promise<void>;
  adminSchools: MySchool[];       // schools where I'm a school admin
}

const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [me, setMe] = useState<MyContext | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setSessionReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setSessionReady(true); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    try {
      const ctx = await api.me.context();
      setMe(ctx);
      return ctx;
    } catch {
      setMe(null);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!sessionReady) return;
    if (!session) { setMe(null); setReady(true); return; }
    setReady(false);
    refresh().finally(() => setReady(true));
  }, [session?.user.id, sessionReady, refresh]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setMe(null);
  }, []);

  const adminSchools = (me?.schools ?? []).filter((s) => s.roles.includes('school_admin'));

  return <Ctx.Provider value={{ ready, session, me, refresh, signOut, adminSchools }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSession must be used inside SessionProvider');
  return c;
}

/** Where should this person land after login? */
export function homeFor(me: MyContext | null): string {
  if (!me) return '/login';
  if (me.platform_admin) return '/platform';
  const admin = me.schools.filter((s) => s.roles.includes('school_admin'));
  if (admin.length === 1) return `/school/${admin[0]!.id}`;
  if (admin.length > 1) return '/schools';
  return '/get-app';
}
