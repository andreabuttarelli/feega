export enum ImportSource {
  Figma = 'figma',
  Penpot = 'penpot'
}

export const SOURCE_LABEL: Record<ImportSource, string> = { [ImportSource.Figma]: 'Figma', [ImportSource.Penpot]: 'Penpot' };

export const SOURCE_HINT: Record<ImportSource, string> = {
  [ImportSource.Figma]: 'Components, variants and tokens from a Figma file',
  [ImportSource.Penpot]: 'Components and tokens from a Penpot file'
};

export const importSources = (penpot: boolean): ImportSource[] => (penpot ? [ImportSource.Figma, ImportSource.Penpot] : [ImportSource.Figma]);

export const importTitle = (source: ImportSource | null): string => (source ? `Bring in your ${SOURCE_LABEL[source]} file` : 'Bring in a design');
