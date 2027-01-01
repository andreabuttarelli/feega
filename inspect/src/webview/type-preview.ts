import type { TypeRow } from '@feega/live-edit/type-styles';
import type { FontFaceInfo } from '../messages';
import { paintValue } from './css-value';

export const SAMPLE_TEXT = 'The quick brown fox';

const STOPS = [100, 200, 300, 400, 500, 600, 700, 800, 900];
const REGULAR = 400;
const KEYWORDS: Record<string, number> = { normal: 400, bold: 700 };

const CSS_PROPERTIES: [keyof Pick<TypeRow, 'family' | 'weight' | 'size' | 'leading' | 'tracking'>, string][] = [
  ['family', 'font-family'],
  ['weight', 'font-weight'],
  ['size', 'font-size'],
  ['leading', 'line-height'],
  ['tracking', 'letter-spacing']
];

const LABELS: Record<string, string> = { family: 'Family', weight: 'Weight', size: 'Size', leading: 'Line height', tracking: 'Tracking' };

const firstFamily = (stack: string) => stack.split(',')[0].trim().replace(/^["']|["']$/g, '');

export const sampleStyleOf = (row: TypeRow): string => CSS_PROPERTIES.filter(([key]) => row[key]).map(([key, property]) => `${property}:${paintValue(row[key]!)}`).join(';');

export const specsOf = (row: TypeRow): { label: string; value: string }[] =>
  CSS_PROPERTIES.filter(([key]) => row[key]).map(([key]) => ({ label: LABELS[key], value: key === 'family' ? firstFamily(row.family!) : row[key]! }));

function weightsOfFace(weight: string): number[] {
  const [low, high = low] = weight.split(/\s+/).map((part) => KEYWORDS[part] ?? Number(part));
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    return [];
  }

  return low === high ? [low] : STOPS.filter((stop) => stop >= low && stop <= high);
}

export function rampOf(family: string, faces: FontFaceInfo[], rows: TypeRow[]): number[] {
  const named = family.toLowerCase();
  const loaded = faces.filter((face) => face.family.toLowerCase() === named).flatMap((face) => weightsOfFace(face.weight));
  const used = rows.filter((row) => row.family && firstFamily(row.family).toLowerCase() === named && row.weight).flatMap((row) => weightsOfFace(row.weight!));
  const weights = [...new Set(loaded.length ? loaded : used)].sort((a, b) => a - b);

  return weights.length ? weights : [REGULAR];
}
