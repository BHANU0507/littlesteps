'use client';
import type { IconName } from '@littlesteps/brand';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { CSSProperties, ReactNode } from 'react';
import { useSession } from '@/lib/session';
import { Avatar, Button, Icon, Logo } from './ui';

export interface NavItem { href: string; label: string; icon: IconName; exact?: boolean }

export function Shell({ nav, children, accent, top }: { nav: NavItem[]; children: ReactNode; accent?: string; top?: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me, signOut, adminSchools } = useSession();
  const style = accent ? ({ '--accent': accent, '--accent-soft': accent + '26' } as CSSProperties) : undefined;
  const canSwitch = (me?.platform_admin ? 1 : 0) + adminSchools.length > 1;

  return (
    <div className="shell" style={style}>
      <aside className="side" aria-label="Main navigation">
        <Link href="/" className="brand"><Logo size={40} /><b>LittleSteps</b></Link>
        {top}
        <nav className="nav">
          {nav.map((n) => {
            const active = n.exact ? path === n.href : path === n.href || path.startsWith(n.href + '/');
            return (
              <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}>
                <Icon name={n.icon} size={26} />{n.label}
              </Link>
            );
          })}
        </nav>
        <div className="foot">
          {canSwitch ? (
            <select aria-label="Switch workspace" value="" onChange={(e) => e.target.value && router.push(e.target.value)}>
              <option value="">Switch to…</option>
              {me?.platform_admin ? <option value="/platform">All schools (super admin)</option> : null}
              {adminSchools.map((s) => <option key={s.id} value={`/school/${s.id}`}>{s.settings.display_name || s.name}</option>)}
            </select>
          ) : null}
          <div className="row">
            <Avatar id={me?.profile?.id ?? 'x'} name={me?.profile?.full_name ?? '?'} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{me?.profile?.full_name}</div>
              <div className="small muted">{me?.platform_admin ? 'Super admin' : 'School admin'}</div>
            </div>
          </div>
          <Button tone="ghost" small onClick={async () => { await signOut(); router.replace('/login'); }}>Sign out</Button>
        </div>
      </aside>
      <main className="main" id="main">{children}</main>
    </div>
  );
}
