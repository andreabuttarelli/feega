import { isTrail, type Trails } from './trails';

export type LegView = { chat: string; project?: string };

export enum OneChatMode {
  On = 'on',
  Off = 'off'
}

export const legOf = (trails: Trails, id: string, mode: OneChatMode = OneChatMode.On): LegView => {
  if (mode === OneChatMode.Off || !isTrail(id)) {
    return { chat: id };
  }

  const trail = trails.of(id);
  if (!trail || trail.legs.length === 0) {
    return { chat: id };
  }

  const last = trail.legs[trail.legs.length - 1];

  return { chat: last.chat, project: last.project };
};

export const linkTarget = (trails: Trails, id: string, mode: OneChatMode = OneChatMode.On): string => {
  if (mode === OneChatMode.Off || isTrail(id)) {
    return id;
  }

  return trails.holding(id)?.id ?? id;
};

export const modeOf = (enabled: boolean): OneChatMode => (enabled ? OneChatMode.On : OneChatMode.Off);
