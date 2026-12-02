'use client';
import type { MembershipRole, SchoolMember } from '@littlesteps/api';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { Avatar, Badge, Button, Chip, Empty, ErrorBox, fmtAgo, fmtDate, Modal, PageHead, Skeleton, TextInput, useToast } from '@/components/ui';
import { useSchool } from '@/lib/school';
import { useSession } from '@/lib/session';
import { api, supabase } from '@/lib/supabase';
import { must, useAction, useData } from '@/lib/useData';

interface Invite {
  id: string; email: string; full_name: string; role: string; created_at: string; expires_at: string;
  last_emailed_at: string | null; email_error: string | null; class_ids: string[]; child_ids: string[];
}
type Tab = 'staff' | 'parents' | 'invites';
const ROLE_LABEL: Record<string, string> = { school_admin: 'Admin', teacher: 'Teacher', parent: 'Parent' };

export default function PeoplePage() { return <Suspense><People /></Suspense>; }

function People() {
  const school = useSchool();
  const { me } = useSession();
  const s = api.school(school.id);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>((useSearchParams().get('tab') as Tab) || 'staff');
  const [q, setQ] = useState('');
  const [inviting, setInviting] = useState(false);
  const [confirm, setConfirm] = useState<SchoolMember | null>(null);
  const { busy, error, run } = useAction();
  const data = useData(async () => {
    const [members, invites, classes, children] = await Promise.all([
      s.members(),
      supabase.from('invitations').select('id, email, full_name, role, created_at, expires_at, last_emailed_at, email_error, class_ids, child_ids')
        .eq('school_id', school.id).is('accepted_at', null).is('revoked_at', null).order('created_at', { ascending: false }).then((r) => must(r) as Invite[]),
      supabase.from('classes').select('id, name').eq('school_id', school.id).eq('archived', false).order('name').then((r) => must(r) as { id: string; name: string }[]),
      supabase.from('children').select('id, first_name, last_name').eq('school_id', school.id).eq('status', 'active').order('first_name').then((r) => must(r) as { id: string; first_name: string; last_name: string }[]),
    ]);
    return { members, invites, classes, children };
  }, [school.id]);

  const d = data.data;
  const match = (t: string) => !q || t.toLowerCase().includes(q.toLowerCase());
  const staff = useMemo(() => (d?.members ?? []).filter((m) => m.role !== 'parent' && match(`${m.full_name} ${m.email}`)), [d, q]);
  const parents = useMemo(() => (d?.members ?? []).filter((m) => m.role === 'parent' && match(`${m.full_name} ${m.email} ${m.children.join(' ')}`)), [d, q]);
  const invites = useMemo(() => (d?.invites ?? []).filter((i) => match(`${i.full_name} ${i.email}`)), [d, q]);
  const childName = new Map((d?.children ?? []).map((c) => [c.id, c.first_name]));
  const className = new Map((d?.classes ?? []).map((c) => [c.id, c.name]));

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    const ok = await run(async () => { await fn(); return true; });
    if (ok) { toast(msg); data.reload(); }
    return ok;
  };

  const memberRow = (m: SchoolMember) => (
    <tr key={m.membership_id}>
      <td><div className="row"><Avatar id={m.user_id} name={m.full_name} /><div><b>{m.full_name}</b>{m.user_id === me?.profile?.id ? <Badge tone="plum">you</Badge> : null}<div className="small muted">{m.email}</div></div></div></td>
      <td><Badge tone={m.role === 'school_admin' ? 'plum' : m.role === 'teacher' ? 'sky' : 'leaf'}>{ROLE_LABEL[m.role]}</Badge></td>
      <td className="hide-sm">{(m.role === 'parent' ? m.children : m.classes).join(', ') || <span className="muted">—</span>}</td>
      <td>{m.status === 'active' ? <Badge tone="leaf">active</Badge> : <Badge tone="tomato">suspended</Badge>}</td>
      <td className="hide-sm small nowrap">{fmtDate(m.joined_at)}</td>
      <td>
        {m.user_id !== me?.profile?.id ? (
          <div className="row" style={{ gap: 6 }}>
            {m.status === 'active'
              ? <Button small tone="ghost" busy={busy} onClick={() => act(() => s.setMemberStatus(m.membership_id, 'suspended'), `${m.full_name} suspended`)}>Suspend</Button>
              : <Button small tone="leaf" busy={busy} onClick={() => act(() => s.setMemberStatus(m.membership_id, 'active'), `${m.full_name} restored`)}>Restore</Button>}
            <Button small tone="ghost" onClick={() => setConfirm(m)}>Remove</Button>
          </div>
        ) : null}
      </td>
    </tr>
  );

  return (
    <>
      <PageHead icon="people" title="People" sub="Admins, teachers and families">
        <Button icon="send" onClick={() => setInviting(true)}>Invite someone</Button>
      </PageHead>
      <div className="card flat stack">
        <div className="row wrap between">
          <div className="chips" role="tablist">
            <Chip on={tab === 'staff'} onClick={() => setTab('staff')}>Staff ({(d?.members ?? []).filter((m) => m.role !== 'parent').length})</Chip>
            <Chip on={tab === 'parents'} onClick={() => setTab('parents')}>Parents ({(d?.members ?? []).filter((m) => m.role === 'parent').length})</Chip>
            <Chip on={tab === 'invites'} onClick={() => setTab('invites')}>Invitations ({d?.invites.length ?? 0})</Chip>
          </div>
          <input type="search" placeholder="Search" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />
        </div>
        <ErrorBox>{data.error}</ErrorBox>
        {!d ? <Skeleton rows={6} /> : tab !== 'invites' ? (
          (tab === 'staff' ? staff : parents).length ? (
            <div className="tablewrap"><table>
              <thead><tr><th>Name</th><th>Role</th><th className="hide-sm">{tab === 'staff' ? 'Classes' : 'Children'}</th><th>Status</th><th className="hide-sm">Joined</th><th /></tr></thead>
              <tbody>{(tab === 'staff' ? staff : parents).map(memberRow)}</tbody>
            </table></div>
          ) : <Empty icon="people">{tab === 'staff' ? 'No staff yet. Invite your teachers.' : 'No parents have joined yet.'}</Empty>
        ) : invites.length ? (
          <div className="tablewrap"><table>
            <thead><tr><th>Invited</th><th>Role</th><th className="hide-sm">For</th><th>Email</th><th className="hide-sm">Expires</th><th /></tr></thead>
            <tbody>{invites.map((i) => (
              <tr key={i.id} className={i.email_error ? 'bad' : ''}>
                <td><b>{i.full_name}</b><div className="small muted">{i.email}</div></td>
                <td><Badge tone={i.role === 'parent' ? 'leaf' : i.role === 'teacher' ? 'sky' : 'plum'}>{ROLE_LABEL[i.role] ?? i.role}</Badge></td>
                <td className="hide-sm small">{[...i.child_ids.map((c) => childName.get(c)), ...i.class_ids.map((c) => className.get(c))].filter(Boolean).join(', ') || '—'}</td>
                <td className="small">{i.email_error ? <Badge tone="tomato">not delivered</Badge> : i.last_emailed_at ? `sent ${fmtAgo(i.last_emailed_at)}` : 'sending…'}</td>
                <td className="hide-sm small nowrap">{fmtDate(i.expires_at)}</td>
                <td><div className="row" style={{ gap: 6 }}>
                  <Button small tone="ghost" busy={busy} onClick={() => act(() => s.resendInvitation(i.id), `Resent to ${i.email}`)}>Resend</Button>
                  <Button small tone="ghost" busy={busy} onClick={() => act(() => s.revokeInvitation(i.id), 'Invitation cancelled')}>Cancel</Button>
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty icon="send">No invitations waiting.</Empty>}
        {error ? <ErrorBox>{error.message}</ErrorBox> : null}
      </div>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={`Remove ${confirm?.full_name}?`} icon="trash"
        footer={<><Button tone="ghost" onClick={() => setConfirm(null)}>Keep</Button>
          <Button tone="tomato" busy={busy} onClick={async () => { if (confirm && await act(() => s.removeMember(confirm.membership_id), `${confirm.full_name} removed`)) setConfirm(null); }}>Remove</Button></>}>
        <p>They&apos;ll lose access to {school.settings.display_name || school.name} immediately{confirm?.role === 'teacher' ? ' and be taken off their classes' : confirm?.role === 'parent' ? ' and be unlinked from their children' : ''}. Their past diary entries, photos and messages stay.</p>
        <p className="small muted">Just need a pause? Use Suspend instead; you can restore them any time.</p>
      </Modal>
      <InviteModal open={inviting} onClose={() => setInviting(false)} classes={d?.classes ?? []} kids={d?.children ?? []} onDone={data.reload} />
    </>
  );
}

function InviteModal({ open, onClose, classes, kids, onDone }: {
  open: boolean; onClose: () => void; classes: { id: string; name: string }[]; kids: { id: string; first_name: string; last_name: string }[]; onDone: () => void;
}) {
  const school = useSchool();
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const [role, setRole] = useState<MembershipRole>('teacher');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [kidQ, setKidQ] = useState('');
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const reset = () => { setName(''); setEmail(''); setPicked([]); setKidQ(''); setError(null); };

  async function send() {
    const r = await run(() => api.school(school.id).invite({
      email, fullName: name, role, classIds: role === 'teacher' ? picked : [], childIds: role === 'parent' ? picked : [],
    }));
    if (r) {
      toast(r.already_member ? `${email} already uses LittleSteps here, so access was updated right away` : r.merged ? `Added to the existing invitation for ${email}` : `Invitation sent to ${email}`);
      reset(); onDone(); onClose();
    }
  }

  return (
    <Modal open={open} onClose={() => { reset(); onClose(); }} title="Invite someone" icon="send"
      footer={<><Button tone="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!name.trim() || !email.includes('@')} onClick={send}>Send invitation</Button></>}>
      <div className="chips">
        {(['teacher', 'parent', 'school_admin'] as const).map((r) => <Chip key={r} on={role === r} onClick={() => { setRole(r); setPicked([]); }}>{ROLE_LABEL[r]}</Chip>)}
      </div>
      <div className="grid cols-2">
        <TextInput id="i-name" label="Full name" value={name} error={error?.field === 'name' ? error.message : null} onChange={(e) => setName(e.target.value)} />
        <TextInput id="i-email" label="Email" type="email" value={email} error={error?.field === 'email' ? error.message : null} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {role === 'teacher' ? (
        <div className="field"><span className="label">Classes</span>
          {classes.length ? <div className="chips">{classes.map((c) => <Chip key={c.id} on={picked.includes(c.id)} onClick={() => toggle(c.id)}>{c.name}</Chip>)}</div>
            : <span className="hint">Create classes first, or assign later.</span>}
        </div>
      ) : role === 'parent' ? (
        <div className="field"><span className="label">Their children</span>
          <input type="search" placeholder="Find a child" aria-label="Find a child" value={kidQ} onChange={(e) => setKidQ(e.target.value)} />
          <div className="chips" style={{ maxHeight: 180, overflowY: 'auto' }}>
            {kids.filter((k) => picked.includes(k.id) || !kidQ || `${k.first_name} ${k.last_name}`.toLowerCase().includes(kidQ.toLowerCase())).slice(0, 40)
              .map((k) => <Chip key={k.id} on={picked.includes(k.id)} onClick={() => toggle(k.id)}>{k.first_name} {k.last_name}</Chip>)}
          </div>
        </div>
      ) : <div className="alert">School admins can manage everything in this school, including people and settings.</div>}
      <p className="small muted">They&apos;ll get an email with a link to join. Invitations last 14 days and can be resent any time.</p>
      {error && !['name', 'email'].includes(error.field ?? '') ? <ErrorBox>{error.message}</ErrorBox> : null}
    </Modal>
  );
}
