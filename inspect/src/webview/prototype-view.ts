import { DirectionState, SourceKind, type Direction, type Prototype } from '../../../packages/boards/src/prototype';
import type { VariantsView } from '../host/page-variants';
import { ProposalState, type Proposal } from '../host/proposals/proposal';
import type { VariantUrls } from './board-view';

export enum Standing {
  Now = 'now',
  Empty = 'empty',
  Drawing = 'drawing',
  Ready = 'ready',
  Broken = 'broken',
  InProject = 'in-project',
  Discarded = 'discarded',
  Gone = 'gone'
}

export enum Asking {
  Mix = 'mix',
  Compare = 'compare'
}

export type Review = { variants: VariantsView | null; ready: Proposal[]; decided: Proposal[]; stale: Record<string, string[] | undefined> };

export type Judged = Direction & { standing: Standing; proposal: Proposal | null; live: boolean };

const ignore = () => undefined;

export type Reviewing = Review & { refused: string | null; onbring: (proposal: string) => void; onundo: (proposal: string) => void; onload: (variant: string) => void; onopen: (variant: string, route: string) => void; onask: (prompt: string) => void };

export const NO_REVIEW: Reviewing = { variants: null, ready: [], decided: [], stale: {}, refused: null, onbring: ignore, onundo: ignore, onload: ignore, onopen: ignore, onask: ignore };

const DRAWN: Record<DirectionState, Standing> = {
  [DirectionState.Empty]: Standing.Empty,
  [DirectionState.Drawing]: Standing.Drawing,
  [DirectionState.Ready]: Standing.Ready,
  [DirectionState.Broken]: Standing.Broken
};

export const STANDING_LABEL: Record<Standing, string> = {
  [Standing.Now]: 'live',
  [Standing.Empty]: 'waiting',
  [Standing.Drawing]: 'drawing…',
  [Standing.Ready]: 'ready',
  [Standing.Broken]: 'broken',
  [Standing.InProject]: 'in the project',
  [Standing.Discarded]: 'discarded',
  [Standing.Gone]: 'gone'
};

const COVERS: Partial<Record<Standing, string>> = {
  [Standing.Empty]: 'Waiting to be drawn',
  [Standing.Broken]: 'It could not be drawn',
  [Standing.Discarded]: 'Discarded',
  [Standing.Gone]: 'Its files are gone'
};

const NOT_LOADED = 'Load it to see it live';

function judge(direction: Direction, prototype: Prototype, { variants, ready, decided }: Review): Judged {
  const { source, state } = direction;
  if (direction.isNow) {
    return { ...direction, standing: Standing.Now, proposal: null, live: true };
  }
  const row = variants?.rows.find((one) => one.id === source.ref);
  if (source.kind !== SourceKind.Variant || variants === null || row) {
    return { ...direction, standing: DRAWN[state], proposal: ready.findLast((one) => one.variant === source.ref) ?? null, live: row?.url !== null };
  }
  const past = decided.findLast((one) => one.ask === prototype.id && one.variant === source.ref);
  const standing = past ? (past.state === ProposalState.Accepted ? Standing.InProject : Standing.Discarded) : Standing.Gone;

  return { ...direction, standing, proposal: past ?? null, live: standing === Standing.InProject };
}

export const judged = (prototype: Prototype, review: Review): Judged[] => prototype.directions.map((one) => judge(one, prototype, review));

export const coverOf = ({ standing, reason, live }: Judged): string | null => (standing === Standing.Broken && reason ? reason : (COVERS[standing] ?? (live ? null : NOT_LOADED)));

export function variantUrlsOf({ variants, decided }: Review, base: string | null): VariantUrls {
  const accepted = decided.filter((one) => one.state === ProposalState.Accepted).map((one) => [one.variant, base] as const);

  return Object.fromEntries([...accepted, ...(variants?.rows ?? []).map((row) => [row.id, row.url] as const)]);
}

const named = ({ name, id }: Direction): string => `"${name}" (${id})`;

const inPrototype = ({ title, id }: Prototype): string => `the prototype "${title}" (${id})`;

export const ideasPrompt = (route: string): string => `Show me a few ideas for the page ${route}, live and side by side next to the page as it is now, with feega_prototype. `;

export const mixPrompt = (prototype: Prototype, first: Direction, second: Direction, wish: string): string => `In ${inPrototype(prototype)}, add a new direction with feega_prototype that mixes ${named(first)} and ${named(second)}: ${wish.trim() || 'take the best parts of both'}. Read the files of both first and leave them as they are.`;

export const redrawPrompt = (prototype: Prototype, direction: Direction): string => `In ${inPrototype(prototype)}, draw the direction ${named(direction)} again with feega_prototype write, then ready. `;

export const buildPrompt = (prototype: Prototype, direction: Direction): string => `Build the direction ${named(direction)} of ${inPrototype(prototype)} in the project. Its drawing is listed by feega_prototype list. `;
