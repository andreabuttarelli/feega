import type { Palette } from '../messages';

export type PropEnv = { palette: Palette; routes: string[]; images: string[]; previews: Record<string, string>; components: string[] };

export const EMPTY_ENV: PropEnv = { palette: { document: [], tokens: [], fonts: [], missing: [] }, routes: [], images: [], previews: {}, components: [] };
