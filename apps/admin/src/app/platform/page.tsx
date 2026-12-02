'use client';
import type { SchoolOverview, SchoolStatus } from '@littlesteps/api';
import { useMemo, useState } from 'react';
import { Guard } from '@/components/Guard';
import { Shell } from '@/components/Shell';
import {
  Badge, Button, Chip, Empty, ErrorBox, fmtAgo, fmtDate, Meter, Modal, PageHead, Select, Skeleton, TextInput, useToast,
} from '@/components/ui';
import { api } from '@/lib/supabase';
import { useAction, useData } from '@/lib/useData';

const NAV = [{ href: '/platform', label: 'Schools', icon: 'board' as const, exact: true }];
const STATUS_TONE: Record<SchoolStatus, 'leaf' | 'sun' | 'tomato' | undefined> = { active: 'leaf', trial: 'sun', suspended: 'tomato', archived: undefined };
const PLANS = [
  { id: 'starter', label: 'Starter', children: 60, staff: 15 },
  { id: 'growth', label: 'Growth', children: 150, staff: 30 },
  { id: 'campus', label: 'Campus', children: 400, staff: 80 },
];

export default function PlatformPage() {
  return <Guard allow="platform"><Shell nav={NAV}><Schools /></Shell></Guard>;
}

function Schools() {
  const list = useData(() => api.platform.schoolsOverview(), []);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<SchoolStatus | 'all'>('all');
  const [creating, setCreating] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [manage, setManage] = useState<SchoolOverview | null>(null);

  const rows = useMemo(() => (list.data ?? []).filter((s) =>
    (status === 'all' || s.status === status) &&
    (!q || `${s.name} ${s.slug} ${s.admin_emails.join(' ')}`.toLowerCase().includes(q.toLowerCase()))), [list.data, q, status]);
  const all = list.data ?? [];
  const totals = {
    schools: all.length, active: all.filter((s) => s.status === 'active').length,
    trial: all.filter((s) => s.status === 'trial').length, children: all.reduce((n, s) => n + s.children, 0),
  };

  return (
    <>
      <PageHead icon="board" title="All schools" sub="Every kindergarten on LittleSteps">
        <Button tone="ghost" icon="people" onClick={() => setInviting(true)}>Invite super admin</Button>
        <Button icon="plus" onClick={() => setCreating(true)}>New school</Button>
      </PageHead>

      <div className="grid cols-4">
        <Stat n={totals.schools} label="Schools" />
        <Stat n={totals.active} label="Active" />
        <Stat n={totals.trial} label="On trial" />
        <Stat n={totals.children} label="Children enrolled" />
      </div>

      <div className="card flat stack">
        <div className="row wrap between">
          <input type="search" placeholder="Search by name, short name or admin email" aria-label="Search schools" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 380 }} />
          <div className="chips" role="group" aria-label="Filter by status">
            {(['all', 'active', 'trial', 'suspended', 'archived'] as const).map((s) => (
              <Chip key={s} on={status === s} onClick={() => setStatus(s)}>{s === 'all' ? 'All' : s[0]!.toUpperCase() + s.slice(1)}</Chip>
            ))}
          </div>
        </div>
        <ErrorBox>{list.error}</ErrorBox>
        {list.loading && !list.data ? <Skeleton rows={5} /> : !rows.length ? (
          <Empty icon="board">{all.length ? 'No schools match.' : 'No schools yet. Create the first one!'}</Empty>
        ) : (
          <div className="tablewrap">
            <table>
              <thead><tr>
                <th>School</th><th>Status</th><th>Plan</th><th style={{ minWidth: 150 }}>Children</th><th style={{ minWidth: 130 }}>Staff</th>
                <th className="num">Parents</th><th className="num hide-sm">Invites</th><th className="hide-sm">Last activity</th><th />
              </tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.name}</b><div className="small muted mono">{s.slug} · {s.admin_emails[0] ?? 'admin not joined yet'}</div></td>
                    <td><Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge></td>
                    <td className="nowrap">{s.plan}</td>
                    <td><div className="small nowrap">{s.children} / {s.max_children}</div><Meter value={s.children} max={s.max_children} /></td>
                    <td><div className="small nowrap">{s.staff} / {s.max_staff}</div><Meter value={s.staff} max={s.max_staff} /></td>
                    <td className="num">{s.parents}</td>
                    <td className="num hide-sm">{s.pending_invites}</td>
                    <td className="hide-sm small nowrap">{fmtAgo(s.last_activity_at)}</td>
                    <td><Button small tone="ghost" onClick={() => setManage(s)}>Manage</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CreateSchool open={creating} onClose={() => setCreating(false)} onDone={list.reload} />
      <InviteSuperAdmin open={inviting} onClose={() => setInviting(false)} />
      <ManageSchool school={manage} onClose={() => setManage(null)} onDone={list.reload} />
    </>
  );
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <div className="card stat"><span className="n">{n}</span><span className="l">{label}</span></div>
);

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const ZONES: string[] = typeof Intl !== 'undefined' && 'supportedValuesOf' in Intl ? (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone') : ['UTC'];

function CreateSchool({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const [f, setF] = useState({ name: '', slug: '', slugTouched: false, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', country: '', adminName: '', adminEmail: '', plan: 'starter' });
  const plan = PLANS.find((p) => p.id === f.plan)!;
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const fe = (field: string) => (error?.field === field ? error.message : null);

  async function submit() {
    const r = await run(() => api.platform.createSchool({
      name: f.name, slug: f.slug, adminEmail: f.adminEmail, adminName: f.adminName, timezone: f.timezone,
      country: f.country || null, plan: plan.id, maxChildren: plan.children, maxStaff: plan.staff,
    }));
    if (r) {
      toast(`${f.name} created. Invitation sent to ${f.adminEmail}`);
      setF({ ...f, name: '', slug: '', slugTouched: false, adminName: '', adminEmail: '' });
      onDone(); onClose();
    }
  }

  return (
    <Modal open={open} onClose={() => { setError(null); onClose(); }} title="New school" icon="board"
      footer={<><Button tone="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={submit} disabled={!f.name || !f.slug || !f.adminEmail || !f.adminName}>Create &amp; invite admin</Button></>}>
      <TextInput id="s-name" label="School name" value={f.name} error={fe('name')} placeholder="Lotus Montessori"
        onChange={(e) => set({ name: e.target.value, ...(f.slugTouched ? {} : { slug: slugify(e.target.value) }) })} />
      <TextInput id="s-slug" label="Short name" hint="Used in links. Lowercase letters, numbers and dashes." value={f.slug} error={fe('slug')}
        onChange={(e) => set({ slug: e.target.value, slugTouched: true })} />
      <div className="grid cols-2">
        <Select id="s-tz" label="Timezone" value={f.timezone} error={fe('timezone')} onChange={(e) => set({ timezone: e.target.value })}>
          {ZONES.map((z) => <option key={z}>{z}</option>)}
        </Select>
        <TextInput id="s-country" label="Country code" placeholder="IN, US, GB…" maxLength={2} value={f.country} onChange={(e) => set({ country: e.target.value.toUpperCase() })} />
      </div>
      <div className="field">
        <span className="label">Plan</span>
        <div className="chips">{PLANS.map((p) => <Chip key={p.id} on={f.plan === p.id} onClick={() => set({ plan: p.id })}>{p.label} · {p.children} kids</Chip>)}</div>
      </div>
      <h3>School admin</h3>
      <div className="grid cols-2">
        <TextInput id="s-admin-name" label="Full name" value={f.adminName} error={fe('admin_name')} onChange={(e) => set({ adminName: e.target.value })} />
        <TextInput id="s-admin-email" label="Email" type="email" value={f.adminEmail} error={fe('email')} onChange={(e) => set({ adminEmail: e.target.value })} />
      </div>
      <p className="small muted">They&apos;ll get an email with a link to set their password and start setting up the school. The school starts on <b>trial</b>.</p>
      {error && !['name', 'slug', 'timezone', 'admin_name', 'email'].includes(error.field ?? '') ? <ErrorBox>{error.message}</ErrorBox> : null}
    </Modal>
  );
}

function InviteSuperAdmin({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const { busy, error, run } = useAction();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  return (
    <Modal open={open} onClose={onClose} title="Invite a super admin" icon="shield"
      footer={<><Button tone="ghost" onClick={onClose}>Cancel</Button>
        <Button busy={busy} disabled={!name || !email} onClick={async () => {
          if (await run(() => api.platform.inviteAdmin(email, name))) { toast(`Invitation sent to ${email}`); setName(''); setEmail(''); onClose(); }
        }}>Send invitation</Button></>}>
      <div className="alert">Super admins can create, suspend and change plans for every school. Only invite people you fully trust.</div>
      <TextInput id="pa-name" label="Full name" value={name} onChange={(e) => setName(e.target.value)} />
      <TextInput id="pa-email" label="Email" type="email" value={email} error={error?.field === 'email' ? error.message : null} onChange={(e) => setEmail(e.target.value)} />
      {error && error.field !== 'email' ? <ErrorBox>{error.message}</ErrorBox> : null}
    </Modal>
  );
}

function ManageSchool({ school, onClose, onDone }: { school: SchoolOverview | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const [plan, setPlan] = useState({ plan: '', children: 0, staff: 0 });
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const s = school;
  const current = s && plan.plan === '' ? { plan: s.plan, children: s.max_children, staff: s.max_staff } : plan;

  const close = () => { setPlan({ plan: '', children: 0, staff: 0 }); setConfirmSuspend(false); setError(null); onClose(); };
  async function setStatus(st: SchoolStatus) {
    if (!s) return;
    const ok = await run(async () => { await api.platform.setSchoolStatus(s.id, st); return true; });
    if (ok) { toast(`${s.name} is now ${st}`); onDone(); close(); }
  }

  return (
    <Modal open={!!s} onClose={close} title={s?.name ?? ''} icon="board" footer={<Button tone="ghost" onClick={close}>Close</Button>}>
      {s ? (
        <>
          <div className="row wrap">
            <Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge>
            <span className="small muted">Created {fmtDate(s.created_at)} · admins: {s.admin_emails.join(', ') || 'not joined yet'}</span>
          </div>
          <h3>Status</h3>
          <div className="row wrap">
            {s.status !== 'active' ? <Button tone="leaf" small busy={busy} onClick={() => setStatus('active')}>Activate</Button> : null}
            {s.status !== 'suspended' ? (confirmSuspend
              ? <Button tone="tomato" small busy={busy} onClick={() => setStatus('suspended')}>Yes, lock everyone out</Button>
              : <Button tone="tomato" small onClick={() => setConfirmSuspend(true)}>Suspend…</Button>) : null}
            {s.status !== 'archived' ? <Button tone="ghost" small busy={busy} onClick={() => setStatus('archived')}>Archive</Button> : null}
          </div>
          {confirmSuspend ? <div className="alert bad">Suspending immediately signs out every admin, teacher and parent at {s.name}. Their data is kept and comes back when you activate the school again.</div> : null}
          <h3>Plan &amp; limits</h3>
          <div className="chips">{PLANS.map((p) => <Chip key={p.id} on={current.plan === p.id} onClick={() => setPlan({ plan: p.id, children: p.children, staff: p.staff })}>{p.label}</Chip>)}</div>
          <div className="grid cols-2">
            <TextInput id="m-kids" label={`Max children (using ${s.children})`} type="number" min={1} value={current.children} error={error?.field === 'max_children' ? error.message : null}
              onChange={(e) => setPlan({ ...current, children: Number(e.target.value) })} />
            <TextInput id="m-staff" label={`Max staff (using ${s.staff})`} type="number" min={1} value={current.staff} error={error?.field === 'max_staff' ? error.message : null}
              onChange={(e) => setPlan({ ...current, staff: Number(e.target.value) })} />
          </div>
          <div><Button busy={busy} onClick={async () => {
            const ok = await run(async () => { await api.platform.updatePlan(s.id, current.plan, current.children, current.staff); return true; });
            if (ok) { toast('Plan updated'); onDone(); close(); }
          }}>Save plan</Button></div>
          {error && !['max_children', 'max_staff'].includes(error.field ?? '') ? <ErrorBox>{error.message}</ErrorBox> : null}
          <p className="small muted">For privacy, super admins see counts only, never children&apos;s records.</p>
        </>
      ) : null}
    </Modal>
  );
}
