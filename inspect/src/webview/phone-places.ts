import { SwitchMode } from './editor-mode';

const LABEL: Partial<Record<SwitchMode, string>> = {
  [SwitchMode.DesignSystem]: 'components',
  [SwitchMode.Data]: 'data',
  [SwitchMode.Cms]: 'cms',
  [SwitchMode.Changes]: 'changes'
};

export type Place = { id: SwitchMode; label: string };

export const placesOf = (shown: SwitchMode[]): Place[] => shown.flatMap((mode) => (LABEL[mode] ? [{ id: mode, label: LABEL[mode]! }] : []));
