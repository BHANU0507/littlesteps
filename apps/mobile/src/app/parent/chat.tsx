import { ChatThread } from '../../components/ChatThread';
import { BellButton } from '../../components/HeaderButtons';
import { ChildPicker } from '../../components/Pickers';
import { Loading, Screen } from '../../components/ui';
import { useSelection } from '../../lib/selection';
import { View } from 'react-native';

export default function ParentChat() {
  const { child } = useSelection();
  return (
    <Screen title="Chat with teacher" subtitle={child ? `About ${child.first_name}` : undefined} icon="chat" tone="leaf"
      right={<BellButton />} scroll={false}>
      <View style={{ paddingHorizontal: 16 }}><ChildPicker /></View>
      {child ? <ChatThread key={child.id} childId={child.id} childName={child.first_name} /> : <Loading />}
    </Screen>
  );
}
