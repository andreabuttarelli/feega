import type { ChoiceOption } from '../../../../packages/swipe-model/src';
import type { ChoiceStep } from './choices.svelte';

type Palette = { id: string; label: string; ground: string; ink: string; accent: string };

const PALETTES: Palette[] = [
  { id: 'night', label: 'night, orange accent', ground: '#111111', ink: '#f5f5f5', accent: '#ff5100' },
  { id: 'paper', label: 'paper, blue accent', ground: '#f4f1ea', ink: '#141414', accent: '#1f5eff' },
  { id: 'soft', label: 'soft grey, calm', ground: '#d9dde3', ink: '#1b1f27', accent: '#4a5568' }
];

const LAYOUT_LABELS = ['one big headline', 'headline and three cards', 'headline and a picture'];

const picture = (look: Palette): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${look.ground}"/><rect x="36" y="44" width="220" height="28" rx="6" fill="${look.ink}"/><rect x="36" y="86" width="150" height="12" rx="6" fill="${look.ink}" opacity=".5"/><rect x="36" y="120" width="104" height="34" rx="17" fill="${look.accent}"/><rect x="36" y="188" width="96" height="72" rx="10" fill="${look.ink}" opacity=".12"/><rect x="146" y="188" width="96" height="72" rx="10" fill="${look.ink}" opacity=".12"/><rect x="256" y="188" width="96" height="72" rx="10" fill="${look.ink}" opacity=".12"/></svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const looks = (): ChoiceOption[] => PALETTES.map((look) => ({ id: look.id, label: look.label, picture: picture(look) }));

const layouts = (): ChoiceOption[] => LAYOUT_LABELS.map((label, at) => ({ id: `layout-${at}`, label, picture: picture(PALETTES[at]) }));

export const stubSteps = (): ChoiceStep[] => [
  { question: 'which look?', options: looks() },
  { question: 'which layout?', options: layouts() }
];
