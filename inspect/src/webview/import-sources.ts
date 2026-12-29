export enum ImportSource {
  Figma = 'figma',
  Penpot = 'penpot',
  Pencil = 'pencil'
}

export const SOURCE_LABEL: Record<ImportSource, string> = { [ImportSource.Figma]: 'Figma', [ImportSource.Penpot]: 'Penpot', [ImportSource.Pencil]: 'Pencil' };

export const SOURCE_HINT: Record<ImportSource, string> = {
  [ImportSource.Figma]: 'Components, variants and tokens from a Figma file',
  [ImportSource.Penpot]: 'Components and tokens from a Penpot file',
  [ImportSource.Pencil]: 'Screens, pieces and variables from a .pen file'
};

export const importSources = (penpot: boolean): ImportSource[] => (penpot ? [ImportSource.Figma, ImportSource.Penpot, ImportSource.Pencil] : [ImportSource.Figma, ImportSource.Pencil]);

export const importTitle = (source: ImportSource | null): string => (source ? `Bring in your ${SOURCE_LABEL[source]} file` : 'Bring in a design');
