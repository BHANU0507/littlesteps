'use client';
import type { SchoolMember } from '@littlesteps/api';
import { useState } from 'react';
import { Avatar, Badge, Button, Empty, ErrorBox, Icon, Modal, PageHead, Select, Skeleton, TextInput, useToast } from '@/components/ui';
import { thisYear } from '@/lib/dates';
import { useSchool } from '@/lib/school';
import { api, supabase } from '@/lib/supabase';
import { must, useAction, useData } from '@/lib/useData';

interface ClassRow { id: string; name: string; academic_year: string; room: string | null; archived: boolean; class_teachers: { teacher_id: string; is_lead: boolean }[] }

export default function Classes() {
  const school = useSchool();
  const s = api.school(school.id);
  const data = useData(async () => {
    const [classes, kids, members] = await Promise.all([
      supabase.from('classes').select('id, name, academic_year, room, archived, class_teachers(teacher_id, is_lead)')
        .eq('school_id', school.id).order('archived').order('name').then((r) => must(r) as ClassRow[]),
      supabase.from('children').select('id, class_id').eq('school_id', school.id).eq('status', 'active').then((r) => must(r) as { id: string; class_id: string | null }[]),
      s.members(),
    ]);
    return { classes, kids, members };
  }, [school.id]);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ClassRow | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const d = data.data;
  const staff = (d?.members ?? []).filter((m) => (m.role === 'teacher' || m.role === 'school_admin') && m.status === 'active');
  const byId = new Map((d?.members ?? []).map((m) => [m.user_id, m]));
  const classes = (d?.classes ?? []).filter((c) => showArchived || !c.archived);
  const unassigned = (d?.kids ?? []).filter((k) => !k.class_id).length;

  return (
    <>
      <PageHead icon="board" title="Classes" sub={`${(d?.classes ?? []).filter((c) => !c.archived).length} active classes`}>
        <Button tone="ghost" small onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Hide archived' : 'Show archived'}</Button>
        <Button icon="plus" onClick={() => setCreating(true)}>New class</Button>
      </PageHead>
      <ErrorBox>{data.error}</ErrorBox>
      {unassigned ? <div className="alert"><Icon name="backpack" size={26} />{unassigned === 1 ? '1 child isn’t' : `${unassigned} children aren’t`} in a class yet. Assign them on the Children page.</div> : null}
      {!d ? <Skeleton rows={5} /> : !classes.length ? <Empty icon="board">No classes yet. Create your first one!</Empty> : (
        <div className="grid cols-3">
          {classes.map((c, i) => {
            const count = d.kids.filter((k) => k.class_id === c.id).length;
            return (
              <div key={c.id} className="card stack" style={{ animationDelay: `${i * 40}ms`, opacity: c.archived ? 0.6 : 1 }}>
                <div className="row between">
                  <div><h2>{c.name}</h2><p className="small muted">{c.academic_year}{c.room ? ` · ${c.room}` : ''}</p></div>
                  {c.archived ? <Badge>archived</Badge> : <Badge tone="plum">{count} {count === 1 ? 'child' : 'children'}</Badge>}
                </div>
                <div className="stack" style={{ gap: 6 }}>
                  <span className="label">Teachers</span>
                  {c.class_teachers.length ? c.class_teachers.map((t) => {
                    const m = byId.get(t.teacher_id);
                    return (
                      <div key={t.teacher_id} className="row">
                        <Avatar id={t.teacher_id} name={m?.full_name ?? '?'} size={28} />
                        <span style={{ flex: 1 }}>{m?.full_name ?? 'Former teacher'}{t.is_lead ? <Badge tone="sun">lead</Badge> : null}</span>
                      </div>
                    );
                  }) : <span className="small muted">No teacher yet</span>}
                </div>
                <div className="row"><Button small tone="ghost" onClick={() => setEditing(c)}>Edit &amp; teachers</Button></div>
              </div>
            );
          })}
        </div>
      )}
      <CreateClass open={creating} onClose={() => setCreating(false)} onDone={data.reload} />
      <EditClass cls={editing} staff={staff} byId={byId} onClose={() => setEditing(null)} onDone={data.reload} />
    </>
  );
}

function CreateClass({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const school = useSchool();
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const [name, setName] = useState('');
  const [year, setYear] = useState(thisYear());
  const [room, setRoom] = useState('');
  return (
    <Modal open={open} onClose={() => { setError(null); onClose(); }} title="New class" icon="board"
      footer={<><Button tone="ghost" onClick={onClose}>Cancel</Button>
        <Button busy={busy} disabled={!name.trim()} onClick={async () => {
          if (await run(() => api.school(school.id).createClass(name, year, room || null))) { toast(`${name} created`); setName(''); setRoom(''); onDone(); onClose(); }
        }}>Create class</Button></>}>
      <TextInput id="c-name" label="Class name" placeholder="KG-1 Sunflowers" value={name} error={error?.field === 'name' ? error.message : null} onChange={(e) => setName(e.target.value)} />
      <div className="grid cols-2">
        <TextInput id="c-year" label="Academic year" value={year} error={error?.field === 'academic_year' ? error.message : null} onChange={(e) => setYear(e.target.value)} />
        <TextInput id="c-room" label="Room (optional)" value={room} onChange={(e) => setRoom(e.target.value)} />
      </div>
      {error && !['name', 'academic_year'].includes(error.field ?? '') ? <ErrorBox>{error.message}</ErrorBox> : null}
    </Modal>
  );
}

function EditClass({ cls, staff, byId, onClose, onDone }: {
  cls: ClassRow | null; staff: SchoolMember[]; byId: Map<string, SchoolMember>; onClose: () => void; onDone: () => void;
}) {
  const school = useSchool();
  const s = api.school(school.id);
  const toast = useToast();
  const { busy, error, setError, run } = useAction();
  const [name, setName] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [pick, setPick] = useState('');
  const close = () => { setName(null); setRoom(null); setPick(''); setError(null); onClose(); };
  if (!cls) return <Modal open={false} onClose={close} title="">{null}</Modal>;
  const assigned = new Set(cls.class_teachers.map((t) => t.teacher_id));
  const doIt = async (fn: () => Promise<unknown>, msg: string) => {
    const ok = await run(async () => { await fn(); return true; });
    if (ok) { toast(msg); onDone(); }
    return ok;
  };

  return (
    <Modal open onClose={close} title={cls.name} icon="board" footer={<Button tone="ghost" onClick={close}>Done</Button>}>
      <div className="grid cols-2">
        <TextInput id="e-name" label="Class name" value={name ?? cls.name} error={error?.field === 'name' ? error.message : null} onChange={(e) => setName(e.target.value)} />
        <TextInput id="e-room" label="Room" value={room ?? cls.room ?? ''} onChange={(e) => setRoom(e.target.value)} />
      </div>
      <div><Button small busy={busy} disabled={name === null && room === null}
        onClick={async () => { if (await doIt(() => s.updateClass(cls.id, { name: name ?? undefined, room: room ?? undefined }), 'Class saved')) close(); }}>Save</Button></div>

      <h3>Teachers</h3>
      {cls.class_teachers.map((t) => (
        <div key={t.teacher_id} className="row">
          <Avatar id={t.teacher_id} name={byId.get(t.teacher_id)?.full_name ?? '?'} size={30} />
          <span style={{ flex: 1 }}>{byId.get(t.teacher_id)?.full_name ?? 'Former teacher'}</span>
          <Button small tone="ghost" onClick={() => doIt(() => s.assignTeacher(cls.id, t.teacher_id, !t.is_lead), t.is_lead ? 'No longer lead' : 'Marked as lead teacher').then((ok) => ok && close())}>
            {t.is_lead ? 'Unmark lead' : 'Make lead'}
          </Button>
          <Button small tone="ghost" onClick={() => doIt(() => s.unassignTeacher(cls.id, t.teacher_id), 'Teacher removed from class').then((ok) => ok && close())}>Remove</Button>
        </div>
      ))}
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <Select id="e-add" label="Add a teacher" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">Choose…</option>
            {staff.filter((m) => !assigned.has(m.user_id)).map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}{m.role === 'school_admin' ? ' (admin)' : ''}</option>)}
          </Select>
        </div>
        <Button busy={busy} disabled={!pick} onClick={() => doIt(() => s.assignTeacher(cls.id, pick, cls.class_teachers.length === 0), 'Teacher added').then((ok) => ok && close())}>Add</Button>
      </div>
      {!staff.length ? <p className="small muted">No teachers have joined yet. Invite them on the People page; once they accept, you can add them here.</p> : null}

      <h3>Archive</h3>
      <p className="small muted">Archived classes are hidden from teachers&apos; class lists. Children stay in the school.</p>
      <div><Button small tone={cls.archived ? 'leaf' : 'ghost'} busy={busy}
        onClick={() => doIt(() => s.updateClass(cls.id, { archived: !cls.archived }), cls.archived ? 'Class restored' : 'Class archived').then((ok) => ok && close())}>
        {cls.archived ? 'Restore class' : 'Archive class'}</Button></div>
      {error && error.field !== 'name' ? <ErrorBox>{error.message}</ErrorBox> : null}
    </Modal>
  );
}
