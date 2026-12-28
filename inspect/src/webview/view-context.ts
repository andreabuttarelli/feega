import type { ViewContext } from '../messages';
import { MODES, WhereField, type SwitchMode } from './editor-mode';

export type WhereFacts = Partial<Record<WhereField, string | null | undefined>>;

export const viewContext = (mode: SwitchMode, facts: WhereFacts): ViewContext => {
  const fields = MODES[mode].where.flatMap((field) => (facts[field] ? [[field, facts[field]!]] : []));
  const broken = facts[WhereField.Diagram] ? { [WhereField.Diagram]: facts[WhereField.Diagram]! } : {};

  return { mode, ...Object.fromEntries(fields), ...broken };
};
