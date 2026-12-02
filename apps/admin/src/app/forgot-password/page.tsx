'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { AuthCard } from '@/components/AuthCard';
import { Button, ErrorBox, TextInput } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/reset-password` });
    setBusy(false);
    // Same message whether or not the email exists, so nobody can probe for accounts.
    if (error && !/not found|rate/i.test(error.message)) setErr('Could not send the email. Please try again in a minute.');
    else setSent(true);
  }

  return (
    <AuthCard title="Forgot password?" sub="We'll email you a link to choose a new one.">
      {sent ? (
        <div className="stack">
          <div className="alert good">If that email has an account, a reset link is on its way. Check your inbox (and spam).</div>
          <Link href="/login">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="stack" noValidate>
          <TextInput id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <ErrorBox>{err}</ErrorBox>
          <Button type="submit" busy={busy} disabled={!email.includes('@')}>Send reset link</Button>
          <Link href="/login" className="small">Back to sign in</Link>
        </form>
      )}
    </AuthCard>
  );
}
