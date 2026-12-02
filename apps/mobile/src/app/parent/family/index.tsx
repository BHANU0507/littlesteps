import { router } from 'expo-router';
import { View } from 'react-native';
import { BellButton } from '../../../components/HeaderButtons';
import { ChildPicker } from '../../../components/Pickers';
import { Button, Screen, Tile } from '../../../components/ui';
import { useHomework } from '../../../api/queries';
import { useAuth } from '../../../lib/auth';
import { useSelection } from '../../../lib/selection';
import { colors } from '../../../theme';

export default function FamilyHub() {
  const { profile, signOut, hasModule, workspaces } = useAuth();
  const { child } = useSelection();
  const hw = useHomework(child?.class_id ?? null);
  const todo = (hw.data ?? []).filter((h) => !h.homework_submissions?.some((s) => s.child_id === child?.id && s.status === 'done')).length;
  return (
    <Screen title={child ? `${child.first_name}'s family` : 'Family'} subtitle={profile?.full_name} icon="heart" tone="tomato" right={<BellButton />}>
      <ChildPicker />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
        {hasModule('homework') ? <Tile index={0} icon="pencil" title="Homework" subtitle={todo ? `${todo} to do` : 'All done!'} badge={todo} color={colors.sun}
          onPress={() => router.push('/parent/family/homework')} /> : null}
        {hasModule('remarks') || hasModule('learning') ? <Tile index={1} icon="star" title="Progress" subtitle={hasModule('remarks') ? 'Remarks & games' : 'Games played'} color={colors.plum} onPress={() => router.push('/parent/family/progress')} /> : null}
        {hasModule('pickups') ? <Tile index={2} icon="car" title="Pickups" subtitle="Who can collect" color={colors.sky} onPress={() => router.push('/parent/family/pickups')} /> : null}
        <Tile index={3} icon="shield" title="Care & privacy" subtitle="Allergies, consent" color={colors.leaf} onPress={() => router.push('/parent/family/progress')} />
      </View>
      {workspaces.length > 1 ? <Button label="Switch school or role" tone="sky" icon="people" onPress={() => router.push('/choose')} /> : null}
      <Button label="Sign out" tone="muted" onPress={signOut} />
    </Screen>
  );
}
