import type { DevArea } from '../lib/types';

export const AREAS: [DevArea, string][] = [
  ['language', 'Language'],
  ['numbers', 'Numbers'],
  ['motor', 'Motor skills'],
  ['social', 'Social'],
  ['creativity', 'Creativity'],
  ['behaviour', 'Behaviour'],
];

export const areaLabel = (a: DevArea) => AREAS.find(([v]) => v === a)?.[1] ?? a;
