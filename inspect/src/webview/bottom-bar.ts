import { EditorMode } from './editor-mode';

export enum BottomItem {
  DesignSwitch = 'design-switch',
  Undo = 'undo',
  Redo = 'redo',
  QuickAsk = 'quick-ask',
  Variant = 'variant',
  Runtime = 'runtime',
  Focus = 'focus',
  Comments = 'comments',
  Talk = 'talk',
  AskAgent = 'ask-agent',
  Motion = 'motion',
  Logs = 'logs'
}

const EVERY_TOOL = Object.values(BottomItem);
const CONTENT = [BottomItem.Undo, BottomItem.Redo];

const TABLE: Record<EditorMode, BottomItem[]> = {
  [EditorMode.Design]: EVERY_TOOL,
  [EditorMode.Flows]: EVERY_TOOL,
  [EditorMode.Cms]: CONTENT,
  [EditorMode.DesignSystem]: EVERY_TOOL,
  [EditorMode.Changes]: EVERY_TOOL
};

export const PAGE_VIEW_ITEMS = [BottomItem.Talk, BottomItem.AskAgent, BottomItem.DesignSwitch, BottomItem.Motion, BottomItem.Logs];

export const bottomItemsOf = (mode: EditorMode): BottomItem[] => TABLE[mode];
