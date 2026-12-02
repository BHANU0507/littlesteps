import { useLocalSearchParams } from 'expo-router';
import { ChatThread } from '../../../components/ChatThread';
import { BackButton } from '../../../components/HeaderButtons';
import { Screen } from '../../../components/ui';

export default function TeacherThread() {
  const { childId, name } = useLocalSearchParams<{ childId: string; name?: string }>();
  return (
    <Screen title={`${name ?? 'Child'}'s family`} subtitle="Parents & teachers" tone="leaf" left={<BackButton />} scroll={false}>
      <ChatThread childId={childId} childName={name ?? 'your child'} />
    </Screen>
  );
}
