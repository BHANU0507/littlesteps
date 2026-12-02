import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Bouncy, Float } from '../../components/anim';
import { BellButton } from '../../components/HeaderButtons';
import { Face, KidIcon, type IconName } from '../../components/KidIcon';
import { PhotoGrid } from '../../components/PhotoGrid';
import { ChildPicker } from '../../components/Pickers';
import { SchoolBar } from '../../components/SchoolBar';
import { Avatar, Button, Card, CardTitle, Empty, ErrorText, Field, Loading, P, Screen } from '../../components/ui';
import {
  useAnnouncements, useAttendance, useDiary, useHomework, useLiveRefresh, usePhotos, useReportAbsence,
} from '../../api/queries';
import { useAuth } from '../../lib/auth';
import { niceDate, timeOf, today } from '../../lib/dates';
import { useSelection } from '../../lib/selection';
import { colors, fonts } from '../../theme';

const MEAL = { all: 'Ate it all', most: 'Ate most', some: 'A little', none: "Didn't eat" } as const;
const MOOD = { happy: 'Happy', calm: 'Calm', tired: 'Sleepy', upset: 'Sad', sick: 'Unwell' } as const;

export default function ParentToday() {
  const { profile, signOut, hasModule, hasDiaryField } = useAuth();
  const { child, childId, listsLoading } = useSelection();
  const att = useAttendance(childId ? [childId] : []);
  const diary = useDiary(childId);
  const photos = usePhotos({ childId });
  const notices = useAnnouncements();
  const hw = useHomework(child?.class_id ?? null);
  const report = useReportAbsence();
  const [reason, setReason] = useState('');
  const [sent, setSent] = useState(false);

  useLiveRefresh('attendance', [['attendance']]);
  useLiveRefresh('diary_entries', [['diary']]);
  useLiveRefresh('photos', [['photos']]);

  if (!child) {
    return (
      <Screen title="Hello!" icon="sun" tone="sun">
        <SchoolBar />
        {listsLoading ? <Loading /> : <Empty icon="heart" text="No children are linked to your account at this school yet. Please ask the school office." />}
        <Button label="Sign out" tone="muted" onPress={signOut} />
      </Screen>
    );
  }
  const a = att.data?.[0];
  const d = diary.data;
  const where =
    !a ? { text: 'On the way to school', icon: 'backpack' as IconName, color: '#FFF1C2' }
    : a.status === 'absent' ? { text: 'Resting at home today', icon: 'heart' as IconName, color: '#FFE0DD' }
    : a.status === 'checked_out' ? { text: `Went home at ${timeOf(a.check_out_at)} with ${a.picked_up_by ?? 'family'}`, icon: 'car' as IconName, color: '#D6EEFF' }
    : { text: `At school since ${timeOf(a.check_in_at)}`, icon: 'check' as IconName, color: '#D4F5E3' };
  const napText = d?.nap_start ? `${d.nap_start.slice(0, 5)}${d.nap_end ? '–' + d.nap_end.slice(0, 5) : ''}` : '—';
  const todo = (hw.data ?? []).filter((h) => !h.homework_submissions?.some((s) => s.child_id === child.id && s.status === 'done'));

  return (
    <Screen
      title={`Hi, ${profile?.full_name.split(' ')[0] ?? 'there'}!`}
      subtitle={niceDate(today())}
      icon="sun"
      tone="sun"
      right={<BellButton />}
      refreshing={att.isFetching || diary.isFetching}
      onRefresh={() => { att.refetch(); diary.refetch(); photos.refetch(); notices.refetch(); hw.refetch(); }}
    >
      <SchoolBar />
      <ChildPicker />
      {/* Where is my child right now */}
      <Card style={hasModule('attendance') ? { backgroundColor: where.color } : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar id={child.id} name={child.first_name} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink }}>{child.first_name}</Text>
            {hasModule('attendance') ? <Text style={{ fontFamily: fonts.label, fontSize: 15, color: colors.ink }}>{where.text}</Text> : null}
          </View>
          {hasModule('attendance') ? <Float><KidIcon name={where.icon} size={46} /></Float> : null}
        </View>
      </Card>

      {hasModule('notices') && notices.data?.slice(0, 1).map((n) => (
        <Card key={n.id} tone="sun" index={1}>
          <CardTitle icon="megaphone">{n.title}</CardTitle>
          <P>{n.body}</P>
        </Card>
      ))}

      {hasModule('diary') ? <Card index={2}>
        <CardTitle icon="book">Today's diary</CardTitle>
        {!d ? <P muted>The teacher hasn't shared today's diary yet. You'll get a notification when it's ready.</P> : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
              {hasDiaryField('meal') ? <DiaryTile icon={<KidIcon name="apple" size={34} />} k="Lunch" v={d.meal ? MEAL[d.meal] : '—'} bg="#FFE0DD" /> : null}
              {hasDiaryField('nap') ? <DiaryTile icon={<KidIcon name="moon" size={34} />} k="Nap" v={napText} bg="#EDE4FF" /> : null}
              {hasDiaryField('mood') ? <DiaryTile icon={d.mood ? <Face mood={d.mood} size={34} /> : <KidIcon name="sun" size={34} />} k="Mood" v={d.mood ? MOOD[d.mood] : '—'} bg="#FFF1C2" /> : null}
              {hasDiaryField('toilet') ? <DiaryTile icon={<KidIcon name="drop" size={34} />} k="Toilet" v={d.toilet_count == null ? '—' : `${d.toilet_count} times`} bg="#D6EEFF" /> : null}
            </View>
            {hasDiaryField('activities') && d.activities.length ? <P style={{ marginTop: 10 }}><Text style={{ fontFamily: fonts.bodyBold }}>We did: </Text>{d.activities.join(', ')}</P> : null}
            {hasDiaryField('note') && d.note ? (
              <View style={{ marginTop: 10, backgroundColor: colors.soft, borderRadius: 18, padding: 12 }}>
                <Text style={{ fontFamily: fonts.label, color: colors.muted }}>From the teacher</Text>
                <P>{d.note}</P>
              </View>
            ) : null}
          </>
        )}
      </Card> : null}

      {hasModule('homework') && todo.length ? (
        <Bouncy onPress={() => router.push('/parent/family/homework')} accessibilityRole="button">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.plum, borderRadius: 24, padding: 16,
            borderBottomWidth: 5, borderBottomColor: colors.plumDark }}>
            <KidIcon name="pencil" size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 18, color: '#fff' }}>{todo.length} homework to do</Text>
              <Text style={{ fontFamily: fonts.body, color: '#fff', opacity: 0.9 }} numberOfLines={1}>{todo[0].title}</Text>
            </View>
            <Text style={{ fontFamily: fonts.display, fontSize: 28, color: '#fff' }}>›</Text>
          </View>
        </Bouncy>
      ) : null}

      {hasModule('photos') ? <>
        <CardTitle icon="gallery">Latest moments</CardTitle>
        <PhotoGrid photos={(photos.data ?? []).slice(0, 4)} loading={photos.isLoading} />
      </> : null}

      {hasModule('attendance') ? <Card tone="pink" index={4}>
        <CardTitle icon="heart">Staying home tomorrow?</CardTitle>
        <Field label="Reason (optional)" value={reason} onChangeText={setReason} placeholder="Fever, family trip…" />
        <ErrorText error={report.error} />
        {sent ? <P muted>Sent to the teacher. Get well soon!</P> : (
          <Button label="Tell the teacher" icon="send" tone="tomato" loading={report.isPending}
            onPress={() => report.mutate({ childId: child.id, date: today(1), reason: reason.trim() }, { onSuccess: () => setSent(true) })} />
        )}
      </Card> : null}
    </Screen>
  );
}

const DiaryTile = ({ icon, k, v, bg }: { icon: React.ReactNode; k: string; v: string; bg: string }) => (
  <View style={{ width: '48.5%', backgroundColor: bg, borderRadius: 20, padding: 12, gap: 2 }}>
    {icon}
    <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink }}>{v}</Text>
    <Text style={{ fontFamily: fonts.body, color: colors.muted, fontSize: 13 }}>{k}</Text>
  </View>
);
