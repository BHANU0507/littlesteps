import { Text, View } from 'react-native';
import { KidIcon } from '../../components/KidIcon';
import { fonts, kidColors } from '../../theme';
import type { Prompt } from './games';

export function PromptView({ p }: { p: Prompt }) {
  switch (p.kind) {
    case 'letter':
      return <Text style={{ fontSize: 130, lineHeight: 150, fontFamily: fonts.display, color: '#2B1740' }}>{p.letter}</Text>;
    case 'count':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, maxWidth: 260, paddingVertical: 12 }}>
          {Array.from({ length: p.n }, (_, i) => (
            <KidIcon key={i} name="balloon" size={56} mono={kidColors[i % kidColors.length]} />
          ))}
        </View>
      );
    case 'color':
      return <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: p.hex, marginVertical: 12 }} />;
    case 'shape': {
      const fill = '#6C3FC5';
      if (p.shape === 'circle') return <View style={{ width: 140, height: 140, borderRadius: 70, backgroundColor: fill, margin: 12 }} />;
      if (p.shape === 'square') return <View style={{ width: 130, height: 130, backgroundColor: fill, margin: 16 }} />;
      if (p.shape === 'triangle')
        return (
          <View style={{ width: 0, height: 0, margin: 12, borderLeftWidth: 75, borderRightWidth: 75, borderBottomWidth: 130,
            borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: fill }} />
        );
      return <View style={{ margin: 4 }}><KidIcon name="star" size={160} mono={fill} /></View>;
    }
  }
}
