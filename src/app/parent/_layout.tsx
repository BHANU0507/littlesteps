import { Redirect, Tabs } from 'expo-router';
import { tabScreenOptions } from '../../components/tabBar';
import { tabIcon } from '../../components/TabIcon';
import { useAuth } from '../../lib/auth';

export default function ParentLayout() {
  const { profile, loading } = useAuth();
  // Always mount the navigator so deep links and notification taps keep their route.
  // UI guard only: the real protection is Row Level Security in the database.
  if (!loading && (!profile || profile.role !== 'parent')) return <Redirect href="/" />;
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: tabIcon('sun') }} />
      <Tabs.Screen name="photos" options={{ title: 'Photos', tabBarIcon: tabIcon('camera') }} />
      <Tabs.Screen name="chat" options={{ title: 'Chat', tabBarIcon: tabIcon('chat') }} />
      <Tabs.Screen name="learn" options={{ title: 'Learn', tabBarIcon: tabIcon('blocks') }} />
      <Tabs.Screen name="family" options={{ title: 'Family', tabBarIcon: tabIcon('heart') }} />
    </Tabs>
  );
}
