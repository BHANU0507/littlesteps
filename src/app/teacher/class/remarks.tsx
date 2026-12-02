import { useEffect, useState } from 'react';
import { AREAS } from '../../../components/areas';
import { Bouncy } from '../../../components/anim';
import { BackButton } from '../../../components/HeaderButtons';
import { KidIcon } from '../../../components/KidIcon';
import { RemarkList } from '../../../components/RemarkList';
import { Avatar, Button, Card, CardTitle, Chip, Chips, ErrorText, Field, Label, Row, Screen } from '../../../components/ui';
import { useAddRemark, useClassChildren, useRemarks } from '../../../api/queries';
import { useSelection } from '../../../lib/selection';
import type { DevArea } from '../../../lib/types';

export default function TeacherRemarks() {
  const { classId } = useSelection();
  const kids = useClassChildren(classId);
  const [childId, setChildId] = useState<string | null>(null);
  useEffect(() => { if (!childId && kids.data?.length) setChildId(kids.data[0].id); }, [kids.data, childId]);
  const remarks = useRemarks(childId);
  const add = useAddRemark();
  const [area, setArea] = useState<DevArea>('language');
  const [stars, setStars] = useState(4);
  const [body, setBody] = useState('');
  const child = kids.data?.find((k) => k.id === childId);

  return (
    <Screen title="Remarks" subtitle="Celebrate progress" icon="star" left={<BackButton />}
      refreshing={remarks.isFetching} onRefresh={() => remarks.refetch()}>
      <Card tone="soft">
        <Label>Child</Label>
        <Chips>
          {(kids.data ?? []).map((k) => (
            <Chip key={k.id} label={k.first_name} on={k.id === childId} onPress={() => setChildId(k.id)}
              leading={<Avatar id={k.id} name={k.first_name} size={24} />} />
          ))}
        </Chips>
      </Card>
      <Card index={1}>
        <CardTitle icon="star">A note about {child?.first_name ?? '…'}</CardTitle>
        <Label>Area</Label>
        <Chips>{AREAS.map(([v, l]) => <Chip key={v} label={l} on={area === v} onPress={() => setArea(v)} />)}</Chips>
        <Label>Stars</Label>
        <Row>
          {[1, 2, 3, 4, 5].map((n) => (
            <Bouncy key={n} onPress={() => setStars(n)} accessibilityRole="button" accessibilityLabel={`${n} stars`} scaleTo={0.8}>
              <KidIcon name="star" size={40} mono={n <= stars ? undefined : '#EADFF5'} />
            </Bouncy>
          ))}
        </Row>
        <Field label="What did you notice?" value={body} onChangeText={setBody} multiline maxLength={2000}
          placeholder="Counted to 20 all by herself at snack time!" />
        <ErrorText error={add.error} />
        <Button label="Share with family" icon="send" loading={add.isPending} disabled={!childId || !body.trim()}
          onPress={() => add.mutate({ childId: childId!, area, stars, body: body.trim() }, { onSuccess: () => setBody('') })} />
      </Card>
      <RemarkList remarks={remarks.data ?? []} loading={remarks.isLoading} />
    </Screen>
  );
}
