import { ChatSide } from '../view-places';

export const floatBar = $state<{ on: boolean; onshrink: () => void; onback: () => void }>({ on: false, onshrink: () => undefined, onback: () => undefined });

export const chatDock = $state<{ side: ChatSide; onflip: (() => void) | null }>({ side: ChatSide.Left, onflip: null });
