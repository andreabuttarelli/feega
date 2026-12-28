export enum ChatSide {
  Left = 'left',
  Right = 'right'
}

export enum ShellLayout {
  Phone = 'phone',
  Desktop = 'desktop'
}

export enum Pointer {
  Fine = 'fine',
  Coarse = 'coarse'
}

export const PHONE_MAX_PX = 600;
export const PHONE_SIDEWAYS_MAX_HEIGHT_PX = 500;

export const CHAT_DEFAULT_PX = 560;
export const CHAT_MIN_PX = 300;
export const CHAT_MAX_PX = 1600;
export const CHAT_DOCK_SHARE = 0.37;
export const CHAT_SHELL_SHARE = 0.6;
export const CHAT_SLIM_PX = 340;
export const CHAT_EDIT_PX = 320;
export const MIN_VIEW_PX = 240;

export const SHELL_TOKENS = {
  bg: '#080808',
  panel: '#141414',
  stage: '#161616',
  card: '#1c1c1c',
  hover: '#262626',
  raised: '#2a2a2a',
  press: '#333',
  warm: '#ff5100',
  warmHover: '#ff6a26',
  accent: '#1f5eff',
  text: '#f1efe9',
  text2: '#b9b4aa',
  text3: '#8b877f',
  gap: 8,
  pad: 12,
  paneRadius: 22,
  tabRadius: 16,
  tabHeight: 44,
  stripHeight: 52,
  headHeight: 52,
  icon: 16
} as const;

export type Viewport = { width: number; height: number; pointer: Pointer };

export const shellLayoutOf = ({ width, height, pointer }: Viewport): ShellLayout => {
  if (width <= 0) {
    return ShellLayout.Desktop;
  }

  if (width <= PHONE_MAX_PX) {
    return ShellLayout.Phone;
  }

  return pointer === Pointer.Coarse && height <= PHONE_SIDEWAYS_MAX_HEIGHT_PX ? ShellLayout.Phone : ShellLayout.Desktop;
};

export const clampChat = (px: number): number => Math.min(CHAT_MAX_PX, Math.max(CHAT_MIN_PX, Math.round(px)));

export const dockedWidth = (shellPx: number): number => clampChat(shellPx * CHAT_DOCK_SHARE);

export const plannedWidth = (planned: number, shellPx: number): number => (planned === CHAT_DEFAULT_PX ? dockedWidth(shellPx) : planned);

export const chatWidthFor = (shellPx: number, dragged: number | null): number => {
  const cap = Math.max(CHAT_MIN_PX, Math.min(Math.floor(shellPx * CHAT_SHELL_SHARE), shellPx - MIN_VIEW_PX - SHELL_TOKENS.gap * 3));
  const wanted = dragged ?? dockedWidth(shellPx);

  return Math.min(clampChat(wanted), cap);
};
