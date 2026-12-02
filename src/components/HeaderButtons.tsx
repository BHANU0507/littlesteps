import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useNotifications } from '../api/queries';
import { colors, fonts } from '../theme';
import { Bouncy } from './anim';
import { KidIcon } from './KidIcon';

/** Bell with unread badge; opens the notifications screen. */
export function BellButton() {
  const { data } = useNotifications();
  const unread = (data ?? []).filter((n) => !n.read_at).length;
  return (
    <Bouncy onPress={() => router.push('/notifications')} accessibilityRole="button"
      accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ''}`}
      style={{ width: 48, height: 48, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' }}>
      <KidIcon name="bell" size={32} />
      {unread ? (
        <View style={{ position: 'absolute', top: 2, right: 2, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.tomato,
          borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text style={{ color: '#fff', fontSize: 11, fontFamily: fonts.bodyBold }}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      ) : null}
    </Bouncy>
  );
}

export function BackButton() {
  return (
    <Bouncy onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Back"
      style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <KidIcon name="back" size={24} />
    </Bouncy>
  );
}
