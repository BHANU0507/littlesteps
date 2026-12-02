/** "Crayon playground" theme tokens: the same values the mobile app uses. */
export const colors = {
  bg: '#FFF8E7', paper: '#FFFDF7', card: '#FFFFFF', soft: '#FFF1C2',
  ink: '#2B1740', muted: '#7A6A88', border: '#EADFF5',
  plum: '#6C3FC5', plumDark: '#4E2A99',
  sun: '#FFB400', sunDark: '#D99100',
  tomato: '#FF5A4E', tomatoDark: '#D63E33',
  sky: '#2FA4FF', skyDark: '#1A7FD1',
  leaf: '#2BB673', leafDark: '#1E8C57',
  pink: '#FF7EB6', pinkDark: '#D9568F',
  teal: '#14B8A6', muted2: '#E8E0EF', mutedDark: '#C9BDD6',
} as const;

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

export const kidColors = ['#FF5A4E', '#2FA4FF', '#2BB673', '#6C3FC5', '#FFB400', '#FF7EB6', '#14B8A6', '#F97316'] as const;

/** Stable colour per id (avatars). */
export const colorFor = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return kidColors[Math.abs(h) % kidColors.length]!;
};

/** School accent presets offered in settings. */
export const ACCENT_PRESETS = ['#6C3FC5', '#FFB400', '#FF5A4E', '#2FA4FF', '#2BB673', '#FF7EB6', '#14B8A6', '#F97316'] as const;

/** Dark ink on light colours, white on dark ones (WCAG relative luminance). */
export function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? colors.ink : '#ffffff';
}

/** Font family names (React Native names, as loaded by @expo-google-fonts). The web uses the CSS families. */
export const fonts = {
  display: 'Baloo2_800ExtraBold', heading: 'Baloo2_700Bold', label: 'Baloo2_600SemiBold',
  body: 'Nunito_600SemiBold', bodyBold: 'Nunito_800ExtraBold', regular: 'Nunito_400Regular',
} as const;
export const webFonts = { display: '"Baloo 2", "Nunito", system-ui, sans-serif', body: '"Nunito", system-ui, sans-serif' } as const;
