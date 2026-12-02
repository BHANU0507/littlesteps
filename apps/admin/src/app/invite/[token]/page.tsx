'use client';
import type { InvitationPreview } from '@littlesteps/api';
import { readableOn } from '@littlesteps/brand';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AuthCard } from '@/components/AuthCard';
import { Button, ErrorBox, Icon, Skeleton, TextInput } from '@/components/ui';
import { homeFor, useSession } from '@/lib/session';
import { api, supabase } from '@/lib/supabase';
import { useData } from '@/lib/useData';

const ROLE: Record<string, { label: string; what: string }> = {
  school_admin: { label: 'a school admin', what: 'set up classes, children and teachers, and invite families' },
  teacher: { label: 'a teacher', what: 'take attendance, share the daily diary and photos, and chat with families' },
  parent: { label: 'a parent', what: "see your child's day: check-ins, diary, photos, homework and messages" },
  platform_admin: { label: 'a LittleSteps platform admin', what: 'add and manage schools' },
};
const REASON: Record<string, string> = {
  not_found: "This invitation link isn't valid. Check you copied the whole link from the email.",
  accepted: 'This invitation has already been used. Sign in with your email and password.',
  revoked: 'This invitation was cancelled by the school. Ask them to send a new one.',
  expired: 'This invitation has expired. Ask the school to resend it. They can do it in one click.',
};

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { session, me, refresh, signOut } = useSession();
  const router = useRouter();
  const preview = useData<InvitationPreview>(() => api.me.invitationPreview(token), [token]);
  const [mode, setMode] = useState<'create' | 'signin'>('create');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  const p = preview.data;
  const role = ROLE[p?.role ?? 'parent'];
  const accent = p?.accent_color ?? '#6C3FC5';

  async function finish() {
    const n = await api.me.claimInvitations().catch(() => 0);
    const ctx = await refresh();
    if (!n && !ctx?.schools.length && !ctx?.platform_admin) {
      setErr('This invitation was sent to a different email. Sign out and use the invited email.');
      return;
    }
    router.replace(homeFor(ctx));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (mode === 'create') {
      if (pw.length < 8) return setErr('Use at least 8 characters for your password.');
      if (pw !== pw2) return setErr("The two passwords don't match.");
    }
    setBusy(true);
    try {
      if (mode === 'create') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: pw, options: { emailRedirectTo: `${location.origin}/login` } });
        if (error) {
          if (/already|registered|exists/i.test(error.message)) { setMode('signin'); setErr('You already have an account. Sign in to accept this invitation.'); return; }
          if (/database error|invitation/i.test(error.message)) { setErr(`This email doesn't match the invitation (sent to ${p?.email_hint}).`); return; }
          setErr('Could not create your account. Please try again.'); return;
        }
        if (!data.session) { setCheckEmail(true); return; }
        await finish();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
        if (error) { setErr('Wrong email or password.'); return; }
        await finish();
      }
    } finally { setBusy(false); }
  }

  if (preview.loading) return <AuthCard title="Your invitation"><Skeleton rows={3} /></AuthCard>;
  if (preview.error || !p) return <AuthCard title="Hmm…"><ErrorBox>{preview.error ?? 'Could not load this invitation.'}</ErrorBox></AuthCard>;
  if (!p.valid) {
    return (
      <AuthCard title="Invitation unavailable">
        <div className="alert">{REASON[p.reason ?? 'not_found']}</div>
        <Link href="/login">Go to sign in</Link>
      </AuthCard>
    );
  }
  if (checkEmail) {
    return (
      <AuthCard title="Check your email">
        <div className="alert good">We sent a confirmation link to {email}. Click it, then sign in. Your invitation will be waiting.</div>
        <Link href="/login">Go to sign in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={`Welcome, ${p.full_name?.split(' ')[0] ?? 'friend'}!`}>
      <div style={{ background: accent, color: readableOn(accent), borderRadius: 18, padding: '14px 16px' }} className="row">
        <Icon name={p.role === 'parent' ? 'heart' : p.role === 'teacher' ? 'backpack' : 'board'} size={40} />
        <div>
          <div className="display" style={{ fontSize: 20 }}>{p.school_name}</div>
          <div style={{ fontWeight: 600 }}>invited you as {role!.label}</div>
        </div>
      </div>
      <p>You&apos;ll be able to {role!.what}.</p>

      {session && me ? (
        <div className="stack">
          <p className="muted">You&apos;re signed in as <b>{me.profile?.full_name}</b>.</p>
          <ErrorBox>{err}</ErrorBox>
          <Button busy={busy} onClick={async () => { setBusy(true); await finish(); setBusy(false); }}>Accept invitation</Button>
          <Button tone="link" onClick={signOut}>Not you? Sign out</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="stack" noValidate>
          <TextInput id="email" label="Your email" type="email" autoComplete="email" hint={`Use the email this was sent to (${p.email_hint})`} value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextInput id="pw" label={mode === 'create' ? 'Choose a password' : 'Password'} type="password" autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
            hint={mode === 'create' ? 'At least 8 characters' : undefined} value={pw} onChange={(e) => setPw(e.target.value)} />
          {mode === 'create' ? <TextInput id="pw2" label="Type it again" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /> : null}
          <ErrorBox>{err}</ErrorBox>
          <Button type="submit" busy={busy} disabled={!email.includes('@') || !pw}>{mode === 'create' ? 'Create account & join' : 'Sign in & join'}</Button>
          <Button type="button" tone="link" onClick={() => { setMode(mode === 'create' ? 'signin' : 'create'); setErr(null); }}>
            {mode === 'create' ? 'Already have a LittleSteps account? Sign in' : 'New to LittleSteps? Create an account'}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
