/** "Crayon playground" theme: warm cream paper, chunky sticker cards, crayon-box accents. */
export const colors = {
  bg: '#FFF8E7',
  paper: '#FFFDF7',
  card: '#FFFFFF',
  soft: '#FFF1C2',
  ink: '#2B1740',
  muted: '#7A6A88',
  border: '#EADFF5',
  plum: '#6C3FC5',
  plumDark: '#4E2A99',
  sun: '#FFB400',
  sunDark: '#D99100',
  tomato: '#FF5A4E',
  tomatoDark: '#D63E33',
  sky: '#2FA4FF',
  skyDark: '#1A7FD1',
  leaf: '#2BB673',
  leafDark: '#1E8C57',
  pink: '#FF7EB6',
  pinkDark: '#D9568F',
  teal: '#14B8A6',
  muted2: '#E8E0EF',
  mutedDark: '#C9BDD6',
};

export type Tone = 'plum' | 'sun' | 'tomato' | 'sky' | 'leaf' | 'pink' | 'muted';
export const tones: Record<Tone, { bg: string; edge: string; text: string }> = {
  plum: { bg: colors.plum, edge: colors.plumDark, text: '#fff' },
  sun: { bg: colors.sun, edge: colors.sunDark, text: colors.ink },
  tomato: { bg: colors.tomato, edge: colors.tomatoDark, text: '#fff' },
  sky: { bg: colors.sky, edge: colors.skyDark, text: '#fff' },
  leaf: { bg: colors.leaf, edge: colors.leafDark, text: '#fff' },
  pink: { bg: colors.pink, edge: colors.pinkDark, text: '#fff' },
  muted: { bg: colors.muted2, edge: colors.mutedDark, text: colors.ink },
};

export const fonts = {
  display: 'Baloo2_800ExtraBold',
  heading: 'Baloo2_700Bold',
  label: 'Baloo2_600SemiBold',
  body: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_800ExtraBold',
  regular: 'Nunito_400Regular',
};

export const kidColors = ['#FF5A4E', '#2FA4FF', '#2BB673', '#6C3FC5', '#FFB400', '#FF7EB6', '#14B8A6', '#F97316'];

export const colorFor = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return kidColors[Math.abs(h) % kidColors.length];
};

export const radius = { sm: 12, md: 20, lg: 28 };
