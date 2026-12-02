import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { Bouncy } from '../../components/anim';
import { BellButton } from '../../components/HeaderButtons';
import { KidIcon } from '../../components/KidIcon';
import { ClassPicker } from '../../components/Pickers';
import { SchoolBar } from '../../components/SchoolBar';
import { Avatar, Button, Card, CardTitle, Empty, Field, Loading, P, Row, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import {
  useAttendance, useClassChildren, useLiveRefresh, usePickups, useSetAttendance,
} from '../../api/queries';
import { niceDate, timeOf, today } from '../../lib/dates';
import { useSelection } from '../../lib/selection';
import type { Attendance, Child } from '../../lib/types';
import { colors, fonts } from '../../theme';

export default function AttendanceScreen() {
  const { classId, classes, listsLoading } = useSelection();
  const { hasModule } = useAuth();
  const kids = useClassChildren(classId);
  const ids = (kids.data ?? []).map((k) => k.id);
  const att = useAttendance(ids);
  const set = useSetAttendance();
  const [pickup, setPickup] = useState<Child | null>(null);
  useLiveRefresh('attendance', [['attendance']]);

  const rows = att.data ?? [];
  const byChild = new Map(rows.map((a) => [a.child_id, a]));
  const present = rows.filter((a) => a.status === 'present' || a.status === 'late').length;
  const absent = rows.filter((a) => a.status === 'absent').length;
  const out = rows.filter((a) => a.status === 'checked_out').length;
  const className = classes.find((c) => c.id === classId)?.name ?? 'My class';

  return (
    <Screen title={className} subtitle={niceDate(today())} icon="backpack" right={<BellButton />}
      refreshing={att.isFetching} onRefresh={() => { kids.refetch(); att.refetch(); }}>
      <SchoolBar />
      <ClassPicker />
      {!listsLoading && !classes.length ? <Empty icon="backpack" text="You haven't been given a class yet. Your school admin can add you to one." /> : null}
      {classes.length && !hasModule('attendance') ? <Card><P muted>Attendance is switched off for this school. Use the tabs below for the diary, photos and chat.</P></Card> : null}
      {classes.length && hasModule('attendance') ? <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat n={`${present}`} of={ids.length} label="In class" color="#D4F5E3" icon="check" />
        <Stat n={`${absent}`} label="Absent" color="#FFE0DD" icon="heart" />
        <Stat n={`${out}`} label="Gone home" color="#D6EEFF" icon="car" />
      </View>
      {kids.isLoading ? <Loading /> : (
        <Card index={1}>
          <CardTitle icon="backpack">Check-in & check-out</CardTitle>
          {(kids.data ?? []).map((k) => (
            <KidRow
              key={k.id}
              child={k}
              a={byChild.get(k.id)}
              busy={set.isPending && set.variables?.childId === k.id}
              onIn={() => set.mutate({ childId: k.id, status: 'present' })}
              onAbsent={() => set.mutate({ childId: k.id, status: 'absent' })}
              onOut={() => setPickup(k)}
            />
          ))}
        </Card>
      )}
      </> : null}
      <PickupSheet child={pickup} onClose={() => setPickup(null)}
        onConfirm={(by) => { if (pickup) set.mutate({ childId: pickup.id, status: 'checked_out', pickedUpBy: by }); setPickup(null); }} />
    </Screen>
  );
}

function Stat({ n, of, label, color, icon }: { n: string; of?: number; label: string; color: string; icon: 'check' | 'heart' | 'car' }) {
  return (
    <View style={{ flex: 1, backgroundColor: color, borderRadius: 22, padding: 12, borderBottomWidth: 4, borderBottomColor: 'rgba(0,0,0,0.08)' }}>
      <KidIcon name={icon} size={26} />
      <Text style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: colors.ink }}>
        {n}{of != null ? <Text style={{ fontSize: 16, color: colors.muted }}>/{of}</Text> : null}
      </Text>
      <Text style={{ fontFamily: fonts.label, color: colors.ink }}>{label}</Text>
    </View>
  );
}

function KidRow({ child, a, busy, onIn, onAbsent, onOut }: {
  child: Child; a?: Attendance; busy: boolean; onIn: () => void; onAbsent: () => void; onOut: () => void;
}) {
  const status =
    !a ? 'Not here yet'
    : a.status === 'absent' ? `Absent${a.absence_reason ? `: ${a.absence_reason}` : ''}`
    : a.status === 'checked_out' ? `Went home ${timeOf(a.check_out_at)} with ${a.picked_up_by ?? '—'}`
    : `Arrived ${timeOf(a.check_in_at)}`;
  const dot = !a ? colors.mutedDark : a.status === 'absent' ? colors.tomato : a.status === 'checked_out' ? colors.sky : colors.leaf;
  return (
    <Row style={{ borderBottomWidth: 2, borderBottomColor: colors.bg }}>
      <View>
        <Avatar id={child.id} name={child.first_name} />
        <View style={{ position: 'absolute', right: -2, bottom: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: dot, borderWidth: 3, borderColor: '#fff' }} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: colors.ink }}>{child.first_name} {child.last_name}</Text>
        <Text style={{ fontFamily: fonts.body, color: colors.muted, fontSize: 13 }}>{status}</Text>
        {child.allergies ? <Text style={{ color: colors.tomato, fontSize: 12, fontFamily: fonts.bodyBold }}>Allergy: {child.allergies}</Text> : null}
      </View>
      {(!a || a.status === 'absent') && <Button small label="In" tone="leaf" onPress={onIn} loading={busy} />}
      {!a && <Button small label="Away" tone="tomato" onPress={onAbsent} />}
      {a && (a.status === 'present' || a.status === 'late') && <Button small label="Home" tone="sky" onPress={onOut} loading={busy} />}
    </Row>
  );
}

/** Bottom sheet: pick who is collecting the child from the parent-approved list. */
function PickupSheet({ child, onClose, onConfirm }: { child: Child | null; onClose: () => void; onConfirm: (by: string) => void }) {
  const pickups = usePickups(child?.id ?? null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const close = () => { setChosen(null); setOther(''); onClose(); };
  return (
    <Modal visible={!!child} transparent animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(43,23,64,0.45)' }}>
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, maxHeight: '85%' }}>
          <View style={{ alignSelf: 'center', width: 48, height: 5, borderRadius: 3, backgroundColor: colors.mutedDark, marginBottom: 12 }} />
          <CardTitle icon="car">Who is taking {child?.first_name} home?</CardTitle>
          <P muted>Only release the child to an adult on this list, or after you've called the parent.</P>
          <ScrollView style={{ marginTop: 10 }} contentContainerStyle={{ gap: 10 }}>
            {pickups.isLoading ? <Loading /> : (pickups.data ?? []).map((p) => {
              const label = `${p.name}${p.relationship ? ` (${p.relationship})` : ''}`;
              const on = chosen === label;
              return (
                <Bouncy key={p.id} onPress={() => { setChosen(label); setOther(''); }} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 20, backgroundColor: on ? '#D4F5E3' : '#fff',
                    borderWidth: 3, borderColor: on ? colors.leaf : colors.border }}>
                  {p.url ? <Image source={{ uri: p.url }} style={{ width: 64, height: 64, borderRadius: 18 }} contentFit="cover" />
                    : <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><KidIcon name="people" size={40} /></View>}
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink }}>{p.name}</Text>
                    <Text style={{ fontFamily: fonts.body, color: colors.muted }}>{p.relationship ?? 'Authorized'}{p.phone ? ` · ${p.phone}` : ''}</Text>
                  </View>
                  {on ? <KidIcon name="check" size={30} /> : null}
                </Bouncy>
              );
            })}
            {!pickups.isLoading && !pickups.data?.length ? <P muted>No pickup list yet. Parents add it under Family → Pickups.</P> : null}
            <Field label="Someone else (after calling the parent)" value={other} onChangeText={(t) => { setOther(t); setChosen(null); }} placeholder="Name and relationship" />
          </ScrollView>
          <Button label="Confirm pickup" tone="sky" icon="car" disabled={!chosen && !other.trim()}
            onPress={() => { const by = chosen ?? `${other.trim()} (not on list)`; setChosen(null); setOther(''); onConfirm(by); }} />
          <Button label="Cancel" tone="muted" onPress={close} />
        </View>
      </View>
    </Modal>
  );
}
