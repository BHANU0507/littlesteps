import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useClassStaffIds, useMarkThreadRead, useMessages, useSendMessage, type Message } from '../api/queries';
import { useAuth } from '../lib/auth';
import { timeOf } from '../lib/dates';
import { colors, fonts } from '../theme';
import { Bouncy, FadeInUp } from './anim';
import { KidIcon } from './KidIcon';
import { Empty, ErrorText, Loading } from './ui';

const QUICK_PARENT = ['Thank you!', 'Running late today', 'Will pick up early', 'Please call me'];
const QUICK_STAFF = ['Thank you!', 'Had a great day today', 'Please call the office', 'Noted, thanks'];

export function ChatThread({ childId, childName }: { childId: string; childName: string }) {
  const { profile } = useAuth();
  const msgs = useMessages(childId);
  const staff = useClassStaffIds(childId);
  const staffIds = new Set(staff.data ?? []);
  const QUICK = profile?.role === 'parent' ? QUICK_PARENT : QUICK_STAFF;
  const send = useSendMessage();
  const markRead = useMarkThreadRead();
  const [text, setText] = useState('');

  const newestId = msgs.data?.[0]?.id;
  useEffect(() => { if (newestId) markRead.mutate(childId); }, [newestId, childId]);

  function submit(body = text) {
    const b = body.trim();
    if (!b) return;
    send.mutate({ childId, body: b }, { onSuccess: () => setText('') });
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      {msgs.isLoading ? <Loading /> : (
        <FlatList
          inverted
          data={msgs.data ?? []}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
          ListEmptyComponent={
            <View style={{ transform: [{ scaleY: -1 }] }}>
              <Empty icon="chat" text={`Say hello! Messages about ${childName} go here.`} />
            </View>
          }
          renderItem={({ item, index }) => <Bubble m={item} mine={item.sender_id === profile?.id} teacher={staffIds.has(item.sender_id)} index={index} />}
        />
      )}
      <View style={st.quick}>
        {QUICK.map((q) => (
          <Bouncy key={q} onPress={() => submit(q)} style={st.quickChip} scaleTo={0.9}>
            <Text style={st.quickText}>{q}</Text>
          </Bouncy>
        ))}
      </View>
      <ErrorText error={send.error} />
      <View style={st.inputRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Write a message…"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={2000}
          style={st.input}
          accessibilityLabel="Message"
        />
        <Bouncy onPress={() => submit()} disabled={!text.trim() || send.isPending} accessibilityRole="button" accessibilityLabel="Send"
          style={[st.send, (!text.trim() || send.isPending) && { opacity: 0.5 }]}>
          <KidIcon name="send" size={26} />
        </Bouncy>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({ m, mine, teacher, index }: { m: Message; mine: boolean; teacher: boolean; index: number }) {
  const who = m.sender?.full_name ?? (mine ? 'You' : 'Family');
  return (
    <FadeInUp index={Math.min(index, 4)} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      {!mine ? <Text style={st.who}>{who}{teacher ? ' · Teacher' : ''}</Text> : null}
      <View style={[st.bubble, mine ? st.mine : st.theirs]}>
        <Text style={[st.body, mine && { color: '#fff' }]}>{m.body}</Text>
      </View>
      <Text style={st.time}>{timeOf(m.created_at)}</Text>
    </FadeInUp>
  );
}

const st = StyleSheet.create({
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22, borderBottomWidth: 4 },
  mine: { backgroundColor: colors.plum, borderBottomColor: colors.plumDark, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: '#fff', borderColor: colors.border, borderWidth: 2, borderBottomWidth: 4, borderBottomLeftRadius: 6 },
  body: { fontSize: 16, lineHeight: 22, color: colors.ink, fontFamily: fonts.body },
  who: { fontSize: 12, color: colors.muted, fontFamily: fonts.label, marginLeft: 8, marginBottom: 2 },
  time: { fontSize: 11, color: colors.muted, fontFamily: fonts.regular, marginHorizontal: 8, marginTop: 2 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingBottom: 6 },
  quickChip: { backgroundColor: '#FFE08A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  quickText: { fontFamily: fonts.label, fontSize: 13, color: colors.ink },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, paddingTop: 4 },
  input: { flex: 1, minHeight: 48, maxHeight: 130, borderRadius: 24, borderWidth: 2, borderColor: colors.border, backgroundColor: '#fff',
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 16, fontFamily: fonts.body, color: colors.ink },
  send: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.leaf, alignItems: 'center', justifyContent: 'center',
    borderBottomWidth: 4, borderBottomColor: colors.leafDark },
});
