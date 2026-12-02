import type { IconName } from '../../components/KidIcon';
import type { Game } from '../../lib/types';

export type Prompt =
  | { kind: 'letter'; letter: string }
  | { kind: 'count'; n: number }
  | { kind: 'color'; hex: string }
  | { kind: 'shape'; shape: 'circle' | 'square' | 'triangle' | 'star' };

export interface Round { question: string; prompt: Prompt; answer: string; options: string[] }

export const GAMES: { id: Game; title: string; color: string; blurb: string; icon: IconName }[] = [
  { id: 'letters', title: 'Letters', color: '#FF5A4E', blurb: 'Match a letter to a word', icon: 'book' },
  { id: 'counting', title: 'Counting', color: '#2FA4FF', blurb: 'Count the balloons', icon: 'balloon' },
  { id: 'colors', title: 'Colours', color: '#2BB673', blurb: 'Name the colour', icon: 'palette' },
  { id: 'shapes', title: 'Shapes', color: '#6C3FC5', blurb: 'Name the shape', icon: 'star' },
];

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const shuffle = <T,>(a: T[]) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const distractors = <T,>(all: T[], answer: T, n = 2) => shuffle(all.filter((x) => x !== answer)).slice(0, n);

const WORDS: [string, string][] = [
  ['A', 'Apple'], ['B', 'Ball'], ['C', 'Cat'], ['D', 'Dog'], ['E', 'Egg'], ['F', 'Fish'], ['G', 'Goat'],
  ['H', 'Hat'], ['I', 'Igloo'], ['J', 'Jam'], ['K', 'Kite'], ['L', 'Lion'], ['M', 'Moon'], ['N', 'Nest'],
  ['O', 'Owl'], ['P', 'Pig'], ['Q', 'Queen'], ['R', 'Rain'], ['S', 'Sun'], ['T', 'Tree'], ['U', 'Umbrella'],
  ['V', 'Van'], ['W', 'Whale'], ['X', 'Xylophone'], ['Y', 'Yo-yo'], ['Z', 'Zebra'],
];
const COLORS: [string, string][] = [
  ['Red', '#FF3B30'], ['Blue', '#1E6BFF'], ['Green', '#22A85A'], ['Yellow', '#FFD000'],
  ['Purple', '#8B3FD9'], ['Orange', '#FF8A00'], ['Pink', '#FF7EB6'], ['Brown', '#8B5A2B'],
];
const SHAPES = ['circle', 'square', 'triangle', 'star'] as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function nextRound(game: Game, level = 1): Round {
  switch (game) {
    case 'letters': {
      const [letter, word] = pick(WORDS);
      return {
        question: 'Which word starts with',
        prompt: { kind: 'letter', letter },
        answer: word,
        options: shuffle([word, ...distractors(WORDS, WORDS.find((w) => w[0] === letter)!).map((w) => w[1])]),
      };
    }
    case 'counting': {
      const max = level >= 3 ? 10 : 6;
      const n = 1 + Math.floor(Math.random() * max);
      const nums = Array.from({ length: max }, (_, i) => i + 1);
      return {
        question: 'How many balloons?',
        prompt: { kind: 'count', n },
        answer: String(n),
        options: shuffle([n, ...distractors(nums, n)]).map(String),
      };
    }
    case 'colors': {
      const c = pick(COLORS);
      return {
        question: 'What colour is this?',
        prompt: { kind: 'color', hex: c[1] },
        answer: c[0],
        options: shuffle([c[0], ...distractors(COLORS, c).map((x) => x[0])]),
      };
    }
    case 'shapes': {
      const sh = pick([...SHAPES]);
      return {
        question: 'Name this shape',
        prompt: { kind: 'shape', shape: sh },
        answer: cap(sh),
        options: shuffle([sh, ...distractors([...SHAPES], sh)]).map(cap),
      };
    }
  }
}
