import { Redirect } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Loading } from '../components/ui';
import { useAuth } from '../lib/auth';
import { colors, fonts } from '../theme';

/** Routes the user to the right home based on their role. */
export default function Index() {
  const { session, profile, loading, signOut } = useAuth();
  if (loading) return <Loading />;
  if (!session) return <Redirect href="/login" />;
  if (!profile) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ fontSize: 20, fontFamily: fonts.heading, color: colors.ink, textAlign: 'center' }}>
          Your account isn't linked to a school yet. Please contact the school office.
        </Text>
        <Button label="Sign out" onPress={signOut} />
      </View>
    );
  }
  return <Redirect href={profile.role === 'parent' ? '/parent' : '/teacher'} />;
}
