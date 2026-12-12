import { Fix } from '../audit';

export enum Section {
  Checks = 'checks',
  Seo = 'seo'
}

export const SECTION_OF_FIX: Record<Fix, Section> = { [Fix.Seo]: Section.Seo, [Fix.None]: Section.Checks };
