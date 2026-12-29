import { ChatSide } from '../view-places';

export const floatBar = $state<{ on: boolean; onback: () => void }>({ on: false, onback: () => undefined });

export const chatDock = $state<{ side: ChatSide; top: number; onside: ((side: ChatSide) => void) | null }>({ side: ChatSide.Left, top: 0, onside: null });
