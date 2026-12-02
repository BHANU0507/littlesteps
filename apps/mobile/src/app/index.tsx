import { Redirect } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import { Float } from '../components/anim';
import { KidIcon } from '../components/KidIcon';
import { Button, Loading } from '../components/ui';
import { useAuth } from '../lib/auth';
import { WEBSITE_URL } from '../lib/supabase';
import { colors, fonts } from '../theme';

/** Routes the user to the right place: login → choose school/role → teacher or parent home. */
export default function Index() {
  const { session, loading, loadError, workspaces, workspace, me, refresh, signOut } = useAuth();
  if (loading) return <Loading />;
  if (!session) return <Redirect href="/login" />;

  if (loadError) {
    return (
      <Notice icon="balloon" title="We couldn't reach your school" body={`${loadError}\nCheck your internet connection and try again.`}>
        <Button label="Try again" onPress={refresh} />
        <Button label="Sign out" tone="muted" onPress={signOut} />
      </Notice>
    );
  }

  if (!workspaces.length) {
    const superAdminOnly = me?.platform_admin;
    return (
      <Notice
        icon={superAdminOnly ? 'shield' : 'people'}
        title={superAdminOnly ? 'Super admins use the website' : 'Not linked to a school yet'}
        body={superAdminOnly
          ? 'The app is for teachers and families. Manage schools from the LittleSteps admin website.'
          : 'Your account works, but no school has added you yet (or your school’s access is paused). Ask your school office to send you an invitation, then tap “Check again”.'}
      >
        {superAdminOnly && WEBSITE_URL ? <Button label="Open the website" onPress={() => Linking.openURL(WEBSITE_URL)} /> : null}
        {!superAdminOnly ? <Button label="Check again" onPress={refresh} /> : null}
        <Button label="Sign out" tone="muted" onPress={signOut} />
      </Notice>
    );
  }

  if (!workspace) return <Redirect href="/choose" />;
  return <Redirect href={workspace.mode === 'parent' ? '/parent' : '/teacher'} />;
}

function Notice({ icon, title, body, children }: { icon: 'balloon' | 'shield' | 'people'; title: string; body: string; children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg, gap: 8 }}>
      <View style={{ alignItems: 'center' }}><Float><KidIcon name={icon} size={84} /></Float></View>
      <Text style={{ fontSize: 24, lineHeight: 30, fontFamily: fonts.display, color: colors.ink, textAlign: 'center' }}>{title}</Text>
      <Text style={{ fontSize: 16, lineHeight: 23, fontFamily: fonts.body, color: colors.muted, textAlign: 'center' }}>{body}</Text>
      {children}
    </View>
  );
}
