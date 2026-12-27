import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
import { colourOf } from '@feega/live-edit/token-colour';
import { keyOf } from '../host/figma-view';

export type NewStyles = { keys: string[]; closest: { name: string; figma: string; mine: string }[] };

const ASKED_KINDS = new Set([Kind.Color, Kind.Font]);
const CHANNELS = [1, 3, 5];

const channelsOf = (hex: string): number[] => CHANNELS.map((at) => parseInt(hex.slice(at, at + 2), 16));

const distance = (a: string, b: string): number => {
  const [x, y] = [channelsOf(a), channelsOf(b)];

  return x.reduce((sum, value, at) => sum + (value - y[at]) ** 2, 0);
};

const mineIn = (rows: DiffRow[]): string[] => rows.flatMap((row) => (row.kind === Kind.Color && row.code ? [colourOf(row.code)] : [])).filter((hex): hex is string => hex !== null);

export function newStylesOf(rows: DiffRow[]): NewStyles | null {
  const fresh = rows.filter((row) => row.action === DiffAction.Add && ASKED_KINDS.has(row.kind));
  if (fresh.length === 0) {
    return null;
  }
  const mine = mineIn(rows);
  const closest = fresh.flatMap((row) => {
    const figma = row.kind === Kind.Color ? colourOf(row.figma) : null;
    const near = figma ? mine.toSorted((a, b) => distance(figma, a) - distance(figma, b))[0] : undefined;

    return figma && near ? [{ name: row.name, figma, mine: near }] : [];
  });

  return { keys: fresh.map(keyOf), closest };
}
