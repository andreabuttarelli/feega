import { LayoutChoice, SettingKey, type Settings } from '../settings';

export enum SideTab {
  Designs = 'designs',
  Page = 'page',
  Map = 'flows',
  Boards = 'boards',
  DesignSystem = 'design system',
  Data = 'data',
  Changes = 'changes',
  Studio = 'studio',
  Components = 'components',
  Library = 'library'
}

export const CANVAS_TABS: SideTab[] = [SideTab.Page, SideTab.Components, SideTab.Library];

export enum Extra {
  Boards = 'boards',
  Components = 'components',
  Bar = 'full bar'
}

export const SIDE_TABS = Object.values(SideTab);
export const EXTRAS = Object.values(Extra);

export const LEFT_PX = 264;
export const CHAT_DEFAULT_PX = 560;
export const CHAT_MIN_PX = 300;
export const CHAT_MAX_PX = 900;
export const CHAT_SLIM_PX = 340;

export const clampChat = (px: number): number => Math.min(CHAT_MAX_PX, Math.max(CHAT_MIN_PX, Math.round(px)));

export const inChatLayout = (settings: Settings | null): boolean => settings?.[SettingKey.Layout] === LayoutChoice.Chat;
