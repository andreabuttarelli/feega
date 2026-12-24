import { APP_FLAG, Haptic, StatusBar, WebKind } from '../../../packages/app-bridge/src/bridge';
import { SaveLine } from './phone';

type Native = { postMessage: (text: string) => void };

type Inside = { [APP_FLAG]?: unknown; ReactNativeWebView?: Native };

export type App = {
  ready: () => void;
  haptic: (style: Haptic) => void;
  share: (url: string) => void;
  outside: (url: string) => void;
  statusBar: (style: StatusBar) => void;
  purchase: () => void;
  sessionEnded: (back: string) => void;
};

export function appOf(win: Inside): App | null {
  const native = win.ReactNativeWebView;
  if (!native || !win[APP_FLAG]) {
    return null;
  }

  const say = (message: object) => native.postMessage(JSON.stringify(message));

  return {
    ready: () => say({ type: WebKind.Ready }),
    haptic: (style) => say({ type: WebKind.Haptic, style }),
    share: (url) => say({ type: WebKind.Share, url }),
    outside: (url) => say({ type: WebKind.Outside, url }),
    statusBar: (style) => say({ type: WebKind.StatusBar, style }),
    purchase: () => say({ type: WebKind.Purchase }),
    sessionEnded: (back) => say({ type: WebKind.SessionEnded, back })
  };
}

export const app: App | null = typeof window === 'undefined' ? null : appOf(window as unknown as Inside);

export function buyVia(inApp: App | null, url: string, open: (url: string) => void): void {
  if (inApp) {
    inApp.purchase();
    return;
  }

  open(url);
}

const RGB = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/;
const LIGHT_ABOVE = 140;

export function barOf(background: string): StatusBar {
  const found = RGB.exec(background);
  if (!found) {
    return StatusBar.Light;
  }

  const [red, green, blue] = [Number(found[1]), Number(found[2]), Number(found[3])];

  return 0.299 * red + 0.587 * green + 0.114 * blue > LIGHT_ABOVE ? StatusBar.Dark : StatusBar.Light;
}

export const savedEdge = (before: SaveLine | string, after: SaveLine | string): boolean => before === SaveLine.Saving && after === SaveLine.Saved;
