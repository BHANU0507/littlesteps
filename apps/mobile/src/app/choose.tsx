import { readableOn } from '@littlesteps/brand';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Bouncy, FadeInUp } from '../components/anim';
import { BackButton } from '../components/HeaderButtons';
import { KidIcon } from '../components/KidIcon';
import { SchoolLogo } from '../components/SchoolBar';
import { Button, P, Screen } from '../components/ui';
import { roleLabel, schoolName, useAuth } from '../lib/auth';
import { colors, fonts } from '../theme';

/** Pick a school + role. Shown after login when there's more than one, and from "Switch". */
export default function Choose() {
  const { workspaces, workspace, switchWorkspace, signOut, me } = useAuth();
  const first = me?.profile?.full_name.split(' ')[0];

  async function pick(key: string) {
    await switchWorkspace(key);
    router.replace('/');
  }

  return (
    <Screen title={first ? `Hi, ${first}!` : 'Welcome!'} subtitle="Where would you like to go?" icon="people" tone="plum"
      left={workspace ? <BackButton /> : undefined}>
      {workspaces.map((w, i) => {
        const accent = w.school.settings.accent_color || colors.plum;
        const on = w.key === workspace?.key;
        return (
          <FadeInUp key={w.key} index={i}>
            <Bouncy onPress={() => pick(w.key)} accessibilityRole="button" accessibilityLabel={`${schoolName(w.school)}, ${roleLabel(w)}`}
              accessibilityState={{ selected: on }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 26, padding: 14,
                borderWidth: 3, borderColor: on ? accent : colors.border, borderBottomWidth: 6 }}>
              <SchoolLogo path={w.school.settings.logo_path} size={58} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, color: colors.ink }} numberOfLines={2}>{schoolName(w.school)}</Text>
                <View style={{ alignSelf: 'flex-start', backgroundColor: accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 }}>
                  <Text style={{ fontFamily: fonts.label, fontSize: 13, color: readableOn(accent) }}>{roleLabel(w)}</Text>
                </View>
              </View>
              <KidIcon name={w.mode === 'parent' ? 'heart' : 'backpack'} size={36} />
            </Bouncy>
          </FadeInUp>
        );
      })}
      <P muted style={{ textAlign: 'center', marginTop: 4 }}>You can switch any time from the coloured school bar.</P>
      <Button label="Sign out" tone="muted" onPress={signOut} />
    </Screen>
  );
}
