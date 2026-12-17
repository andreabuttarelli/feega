import { PITCH_SLIDE_IDS } from './pitch';

const FILES = import.meta.glob('./slides/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const PITCH_SLIDES: readonly string[] = PITCH_SLIDE_IDS.map((id) => FILES[`./slides/${id}.html`]);
