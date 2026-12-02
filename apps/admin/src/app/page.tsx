'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Splash } from '@/components/Guard';
import { homeFor, useSession } from '@/lib/session';

export default function Home() {
  const { ready, session, me } = useSession();
  const router = useRouter();
  useEffect(() => { if (ready) router.replace(session ? homeFor(me) : '/login'); }, [ready, session, me, router]);
  return <Splash />;
}
