'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { AuthCard } from '@/components/AuthCard';
import { Button, ErrorBox, TextInput } from '@/components/ui';
import { homeFor, useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

function LoginForm() {
  const { ready, session, me, refresh } = useSession();
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (ready && session && me) router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : homeFor(me));
  }, [ready, session, me, next, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      setErr(/invalid/i.test(error.message) ? 'Wrong email or password.' : /confirm/i.test(error.message) ? 'Please confirm your email first. Check your inbox.' : 'Could not sign in. Please try again.');
      return;
    }
    await refresh();
    setBusy(false);
  }

  return (
    <AuthCard title="LittleSteps" sub="Admin for schools and the LittleSteps team">
      <form onSubmit={submit} className="stack" noValidate>
        <TextInput id="email" label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextInput id="password" label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <ErrorBox>{err}</ErrorBox>
        <Button type="submit" busy={busy} disabled={!email || !password}>Sign in</Button>
        <div className="row between wrap small">
          <Link href="/forgot-password">Forgot password?</Link>
          <span className="muted">New here? Use the link in your invitation email.</span>
        </div>
      </form>
    </AuthCard>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
