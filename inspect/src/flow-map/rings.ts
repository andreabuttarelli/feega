export type Way = { x: number; y: number; w: number; h: number; tag: string; href?: string; text?: string; src?: string; fixed?: boolean; outside?: string; hash?: boolean };

export enum Goes {
  Screen = 'screen',
  Outside = 'outside',
  Stays = 'stays',
  Anchor = 'anchor'
}

export type Aim = { goes: Goes; edge: string | null; to: string | null };

export type Ring = { x: number; y: number; w: number; h: number; way: Way; aim: Aim };

export const MIN_RING = 6;

export const ringsOf = (origin: { x: number; y: number }, ways: Way[], scale: number, aimOf: (way: Way) => Aim): Ring[] =>
  ways.map((way) => ({ x: origin.x + way.x * scale, y: origin.y + way.y * scale, w: Math.max(way.w * scale, MIN_RING), h: Math.max(way.h * scale, MIN_RING), way, aim: aimOf(way) }));
