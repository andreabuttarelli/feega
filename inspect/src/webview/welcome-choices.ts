import { Ground, rgbOf } from '../../../packages/boards/src/post-palette';
import { SURPRISE, type Goal } from '../welcome/welcome';

export enum Direction {
  Tiles = 'tiles',
  Rows = 'rows',
  Poster = 'poster'
}

export const LOOK_OF: Record<Direction, string> = { [Direction.Tiles]: 'orb', [Direction.Rows]: 'bloom', [Direction.Poster]: 'sun' };

export const GROUND_OF: Record<Direction | 'previews', Ground> = { [Direction.Tiles]: Ground.Dark, [Direction.Rows]: Ground.Brand, [Direction.Poster]: Ground.Dark, previews: Ground.Paper };

type Colours = { accent: string; all: string[] };

export const FEEGA_COLOURS: Colours = { accent: '#ff5100', all: ['#1f5bff'] };

const LEADING = /brand|primary|accent/i;

const valueOf = (token: string): string => token.slice(token.indexOf(' ') + 1).trim();

export function coloursIn(tokens: string[]): Colours {
  const readable = tokens.filter((token) => rgbOf(valueOf(token)));

  return { accent: valueOf(readable.find((token) => LEADING.test(token)) ?? ''), all: readable.map(valueOf) };
}

export function choiceAt(key: string, goals: Goal[]): Goal | typeof SURPRISE | null {
  const at = /^[1-9]$/.test(key) ? Number(key) : 0;

  return at === 1 ? SURPRISE : (goals[at - 2] ?? null);
}
