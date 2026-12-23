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

export const arrivedLine = (count: number): string => `${count} ${count === 1 ? 'token' : 'tokens'} came in from Figma.`;

export const BUILD_WITH_THEM = 'Build it with them';
