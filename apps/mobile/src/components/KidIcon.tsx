/**
 * LittleSteps icon set: chunky, two-tone, sticker-style icons drawn for kids' apps.
 * Every icon is a 48×48 drawing with a dark crayon outline.
 */
import type { ReactElement } from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

const INK = '#2B1740';
const o = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

const ICONS: Record<string, (mono?: string) => ReactElement> = {
  // Today: smiling sun
  sun: (m) => (
    <G>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <Path key={a} d="M24 4v6" {...o} stroke={m ?? '#F59E0B'} strokeWidth={3.4} transform={`rotate(${a} 24 24)`} />
      ))}
      <Circle cx={24} cy={24} r={11} fill={m ?? '#FFC93C'} {...o} />
      <Path d="M19.5 26.5q4.5 4 9 0" {...o} fill="none" />
      <Circle cx={20.5} cy={22} r={1.4} fill={INK} />
      <Circle cx={27.5} cy={22} r={1.4} fill={INK} />
    </G>
  ),
  // Attendance: backpack
  backpack: (m) => (
    <G>
      <Path d="M17 13a7 7 0 0 1 14 0" {...o} fill="none" />
      <Rect x={10} y={13} width={28} height={30} rx={9} fill={m ?? '#FF5A4E'} {...o} />
      <Rect x={16} y={27} width={16} height={11} rx={4} fill={m ? '#fff' : '#FFD6D3'} {...o} />
      <Path d="M16 31h16" {...o} />
      <Circle cx={24} cy={20} r={2} fill={INK} />
    </G>
  ),
  // Diary: open book
  book: (m) => (
    <G>
      <Path d="M24 12c-5-3-11-3-16-1v26c5-2 11-2 16 1z" fill={m ?? '#2FA4FF'} {...o} />
      <Path d="M24 12c5-3 11-3 16-1v26c-5-2-11-2-16 1z" fill={m ?? '#7CC4FF'} {...o} />
      <Path d="M12 18c3-1 6-1 8 0M12 24c3-1 6-1 8 0M28 18c3-1 6-1 8 0M28 24c3-1 6-1 8 0" {...o} stroke="#fff" strokeWidth={2} />
    </G>
  ),
  camera: (m) => (
    <G>
      <Path d="M17 14l2.5-4h9l2.5 4" fill={m ?? '#FFB400'} {...o} />
      <Rect x={6} y={14} width={36} height={25} rx={7} fill={m ?? '#FF7EB6'} {...o} />
      <Circle cx={24} cy={26.5} r={7.5} fill="#fff" {...o} />
      <Circle cx={24} cy={26.5} r={3.2} fill={INK} />
      <Circle cx={35} cy={19.5} r={1.8} fill="#fff" />
    </G>
  ),
  chat: (m) => (
    <G>
      <Path d="M8 12a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H20l-8 7v-7a6 6 0 0 1-4-6z" fill={m ?? '#2BB673'} {...o} />
      <Circle cx={17} cy={19} r={2.2} fill="#fff" />
      <Circle cx={24} cy={19} r={2.2} fill="#fff" />
      <Circle cx={31} cy={19} r={2.2} fill="#fff" />
    </G>
  ),
  // Class hub: chalkboard
  board: (m) => (
    <G>
      <Rect x={6} y={9} width={36} height={25} rx={4} fill={m ?? '#1E8C57'} {...o} />
      <Path d="M12 17h10M12 23h16M30 16l4 4-4 4" {...o} stroke="#fff" strokeWidth={2.2} fill="none" />
      <Path d="M16 34l-3 8M32 34l3 8" {...o} />
      <Rect x={30} y={30} width={7} height={3} rx={1.5} fill="#FFC93C" {...o} strokeWidth={1.6} />
    </G>
  ),
  // Learn: ABC block
  blocks: (m) => (
    <G>
      <Path d="M8 16l16-8 16 8v18l-16 8-16-8z" fill={m ?? '#6C3FC5'} {...o} />
      <Path d="M8 16l16 8 16-8M24 24v18" {...o} fill="none" />
      <Path d="M24 24l16-8v18l-16 8z" fill={m ? '#fff' : '#9B74E6'} fillOpacity={m ? 0.3 : 1} {...o} />
      <Path d="M13 33l3-8 3 8M14 30.5h4" {...o} stroke="#fff" strokeWidth={2} fill="none" />
      <Path d="M29 25.5v10h2.6a2.5 2.5 0 0 0 0-5H29h2.2a2.4 2.4 0 0 0 0-4.8z" {...o} stroke="#fff" strokeWidth={2} fill="none" />
    </G>
  ),
  // Family hub: heart
  heart: (m) => (
    <Path d="M24 41S7 31 7 18.5A8.5 8.5 0 0 1 24 14a8.5 8.5 0 0 1 17 4.5C41 31 24 41 24 41z" fill={m ?? '#FF5A4E'} {...o} />
  ),
  pencil: (m) => (
    <G>
      <Path d="M11 37l3-10L32 9l7 7-18 18z" fill={m ?? '#FFC93C'} {...o} />
      <Path d="M32 9l7 7 2-2a3 3 0 0 0 0-4l-3-3a3 3 0 0 0-4 0z" fill="#FF7EB6" {...o} />
      <Path d="M14 27l7 7-10 3z" fill="#FFE9C7" {...o} />
      <Path d="M11 37l2-6 4 4z" fill={INK} />
    </G>
  ),
  star: (m) => (
    <Path d="M24 6l5.4 11 12 1.7-8.7 8.4 2 12L24 33.5 13.3 39l2-12-8.7-8.4 12-1.7z" fill={m ?? '#FFC93C'} {...o} />
  ),
  megaphone: (m) => (
    <G>
      <Path d="M8 20h7l18-9v26l-18-9H8z" fill={m ?? '#2FA4FF'} {...o} />
      <Path d="M15 28l3 10h5l-2-10" fill="#FFD6D3" {...o} />
      <Path d="M38 19q3 5 0 10" {...o} fill="none" />
    </G>
  ),
  bell: (m) => (
    <G>
      <Path d="M12 33c3-3 3-7 3-12a9 9 0 0 1 18 0c0 5 0 9 3 12z" fill={m ?? '#FFC93C'} {...o} />
      <Path d="M20 37a4 4 0 0 0 8 0" {...o} fill="none" />
      <Circle cx={24} cy={10} r={2} fill={INK} />
    </G>
  ),
  // Pickup: little car
  car: (m) => (
    <G>
      <Path d="M8 30l3-9a5 5 0 0 1 5-3h16a5 5 0 0 1 5 3l3 9" fill={m ?? '#2FA4FF'} {...o} />
      <Rect x={5} y={28} width={38} height={9} rx={4} fill={m ?? '#2FA4FF'} {...o} />
      <Path d="M14 28l2-6h7v6zM26 28v-6h6l2 6z" fill="#D6EEFF" {...o} strokeWidth={2} />
      <Circle cx={14} cy={38} r={4} fill={INK} />
      <Circle cx={34} cy={38} r={4} fill={INK} />
    </G>
  ),
  apple: (m) => (
    <G>
      <Path d="M24 15c-4-3-14-2-14 9 0 9 6 17 10 17 2 0 3-1 4-1s2 1 4 1c4 0 10-8 10-17 0-11-10-12-14-9z" fill={m ?? '#FF5A4E'} {...o} />
      <Path d="M24 15c0-4 1-6 3-8" {...o} fill="none" />
      <Path d="M26 11c3-3 7-3 8-1-2 3-5 3-8 1z" fill="#2BB673" {...o} strokeWidth={2} />
    </G>
  ),
  moon: (m) => (
    <G>
      <Path d="M30 7a16 16 0 1 0 11 24A13 13 0 0 1 30 7z" fill={m ?? '#9B74E6'} {...o} />
      <Path d="M36 10h4l-4 4h4M40 18h3l-3 3h3" {...o} strokeWidth={1.8} fill="none" />
    </G>
  ),
  drop: (m) => (
    <Path d="M24 6s13 14 13 23a13 13 0 0 1-26 0c0-9 13-23 13-23z" fill={m ?? '#7CC4FF'} {...o} />
  ),
  palette: (m) => (
    <G>
      <Path d="M24 7C13 7 6 15 6 24s7 17 15 17c3 0 4-2 3-4s0-5 3-5h5c5 0 10-3 10-9 0-9-8-16-18-16z" fill={m ?? '#FFE9C7'} {...o} />
      <Circle cx={15} cy={22} r={3} fill="#FF5A4E" />
      <Circle cx={20} cy={14} r={3} fill="#FFC93C" />
      <Circle cx={29} cy={14} r={3} fill="#2BB673" />
      <Circle cx={34} cy={21} r={3} fill="#2FA4FF" />
    </G>
  ),
  gallery: (m) => (
    <G>
      <Rect x={7} y={10} width={34} height={28} rx={6} fill={m ?? '#D6EEFF'} {...o} />
      <Circle cx={31} cy={18} r={3.5} fill="#FFC93C" {...o} strokeWidth={2} />
      <Path d="M7 32l10-10 9 9 5-4 10 9v2a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6z" fill="#2BB673" {...o} />
    </G>
  ),
  send: (m) => <Path d="M7 23L41 8 31 41l-8-12z M23 29l18-21" fill={m ?? '#fff'} {...o} />,
  plus: (m) => (
    <G>
      <Circle cx={24} cy={24} r={17} fill={m ?? '#2BB673'} {...o} />
      <Path d="M24 16v16M16 24h16" {...o} stroke="#fff" strokeWidth={3.6} />
    </G>
  ),
  check: (m) => (
    <G>
      <Circle cx={24} cy={24} r={17} fill={m ?? '#2BB673'} {...o} />
      <Path d="M16 24.5l5.5 5.5L33 18.5" {...o} stroke="#fff" strokeWidth={3.6} fill="none" />
    </G>
  ),
  back: () => <Path d="M29 10L15 24l14 14" {...o} strokeWidth={4} fill="none" />,
  trash: (m) => (
    <G>
      <Path d="M12 15h24l-2 25a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z" fill={m ?? '#FFD6D3'} {...o} />
      <Path d="M9 15h30M19 15v-4h10v4M20 22v14M28 22v14" {...o} fill="none" />
    </G>
  ),
  people: (m) => (
    <G>
      <Circle cx={17} cy={16} r={6} fill="#FFD9B3" {...o} />
      <Path d="M6 40c0-8 5-13 11-13s11 5 11 13z" fill={m ?? '#2FA4FF'} {...o} />
      <Circle cx={33} cy={19} r={5} fill="#FFD9B3" {...o} />
      <Path d="M26 40c0-7 3-11 7-11s9 4 9 11z" fill={m ?? '#FF7EB6'} {...o} />
    </G>
  ),
  shield: (m) => (
    <G>
      <Path d="M24 6l15 6v10c0 10-7 17-15 20C16 39 9 32 9 22V12z" fill={m ?? '#2BB673'} {...o} />
      <Path d="M17 23l5 5 9-10" {...o} stroke="#fff" strokeWidth={3.2} fill="none" />
    </G>
  ),
  balloon: (m) => (
    <G>
      <Ellipse cx={24} cy={19} rx={11} ry={13} fill={m ?? '#FF5A4E'} {...o} />
      <Path d="M22 32h4l-2 3z" fill={m ?? '#FF5A4E'} {...o} strokeWidth={1.8} />
      <Path d="M24 35q-4 4 0 8" {...o} fill="none" />
      <Ellipse cx={19.5} cy={14} rx={2.5} ry={4} fill="#fff" opacity={0.6} />
    </G>
  ),
};

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

// Icons are decoration: screen readers skip them. On the web the native-only props would
// reach the DOM as unknown attributes (React warns), so use aria-hidden there instead.
const decorative = (Platform.OS === 'web'
  ? { 'aria-hidden': true }
  : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' }) as object;

export function KidIcon({ name, size = 32, mono }: { name: IconName; size?: number; mono?: string }) {
  const draw = ICONS[name] ?? ICONS.star;
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" {...decorative}>
      {draw(mono)}
    </Svg>
  );
}

// ---------- Mood faces for the diary ----------
export type MoodFace = 'happy' | 'calm' | 'tired' | 'upset' | 'sick';
const FACE_FILL: Record<MoodFace, string> = { happy: '#FFC93C', calm: '#7CC4FF', tired: '#C9B6F2', upset: '#FF8A80', sick: '#A7E3B4' };

export function Face({ mood, size = 40 }: { mood: MoodFace; size?: number }) {
  const mouth = {
    happy: 'M16 28q8 8 16 0',
    calm: 'M18 30q6 3 12 0',
    tired: 'M19 31h10',
    upset: 'M17 33q7-6 14 0',
    sick: 'M18 31q3-2 6 0t6 0',
  }[mood];
  const eyes = mood === 'tired'
    ? <Path d="M14 21q3 2 6 0M28 21q3 2 6 0" {...o} fill="none" />
    : <><Circle cx={17.5} cy={20} r={2.2} fill={INK} /><Circle cx={30.5} cy={20} r={2.2} fill={INK} /></>;
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Circle cx={24} cy={24} r={19} fill={FACE_FILL[mood]} {...o} />
      {eyes}
      <Path d={mouth} {...o} fill="none" />
      {mood === 'happy' ? <><Circle cx={12.5} cy={27} r={2.6} fill="#FF7EB6" opacity={0.6} /><Circle cx={35.5} cy={27} r={2.6} fill="#FF7EB6" opacity={0.6} /></> : null}
      {mood === 'tired' ? <Path d="M36 9h4l-4 4h4" {...o} strokeWidth={1.6} fill="none" /> : null}
    </Svg>
  );
}
