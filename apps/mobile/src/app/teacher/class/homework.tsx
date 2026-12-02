import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { Bouncy, FadeInUp } from '../../../components/anim';
import { BackButton } from '../../../components/HeaderButtons';
import { KidIcon } from '../../../components/KidIcon';
import { Avatar, Button, Card, CardTitle, Chip, Chips, Empty, ErrorText, Field, Label, Loading, P, Screen } from '../../../components/ui';
import { useAddHomework, useClassChildren, useHomework, useSubmissions } from '../../../api/queries';
import { niceDate, timeOf, today } from '../../../lib/dates';
import { useSelection } from '../../../lib/selection';
import type { Homework } from '../../../lib/types';
import { colors, fonts } from '../../../theme';

const DUE: [string, string | null][] = [['Tomorrow', today(1)], ['In 3 days', today(3)], ['Next week', today(7)], ['No date', null]];

export default function TeacherHomework() {
  const { classId } = useSelection();
  const hw = useHomework(classId);
  const kids = useClassChildren(classId);
  const add = useAddHomework();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [due, setDue] = useState<string | null>(today(1));
  const [open, setOpen] = useState<Homework | null>(null);
  const total = kids.data?.length ?? 0;

  return (
    <Screen title="Homework" subtitle="Fun tasks for home" icon="pencil" tone="sun" left={<BackButton />}
      refreshing={hw.isFetching} onRefresh={() => hw.refetch()}>
      <Card>
        <CardTitle icon="pencil">New homework</CardTitle>
        <Field label="Title" value={title} onChangeText={setTitle} maxLength={150} placeholder="Count 10 spoons at home" />
        <Field label="Instructions for parents" value={desc} onChangeText={setDesc} multiline placeholder="Send a photo when done!" />
        <Label>Due</Label>
        <Chips>{DUE.map(([l, v]) => <Chip key={l} label={l} on={due === v} onPress={() => setDue(v)} />)}</Chips>
        <ErrorText error={add.error} />
        <Button label="Assign to class" icon="send" loading={add.isPending} disabled={!title.trim() || !classId}
          onPress={() => add.mutate(
            { classId: classId!, title: title.trim(), description: desc.trim(), dueDate: due },
            { onSuccess: () => { setTitle(''); setDesc(''); } },
          )} />
      </Card>
      {hw.isLoading ? <Loading /> : !hw.data?.length ? <Empty icon="pencil" text="No homework yet." /> : hw.data.map((h, i) => {
        const subs = h.homework_submissions ?? [];
        const done = subs.filter((s) => s.status === 'done').length;
        const photos = subs.filter((s) => s.attachment_path).length;
        const pct = total ? done / total : 0;
        return (
          <FadeInUp key={h.id} index={i}>
            <Bouncy onPress={() => setOpen(h)} accessibilityRole="button"
              style={{ backgroundColor: '#fff', borderRadius: 24, padding: 16, borderWidth: 2, borderColor: colors.border, borderBottomWidth: 5 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 18, color: colors.ink }}>{h.title}</Text>
              {h.due_date ? <P muted>Due {niceDate(h.due_date + 'T12:00:00')}</P> : null}
              <View style={{ height: 14, backgroundColor: colors.soft, borderRadius: 7, overflow: 'hidden', marginTop: 8 }}>
                <View style={{ width: `${Math.round(pct * 100)}%`, height: '100%', backgroundColor: colors.leaf, borderRadius: 7 }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                <Text style={{ fontFamily: fonts.label, color: colors.ink }}>{done} of {total} done</Text>
                {photos ? <Text style={{ fontFamily: fonts.label, color: colors.plum }}>{photos} photo{photos > 1 ? 's' : ''} · tap to see</Text> : null}
              </View>
            </Bouncy>
          </FadeInUp>
        );
      })}
      <SubmissionsSheet hw={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

function SubmissionsSheet({ hw, onClose }: { hw: Homework | null; onClose: () => void }) {
  const subs = useSubmissions(hw?.id ?? null);
  return (
    <Modal visible={!!hw} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(43,23,64,0.45)' }}>
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, maxHeight: '88%' }}>
          <CardTitle icon="pencil">{hw?.title}</CardTitle>
          <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
            {subs.isLoading ? <Loading /> : !subs.data?.length ? <Empty icon="pencil" text="Nobody has finished yet." /> : subs.data.map((s) => (
              <Card key={s.child_id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar id={s.child_id} name={s.child?.first_name ?? '?'} size={36} />
                  <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 16, color: colors.ink }}>{s.child?.first_name} {s.child?.last_name}</Text>
                  <KidIcon name="check" size={26} />
                </View>
                {s.url ? <Image source={{ uri: s.url }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 16, marginTop: 10 }} contentFit="cover" /> : null}
                {s.note ? <P style={{ marginTop: 6 }}>{s.note}</P> : null}
                <P muted>{niceDate(s.submitted_at)} · {timeOf(s.submitted_at)}</P>
              </Card>
            ))}
          </ScrollView>
          <Button label="Close" tone="muted" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
