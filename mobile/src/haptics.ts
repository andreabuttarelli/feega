import * as Haptics from 'expo-haptics';

export enum Feel {
  Select = 'select',
  Light = 'light',
  Success = 'success',
  Warning = 'warning'
}

const PLAY: Record<Feel, () => Promise<void>> = {
  [Feel.Select]: () => Haptics.selectionAsync(),
  [Feel.Light]: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  [Feel.Success]: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  [Feel.Warning]: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
};

export const feel = (kind: Feel): void => {
  try {
    PLAY[kind]().catch(() => undefined);
  } catch {
    return;
  }
};
