import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Bouncy, FadeInUp } from '../../../components/anim';
import { BackButton } from '../../../components/HeaderButtons';
import { KidIcon } from '../../../components/KidIcon';
import { ChildPicker } from '../../../components/Pickers';
import { Button, Card, CardTitle, Chip, Chips, Empty, ErrorText, Field, Label, Loading, P, Screen } from '../../../components/ui';
import { useAddPickup, usePickups, useRemovePickup } from '../../../api/queries';
import { pickImage, type PickedImage } from '../../../lib/pickImage';
import { useSelection } from '../../../lib/selection';
import { colors, fonts } from '../../../theme';

const RELS = ['Mother', 'Father', 'Grandparent', 'Aunt / Uncle', 'Nanny', 'Driver', 'Family friend'];

export default function Pickups() {
  const { child, childId } = useSelection();
  const list = usePickups(childId);
  const add = useAddPickup();
  const remove = useRemovePickup();
  const [name, setName] = useState('');
  const [rel, setRel] = useState('');
  const [phone, setPhone] = useState('');
  const [img, setImg] = useState<PickedImage | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  async function pick() {
    try { setErr(null); const r = await pickImage('library', true); if (r) setImg(r); } catch (e) { setErr((e as Error).message); }
  }

  return (
    <Screen title="Pickups" subtitle={child ? `Who can collect ${child.first_name}` : undefined} icon="car" tone="sky" left={<BackButton />}
      refreshing={list.isFetching} onRefresh={() => list.refetch()}>
      <ChildPicker />
      <Card tone="sky">
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <KidIcon name="shield" size={36} />
          <P style={{ flex: 1 }}>Teachers check this list before letting {child?.first_name ?? 'your child'} go home. A clear face photo helps them recognise the adult.</P>
        </View>
      </Card>

      {list.isLoading ? <Loading /> : !list.data?.length ? <Empty icon="people" text="No one added yet." /> : list.data.map((p, i) => (
        <FadeInUp key={p.id} index={i}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 24, padding: 12,
            borderWidth: 2, borderColor: colors.border, borderBottomWidth: 5 }}>
            {p.url ? <Image source={{ uri: p.url }} style={{ width: 68, height: 68, borderRadius: 20 }} contentFit="cover" />
              : <View style={{ width: 68, height: 68, borderRadius: 20, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><KidIcon name="people" size={42} /></View>}
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 18, color: colors.ink }}>{p.name}</Text>
              <Text style={{ fontFamily: fonts.body, color: colors.muted }}>{p.relationship ?? 'Authorized'}{p.phone ? ` · ${p.phone}` : ''}</Text>
            </View>
            {confirm === p.id ? (
              <Button small label="Remove" tone="tomato" loading={remove.isPending}
                onPress={() => remove.mutate({ id: p.id, childId: p.child_id }, { onSuccess: () => setConfirm(null) })} />
            ) : (
              <Bouncy onPress={() => setConfirm(p.id)} accessibilityRole="button" accessibilityLabel={`Remove ${p.name}`}>
                <KidIcon name="trash" size={30} />
              </Bouncy>
            )}
          </View>
        </FadeInUp>
      ))}

      <Card index={2}>
        <CardTitle icon="plus">Add a trusted adult</CardTitle>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Bouncy onPress={pick} accessibilityRole="button" accessibilityLabel="Add photo"
            style={{ width: 84, height: 84, borderRadius: 24, backgroundColor: colors.soft, borderWidth: 3, borderStyle: 'dashed', borderColor: colors.sun,
              alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            {img ? <Image source={{ uri: img.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <KidIcon name="camera" size={40} />}
          </Bouncy>
          <View style={{ flex: 1 }}>
            <Field label="Full name" value={name} onChangeText={setName} placeholder="Raj Shah" />
          </View>
        </View>
        <Label>Relationship</Label>
        <Chips>{RELS.map((r) => <Chip key={r} label={r} on={rel === r} onPress={() => setRel(r)} />)}</Chips>
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+1 555 123 4567" />
        <ErrorText error={err ?? add.error} />
        <Button label="Add to pickup list" icon="check" tone="leaf" loading={add.isPending} disabled={!name.trim() || !childId}
          onPress={() => add.mutate(
            { childId: childId!, name: name.trim(), relationship: rel, phone: phone.trim(), uri: img?.uri, mimeType: img?.mimeType },
            { onSuccess: () => { setName(''); setRel(''); setPhone(''); setImg(null); } },
          )} />
      </Card>
    </Screen>
  );
}
