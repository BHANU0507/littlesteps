'use client';
import type { IconName } from '@littlesteps/brand';
import Link from 'next/link';
import { ErrorBox, Icon, Meter, PageHead, Skeleton } from '@/components/ui';
import { useSchool } from '@/lib/school';
import { api } from '@/lib/supabase';
import { useData } from '@/lib/useData';

export default function Dashboard() {
  const school = useSchool();
  const d = useData(() => api.school(school.id).dashboard(), [school.id]);
  const base = `/school/${school.id}`;
  const x = d.data;
  const date = x ? new Date(x.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : '';

  const steps: { done: boolean; label: string; href: string; icon: IconName }[] = x ? [
    { done: x.classes > 0, label: 'Create your classes', href: `${base}/classes`, icon: 'board' },
    { done: x.children > 0, label: 'Add children (or import a CSV)', href: `${base}/import`, icon: 'backpack' },
    { done: x.teachers > 0, label: 'Invite your teachers', href: `${base}/people`, icon: 'people' },
    { done: x.parents > 0, label: 'Invite parents', href: `${base}/people`, icon: 'heart' },
  ] : [];
  const setupLeft = steps.filter((s) => !s.done).length;

  return (
    <>
      <PageHead icon="sun" title="Today" sub={date} />
      <ErrorBox>{d.error}</ErrorBox>
      {!x ? <Skeleton rows={6} /> : (
        <>
          {setupLeft ? (
            <div className="card soft stack">
              <h2>Let&apos;s get {school.settings.display_name || school.name} ready</h2>
              <p className="muted">{4 - setupLeft} of 4 done. It takes about 15 minutes.</p>
              <div className="grid cols-4">
                {steps.map((s) => (
                  <Link key={s.label} href={s.href} className="card flat row" style={{ textDecoration: 'none', color: 'inherit', opacity: s.done ? 0.6 : 1 }}>
                    <Icon name={s.done ? 'check' : s.icon} size={34} /><b>{s.label}</b>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid cols-4">
            <Big n={x.present_today} of={x.children} label="In class now" icon="check" color="#D4F5E3" />
            <Big n={x.absent_today} label="Absent today" icon="heart" color="#FFE0DD" />
            <Big n={x.checked_out_today} label="Gone home" icon="car" color="#D6EEFF" />
            <Big n={x.diaries_today} of={x.children} label="Diaries shared" icon="book" color="#FFF1C2" />
          </div>

          <div className="stack">
            {x.children_without_guardian > 0 ? (
              <Link href={`${base}/children?filter=no-parent`} className="alert" style={{ textDecoration: 'none', color: 'inherit' }}>
                <Icon name="people" size={28} /><span><b>{x.children_without_guardian === 1 ? '1 child has' : `${x.children_without_guardian} children have`}</b> no parent connected yet. Invite their families so they can follow along.</span>
              </Link>
            ) : null}
            {x.pending_invitations > 0 ? (
              <Link href={`${base}/people?tab=invites`} className="alert" style={{ textDecoration: 'none', color: 'inherit', background: '#EDE4FF' }}>
                <Icon name="send" size={28} /><span><b>{x.pending_invitations === 1 ? '1 invitation is' : `${x.pending_invitations} invitations are`}</b> waiting to be accepted. You can resend them in one click.</span>
              </Link>
            ) : null}
            {x.limits.status === 'trial' ? <div className="alert"><Icon name="star" size={28} />Your school is on a free trial. Contact LittleSteps to activate your plan.</div> : null}
          </div>

          <div className="grid cols-2">
            <div className="card stack">
              <h2>Your school</h2>
              <div className="grid cols-2">
                <Count n={x.classes} label="Classes" href={`${base}/classes`} />
                <Count n={x.teachers} label="Teachers" href={`${base}/people`} />
                <Count n={x.children} label="Children" href={`${base}/children`} />
                <Count n={x.parents} label="Parents" href={`${base}/people?tab=parents`} />
              </div>
            </div>
            <div className="card stack">
              <h2>Plan</h2>
              <p><b style={{ textTransform: 'capitalize' }}>{x.limits.plan}</b> plan</p>
              <div className="stack" style={{ gap: 6 }}>
                <div className="row between small"><span>Children</span><b>{x.children} / {x.limits.max_children}</b></div>
                <Meter value={x.children} max={x.limits.max_children} />
                <div className="row between small"><span>Staff</span><b>{x.teachers} / {x.limits.max_staff}</b></div>
                <Meter value={x.teachers} max={x.limits.max_staff} />
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

const Big = ({ n, of, label, icon, color }: { n: number; of?: number; label: string; icon: IconName; color: string }) => (
  <div className="card stat" style={{ background: color }}>
    <Icon name={icon} size={30} />
    <span className="n">{n}{of != null ? <span style={{ fontSize: 18, color: 'var(--ls-muted)' }}> / {of}</span> : null}</span>
    <span className="l">{label}</span>
  </div>
);
const Count = ({ n, label, href }: { n: number; label: string; href: string }) => (
  <Link href={href} className="stat" style={{ textDecoration: 'none', color: 'inherit', background: 'var(--ls-paper)', borderRadius: 16, padding: 12 }}>
    <span className="n" style={{ fontSize: 28 }}>{n}</span><span className="l">{label}</span>
  </Link>
);
