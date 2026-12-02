'use client';
import Link from 'next/link';
import { AuthCard } from '@/components/AuthCard';
import { Guard } from '@/components/Guard';
import { Icon } from '@/components/ui';
import { useSession } from '@/lib/session';

/** For admins of more than one school. */
export default function ChooseSchool() {
  const { adminSchools } = useSession();
  return (
    <Guard allow="school-admin">
      <AuthCard title="Pick a school">
        <div className="stack">
          {adminSchools.map((s) => (
            <Link key={s.id} href={`/school/${s.id}`} className="row" style={{ textDecoration: 'none', color: 'inherit', padding: 12, borderRadius: 16, border: '2px solid var(--ls-border)', borderLeft: `8px solid ${s.settings.accent_color}` }}>
              <Icon name="board" size={30} /><b style={{ fontSize: 17 }}>{s.settings.display_name || s.name}</b>
            </Link>
          ))}
        </div>
      </AuthCard>
    </Guard>
  );
}
