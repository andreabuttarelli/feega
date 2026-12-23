import { SwitchMode } from './editor-mode';
import { NavTab } from './phone';

const LABEL: Partial<Record<SwitchMode, string>> = {
  [SwitchMode.DesignSystem]: 'design system',
  [SwitchMode.Data]: 'data',
  [SwitchMode.Cms]: 'cms',
  [SwitchMode.Changes]: 'changes'
};

export type Place = { id: SwitchMode; label: string };

export const placesOf = (shown: SwitchMode[]): Place[] => shown.flatMap((mode) => (LABEL[mode] ? [{ id: mode, label: LABEL[mode]! }] : []));

export const headOf = (mode: SwitchMode, name: string): string => LABEL[mode] ?? name;

export const barTabOf = (mode: SwitchMode, tab: NavTab): NavTab => (LABEL[mode] ? NavTab.More : tab);
