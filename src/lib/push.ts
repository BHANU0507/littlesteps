import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useAuth } from './auth';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

async function registerToken(userId: string) {
  if (!Device.isDevice || Platform.OS === 'web') return; // push needs a real phone

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'LittleSteps',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#FFB400',
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn('No EAS projectId: run `npx eas-cli init` to enable push notifications.');
    return;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase.from('push_tokens').upsert(
    { token, user_id: userId, platform: Platform.OS, updated_at: new Date().toISOString() },
    { onConflict: 'token' },
  );
}

/** Where a tapped notification should take the user. */
function routeFor(data: Record<string, unknown> | undefined, isParent: boolean) {
  const type = String(data?.type ?? '');
  const parent: Record<string, string> = {
    chat: '/parent/chat', photo: '/parent/photos', homework: '/parent/family/homework', remark: '/parent/family/progress',
  };
  const teacher: Record<string, string> = { chat: '/teacher/chat', homework: '/teacher/class/homework', attendance: '/teacher' };
  return (isParent ? parent : teacher)[type] ?? (isParent ? '/parent' : '/teacher');
}

/** Registers this device for push and handles taps. Mount once inside AuthProvider. */
export function usePushNotifications() {
  const { profile } = useAuth();

  useEffect(() => {
    if (!profile) return;
    registerToken(profile.id).catch((e) => console.warn('push registration failed', e));
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const data = resp.notification.request.content.data as Record<string, unknown> | undefined;
      const id = data?.outbox_id;
      if (typeof id === 'string') supabase.from('notification_outbox').update({ read_at: new Date().toISOString() }).eq('id', id).then(() => {});
      router.push(routeFor(data, profile.role === 'parent') as never);
    });
    return () => sub.remove();
  }, [profile?.id]);
}

