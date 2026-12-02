import { useEffect, useState } from 'react';
import { BellButton } from '../../components/HeaderButtons';
import { Face, KidIcon, type IconName, type MoodFace } from '../../components/KidIcon';
import { ClassPicker } from '../../components/Pickers';
import { Avatar, Button, Card, CardTitle, Chip, Chips, ErrorText, Field, Label, Loading, P, Screen } from '../../components/ui';
import { useClassChildren, useDiary, useSaveDiary } from '../../api/queries';
import { niceDate, today } from '../../lib/dates';
import { useAuth } from '../../lib/auth';
import { useSelection } from '../../lib/selection';
import type { DiaryEntry, Meal } from '../../lib/types';

const MEALS: [Meal, string][] = [['all', 'Ate it all'], ['most', 'Most'], ['some', 'A little'], ['none', 'None']];
const MOODS: [MoodFace, string][] = [['happy', 'Happy'], ['calm', 'Calm'], ['tired', 'Sleepy'], ['upset', 'Sad'], ['sick', 'Unwell']];
const ACTIVITIES: [string, IconName][] = [
  ['Painting', 'palette'], ['Story time', 'book'], ['Music', 'star'], ['Outdoor play', 'sun'], ['Blocks', 'blocks'],
  ['Puzzles', 'blocks'], ['Dance', 'heart'], ['Sand & water', 'drop'], ['Phonics', 'pencil'], ['Numbers', 'balloon'],
];
const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;

const blank = (childId: string): DiaryEntry => ({
  child_id: childId, date: today(), meal: null, nap_start: null, nap_end: null,
  mood: null, toilet_count: null, activities: [], note: null,
});

export default function DiaryScreen() {
  const { classId } = useSelection();
  const { hasDiaryField: has } = useAuth();
  const kids = useClassChildren(classId);
  const [childId, setChildId] = useState<string | null>(null);
  useEffect(() => { if (!childId && kids.data?.length) setChildId(kids.data[0].id); }, [kids.data, childId]);

  const diary = useDiary(childId);
  const save = useSaveDiary();
  const [d, setD] = useState<DiaryEntry | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (childId && !diary.isLoading) {
      const e = diary.data;
      setD(e ? { ...e, nap_start: e.nap_start?.slice(0, 5) ?? null, nap_end: e.nap_end?.slice(0, 5) ?? null } : blank(childId));
      setSaved(false); setErr(null);
    }
  }, [childId, diary.data, diary.isLoading]);

  const upd = (p: Partial<DiaryEntry>) => { setD((x) => (x ? { ...x, ...p } : x)); setSaved(false); };

  function submit() {
    if (!d) return;
    for (const t of [d.nap_start, d.nap_end]) if (t && !TIME.test(t)) { setErr('Use 24h time like 12:30'); return; }
    setErr(null);
    save.mutate(d, { onSuccess: () => setSaved(true), onError: (e) => setErr(e.message) });
  }

  const child = kids.data?.find((k) => k.id === childId);
  return (
    <Screen title="Daily diary" subtitle={niceDate(today())} icon="book" tone="sky" right={<BellButton />}>
      <ClassPicker />
      <Card tone="sky">
        <Label>Whose day?</Label>
        <Chips>
          {(kids.data ?? []).map((k) => (
            <Chip key={k.id} label={k.first_name} on={k.id === childId} onPress={() => setChildId(k.id)}
              leading={<Avatar id={k.id} name={k.first_name} size={26} />} />
          ))}
        </Chips>
      </Card>
      {!d || diary.isLoading ? <Loading /> : (
        <>
          {has('meal') ? <Card index={1}>
            <CardTitle icon="apple">Lunch</CardTitle>
            <Chips>{MEALS.map(([v, l]) => <Chip key={v} label={l} on={d.meal === v} onPress={() => upd({ meal: v })} />)}</Chips>
          </Card> : null}
          {has('mood') ? <Card index={2}>
            <CardTitle icon="sun">Mood</CardTitle>
            <Chips>
              {MOODS.map(([v, l]) => <Chip key={v} label={l} on={d.mood === v} onPress={() => upd({ mood: v })} leading={<Face mood={v} size={26} />} />)}
            </Chips>
          </Card> : null}
          {has('nap') || has('toilet') ? <Card index={3}>
            <CardTitle icon="moon">{has('nap') && has('toilet') ? 'Nap & toilet' : has('nap') ? 'Nap' : 'Toilet'}</CardTitle>
            {has('nap') ? <>
              <Field label="Nap start (HH:MM)" value={d.nap_start ?? ''} onChangeText={(t) => upd({ nap_start: t || null })} placeholder="12:30" />
              <Field label="Nap end (HH:MM)" value={d.nap_end ?? ''} onChangeText={(t) => upd({ nap_end: t || null })} placeholder="13:45" />
            </> : null}
            {has('toilet') ? <Field label="Toilet / diaper changes" keyboardType="number-pad"
              value={d.toilet_count == null ? '' : String(d.toilet_count)}
              onChangeText={(t) => upd({ toilet_count: t ? Math.min(20, parseInt(t, 10) || 0) : null })} /> : null}
          </Card> : null}
          <Card index={4}>
            {has('activities') ? <CardTitle icon="palette">What we did</CardTitle> : <CardTitle icon="send">Share with the family</CardTitle>}
            {has('activities') ? <Chips>
              {ACTIVITIES.map(([a, icon]) => (
                <Chip key={a} label={a} on={d.activities.includes(a)} leading={<KidIcon name={icon} size={20} />}
                  onPress={() => upd({ activities: d.activities.includes(a) ? d.activities.filter((x) => x !== a) : [...d.activities, a] })} />
              ))}
            </Chips> : null}
            {has('note') ? <Field label={`A note for ${child?.first_name ?? ''}'s family`} multiline maxLength={2000} value={d.note ?? ''} onChangeText={(t) => upd({ note: t || null })} /> : null}
            <ErrorText error={err} />
            {saved ? <P muted>Shared with {child?.first_name}'s family. They've been notified.</P> : null}
            <Button label={d.id ? 'Update diary' : 'Share diary'} icon="send" onPress={submit} loading={save.isPending} />
          </Card>
        </>
      )}
    </Screen>
  );
}
