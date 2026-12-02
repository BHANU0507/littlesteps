import { Redirect, Tabs } from 'expo-router';
import { tabScreenOptions } from '../../components/tabBar';
import { tabIcon } from '../../components/TabIcon';
import { useAuth } from '../../lib/auth';

export default function TeacherLayout() {
  const { profile, loading, hasModule } = useAuth();
  const tab = (m: Parameters<typeof hasModule>[0]) => (hasModule(m) ? undefined : null);
  // Always mount the navigator so deep links and notification taps keep their route.
  // UI guard only: the real protection is Row Level Security in the database.
  if (!loading && (!profile || profile.role === 'parent')) return <Redirect href="/" />;
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: tabIcon('backpack') }} />
      <Tabs.Screen name="diary" options={{ title: 'Diary', tabBarIcon: tabIcon('book'), href: tab('diary') }} />
      <Tabs.Screen name="photos" options={{ title: 'Photos', tabBarIcon: tabIcon('camera'), href: tab('photos') }} />
      <Tabs.Screen name="chat" options={{ title: 'Chat', tabBarIcon: tabIcon('chat'), href: tab('chat') }} />
      <Tabs.Screen name="class" options={{ title: 'Class', tabBarIcon: tabIcon('board') }} />
    </Tabs>
  );
}
