export enum Tone {
  Orange = 'orange',
  Blue = 'blue',
  Neutral = 'neutral'
}

const TONE_FILL: Record<Tone, string> = { [Tone.Orange]: '#ff6a1a', [Tone.Blue]: '#004dff', [Tone.Neutral]: '#8b8f99' };

const ROLE_TONE: Record<string, Tone> = { Colour: Tone.Orange, Type: Tone.Blue, Layout: Tone.Neutral };

export const toneOf = (role: string) => ROLE_TONE[role] ?? Tone.Neutral;

const EYES = [
  { cx: 14, cy: 18 },
  { cx: 26, cy: 18 }
];

const eye = ({ cx, cy }: { cx: number; cy: number }) => `<circle class="eye" cx="${cx}" cy="${cy}" r="3.6" fill="#fff"/>`;

export const avatarSvg = (tone: Tone) => `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="${TONE_FILL[tone]}"/>${EYES.map(eye).join('')}</svg>`;
