import { View } from 'react-native';
import { niceDate } from '../lib/dates';
import type { DevArea, Remark } from '../lib/types';
import { areaLabel } from './areas';
import { KidIcon, type IconName } from './KidIcon';
import { Card, Empty, H, Loading, P, Stars } from './ui';

const AREA_ICON: Record<DevArea, IconName> = {
  language: 'chat', numbers: 'blocks', motor: 'balloon', social: 'people', creativity: 'palette', behaviour: 'heart',
};

export function RemarkList({ remarks, loading }: { remarks: Remark[]; loading?: boolean }) {
  if (loading) return <Loading />;
  if (!remarks.length) return <Empty icon="star" text="No remarks yet." />;
  return (
    <>
      {remarks.map((r, i) => (
        <Card key={r.id} index={i}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <KidIcon name={AREA_ICON[r.area]} size={30} />
            <H style={{ flex: 1, marginBottom: 0 }}>{areaLabel(r.area)}</H>
            <Stars n={r.stars} size={18} />
          </View>
          <P style={{ marginTop: 6 }}>{r.body}</P>
          <P muted>{r.author?.full_name ?? 'Teacher'} · {niceDate(r.created_at)}</P>
        </Card>
      ))}
    </>
  );
}
