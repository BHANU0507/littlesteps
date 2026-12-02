import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Bouncy, FadeInUp } from '../../../components/anim';
import { BellButton } from '../../../components/HeaderButtons';
import { Avatar, Empty, Loading, Screen } from '../../../components/ui';
import { useChildIdsInClasses, useThreads } from '../../../api/queries';
import { useSelection } from '../../../lib/selection';
import { niceDate, timeOf, today } from '../../../lib/dates';
import { colors, fonts } from '../../../theme';

export default function TeacherInbox() {
  const { classes } = useSelection();
  const ids = useChildIdsInClasses(classes.map((c) => c.id));
  const threads = useThreads(classes.length ? ids.data : []);
  const unread = (threads.data ?? []).reduce((n, t) => n + t.unread, 0);
  return (
    <Screen title="Messages" subtitle={unread ? `${unread} new from families` : 'Talk with families'} icon="chat" tone="leaf"
      right={<BellButton />} refreshing={threads.isFetching} onRefresh={() => threads.refetch()}>
      {threads.isLoading ? <Loading /> : !threads.data?.length ? <Empty icon="chat" text="No children in your class yet." /> :
        threads.data.map((t, i) => (
          <FadeInUp key={t.child_id} index={i}>
            <Bouncy onPress={() => router.push({ pathname: '/teacher/chat/[childId]', params: { childId: t.child_id, name: t.first_name } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.unread ? '#D4F5E3' : '#fff',
                borderRadius: 22, padding: 12, borderWidth: 2, borderColor: colors.border, borderBottomWidth: 4 }}>
              <Avatar id={t.child_id} name={t.first_name} size={50} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink }}>{t.first_name} {t.last_name}'s family</Text>
                <Text numberOfLines={1} style={{ fontFamily: t.unread ? fonts.bodyBold : fonts.body, color: t.last_body ? colors.ink : colors.muted }}>
                  {t.last_body ?? 'No messages yet'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                {t.last_at ? <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.muted }}>
                  {t.last_at.slice(0, 10) === today() ? timeOf(t.last_at) : niceDate(t.last_at)}</Text> : null}
                {t.unread ? (
                  <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: colors.tomato, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                    <Text style={{ color: '#fff', fontFamily: fonts.bodyBold, fontSize: 12 }}>{t.unread}</Text>
                  </View>
                ) : null}
              </View>
            </Bouncy>
          </FadeInUp>
        ))}
    </Screen>
  );
}
