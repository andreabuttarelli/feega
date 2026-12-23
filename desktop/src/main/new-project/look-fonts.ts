export type FontRow = { package: string; weights: number[]; fallback: string };

const SANS = 'sans-serif';

const SERIF = 'serif';

const MONO = 'monospace';

export const FONTS: Record<string, FontRow> = {
  Fraunces: { package: 'fraunces', weights: [400, 500, 600, 700], fallback: SERIF },
  Geist: { package: 'geist', weights: [400, 500, 600, 700], fallback: SANS },
  'Inter Tight': { package: 'inter-tight', weights: [400, 500, 600, 700], fallback: SANS },
  Syne: { package: 'syne', weights: [400, 500, 600, 700, 800], fallback: SANS },
  'DM Sans': { package: 'dm-sans', weights: [400, 500, 600, 700], fallback: SANS },
  'Archivo Black': { package: 'archivo-black', weights: [400], fallback: SANS },
  'JetBrains Mono': { package: 'jetbrains-mono', weights: [400, 500, 600, 700], fallback: MONO }
};

export const ALLOWED_FONTS = Object.keys(FONTS);

export const nearestWeight = (family: string, wanted: number): number =>
  FONTS[family].weights.reduce((best, weight) => (Math.abs(weight - wanted) < Math.abs(best - wanted) ? weight : best));
