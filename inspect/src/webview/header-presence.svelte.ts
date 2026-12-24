import type { Present } from '../../../packages/share-protocol/src/frame';
import type { ViewState } from '../../../packages/share-protocol/src/view';
import type { Avatar } from './avatars';

export type Jump = (target: { selection?: string; view?: ViewState }) => void;

export const presence = $state<{ peers: Present[]; me: Avatar | null; viewOnly: boolean; jump: Jump | null }>({ peers: [], me: null, viewOnly: false, jump: null });
