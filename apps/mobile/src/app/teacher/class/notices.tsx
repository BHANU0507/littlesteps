import { useState } from 'react';
import { BackButton } from '../../../components/HeaderButtons';
import { Button, Card, CardTitle, Chip, Chips, Empty, ErrorText, Field, H, P, Screen } from '../../../components/ui';
import { useAddAnnouncement, useAnnouncements } from '../../../api/queries';
import { useAuth } from '../../../lib/auth';
import { niceDate } from '../../../lib/dates';
import { useSelection } from '../../../lib/selection';

export default function Notices() {
  const { profile } = useAuth();
  const { classId } = useSelection();
  const list = useAnnouncements();
  const add = useAddAnnouncement();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [wholeSchool, setWholeSchool] = useState(false);

  return (
    <Screen title="Notices" subtitle="Every family gets a push" icon="megaphone" tone="tomato" left={<BackButton />}
      refreshing={list.isFetching} onRefresh={() => list.refetch()}>
      <Card>
        <CardTitle icon="megaphone">Send a notice</CardTitle>
        {profile?.role === 'admin' ? (
          <Chips>
            <Chip label="My class" on={!wholeSchool} onPress={() => setWholeSchool(false)} />
            <Chip label="Whole school" on={wholeSchool} onPress={() => setWholeSchool(true)} />
          </Chips>
        ) : null}
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Sports Day on Friday" />
        <Field label="Message" value={body} onChangeText={setBody} multiline placeholder="Comfy shoes and a water bottle, please!" />
        <ErrorText error={add.error} />
        <Button label="Send to families" icon="send" tone="tomato" loading={add.isPending} disabled={!title.trim() || !body.trim()}
          onPress={() => add.mutate(
            { classId: wholeSchool ? null : classId, title: title.trim(), body: body.trim() },
            { onSuccess: () => { setTitle(''); setBody(''); } },
          )} />
      </Card>
      {!list.data?.length ? <Empty icon="megaphone" text="No notices yet." /> : list.data.map((n, i) => (
        <Card key={n.id} tone="sun" index={i}>
          <H>{n.title}</H>
          <P>{n.body}</P>
          <P muted>{niceDate(n.created_at)}</P>
        </Card>
      ))}
    </Screen>
  );
}
