import { router } from 'expo-router';
import { View } from 'react-native';
import { BellButton } from '../../../components/HeaderButtons';
import { ClassPicker } from '../../../components/Pickers';
import { Button, Screen, Tile } from '../../../components/ui';
import { useAuth } from '../../../lib/auth';
import { useSelection } from '../../../lib/selection';
import { colors } from '../../../theme';

export default function ClassHub() {
  const { profile, signOut, hasModule, workspaces } = useAuth();
  const { classes, classId } = useSelection();
  return (
    <Screen title={classes.find((c) => c.id === classId)?.name ?? 'My class'} subtitle={profile?.full_name} icon="board" tone="sky" right={<BellButton />}>
      <ClassPicker />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
        {hasModule('homework') ? <Tile index={0} icon="pencil" title="Homework" subtitle="Assign & check photos" color={colors.sun} onPress={() => router.push('/teacher/class/homework')} /> : null}
        {hasModule('remarks') ? <Tile index={1} icon="star" title="Remarks" subtitle="Progress notes" color={colors.plum} onPress={() => router.push('/teacher/class/remarks')} /> : null}
        {hasModule('notices') ? <Tile index={2} icon="megaphone" title="Notices" subtitle="Tell all families" color={colors.tomato} onPress={() => router.push('/teacher/class/notices')} /> : null}
        <Tile index={3} icon="bell" title="Alerts" subtitle="What's new" color={colors.leaf} onPress={() => router.push('/notifications')} />
      </View>
      {workspaces.length > 1 ? <Button label="Switch school or role" tone="sky" icon="people" onPress={() => router.push('/choose')} /> : null}
      <Button label="Sign out" tone="muted" onPress={signOut} />
    </Screen>
  );
}
