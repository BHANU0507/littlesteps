import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useAuth } from './auth';
import { routeFor, workspaceFor } from './notificationRoute';
import { supabase } from './supabase';

// Phones only; the web build uses push.web.ts instead.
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

/** Registers this device for push and handles taps. Mount once inside AuthProvider. */
export function usePushNotifications() {
  const auth = useAuth();
  const userId = auth.me?.profile?.id;
  // The tap listener lives as long as the user is signed in; read the latest workspace from a ref.
  const latest = useRef(auth);
  latest.current = auth;

  useEffect(() => {
    if (!userId) return;
    registerToken(userId).catch((e) => console.warn('push registration failed', e));
    const sub = Notifications.addNotificationResponseReceivedListener(async (resp) => {
      const data = resp.notification.request.content.data as Record<string, unknown> | undefined;
      const id = data?.outbox_id;
      if (typeof id === 'string') supabase.from('notification_outbox').update({ read_at: new Date().toISOString() }).eq('id', id).then(() => {});
      const { workspaces, workspace, switchWorkspace } = latest.current;
      const target = workspaceFor(data, workspaces, workspace);
      if (!target) return;
      if (target.key !== workspace?.key) await switchWorkspace(target.key);
      router.push(routeFor(data?.type, target.mode) as never);
    });
    return () => sub.remove();
  }, [userId]);
}
