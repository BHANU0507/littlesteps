'use client';
import type { ChildPatch, ChildStatus, SchoolMember } from '@littlesteps/api';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { Avatar, Badge, Button, Chip, Empty, ErrorBox, Modal, PageHead, Select, Skeleton, TextInput, useToast } from '@/components/ui';
import { ageOf } from '@/lib/dates';
import { useSchool } from '@/lib/school';
import { api, supabase } from '@/lib/supabase';
import { must, useAction, useData } from '@/lib/useData';

interface Child {
  id: string; first_name: string; last_name: string; date_of_birth: string | null; class_id: string | null; status: ChildStatus;
  photo_consent: boolean; allergies: string | null; medical_notes: string | null;
  child_guardians: { guardian_id: string; relationship: string }[];
}
interface Cls { id: string; name: string; archived: boolean }

export default function ChildrenPage() { return <Suspense><Children /></Suspense>; }

function Children() {
  const school = useSchool();
  const initial = useSearchParams().get('filter');
  const data = useData(async () => {
    const [children, classes, members] = await Promise.all([
      supabase.from('children').select('id, first_name, last_name, date_of_birth, class_id, status, photo_consent, allergies, medical_notes, child_guardians(guardian_id, relationship)')
        .eq('school_id', school.id).order('first_name').then((r) => must(r) as Child[]),
      supabase.from('classes').select('id, name, archived').eq('school_id', school.id).order('name').then((r) => must(r) as Cls[]),
      api.school(school.id).members(),
    ]);
    return { children, classes, members };
  }, [school.id]);
  const [q, setQ] = useState('');
  const [cls, setCls] = useState('all');
  const [status, setStatus] = useState<ChildStatus>('active');
  const [noParent, setNoParent] = useState(initial === 'no-parent');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Child | null>(null);

  const d = data.data;
  const className = new Map((d?.classes ?? []).map((c) => [c.id, c.name]));
  const people = new Map((d?.members ?? []).map((m) => [m.user_id, m]));
  const rows = useMemo(() => (d?.children ?? []).filter((c) =>
    c.status === status && (cls === 'all' || (cls === 'none' ? !c.class_id : c.class_id === cls)) &&
    (!noParent || !c.child_guardians.length) &&
    (!q || `${c.first_name} ${c.last_name}`.toLowerCase().includes(q.toLowerCase()))), [d, status, cls, noParent, q]);
  const active = (d?.children ?? []).filter((c) => c.status === 'active').length;

  return (
    <>
      <PageHead icon="backpack" title="Children" sub={`${active} enrolled`}>
        <Button icon="plus" onClick={() => setAdding(true)}>Add child</Button>
      </PageHead>
      <div className="card flat stack">
        <div className="row wrap">
          <input type="search" placeholder="Search by name" aria-label="Search children" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />
          <select aria-label="Filter by class" value={cls} onChange={(e) => setCls(e.target.value)} style={{ maxWidth: 220 }}>
            <option value="all">All classes</option>
            <option value="none">No class</option>
            {(d?.classes ?? []).filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="chips">
            {(['active', 'graduated', 'withdrawn'] as const).map((s) => <Chip key={s} on={status === s} onClick={() => setStatus(s)}>{s[0]!.toUpperCase() + s.slice(1)}</Chip>)}
            <Chip on={noParent} onClick={() => setNoParent(!noParent)}>No parent yet</Chip>
          </div>
        </div>
        <ErrorBox>{data.error}</ErrorBox>
        {!d ? <Skeleton rows={6} /> : !rows.length ? (
          <Empty icon="backpack">{d.children.length ? 'No children match these filters.' : 'No children yet. Add one, or import a CSV.'}</Empty>
        ) : (
          <div className="tablewrap">
            <table>
              <thead><tr><th>Child</th><th>Class</th><th className="hide-sm">Age</th><th>Parents</th><th className="hide-sm">Notes</th><th /></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className={c.child_guardians.length ? '' : 'bad'}>
                    <td><div className="row"><Avatar id={c.id} name={c.first_name} /><b>{c.first_name} {c.last_name}</b></div></td>
                    <td>{c.class_id ? className.get(c.class_id) : <Badge tone="sun">no class</Badge>}</td>
                    <td className="hide-sm nowrap">{ageOf(c.date_of_birth)}</td>
                    <td>{c.child_guardians.length ? c.child_guardians.map((g) => people.get(g.guardian_id)?.full_name ?? 'Parent').join(', ') : <Badge tone="tomato">none</Badge>}</td>
                    <td className="hide-sm">
                      <div className="row wrap" style={{ gap: 4 }}>
                        {c.allergies ? <Badge tone="tomato">Allergy: {c.allergies}</Badge> : null}
                        {!c.photo_consent ? <Badge>No photos</Badge> : null}
                      </div>
                    </td>
                    <td><Button small tone="ghost" onClick={() => setEditing(c)}>Open</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <AddChild open={adding} classes={d?.classes ?? []} onClose={() => setAdding(false)} onDone={data.reload} />
      <EditChild child={editing} classes={d?.classes ?? []} members={d?.members ?? []} onClose={() => setEditing(null)} onDone={data.reload} />
    </>
  );
}

function AddChild({ open, classes, onClose, onDone }: { open: boolean; classes: Cls[]; onClose: () => void; onDone: () => void }) {
  const school = useSchool();
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const blank = { first: '', last: '', dob: '', cls: '', consent: false, allergies: '', parentName: '', parentEmail: '' };
  const [f, setF] = useState(blank);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const fe = (k: string) => (error?.field === k ? error.message : null);

  async function save() {
    const r = await run(async () => {
      const id = await api.school(school.id).addChild({ firstName: f.first, lastName: f.last, dateOfBirth: f.dob || null, classId: f.cls || null, photoConsent: f.consent, allergies: f.allergies || null });
      if (f.parentEmail.trim()) await api.school(school.id).invite({ email: f.parentEmail, fullName: f.parentName || f.parentEmail.split('@')[0]!, role: 'parent', childIds: [id] });
      return id;
    });
    if (r) {
      toast(`${f.first} added${f.parentEmail ? `, invitation sent to ${f.parentEmail}` : ''}`);
      setF(blank); onDone(); onClose();
    }
  }

  return (
    <Modal open={open} onClose={() => { setError(null); onClose(); }} title="Add a child" icon="backpack"
      footer={<><Button tone="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!f.first.trim() || !f.last.trim()} onClick={save}>Add child</Button></>}>
      <div className="grid cols-2">
        <TextInput id="a-first" label="First name" value={f.first} error={fe('first_name')} onChange={(e) => set({ first: e.target.value })} />
        <TextInput id="a-last" label="Last name" value={f.last} error={fe('last_name')} onChange={(e) => set({ last: e.target.value })} />
        <TextInput id="a-dob" label="Date of birth" type="date" value={f.dob} error={fe('date_of_birth')} onChange={(e) => set({ dob: e.target.value })} />
        <Select id="a-class" label="Class" value={f.cls} error={fe('class')} onChange={(e) => set({ cls: e.target.value })}>
          <option value="">No class yet</option>
          {classes.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </div>
      <TextInput id="a-allergy" label="Allergies (optional)" placeholder="e.g. peanuts" value={f.allergies} onChange={(e) => set({ allergies: e.target.value })} />
      <label className="switch"><input type="checkbox" checked={f.consent} onChange={(e) => set({ consent: e.target.checked })} />Parents agreed to class photos</label>
      <h3>Parent (optional)</h3>
      <div className="grid cols-2">
        <TextInput id="a-pname" label="Parent name" value={f.parentName} onChange={(e) => set({ parentName: e.target.value })} />
        <TextInput id="a-pemail" label="Parent email" type="email" value={f.parentEmail} error={fe('email')} onChange={(e) => set({ parentEmail: e.target.value })} />
      </div>
      <p className="small muted">The parent gets an invitation email. If they already use LittleSteps at this school, the child is added to their account right away.</p>
      {error && !['first_name', 'last_name', 'date_of_birth', 'class', 'email'].includes(error.field ?? '') ? <ErrorBox>{error.message}</ErrorBox> : null}
    </Modal>
  );
}

function EditChild({ child, classes, members, onClose, onDone }: { child: Child | null; classes: Cls[]; members: SchoolMember[]; onClose: () => void; onDone: () => void }) {
  const school = useSchool();
  const s = api.school(school.id);
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const [patch, setPatch] = useState<ChildPatch>({});
  const [inv, setInv] = useState({ name: '', email: '' });
  const [link, setLink] = useState('');
  const close = () => { setPatch({}); setInv({ name: '', email: '' }); setLink(''); setError(null); onClose(); };
  if (!child) return null;
  const v = { ...child, ...patch } as Child;
  const set = (p: ChildPatch) => setPatch((x) => ({ ...x, ...p }));
  const fe = (k: string) => (error?.field === k ? error.message : null);
  const linked = new Set(child.child_guardians.map((g) => g.guardian_id));
  const parents = members.filter((m) => m.role === 'parent' && m.status === 'active' && !linked.has(m.user_id));
  const byId = new Map(members.map((m) => [m.user_id, m]));
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    const ok = await run(async () => { await fn(); return true; });
    if (ok) { toast(msg); onDone(); close(); }
  };

  return (
    <Modal open onClose={close} title={`${child.first_name} ${child.last_name}`} icon="backpack" wide
      footer={<><Button tone="ghost" onClick={close}>Close</Button><Button busy={busy} disabled={!Object.keys(patch).length} onClick={() => act(() => s.updateChild(child.id, patch), 'Saved')}>Save changes</Button></>}>
      <div className="grid cols-2">
        <TextInput id="ed-first" label="First name" value={v.first_name} error={fe('first_name')} onChange={(e) => set({ first_name: e.target.value })} />
        <TextInput id="ed-last" label="Last name" value={v.last_name} error={fe('last_name')} onChange={(e) => set({ last_name: e.target.value })} />
        <TextInput id="ed-dob" label="Date of birth" type="date" value={v.date_of_birth ?? ''} onChange={(e) => set({ date_of_birth: e.target.value || null })} />
        <Select id="ed-class" label="Class" value={v.class_id ?? ''} error={fe('class_id')} onChange={(e) => set({ class_id: e.target.value || null })}>
          <option value="">No class</option>
          {classes.filter((c) => !c.archived || c.id === child.class_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <TextInput id="ed-allergy" label="Allergies" value={v.allergies ?? ''} onChange={(e) => set({ allergies: e.target.value || null })} />
        <Select id="ed-status" label="Status" value={v.status} onChange={(e) => set({ status: e.target.value as ChildStatus })}>
          <option value="active">Active</option><option value="graduated">Graduated</option><option value="withdrawn">Withdrawn</option>
        </Select>
      </div>
      <TextInput id="ed-med" label="Medical notes for teachers" value={v.medical_notes ?? ''} onChange={(e) => set({ medical_notes: e.target.value || null })} />
      <label className="switch"><input type="checkbox" checked={v.photo_consent} onChange={(e) => set({ photo_consent: e.target.checked })} />Can appear in class photos</label>

      <h3>Parents</h3>
      {child.child_guardians.length ? child.child_guardians.map((g) => {
        const m = byId.get(g.guardian_id);
        return (
          <div key={g.guardian_id} className="row">
            <Avatar id={g.guardian_id} name={m?.full_name ?? '?'} size={30} />
            <div style={{ flex: 1 }}><b>{m?.full_name ?? 'Parent'}</b> <span className="small muted">{g.relationship} · {m?.email}</span></div>
            <Button small tone="ghost" onClick={() => act(() => s.unlinkGuardian(child.id, g.guardian_id), 'Parent unlinked')}>Unlink</Button>
          </div>
        );
      }) : <div className="alert">No parent connected yet.</div>}
      <div className="grid cols-2">
        <div className="card flat stack">
          <b>Invite a parent</b>
          <TextInput id="ed-pname" label="Name" value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} />
          <TextInput id="ed-pemail" label="Email" type="email" value={inv.email} error={fe('email')} onChange={(e) => setInv({ ...inv, email: e.target.value })} />
          <Button small busy={busy} disabled={!inv.email.includes('@')} onClick={() => act(async () => {
            const r = await s.invite({ email: inv.email, fullName: inv.name || inv.email.split('@')[0]!, role: 'parent', childIds: [child.id] });
            if (r.already_member) toast(`${inv.email} already uses LittleSteps here, so ${child.first_name} was added to their account`);
          }, `Invitation sent to ${inv.email}`)}>Send invitation</Button>
        </div>
        <div className="card flat stack">
          <b>Or link an existing parent</b>
          <p className="small muted">For siblings: a parent who already has an account at this school.</p>
          <Select id="ed-link" label="Parent" value={link} onChange={(e) => setLink(e.target.value)}>
            <option value="">Choose…</option>
            {parents.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name} · {m.email}</option>)}
          </Select>
          <Button small busy={busy} disabled={!link} onClick={() => act(() => s.linkGuardian(child.id, link), 'Parent linked')}>Link</Button>
        </div>
      </div>
      {error && !['first_name', 'last_name', 'class_id', 'email'].includes(error.field ?? '') ? <ErrorBox>{error.message}</ErrorBox> : null}
    </Modal>
  );
}
