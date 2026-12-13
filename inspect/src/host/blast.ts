import type { Item } from '@feega/live-edit/design-system';
import { ImpactKind, type Blast, type Impact, type UsageSite } from '../messages';

const VAR = /^\s*var\(\s*(--[\w-]+)/;
const MANY = 1;

const firstPerFile = (sites: UsageSite[]): UsageSite[] => sites.filter((s, i) => sites.findIndex((o) => o.file === s.file) === i);

const BLAST: { [K in ImpactKind]: (impact: Extract<Impact, { kind: K }>) => Blast | null } = {
  [ImpactKind.Local]: () => null,
  [ImpactKind.Unknown]: () => null,
  [ImpactKind.Component]: (impact) => ({ name: impact.name, places: impact.files.length, sites: impact.files }),
  [ImpactKind.Class]: (impact) => ({ name: `.${impact.name}`, places: impact.elements, sites: impact.files }),
  [ImpactKind.Token]: (impact) => ({ name: impact.name, places: impact.places, sites: impact.files })
};

export function blastOf(impact: Impact): Blast | null {
  const blast = (BLAST[impact.kind] as (impact: Impact) => Blast | null)(impact);

  return blast && blast.places > MANY ? blast : null;
}

export const placesOf = (places: number) => `${places} place${places === 1 ? '' : 's'}`;

export const blastView = ({ name, places, sites }: Blast) => ({ label: `${name} used in ${placesOf(places)}`, sites });

export function tokenImpactOf(items: Item[], value: string): Extract<Impact, { kind: ImpactKind.Token }> | null {
  const name = value.match(VAR)?.[1];
  const item = name ? items.find((i) => i.token?.name === name) : undefined;

  return name && item ? { kind: ImpactKind.Token, name, places: item.uses.length, files: firstPerFile(item.uses.map(({ file, line }) => ({ file, line }))) } : null;
}
