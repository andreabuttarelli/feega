import { planScrolls, type Spot } from './scrolls';

export type Way = { x: number; y: number; w: number; h: number; tag: string; href?: string; text?: string; src?: string; fixed?: boolean; outside?: string; hash?: boolean };

export enum Goes {
  Screen = 'screen',
  Outside = 'outside',
  Stays = 'stays',
  Anchor = 'anchor'
}

export type Aim = { goes: Goes; edge: string | null; to: string | null };

export type Ring = { crop: number; x: number; y: number; w: number; h: number; way: Way; aim: Aim };

export type Crops = { tops: number[]; viewport: number; gap: number; scale: number };

export const MIN_RING = 6;

export const cropHeight = (crops: Crops) => crops.viewport * crops.scale;

export const groupHeight = (crops: Crops) => crops.tops.length * cropHeight(crops) + (crops.tops.length - 1) * crops.gap;

export function cropsOf(ways: Way[], viewport: number, pageHeight: number, scale: number, gap: number): Crops {
  const spots: Spot[] = ways.map((way) => ({ y: way.y, h: way.h }));
  const tops = planScrolls(spots, viewport, pageHeight);

  return { tops: tops.length > 0 ? tops : [0], viewport, gap, scale };
}

const holds = (crops: Crops, index: number, way: Way) => way.y >= crops.tops[index] && way.y + way.h <= crops.tops[index] + crops.viewport;

export function ringsOf(origin: { x: number; y: number }, ways: Way[], crops: Crops, aimOf: (way: Way) => Aim): Ring[] {
  const rings: Ring[] = [];

  for (const way of ways) {
    const index = crops.tops.findIndex((_, one) => holds(crops, one, way));
    if (index < 0) {
      continue;
    }
    const top = origin.y + index * (cropHeight(crops) + crops.gap);

    rings.push({ crop: index, x: origin.x + way.x * crops.scale, y: top + (way.y - crops.tops[index]) * crops.scale, w: Math.max(way.w * crops.scale, MIN_RING), h: Math.max(way.h * crops.scale, MIN_RING), way, aim: aimOf(way) });
  }

  return rings;
}
