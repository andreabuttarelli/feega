import { LayoutChoice, SettingKey, type Settings } from '../settings';
import { CHAT_DEFAULT_PX, CHAT_DOCK_SHARE, CHAT_EDIT_PX, CHAT_MAX_PX, CHAT_MIN_PX, CHAT_SHELL_SHARE, CHAT_SLIM_PX, clampChat, dockedWidth, plannedWidth } from '../../../packages/desktop-ui/src/shell';

export { CHAT_DEFAULT_PX, CHAT_DOCK_SHARE, CHAT_EDIT_PX, CHAT_MAX_PX, CHAT_MIN_PX, CHAT_SHELL_SHARE, CHAT_SLIM_PX, clampChat, dockedWidth, plannedWidth };

export enum SideTab {
  Designs = 'designs',
  Page = 'page',
  Map = 'flows',
  Boards = 'boards',
  DesignSystem = 'design system',
  Data = 'data',
  Document = 'document',
  Changes = 'changes',
  Compare = 'compare',
  Studio = 'studio',
  Plugin = 'plugin'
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

const WIDTH_KEY = 'feega.chat.width';

export const savedChatWidth = (project: string): number | null => {
  try {
    const raw = localStorage.getItem(`${WIDTH_KEY}.${project}`);

    return raw === null || !Number.isFinite(Number(raw)) ? null : clampChat(Number(raw));
  } catch {
    return null;
  }
};

export const saveChatWidth = (project: string, px: number): void => {
  try {
    localStorage.setItem(`${WIDTH_KEY}.${project}`, String(px));
  } catch {
    return;
  }
};

export const bootedInChat = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.layout === LayoutChoice.Chat;

export const inChatLayout = (settings: Settings | null): boolean => (settings === null ? bootedInChat() : settings[SettingKey.Layout] === LayoutChoice.Chat);

export const skinOf = (settings: Settings | null, phone: boolean): Skin => {
  if (phone) {
    return Skin.Phone;
  }

  return inChatLayout(settings) ? Skin.Chat : Skin.Classic;
};
