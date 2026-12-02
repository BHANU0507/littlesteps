import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Confetti } from '../../../components/anim';
import { BackButton } from '../../../components/HeaderButtons';
import { KidIcon } from '../../../components/KidIcon';
import { ChildPicker } from '../../../components/Pickers';
import { Button, Card, Empty, ErrorText, Field, Loading, P, Screen } from '../../../components/ui';
import { signUrls, useHomework, useSubmitHomeworkPhoto, useToggleSubmission } from '../../../api/queries';
import { useQuery } from '@tanstack/react-query';
import { niceDate } from '../../../lib/dates';
import { pickImage, type PickedImage } from '../../../lib/pickImage';
import { useSelection } from '../../../lib/selection';
import type { Homework } from '../../../lib/types';
import { colors, fonts } from '../../../theme';

export default function ParentHomework() {
  const { child } = useSelection();
  const hw = useHomework(child?.class_id ?? null);
  const [party, setParty] = useState(0);

  // signed URLs for photos already sent
  const paths = (hw.data ?? []).flatMap((h) => (h.homework_submissions ?? []).filter((s) => s.child_id === child?.id && s.attachment_path).map((s) => s.attachment_path!));
  const urls = useQuery({ queryKey: ['hw-urls', paths.join(',')], enabled: paths.length > 0, queryFn: () => signUrls(paths) });

  return (
    <Screen title="Homework" subtitle={child?.first_name} icon="pencil" tone="sun" left={<BackButton />}
      refreshing={hw.isFetching} onRefresh={() => hw.refetch()}>
      <ChildPicker />
      {hw.isLoading ? <Loading /> : !hw.data?.length ? <Empty icon="balloon" text="No homework right now. Enjoy playtime!" /> :
        hw.data.map((h, i) => (
          <HomeworkCard key={h.id} h={h} index={i} childId={child?.id ?? ''} url={urls.data}
            onDone={() => setParty((p) => p + 1)} />
        ))}
      <Confetti trigger={party} />
    </Screen>
  );
}

function HomeworkCard({ h, index, childId, url, onDone }: {
  h: Homework; index: number; childId: string; url?: Map<string, string>; onDone: () => void;
}) {
  const toggle = useToggleSubmission();
  const submit = useSubmitHomeworkPhoto();
  const [img, setImg] = useState<PickedImage | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const mine = h.homework_submissions?.find((s) => s.child_id === childId);
  const done = mine?.status === 'done';
  const sentUrl = mine?.attachment_path ? url?.get(mine.attachment_path) : undefined;

  async function pick(src: 'camera' | 'library') {
    try { setErr(null); const r = await pickImage(src); if (r) setImg(r); } catch (e) { setErr((e as Error).message); }
  }

  return (
    <Card index={index} tone={done ? 'leaf' : 'white'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <KidIcon name={done ? 'check' : 'pencil'} size={32} />
        <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 18, color: colors.ink }}>{h.title}</Text>
      </View>
      {h.description ? <P style={{ marginTop: 4 }}>{h.description}</P> : null}
      {h.due_date ? <P muted>Due {niceDate(h.due_date + 'T12:00:00')}</P> : null}

      {sentUrl ? <Image source={{ uri: sentUrl }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18, marginTop: 10 }} contentFit="cover" /> : null}
      {img ? <Image source={{ uri: img.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18, marginTop: 10 }} contentFit="cover" /> : null}

      {img ? (
        <>
          <Field label="Note for teacher (optional)" value={note} onChangeText={setNote} placeholder="She did it all by herself!" />
          <Button label="Send photo to teacher" icon="send" tone="leaf" loading={submit.isPending}
            onPress={() => submit.mutate({ homeworkId: h.id, childId, uri: img.uri, mimeType: img.mimeType, note },
              { onSuccess: () => { setImg(null); setNote(''); onDone(); } })} />
          <Button label="Cancel" tone="muted" onPress={() => setImg(null)} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button label={sentUrl ? 'New photo' : 'Snap it'} icon="camera" tone="pink" onPress={() => pick('camera')} /></View>
          <View style={{ flex: 1 }}><Button label="Gallery" icon="gallery" tone="sky" onPress={() => pick('library')} /></View>
        </View>
      )}
      {!img ? (
        <Button
          label={done ? 'Mark as not done' : 'Done (no photo)'}
          tone={done ? 'muted' : 'plum'}
          loading={toggle.isPending}
          onPress={() => toggle.mutate({ homeworkId: h.id, childId, done: !done }, { onSuccess: () => { if (!done) onDone(); } })}
        />
      ) : null}
      <ErrorText error={err ?? submit.error ?? toggle.error} />
    </Card>
  );
}
