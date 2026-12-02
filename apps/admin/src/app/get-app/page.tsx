'use client';
import { AuthCard } from '@/components/AuthCard';
import { Guard } from '@/components/Guard';
import { Button, Icon } from '@/components/ui';
import { useSession } from '@/lib/session';

const IOS = process.env.NEXT_PUBLIC_IOS_APP_URL;
const ANDROID = process.env.NEXT_PUBLIC_ANDROID_APP_URL;

/** Teachers and parents use the mobile app; this page tells them where to get it. */
export default function GetApp() {
  const { me, signOut } = useSession();
  const roles = new Set((me?.schools ?? []).flatMap((s) => s.roles));
  const who = roles.has('teacher') ? 'teachers' : 'families';
  return (
    <Guard allow="signed-in">
      <AuthCard title="You're all set!" sub={`LittleSteps for ${who} lives on your phone.`}>
        <div className="stack">
          {(me?.schools ?? []).map((s) => (
            <div key={s.id} className="row" style={{ background: s.settings.accent_color + '22', borderRadius: 16, padding: '10px 12px' }}>
              <Icon name={s.roles.includes('teacher') ? 'backpack' : 'heart'} size={30} />
              <div><b>{s.settings.display_name || s.name}</b><div className="small muted">{s.roles.map((r) => r.replace('_', ' ')).join(' · ')}</div></div>
            </div>
          ))}
          <p>Download the app and sign in with the same email and password.</p>
          <div className="row wrap">
            {IOS ? <a className="btn" href={IOS}>App Store</a> : <span className="badge">iPhone app: coming soon</span>}
            {ANDROID ? <a className="btn leaf" href={ANDROID}>Google Play</a> : <span className="badge">Android app: coming soon</span>}
          </div>
          <Button tone="link" onClick={signOut}>Sign out</Button>
        </div>
      </AuthCard>
    </Guard>
  );
}
