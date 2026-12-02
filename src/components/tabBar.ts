import { colors, fonts } from '../theme';

export const tabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.plum,
  tabBarInactiveTintColor: colors.muted,
  tabBarLabelStyle: { fontFamily: fonts.heading, fontSize: 12 },
  tabBarStyle: {
    height: 84, paddingTop: 8, paddingBottom: 18, backgroundColor: '#fff',
    borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 0,
    shadowColor: '#2B1740', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 12,
    position: 'absolute' as const,
  },
  sceneStyle: { backgroundColor: colors.bg, paddingBottom: 76 },
};
