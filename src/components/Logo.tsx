/**
 * LittleSteps school logo: a little schoolhouse with a bell tower, a peeking sun,
 * and two tiny footprints walking to the door.
 */
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

const INK = '#2B1740';
const o = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

export function LogoMark({ size = 96, background = true }: { size?: number; background?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      {background ? <Rect x={0} y={0} width={120} height={120} rx={34} fill="#FFC93C" /> : null}
      {/* sun */}
      <G>
        {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((a) => (
          <Path key={a} d="M92 14v6" stroke="#FF8A00" strokeWidth={3.4} strokeLinecap="round" transform={`rotate(${a} 92 28)`} />
        ))}
        <Circle cx={92} cy={28} r={9} fill="#FFE066" {...o} strokeWidth={2.4} />
      </G>
      {/* bell tower */}
      <Rect x={50} y={22} width={20} height={20} fill="#FF7EB6" {...o} />
      <Path d="M46 24l14-12 14 12z" fill="#FF5A4E" {...o} />
      <Path d="M56 36q4-8 8 0z" fill="#FFC93C" {...o} strokeWidth={2.2} />
      {/* roof */}
      <Path d="M16 60l44-24 44 24z" fill="#FF5A4E" {...o} />
      {/* building */}
      <Rect x={24} y={58} width={72} height={42} rx={4} fill="#FFFDF7" {...o} />
      {/* windows */}
      <Rect x={32} y={66} width={14} height={13} rx={3} fill="#7CC4FF" {...o} strokeWidth={2.4} />
      <Rect x={74} y={66} width={14} height={13} rx={3} fill="#7CC4FF" {...o} strokeWidth={2.4} />
      {/* door */}
      <Path d="M52 100V80a8 8 0 0 1 16 0v20" fill="#6C3FC5" {...o} />
      <Circle cx={64} cy={90} r={1.6} fill="#FFC93C" />
      {/* footprints */}
      <G fill={INK}>
        <Path d="M30 110c-3 0-4-3-3-6s4-3 5-1-0 7-2 7z" />
        <Circle cx={27} cy={101.5} r={1.1} /><Circle cx={29.5} cy={100.8} r={1.1} /><Circle cx={32} cy={101.4} r={1.1} />
        <Path d="M41 113c-3 0-4-3-3-6s4-3 5-1-0 7-2 7z" />
        <Circle cx={38} cy={104.5} r={1.1} /><Circle cx={40.5} cy={103.8} r={1.1} /><Circle cx={43} cy={104.4} r={1.1} />
      </G>
    </Svg>
  );
}
