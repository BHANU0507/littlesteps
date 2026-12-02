import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { BackButton } from '../../../components/HeaderButtons';
import { KidIcon } from '../../../components/KidIcon';
import { ChildPicker } from '../../../components/Pickers';
import { RemarkList } from '../../../components/RemarkList';
import { Button, Card, CardTitle, ErrorText, Field, H, P, Row, Screen } from '../../../components/ui';
import { GAMES } from '../../../features/learn/games';
import { useLearningStats, useRemarks, useUpdateCareInfo } from '../../../api/queries';
import { useAuth } from '../../../lib/auth';
import { useSelection } from '../../../lib/selection';
import { colors, fonts } from '../../../theme';

export default function ParentProgress() {
  const { child, childId } = useSelection();
  const { hasModule } = useAuth();
  const remarks = useRemarks(childId);
  const stats = useLearningStats(childId);
  const care = useUpdateCareInfo();
  const [consent, setConsent] = useState(false);
  const [allergies, setAllergies] = useState('');
  const [medical, setMedical] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (child) { setConsent(child.photo_consent); setAllergies(child.allergies ?? ''); setMedical(child.medical_notes ?? ''); }
  }, [child]);

  const totals = GAMES.map((g) => {
    const rows = (stats.data ?? []).filter((r) => r.game === g.id);
    const c = rows.reduce((s, r) => s + r.correct, 0);
    const a = rows.reduce((s, r) => s + r.attempts, 0);
    return { ...g, correct: c, attempts: a, pct: a ? Math.round((c / a) * 100) : 0 };
  });

  return (
    <Screen title={hasModule('remarks') || hasModule('learning') ? 'Progress' : 'Care & privacy'} subtitle={child?.first_name} icon="star" left={<BackButton />}
      refreshing={remarks.isFetching} onRefresh={() => { remarks.refetch(); stats.refetch(); }}>
      <ChildPicker />
      {hasModule('learning') ? <Card>
        <CardTitle icon="blocks">Learning corner</CardTitle>
        {totals.map((t) => (
          <View key={t.id} style={{ marginVertical: 6 }}>
            <Row style={{ paddingVertical: 2 }}>
              <KidIcon name={t.icon} size={24} />
              <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 16, color: colors.ink }}>{t.title}</Text>
              <Text style={{ fontFamily: fonts.body, color: colors.muted }}>{t.attempts ? `${t.correct}/${t.attempts}` : 'Not played yet'}</Text>
            </Row>
            <View style={{ height: 14, backgroundColor: colors.soft, borderRadius: 7, overflow: 'hidden' }}>
              <View style={{ width: `${t.pct}%`, height: '100%', backgroundColor: t.color, borderRadius: 7 }} />
            </View>
          </View>
        ))}
      </Card> : null}

      {hasModule('remarks') ? <>
        <H>Teacher remarks</H>
        <RemarkList remarks={remarks.data ?? []} loading={remarks.isLoading} />
      </> : null}

      <Card tone="leaf">
        <CardTitle icon="shield">Care info & privacy</CardTitle>
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: colors.ink }}>Allow class photos</Text>
            <P muted>Teachers can tag {child?.first_name} in photos. Only your family sees them.</P>
          </View>
          <Switch value={consent} onValueChange={(v) => { setConsent(v); setSaved(false); }}
            trackColor={{ true: colors.leaf, false: colors.mutedDark }} thumbColor="#fff" />
        </Row>
        <Field label="Allergies" value={allergies} onChangeText={(t) => { setAllergies(t); setSaved(false); }} placeholder="e.g. peanuts" />
        <Field label="Medical notes for teachers" value={medical} onChangeText={(t) => { setMedical(t); setSaved(false); }} multiline />
        <ErrorText error={care.error} />
        {saved ? <P muted>Saved!</P> : null}
        <Button label="Save" icon="check" tone="leaf" loading={care.isPending}
          onPress={() => childId && care.mutate({ childId, consent, allergies: allergies.trim(), medical: medical.trim() }, { onSuccess: () => setSaved(true) })} />
      </Card>
    </Screen>
  );
}
