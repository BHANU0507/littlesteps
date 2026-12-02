'use client';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { homeFor, useSession } from '@/lib/session';
import { Logo } from './ui';

export function Splash() {
  return <main className="auth"><div className="hero box"><span className="float"><Logo size={88} /></span><p style={{ fontWeight: 700 }}>Loading…</p></div></main>;
}

/**
 * Client-side route guard. This only decides what to SHOW: real protection is in the
 * database (Row Level Security + permission checks in every server function).
 */
export function Guard({ allow, children }: { allow: 'platform' | 'school-admin' | 'signed-in'; children: ReactNode }) {
  const { ready, session, me } = useSession();
  const router = useRouter();
  const ok = !!session && !!me && (
    allow === 'signed-in' ||
    (allow === 'platform' && me.platform_admin) ||
    (allow === 'school-admin' && (me.platform_admin || me.schools.some((s) => s.roles.includes('school_admin')))));

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace(`/login?next=${encodeURIComponent(location.pathname)}`);
    else if (!ok) router.replace(homeFor(me));
  }, [ready, session, ok, me, router]);

  return ready && ok ? <>{children}</> : <Splash />;
}
