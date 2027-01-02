export const APP_FLAG = '__FEEGA_APP__';

export enum WebKind {
  Ready = 'feega:ready',
  Back = 'feega:leave-project',
  Haptic = 'feega:haptic',
  Share = 'feega:share',
  Outside = 'feega:open-external',
  StatusBar = 'feega:status-bar',
  Purchase = 'feega:purchase',
  SessionEnded = 'feega:session-ended',
  LeaveAsked = 'feega:leave-asked',
  DeskSay = 'feega:desk-say'
}

export enum Haptic {
  Select = 'select',
  Save = 'save'
}

export enum StatusBar {
  Light = 'light',
  Dark = 'dark'
}

export enum Navigation {
  Inside = 'inside',
  Outside = 'outside',
  Blocked = 'blocked'
}

export type WebMessage =
  | { type: WebKind.Ready }
  | { type: WebKind.Back }
  | { type: WebKind.Haptic; style: Haptic }
  | { type: WebKind.Share; url: string }
  | { type: WebKind.Outside; url: string }
  | { type: WebKind.StatusBar; style: StatusBar }
  | { type: WebKind.Purchase }
  | { type: WebKind.SessionEnded; back: string }
  | { type: WebKind.LeaveAsked }
  | { type: WebKind.DeskSay; text: string };

const OPEN_SCHEMES: ReadonlySet<string> = new Set(['https:', 'http:', 'mailto:', 'tel:']);
const INSIDE_SCHEMES: ReadonlySet<string> = new Set(['about:', 'data:', 'blob:']);
const WEB_SCHEMES: ReadonlySet<string> = new Set(['https:', 'http:']);
const HAPTICS: ReadonlySet<string> = new Set(Object.values(Haptic));
const BARS: ReadonlySet<string> = new Set(Object.values(StatusBar));
const KINDS: ReadonlySet<string> = new Set(Object.values(WebKind));

const BACK = /^[\w=&%.-]{1,4000}$/;

const parsedUrl = (text: unknown): URL | null => {
  try {
    return typeof text === 'string' ? new URL(text) : null;
  } catch {
    return null;
  }
};

const openable = (text: unknown): text is string => {
  const url = parsedUrl(text);

  return url !== null && OPEN_SCHEMES.has(url.protocol);
};

export function parseWebMessage(raw: string): WebMessage | null {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!data || typeof data !== 'object' || typeof data.type !== 'string' || !KINDS.has(data.type)) {
    return null;
  }

  switch (data.type as WebKind) {
    case WebKind.Ready:
      return { type: WebKind.Ready };
    case WebKind.Back:
      return { type: WebKind.Back };
    case WebKind.Purchase:
      return { type: WebKind.Purchase };
    case WebKind.LeaveAsked:
      return { type: WebKind.LeaveAsked };
    case WebKind.DeskSay:
      return typeof data.text === 'string' ? { type: WebKind.DeskSay, text: data.text } : null;
    case WebKind.Haptic:
      return typeof data.style === 'string' && HAPTICS.has(data.style) ? { type: WebKind.Haptic, style: data.style as Haptic } : null;
    case WebKind.SessionEnded:
      return typeof data.back === 'string' && BACK.test(data.back) ? { type: WebKind.SessionEnded, back: data.back } : null;
    case WebKind.StatusBar:
      return typeof data.style === 'string' && BARS.has(data.style) ? { type: WebKind.StatusBar, style: data.style as StatusBar } : null;
    case WebKind.Share:
      return openable(data.url) ? { type: WebKind.Share, url: data.url } : null;
    case WebKind.Outside:
      return openable(data.url) ? { type: WebKind.Outside, url: data.url } : null;
  }
}

export function trustedSender(pageUrl: string, allowed: readonly string[]): boolean {
  const url = parsedUrl(pageUrl);

  return url !== null && WEB_SCHEMES.has(url.protocol) && allowed.includes(url.origin);
}

export function navigationOf(target: string, allowed: readonly string[]): Navigation {
  const url = parsedUrl(target);
  if (!url) {
    return Navigation.Blocked;
  }

  if (INSIDE_SCHEMES.has(url.protocol) || allowed.includes(url.origin)) {
    return Navigation.Inside;
  }

  return OPEN_SCHEMES.has(url.protocol) ? Navigation.Outside : Navigation.Blocked;
}

const NO_ZOOM = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
const NO_BOUNCE = 'html,body{overscroll-behavior:none;-webkit-text-size-adjust:100%}';

export enum AppDesk {
  Own = 'own',
  Remote = 'remote'
}

export const DESK_HEAR = 'feegaDeskHear';

const DESK_SAYS: ReadonlySet<string> = new Set(['desk-watch', 'desk-act', 'feego-face-set', 'swipes-list', 'swipes-run', 'swipes-reply', 'inbox-mark']);
const DESK_HEARS: ReadonlySet<string> = new Set(['desk-state', 'message-refused', 'subagents', 'swipes', 'swipes-outcome']);

export const deskSays = (kind: unknown): boolean => typeof kind === 'string' && (kind.startsWith('ai-') || DESK_SAYS.has(kind));

export const deskHears = (kind: unknown): boolean => typeof kind === 'string' && (kind.startsWith('ai-') || DESK_HEARS.has(kind));

export const deskHearScript = (text: string): string => `window.${DESK_HEAR} && window.${DESK_HEAR}(${JSON.stringify(text)}); true;`;

export const appFlagScript = (desk: AppDesk = AppDesk.Own): string => `
window.${APP_FLAG} = { platform: 'ios', desk: ${desk === AppDesk.Remote} };
(function () {
  var fit = function () {
    var meta = document.querySelector('meta[name=viewport]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      (document.head || document.documentElement).appendChild(meta);
    }
    meta.content = '${NO_ZOOM}';
    if (!document.getElementById('feega-app-style')) {
      var style = document.createElement('style');
      style.id = 'feega-app-style';
      style.textContent = '${NO_BOUNCE}';
      (document.head || document.documentElement).appendChild(style);
    }
  };
  fit();
  document.addEventListener('DOMContentLoaded', fit);
})();
true;
`;

export const OPEN_CHAT = 'feegaOpenChat';

export const openChatScript = (chat: string): string => `window.${OPEN_CHAT} && window.${OPEN_CHAT}(${JSON.stringify(chat)}); true;`;

export const FROM_CHAT = 'feegaFromChat';

export const fromChatScript = (chat: string): string => `window.${FROM_CHAT} && window.${FROM_CHAT}(${JSON.stringify(chat)}); true;`;

export const ASK_LEAVE_SCRIPT = `window.feegaAskLeave ? window.feegaAskLeave() : window.ReactNativeWebView.postMessage(JSON.stringify({ type: '${WebKind.Back}' })); true;`;
