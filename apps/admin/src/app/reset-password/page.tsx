'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AuthCard } from '@/components/AuthCard';
import { Button, ErrorBox, TextInput } from '@/components/ui';
import { homeFor, useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function ResetPassword() {
  const { ready, session, refresh } = useSession();
  const router = useRouter();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setErr('Use at least 8 characters.');
    if (pw !== pw2) return setErr("The two passwords don't match.");
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { setBusy(false); return setErr('Could not update the password. The link may have expired. Request a new one.'); }
    const me = await refresh();
    router.replace(homeFor(me));
  }

  return (
    <AuthCard title="Choose a new password">
      {ready && !session ? (
        <div className="alert bad">This reset link is invalid or has expired. Request a new one from the sign-in page.</div>
      ) : (
        <form onSubmit={submit} className="stack" noValidate>
          <TextInput id="pw" label="New password" type="password" autoComplete="new-password" hint="At least 8 characters" value={pw} onChange={(e) => setPw(e.target.value)} />
          <TextInput id="pw2" label="Type it again" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          <ErrorBox>{err}</ErrorBox>
          <Button type="submit" busy={busy}>Save password</Button>
        </form>
      )}
    </AuthCard>
  );
}
