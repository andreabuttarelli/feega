import { LayoutChoice, SettingKey, type Settings } from '../settings';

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

export const CHAT_DEFAULT_PX = 560;
export const CHAT_MIN_PX = 300;
export const CHAT_MAX_PX = 1600;
export const CHAT_DOCK_SHARE = 0.37;
export const CHAT_SHELL_SHARE = 0.6;
export const CHAT_SLIM_PX = 340;
export const CHAT_EDIT_PX = 320;

export const clampChat = (px: number): number => Math.min(CHAT_MAX_PX, Math.max(CHAT_MIN_PX, Math.round(px)));
export const dockedWidth = (shellPx: number): number => clampChat(shellPx * CHAT_DOCK_SHARE);
export const plannedWidth = (planned: number, shellPx: number): number => (planned === CHAT_DEFAULT_PX ? dockedWidth(shellPx) : planned);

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
