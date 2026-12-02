import { readableOn } from '@littlesteps/brand';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { signUrls } from '../api/queries';
import { roleLabel, schoolName, useAuth } from '../lib/auth';
import { fonts } from '../theme';
import { Bouncy } from './anim';
import { LogoMark } from './Logo';

/** The school's logo (signed URL; the bucket is private). Falls back to the LittleSteps mark. */
export function SchoolLogo({ path, size = 40 }: { path: string | null | undefined; size?: number }) {
  const url = useQuery({
    queryKey: ['logo', path],
    enabled: !!path,
    staleTime: 50 * 60_000,
    queryFn: async () => (await signUrls([path!])).get(path!) ?? null,
  });
  if (path && url.data) {
    return <Image source={{ uri: url.data }} style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: '#fff' }} contentFit="contain" />;
  }
  return <LogoMark size={size} />;
}

/**
 * Strip in the school's own colour with its logo and name, so families know at a glance
 * which school they're looking at. Shows "Switch" when the person has more than one
 * school or role.
 */
export function SchoolBar() {
  const { workspace, workspaces } = useAuth();
  if (!workspace) return null;
  const accent = workspace.school.settings.accent_color || '#6C3FC5';
  const ink = readableOn(accent);
  return (
    <View
      accessibilityRole="header"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: accent, borderRadius: 22, padding: 10,
        borderBottomWidth: 4, borderBottomColor: 'rgba(0,0,0,0.15)' }}
    >
      <SchoolLogo path={workspace.school.settings.logo_path} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: ink }} numberOfLines={1}>{schoolName(workspace.school)}</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 12.5, color: ink, opacity: 0.85 }}>{roleLabel(workspace)}</Text>
      </View>
      {workspaces.length > 1 ? (
        <Bouncy onPress={() => router.push('/choose')} accessibilityRole="button" accessibilityLabel="Switch school or role"
          style={{ backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 14, color: '#2B1740' }}>Switch</Text>
        </Bouncy>
      ) : null}
    </View>
  );
}
