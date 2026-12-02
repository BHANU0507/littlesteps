import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { BackButton } from '../components/HeaderButtons';
import { KidIcon, type IconName } from '../components/KidIcon';
import { Bouncy, FadeInUp } from '../components/anim';
import { Button, Empty, Loading, Screen } from '../components/ui';
import { useMarkAllRead, useNotifications } from '../api/queries';
import { useAuth } from '../lib/auth';
import { niceDate, timeOf } from '../lib/dates';
import { routeFor, workspaceFor } from '../lib/notificationRoute';
import { colors, fonts } from '../theme';

const ICON: Record<string, IconName> = {
  attendance: 'backpack', diary: 'book', photo: 'camera', homework: 'pencil', remark: 'star', notice: 'megaphone', chat: 'chat',
};

export default function Notifications() {
  const { workspace, workspaces, switchWorkspace } = useAuth();
  const list = useNotifications();
  const markAll = useMarkAllRead();
  const unread = (list.data ?? []).filter((n) => !n.read_at).length;

  // Same school, but maybe the other hat (e.g. a teacher who is also a parent here).
  const go = async (data: Record<string, unknown>) => {
    const target = workspaceFor(data, workspaces, workspace);
    if (!target) return;
    if (target.key !== workspace?.key) await switchWorkspace(target.key);
    router.replace(routeFor(data?.type, target.mode) as never);
  };

  return (
    <Screen title="What's new" subtitle={unread ? `${unread} unread` : 'All caught up'} tone="sun" left={<BackButton />}
      refreshing={list.isFetching} onRefresh={() => list.refetch()}>
      {unread ? <Button label="Mark all as read" tone="muted" small icon="check" onPress={() => markAll.mutate()} /> : null}
      {list.isLoading ? <Loading /> : !list.data?.length ? <Empty icon="bell" text="No notifications yet." /> : list.data.map((n, i) => (
        <FadeInUp key={n.id} index={i}>
          <Bouncy onPress={() => go(n.data ?? {})} style={{
            flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: n.read_at ? '#fff' : '#FFF1C2',
            borderRadius: 20, padding: 12, borderWidth: 2, borderColor: colors.border, borderBottomWidth: 4,
          }}>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
              <KidIcon name={ICON[String(n.data?.type)] ?? 'bell'} size={34} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: colors.ink }}>{n.title}</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.ink }} numberOfLines={2}>{n.body}</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.muted }}>{niceDate(n.created_at)} · {timeOf(n.created_at)}</Text>
            </View>
            {!n.read_at ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.tomato }} /> : null}
          </Bouncy>
        </FadeInUp>
      ))}
    </Screen>
  );
}
