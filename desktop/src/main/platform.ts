export enum GracefulStop {
  Signal = 'signal',
  Stdin = 'stdin'
}

export type Shortcuts = { settings: string; quit: string };

export type PlatformRow = {
  detached: boolean;
  windowsHide: boolean;
  graceful: GracefulStop;
  appMenu: boolean;
  shortcuts: Shortcuts;
  chrome: Record<string, unknown>;
};

export const TAB_BAR_HEIGHT = 36;
export const SOLID_BACKGROUND = '#0e0e0e';

const TRAFFIC_LIGHTS = { x: 12, y: 11 };
const TRANSPARENT = '#00000000';
const OVERLAY = { color: SOLID_BACKGROUND, symbolColor: '#ffffff', height: TAB_BAR_HEIGHT };

const overlayChrome = { titleBarStyle: 'hidden', titleBarOverlay: OVERLAY, autoHideMenuBar: true, backgroundColor: SOLID_BACKGROUND };

const DARWIN: PlatformRow = {
  detached: true,
  windowsHide: false,
  graceful: GracefulStop.Signal,
  appMenu: true,
  shortcuts: { settings: '⌘,', quit: '⌘Q' },
  chrome: { titleBarStyle: 'hiddenInset', trafficLightPosition: TRAFFIC_LIGHTS, vibrancy: 'under-window', visualEffectState: 'active', backgroundColor: TRANSPARENT }
};

const WIN32: PlatformRow = {
  detached: false,
  windowsHide: true,
  graceful: GracefulStop.Stdin,
  appMenu: false,
  shortcuts: { settings: 'Ctrl+,', quit: 'Ctrl+Q' },
  chrome: overlayChrome
};

const LINUX: PlatformRow = {
  detached: true,
  windowsHide: false,
  graceful: GracefulStop.Signal,
  appMenu: false,
  shortcuts: { settings: 'Ctrl+,', quit: 'Ctrl+Q' },
  chrome: overlayChrome
};

const ROWS: Partial<Record<string, PlatformRow>> = { darwin: DARWIN, win32: WIN32, linux: LINUX };

export const platformRow = (platform: string): PlatformRow => ROWS[platform] ?? LINUX;

export const CHAT_ROW_HEIGHT = 52;
export const CHAT_LIGHTS = { x: 9, y: 9 };

export const chatChrome = (platform: string): Record<string, unknown> =>
  platform === 'darwin' ? { trafficLightPosition: CHAT_LIGHTS } : { titleBarOverlay: { ...OVERLAY, height: CHAT_ROW_HEIGHT } };

export const CHAT_STRIP = 28;

export const CHAT_RAIL_WIDTH = 52;

export const chatTop = (platform: string, fullScreen: boolean): number => (platform === 'darwin' && !fullScreen ? CHAT_STRIP : 0);
