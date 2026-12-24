import { EditorMode } from './editor-mode';

export enum BottomItem {
  DesignSwitch = 'design-switch',
  Compare = 'compare',
  Undo = 'undo',
  Redo = 'redo',
  Talk = 'talk',
  AskAgent = 'ask-agent',
  Motion = 'motion',
  Warnings = 'warnings',
  Logs = 'logs'
}

const EVERY_TOOL = Object.values(BottomItem);
const CONTENT = [BottomItem.Undo, BottomItem.Redo];
const FLOWS = EVERY_TOOL.filter((item) => ![BottomItem.DesignSwitch, ...CONTENT, BottomItem.Motion, BottomItem.Logs].includes(item));

const TABLE: Record<EditorMode, BottomItem[]> = {
  [EditorMode.Design]: EVERY_TOOL,
  [EditorMode.Flows]: FLOWS,
  [EditorMode.Boards]: FLOWS,
  [EditorMode.Data]: FLOWS,
  [EditorMode.Cms]: CONTENT,
  [EditorMode.DesignSystem]: EVERY_TOOL,
  [EditorMode.Changes]: EVERY_TOOL,
  [EditorMode.Designs]: FLOWS
};

export const PAGE_VIEW_ITEMS = [BottomItem.Talk, BottomItem.AskAgent, BottomItem.DesignSwitch, BottomItem.Compare, BottomItem.Undo, BottomItem.Redo, BottomItem.Motion, BottomItem.Warnings, BottomItem.Logs];

export const bottomItemsOf = (mode: EditorMode): BottomItem[] => TABLE[mode];

export const BOARD_ITEMS = [BottomItem.Talk, BottomItem.AskAgent];

export type ChatNow = { open: boolean; recording: boolean };

const LEAVES_FOR_CHAT: Partial<Record<BottomItem, (chat: ChatNow) => boolean>> = {
  [BottomItem.Talk]: (chat) => chat.open && !chat.recording,
  [BottomItem.AskAgent]: (chat) => chat.open
};

export const staysBeside = (items: BottomItem[], chat: ChatNow): BottomItem[] => items.filter((item) => !LEAVES_FOR_CHAT[item]?.(chat));

export enum AskTarget {
  Chat = 'chat',
  Quick = 'quick'
}

export const askTargetOf = (chatOpen: boolean): AskTarget => (chatOpen ? AskTarget.Chat : AskTarget.Quick);
