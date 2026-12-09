import type { Editability } from './editability';
import type { FormatInfo } from './formats';
import type { TranslationInfo } from './translations';

export enum MediaAttribute {
  Src = 'src',
  Alt = 'alt'
}

export enum Placement {
  After = 'after',
  Replace = 'replace'
}

export type Probe = { at: string; editability: Editability; hint: string | null; tag: string; text?: string; src?: string; alt?: string; choices?: string[]; translation?: TranslationInfo; format?: FormatInfo; formatHint?: string };
