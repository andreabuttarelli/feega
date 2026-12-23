import { Kind } from '@feega/live-edit/import-kinds';

export enum Origin {
  Figma = 'figma',
  Code = 'code'
}

export enum Lead {
  Import = 'import',
  Go = 'go'
}

export enum Resume {
  Continue = 'continue',
  Surprise = 'surprise'
}

export const ORIGIN_QUESTION = 'Do you already have a design somewhere?';

export const ORIGINS: Record<Origin, { label: string; detail: string; lead: Lead }> = {
  [Origin.Figma]: { label: 'Figma', detail: 'Bring in its colours, text styles and shadows', lead: Lead.Import },
  [Origin.Code]: { label: 'Just the code', detail: 'Start from what the project has', lead: Lead.Go }
};

export type Known = { figmaTokens: boolean; team: boolean; asked: boolean };

export const originDue = ({ figmaTokens, team, asked }: Known): boolean => !figmaTokens && !team && !asked;

const NAMES: [Kind, string, string][] = [
  [Kind.Color, 'colour', 'colours'],
  [Kind.Font, 'text style', 'text styles'],
  [Kind.Radius, 'radius', 'radii'],
  [Kind.Spacing, 'spacing', 'spacings'],
  [Kind.Shadow, 'shadow', 'shadows']
];

const joined = (parts: string[]): string => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join(''));

export function arrivedLine(kinds: Kind[]): string {
  const parts = NAMES.flatMap(([kind, one, many]) => {
    const count = kinds.filter((each) => each === kind).length;

    return count > 0 ? [`${count} ${count === 1 ? one : many}`] : [];
  });

  return `${joined(parts)} came in from Figma.`;
}

export const BUILD_WITH_THEM = 'Build it with them';
