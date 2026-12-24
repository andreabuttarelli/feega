import { LayoutChoice, SettingKey, type Settings } from '../settings';

export enum SideTab {
  Designs = 'designs',
  Page = 'page',
  Map = 'flows',
  Boards = 'boards',
  DesignSystem = 'design system',
  Data = 'data',
  Changes = 'changes',
  Studio = 'studio'
}

export enum Skin {
  Classic = 'classic',
  Chat = 'chat',
  Phone = 'phone'
}

export enum ColumnWidth {
  Wanted = 'wanted',
  Editing = 'editing',
  Slim = 'slim'
}

export const CHAT_DEFAULT_PX = 560;
export const CHAT_MIN_PX = 300;
export const CHAT_MAX_PX = 900;
export const CHAT_SLIM_PX = 340;
export const CHAT_EDIT_PX = 320;

export const clampChat = (px: number): number => Math.min(CHAT_MAX_PX, Math.max(CHAT_MIN_PX, Math.round(px)));

export const bootedInChat = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.layout === LayoutChoice.Chat;

export const inChatLayout = (settings: Settings | null): boolean => (settings === null ? bootedInChat() : settings[SettingKey.Layout] === LayoutChoice.Chat);

export const skinOf = (settings: Settings | null, phone: boolean): Skin => {
  if (phone) {
    return Skin.Phone;
  }

  return inChatLayout(settings) ? Skin.Chat : Skin.Classic;
};
