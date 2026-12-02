import type { ReactNode } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { colorFor, colors, fonts, tones, type Tone } from '../theme';
import { BouncingDots, Bouncy, FadeInUp, Float } from './anim';
import { KidIcon, type IconName } from './KidIcon';

const HEADER: Record<Tone, string> = {
  plum: colors.plum, sun: colors.sun, tomato: colors.tomato, sky: colors.sky, leaf: colors.leaf, pink: colors.pink, muted: colors.plum,
};

/** Wavy coloured header with confetti dots, a floating icon badge, and a scrolling body. */
export function Screen({
  title, subtitle, icon, tone = 'plum', children, onRefresh, refreshing = false, right, left, scroll = true,
}: {
  title: string; subtitle?: string; icon?: IconName; tone?: Tone; children: ReactNode;
  onRefresh?: () => void; refreshing?: boolean; right?: ReactNode; left?: ReactNode; scroll?: boolean;
}) {
  const bg = HEADER[tone];
  const dark = tone === 'sun';
  return (
    <SafeAreaView style={[s.safe, { backgroundColor: bg }]} edges={['top']}>
      <View style={[s.header, { backgroundColor: bg }]}>
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Circle cx="4%" cy="85%" r={5} fill="#fff" opacity={0.25} />
          <Circle cx="58%" cy="96%" r={4} fill="#fff" opacity={0.3} />
          <Circle cx="99%" cy="12%" r={14} fill="#fff" opacity={0.15} />
          <Circle cx="35%" cy="2%" r={6} fill="#fff" opacity={0.2} />
        </Svg>
        {left}
        {icon && !left ? (
          <Float distance={4}>
            <View style={s.badge}><KidIcon name={icon} size={34} /></View>
          </Float>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={[s.title, dark && { color: colors.ink }]} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={[s.subtitle, dark && { color: colors.ink, opacity: 0.75 }]} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Svg width="100%" height={22} viewBox="0 0 400 22" preserveAspectRatio="none" style={{ position: 'absolute', top: 0 }}>
          <Path d="M0 0h400v6c-33 14-67 14-100 4s-67-10-100 0-67 10-100 0S33-4 0 6z" fill={bg} />
        </Svg>
        {scroll ? (
          <ScrollView
            contentContainerStyle={s.body}
            keyboardShouldPersistTaps="handled"
            refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.plum} /> : undefined}
          >
            {children}
          </ScrollView>
        ) : <View style={{ flex: 1, paddingTop: 16 }}>{children}</View>}
      </View>
    </SafeAreaView>
  );
}

/** Sticker-style card: thick bottom edge, fades in. */
export const Card = ({
  children, style, tone = 'white', index = 0,
}: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'white' | 'soft' | 'sun' | 'sky' | 'pink' | 'leaf'; index?: number }) => {
  const bg = { white: colors.card, soft: colors.soft, sun: '#FFE08A', sky: '#D6EEFF', pink: '#FFE0EE', leaf: '#D4F5E3' }[tone];
  return (
    <FadeInUp index={index}>
      <View style={[s.card, { backgroundColor: bg }, style]}>{children}</View>
    </FadeInUp>
  );
};

export const H = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[s.h, style]}>{children}</Text>;
export const P = ({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle> }) => (
  <Text style={[s.p, muted && s.pMuted, style]}>{children}</Text>
);

/** Chunky 3D candy button that squishes when pressed. */
export function Button({
  label, onPress, tone = 'plum', loading, disabled, small, icon,
}: {
  label: string; onPress: () => void; tone?: Tone; loading?: boolean; disabled?: boolean; small?: boolean; icon?: IconName;
}) {
  const t = tones[tone];
  return (
    <Bouncy
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || loading) }}
      onPress={onPress}
      disabled={disabled || loading}
      style={[{ marginTop: small ? 0 : 12, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={[s.btnEdge, small && s.btnEdgeSmall, { backgroundColor: t.edge }]}>
        <View style={[s.btn, small && s.btnSmall, { backgroundColor: t.bg }]}>
          {loading ? <ActivityIndicator color={t.text} /> : (
            <>
              {icon ? <KidIcon name={icon} size={small ? 18 : 24} /> : null}
              <Text style={[s.btnText, small && { fontSize: 14 }, { color: t.text }]}>{label}</Text>
            </>
          )}
        </View>
      </View>
    </Bouncy>
  );
}

export const Chip = ({ label, on, onPress, leading }: { label: string; on?: boolean; onPress: () => void; leading?: ReactNode }) => (
  <Bouncy accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} style={[s.chip, on && s.chipOn]} scaleTo={0.9}>
    {leading}
    <Text style={[s.chipText, on && { color: colors.ink }]}>{label}</Text>
  </Bouncy>
);

export const Chips = ({ children }: { children: ReactNode }) => <View style={s.chips}>{children}</View>;

export const Avatar = ({ id, name, size = 44 }: { id: string; name: string; size?: number }) => (
  <View style={[s.av, { width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(id) }]}>
    <Text style={[s.avText, { fontSize: size * 0.46, lineHeight: size * 0.62 }]}>{name.charAt(0).toUpperCase()}</Text>
  </View>
);

export const Field = ({ label, ...props }: TextInputProps & { label: string }) => (
  <View style={{ marginTop: 10 }}>
    <Text style={s.label}>{label}</Text>
    <TextInput placeholderTextColor={colors.muted} {...props}
      style={[s.input, props.multiline && { minHeight: 90, textAlignVertical: 'top' }]} />
  </View>
);

export const Label = ({ children }: { children: ReactNode }) => <Text style={s.label}>{children}</Text>;

export const Stars = ({ n, size = 20 }: { n: number; size?: number }) => (
  <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={`${n} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => <KidIcon key={i} name="star" size={size} mono={i <= n ? undefined : '#EADFF5'} />)}
  </View>
);

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.row, style]}>{children}</View>
);

/** Title row with a coloured icon, used to open each card. */
export const CardTitle = ({ icon, children, right }: { icon: IconName; children: ReactNode; right?: ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
    <KidIcon name={icon} size={30} />
    <Text style={[s.h, { flex: 1, marginBottom: 0 }]}>{children}</Text>
    {right}
  </View>
);

export const Empty = ({ text, icon = 'balloon' }: { text: string; icon?: IconName }) => (
  <View style={{ alignItems: 'center', paddingVertical: 28, gap: 8 }}>
    <Float><KidIcon name={icon} size={64} /></Float>
    <Text style={s.empty}>{text}</Text>
  </View>
);

export const Loading = () => <BouncingDots />;

export const ErrorText = ({ error }: { error: unknown }) =>
  error ? <Text style={s.error}>{error instanceof Error ? error.message : String(error)}</Text> : null;

/** Big colourful tile for hub screens. */
export const Tile = ({ icon, title, subtitle, color, onPress, index = 0, badge }: {
  icon: IconName; title: string; subtitle?: string; color: string; onPress: () => void; index?: number; badge?: number;
}) => (
  <FadeInUp index={index} style={{ width: '48%' }}>
    <Bouncy onPress={onPress} accessibilityRole="button" accessibilityLabel={title} outerStyle={{ flex: 1 }} style={[s.tile, { backgroundColor: color, flex: 1 }]}>
      <View style={s.tileIcon}><KidIcon name={icon} size={40} /></View>
      <Text style={[s.tileTitle, { marginTop: 10 }]} numberOfLines={2}>{title}</Text>
      {subtitle ? <Text style={s.tileSub} numberOfLines={2}>{subtitle}</Text> : null}
      {badge ? <View style={s.badgeDot}><Text style={s.badgeText}>{badge}</Text></View> : null}
    </Bouncy>
  </FadeInUp>
);

export const s = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 },
  badge: { width: 50, height: 50, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] },
  title: { color: '#fff', fontSize: 28, lineHeight: 34, fontFamily: fonts.display },
  subtitle: { color: '#fff', opacity: 0.9, fontSize: 14, fontFamily: fonts.body },
  body: { padding: 16, paddingTop: 26, paddingBottom: 56, gap: 14 },
  card: { borderRadius: 24, padding: 16, borderWidth: 2, borderColor: colors.border, borderBottomWidth: 5 },
  h: { fontSize: 20, lineHeight: 26, fontFamily: fonts.heading, color: colors.ink, marginBottom: 4 },
  p: { fontSize: 15, lineHeight: 22, color: colors.ink, fontFamily: fonts.body },
  pMuted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  btnEdge: { borderRadius: 18, paddingBottom: 5 },
  btnEdgeSmall: { borderRadius: 999, paddingBottom: 3 },
  btn: { borderRadius: 18, minHeight: 50, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: 36, paddingHorizontal: 14, borderRadius: 999 },
  btnText: { fontSize: 17, fontFamily: fonts.heading },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2, borderColor: colors.border, borderBottomWidth: 4, borderRadius: 999, paddingHorizontal: 14, minHeight: 42, backgroundColor: colors.card },
  chipOn: { backgroundColor: '#FFE08A', borderColor: colors.sun, borderBottomColor: colors.sunDark },
  chipText: { fontSize: 15, fontFamily: fonts.label, color: colors.ink },
  av: { alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
  avText: { color: '#fff', fontFamily: fonts.display },
  label: { fontSize: 14, fontFamily: fonts.label, color: colors.ink, marginBottom: 4, marginTop: 8 },
  input: { borderWidth: 2, borderColor: colors.border, borderRadius: 16, padding: 12, fontSize: 16, color: colors.ink, backgroundColor: '#fff', fontFamily: fonts.body },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  empty: { color: colors.muted, textAlign: 'center', fontSize: 16, fontFamily: fonts.label },
  error: { color: colors.tomato, marginTop: 8, fontFamily: fonts.bodyBold },
  tile: { borderRadius: 26, padding: 14, minHeight: 168, gap: 2, borderBottomWidth: 6, borderBottomColor: 'rgba(0,0,0,0.18)' },
  tileIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 'auto' },
  tileTitle: { color: '#fff', fontSize: 21, lineHeight: 25, fontFamily: fonts.display },
  tileSub: { color: '#fff', opacity: 0.92, fontSize: 13, fontFamily: fonts.body },
  badgeDot: { position: 'absolute', top: 12, right: 12, minWidth: 26, height: 26, borderRadius: 13, backgroundColor: colors.tomato, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 13 },
});
