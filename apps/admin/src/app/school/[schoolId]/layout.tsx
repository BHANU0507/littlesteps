'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Guard, Splash } from '@/components/Guard';
import { Shell, type NavItem } from '@/components/Shell';
import { Badge } from '@/components/ui';
import { SchoolCtx } from '@/lib/school';
import { homeFor, useSession } from '@/lib/session';

export default function SchoolLayout({ children }: { children: ReactNode }) {
  return <Guard allow="school-admin"><SchoolShell>{children}</SchoolShell></Guard>;
}

function SchoolShell({ children }: { children: ReactNode }) {
  const { schoolId } = useParams<{ schoolId: string }>();
  const { me, adminSchools } = useSession();
  const router = useRouter();
  const school = adminSchools.find((s) => s.id === schoolId) ?? null;
  useEffect(() => { if (!school) router.replace(homeFor(me)); }, [school, me, router]);
  if (!school) return <Splash />;

  const base = `/school/${school.id}`;
  const nav: NavItem[] = [
    { href: base, label: 'Today', icon: 'sun', exact: true },
    { href: `${base}/classes`, label: 'Classes', icon: 'board' },
    { href: `${base}/children`, label: 'Children', icon: 'backpack' },
    { href: `${base}/people`, label: 'People', icon: 'people' },
    { href: `${base}/import`, label: 'Import CSV', icon: 'gallery' },
    { href: `${base}/settings`, label: 'Settings', icon: 'palette' },
  ];
  const top = (
    <div style={{ background: school.settings.accent_color + '22', borderRadius: 16, padding: '10px 12px', margin: '0 0 8px' }}>
      <div style={{ fontWeight: 800, fontFamily: 'var(--ls-font-display)', fontSize: 16 }}>{school.settings.display_name || school.name}</div>
      {school.status === 'trial' ? <Badge tone="sun">Trial</Badge> : null}
    </div>
  );
  return <SchoolCtx.Provider value={school}><Shell nav={nav} accent={school.settings.accent_color} top={top}>{children}</Shell></SchoolCtx.Provider>;
}
