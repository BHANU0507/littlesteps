import { useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { Bouncy, Confetti, Float, useShake } from '../../components/anim';
import { KidIcon } from '../../components/KidIcon';
import { Button, Card, P, Screen, Tile } from '../../components/ui';
import { useRecordGame } from '../../api/queries';
import { GAMES, nextRound, type Round } from '../../features/learn/games';
import { PromptView } from '../../features/learn/PromptView';
import { useSelection } from '../../lib/selection';
import type { Game } from '../../lib/types';
import { colors, fonts, kidColors } from '../../theme';

const ROUNDS = 5;
const CHEERS = ['Yay!', 'Super!', 'Wow!', 'Great job!', 'You got it!'];

export default function Learn() {
  const { child } = useSelection();
  const record = useRecordGame();
  const [game, setGame] = useState<Game | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [n, setN] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [feedback, setFeedback] = useState('');
  const [party, setParty] = useState(0);
  const [shakeStyle, shake] = useShake();
  const progress = useRef(new Animated.Value(0)).current;

  function start(g: Game) {
    setGame(g); setRound(nextRound(g)); setN(0); setCorrect(0); setWrong([]); setFeedback('');
    progress.setValue(0);
  }

  function answer(opt: string) {
    if (!round || !game) return;
    if (opt === round.answer) {
      const c = correct + (wrong.length === 0 ? 1 : 0);
      setCorrect(c);
      setFeedback(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
      setParty((p) => p + 1);
      setWrong([]);
      Animated.spring(progress, { toValue: (n + 1) / ROUNDS, useNativeDriver: false }).start();
      if (n + 1 >= ROUNDS) {
        if (child) record.mutate({ childId: child.id, game, correct: c, attempts: ROUNDS });
        setTimeout(() => { setRound(null); setN(ROUNDS); }, 700);
      } else {
        setN(n + 1);
        setRound(nextRound(game, n + 1));
      }
    } else {
      setWrong((w) => [...w, opt]);
      setFeedback('Oops! Try again');
      shake();
    }
  }

  if (!game) {
    return (
      <Screen title="Learning corner" subtitle={child ? `Let's play, ${child.first_name}!` : undefined} icon="blocks" tone="sun">
        <Card tone="sun">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Float><KidIcon name="sun" size={48} /></Float>
            <P style={{ flex: 1 }}>Short, tap-only games for ages 3–6. Sit together and cheer each other on!</P>
          </View>
        </Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
          {GAMES.map((g, i) => (
            <Tile key={g.id} index={i} icon={g.icon} title={g.title} subtitle={g.blurb} color={g.color} onPress={() => start(g.id)} />
          ))}
        </View>
      </Screen>
    );
  }

  const meta = GAMES.find((g) => g.id === game)!;
  return (
    <Screen title={meta.title} subtitle={`Round ${Math.min(n + 1, ROUNDS)} of ${ROUNDS}`} icon={meta.icon} tone="sun">
      <View style={{ height: 18, backgroundColor: '#fff', borderRadius: 9, overflow: 'hidden', borderWidth: 2, borderColor: colors.border }}>
        <Animated.View style={{ height: '100%', backgroundColor: meta.color, borderRadius: 9,
          width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
      </View>
      {!round ? (
        <Card style={{ alignItems: 'center' }}>
          <Float distance={8}><KidIcon name="balloon" size={80} /></Float>
          <View style={{ flexDirection: 'row', gap: 4, marginVertical: 8 }}>
            {Array.from({ length: ROUNDS }, (_, i) => <KidIcon key={i} name="star" size={40} mono={i < correct ? undefined : '#EADFF5'} />)}
          </View>
          <Text style={{ fontFamily: fonts.display, fontSize: 32, color: colors.ink }}>Great job{child ? `, ${child.first_name}` : ''}!</Text>
          <P>{correct} of {ROUNDS} right on the first try.</P>
          <Button label="Play again" icon="star" onPress={() => start(game)} />
          <Button label="All games" tone="muted" onPress={() => setGame(null)} />
        </Card>
      ) : (
        <Card style={{ alignItems: 'center' }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 22, color: colors.ink, textAlign: 'center' }}>{round.question}</Text>
          <Animated.View style={[{ alignItems: 'center' }, shakeStyle]}>
            <PromptView p={round.prompt} />
          </Animated.View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, width: '100%' }}>
            {round.options.map((o, i) => {
              const gone = wrong.includes(o);
              return (
                <Bouncy key={o} onPress={() => answer(o)} disabled={gone} accessibilityRole="button" accessibilityLabel={o} scaleTo={0.85}
                  outerStyle={{ flex: 1 }}>
                  <View style={{ minHeight: 78, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
                    backgroundColor: kidColors[(i + 1) % kidColors.length], borderBottomWidth: 6, borderBottomColor: 'rgba(0,0,0,0.2)', opacity: gone ? 0.25 : 1 }}>
                    <Text style={{ color: '#fff', fontSize: 22, fontFamily: fonts.display }} adjustsFontSizeToFit numberOfLines={1}>{o}</Text>
                  </View>
                </Bouncy>
              );
            })}
          </View>
          <Text style={{ marginTop: 14, fontSize: 24, fontFamily: fonts.display, color: feedback.startsWith('Oops') ? colors.tomato : colors.leaf }}>{feedback}</Text>
          <Button label="Back to games" tone="muted" small onPress={() => setGame(null)} />
        </Card>
      )}
      <Confetti trigger={party} />
    </Screen>
  );
}
