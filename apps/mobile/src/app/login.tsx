import { Redirect } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { FadeInUp, Float } from '../components/anim';
import { KidIcon } from '../components/KidIcon';
import { LogoMark } from '../components/Logo';
import { Button, ErrorText, Field } from '../components/ui';
import { useAuth } from '../lib/auth';
import { colors, fonts } from '../theme';

export default function Login() {
  const { session, signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (session) return <Redirect href="/" />;

  async function submit() {
    setErr(null); setInfo(null);
    if (!email.includes('@')) { setErr('Enter your email address.'); return; }
    if (mode === 'forgot') {
      setBusy(true);
      const e = await resetPassword(email);
      setBusy(false);
      if (e) setErr(e);
      else setInfo('If that email has an account, a reset link is on its way. Open it, choose a new password, then sign in here.');
      return;
    }
    if (password.length < 8) { setErr('Passwords are at least 8 characters.'); return; }
    setBusy(true);
    const e = mode === 'in' ? await signIn(email, password) : await signUp(email, password);
    setBusy(false);
    if (e) setErr(e);
    else if (mode === 'up') setInfo('Account created! If asked, confirm your email, then sign in.');
  }

  return (
    <KeyboardAvoidingView style={st.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* playful background: clouds and floating toys */}
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Circle cx="15%" cy="12%" r={30} fill="#fff" opacity={0.35} />
        <Circle cx="25%" cy="10%" r={22} fill="#fff" opacity={0.35} />
        <Circle cx="85%" cy="22%" r={26} fill="#fff" opacity={0.3} />
        <Circle cx="92%" cy="20%" r={18} fill="#fff" opacity={0.3} />
        <Path d="M0 760 Q 200 700 400 760 T 800 760 V 2000 H 0 Z" fill="#FFE08A" />
      </Svg>
      <View style={[st.toy, { top: '8%', right: '10%' }]}><Float distance={10} duration={2000}><KidIcon name="balloon" size={52} /></Float></View>
      <View style={[st.toy, { top: '30%', left: '6%' }]}><Float distance={6} duration={1700}><KidIcon name="star" size={36} /></Float></View>
      <View style={[st.toy, { top: '26%', right: '6%' }]}><Float distance={8} duration={2300}><KidIcon name="blocks" size={40} /></Float></View>

      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }} keyboardShouldPersistTaps="handled">
        <FadeInUp style={st.hero}>
          <Float distance={6}><LogoMark size={120} /></Float>
          <Text style={st.brand}>LittleSteps</Text>
          <Text style={st.tag}>Big days for little learners, shared safely with family.</Text>
        </FadeInUp>
        <FadeInUp index={2} style={st.card}>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          {mode !== 'forgot' ? (
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'in' ? 'password' : 'new-password'} />
          ) : null}
          <ErrorText error={err} />
          {info ? <Text style={{ color: colors.leafDark, marginTop: 8, fontFamily: fonts.bodyBold }}>{info}</Text> : null}
          <Button label={mode === 'in' ? "Let's go!" : mode === 'up' ? 'Create my account' : 'Send reset link'} onPress={submit} loading={busy} />
          {mode === 'in' ? (
            <Pressable onPress={() => { setMode('forgot'); setErr(null); setInfo(null); }} style={{ paddingTop: 12 }} accessibilityRole="button">
              <Text style={{ textAlign: 'center', color: colors.muted, fontFamily: fonts.label, fontSize: 14 }}>Forgot your password?</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(null); setInfo(null); }} style={{ padding: 14 }} accessibilityRole="button">
            <Text style={{ textAlign: 'center', color: colors.plum, fontFamily: fonts.heading, fontSize: 15 }}>
              {mode === 'in' ? 'Invited by your school? Create your account' : 'Back to sign in'}
            </Text>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
            <KidIcon name="shield" size={18} />
            <Text style={{ color: colors.muted, fontFamily: fonts.body, fontSize: 12 }}>Private & invite-only. Photos are never public.</Text>
          </View>
        </FadeInUp>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.sun },
  toy: { position: 'absolute' },
  hero: { alignItems: 'center', marginBottom: 20 },
  brand: { fontSize: 44, lineHeight: 52, fontFamily: fonts.display, color: colors.ink, marginTop: 12 },
  tag: { fontSize: 16, color: colors.ink, fontFamily: fonts.body, textAlign: 'center', maxWidth: 300 },
  card: { backgroundColor: '#fff', borderRadius: 30, padding: 20, borderBottomWidth: 6, borderBottomColor: colors.sunDark },
});
