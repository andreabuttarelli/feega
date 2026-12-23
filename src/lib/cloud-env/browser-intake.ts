import type { Source } from './intake';

export const PASTED_NAME = 'pasted';
const FILES_TYPE = 'Files';

type Readable = { name: string; text: () => Promise<string> };

export const sourcesOf = (files: Readable[]): Promise<Source[]> => Promise.all(files.map(async (file) => ({ name: file.name, text: await file.text() })));

export const pastedSources = (text: string): Source[] => (text.trim() ? [{ name: PASTED_NAME, text }] : []);

export const dragCarriesFiles = (types: readonly string[]): boolean => types.includes(FILES_TYPE);

export const labelOf = (sources: Source[]): string => sources.map((source) => (source.name === PASTED_NAME ? 'pasted text' : source.name)).join(', ');
