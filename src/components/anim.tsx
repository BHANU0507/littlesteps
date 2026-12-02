/** Small, playful animations built on React Native's Animated API (no extra native deps). */
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Platform, Pressable, View,
  type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native';
import { KidIcon } from './KidIcon';

const native = Platform.OS !== 'web';

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduceMotion = v; }).catch(() => {});

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

/** Pressable that squishes on press and springs back. */
export function Bouncy({
  children, style, outerStyle, onPress, haptic = true, scaleTo = 0.94, ...rest
}: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle>; outerStyle?: StyleProp<ViewStyle>; haptic?: boolean; scaleTo?: number }) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: native, speed: 40, bounciness: 12 }).start();
  return (
    <Pressable
      {...rest}
      style={outerStyle}
      onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }}
      onPressOut={(e) => { to(1); rest.onPressOut?.(e); }}
      onPress={(e) => { if (haptic) tap(); onPress?.(e); }}
    >
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Fades and slides children up on mount; stagger with `index`. */
export function FadeInUp({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1, duration: 380, delay: Math.min(index, 8) * 60,
      easing: Easing.out(Easing.back(1.4)), useNativeDriver: native,
    }).start();
  }, []);
  return (
    <Animated.View
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** Gentle up-down float, looped (for logos and mascots). */
export function Float({ children, distance = 5, duration = 1600 }: { children: ReactNode; distance?: number; duration?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -distance] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** Pops (scale bounce + little wiggle) whenever `active` becomes true. Used for tab icons. */
export function PopWhen({ active, children }: { active: boolean; children: ReactNode }) {
  const v = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: active ? 1 : 0, useNativeDriver: native, speed: 14, bounciness: 16 }).start();
  }, [active]);
  return (
    <Animated.View
      style={{
        transform: [
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) },
          { rotate: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '-8deg', '0deg'] }) },
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** Returns [animatedStyle, shake()] for "try again" feedback. */
export function useShake() {
  const v = useRef(new Animated.Value(0)).current;
  const shake = () => {
    v.setValue(0);
    Animated.sequence(
      [10, -10, 7, -7, 3, 0].map((x) => Animated.timing(v, { toValue: x, duration: 55, useNativeDriver: native })),
    ).start();
  };
  return [{ transform: [{ translateX: v }] }, shake] as const;
}

/** A burst of stars and balloons flying out from the centre. Re-fires when `trigger` changes. */
export function Confetti({ trigger }: { trigger: number }) {
  const pieces = useRef(
    Array.from({ length: 12 }, (_, i) => ({
      v: new Animated.Value(0),
      angle: (i / 12) * Math.PI * 2 + Math.random() * 0.4,
      dist: 90 + Math.random() * 70,
      icon: (['star', 'balloon', 'heart', 'star'] as const)[i % 4],
    })),
  ).current;
  useEffect(() => {
    if (!trigger || reduceMotion) return;
    pieces.forEach((p) => p.v.setValue(0));
    Animated.stagger(15, pieces.map((p) =>
      Animated.timing(p.v, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: native }),
    )).start();
  }, [trigger]);
  if (!trigger) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '40%', alignItems: 'center' }}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            opacity: p.v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(p.angle) * p.dist] }) },
              { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(p.angle) * p.dist - 40] }) },
              { scale: p.v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.2, 0.8] }) },
              { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${i % 2 ? 200 : -200}deg`] }) },
            ],
          }}
        >
          <KidIcon name={p.icon} size={28} />
        </Animated.View>
      ))}
    </View>
  );
}

/** Three bouncing crayon dots. */
export function BouncingDots() {
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.stagger(140, dots.map((d) =>
      Animated.sequence([
        Animated.timing(d, { toValue: 1, duration: 260, useNativeDriver: native }),
        Animated.timing(d, { toValue: 0, duration: 260, useNativeDriver: native }),
      ]),
    )));
    loop.start();
    return () => loop.stop();
  }, []);
  const c = ['#FF5A4E', '#FFB400', '#2FA4FF'];
  return (
    <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', paddingVertical: 40 }} accessibilityLabel="Loading">
      {dots.map((d, i) => (
        <Animated.View key={i} style={{
          width: 14, height: 14, borderRadius: 7, backgroundColor: c[i],
          transform: [{ translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) }],
        }} />
      ))}
    </View>
  );
}
