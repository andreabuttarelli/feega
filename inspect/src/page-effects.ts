export enum Verdict {
  Hold = 'hold',
  Run = 'run'
}

export enum PageEffect {
  Download = 'download',
  Dialog = 'dialog',
  Print = 'print',
  Popup = 'popup',
  Scheme = 'scheme',
  Camera = 'camera',
  Microphone = 'microphone',
  Location = 'location',
  Notification = 'notification',
  Fullscreen = 'fullscreen',
  Sound = 'sound',
  Clipboard = 'clipboard'
}

type Row = { canvas: Verdict; play: Verdict };

const HELD_ON_CANVAS: Row = { canvas: Verdict.Hold, play: Verdict.Run };

const ROWS: Record<PageEffect, Row> = {
  [PageEffect.Download]: HELD_ON_CANVAS,
  [PageEffect.Dialog]: HELD_ON_CANVAS,
  [PageEffect.Print]: HELD_ON_CANVAS,
  [PageEffect.Popup]: HELD_ON_CANVAS,
  [PageEffect.Scheme]: HELD_ON_CANVAS,
  [PageEffect.Camera]: HELD_ON_CANVAS,
  [PageEffect.Microphone]: HELD_ON_CANVAS,
  [PageEffect.Location]: HELD_ON_CANVAS,
  [PageEffect.Notification]: HELD_ON_CANVAS,
  [PageEffect.Fullscreen]: HELD_ON_CANVAS,
  [PageEffect.Sound]: HELD_ON_CANVAS,
  [PageEffect.Clipboard]: HELD_ON_CANVAS
};

export const effectRow = (effect: PageEffect): Row => ROWS[effect];

export const PLAY_FRAME_NAME = 'feega-play';
export const SIGN_IN_POPUP_NAME = 'feega-sign-in';

export const CANVAS_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

const HELD_FEATURES = ['camera', 'microphone', 'geolocation', 'fullscreen', 'clipboard-write', 'clipboard-read', 'display-capture'];

export const CANVAS_ALLOW = HELD_FEATURES.map((feature) => `${feature} 'none'`).join('; ');

export const canvasFrame = { sandbox: CANVAS_SANDBOX, allow: CANVAS_ALLOW };

const WEB_SCHEMES = new Set(['http:', 'https:', 'about:', 'blob:', 'data:', 'file:']);

const verdictOf = (effect: PageEffect, playing: boolean): Verdict => (playing ? ROWS[effect].play : ROWS[effect].canvas);

const originOf = (url: string): string | null => (URL.canParse(url) ? new URL(url).origin : null);

const isEditor = (url: string, editors: string[]): boolean => {
  const origin = originOf(url);

  return origin !== null && editors.includes(origin);
};

export function permissionVerdict({ url, editors, playing }: { url: string; editors: string[]; playing: boolean }): Verdict {
  if (isEditor(url, editors) || (URL.canParse(url) && new URL(url).protocol === 'file:')) {
    return Verdict.Run;
  }

  return verdictOf(PageEffect.Camera, playing);
}

export function popupVerdict({ referrer, frameName, editors, playing }: { referrer: string; frameName: string; editors: string[]; playing: boolean }): Verdict {
  if (frameName === SIGN_IN_POPUP_NAME || isEditor(referrer, editors)) {
    return Verdict.Run;
  }

  return verdictOf(PageEffect.Popup, playing);
}

export function schemeVerdict(url: string, playing: boolean): Verdict {
  if (!URL.canParse(url) || WEB_SCHEMES.has(new URL(url).protocol)) {
    return Verdict.Run;
  }

  return verdictOf(PageEffect.Scheme, playing);
}

export const downloadVerdict = (playing: boolean): Verdict => verdictOf(PageEffect.Download, playing);

export function guarded(frame: HTMLIFrameElement): HTMLIFrameElement {
  frame.setAttribute('sandbox', canvasFrame.sandbox);
  frame.setAttribute('allow', canvasFrame.allow);

  return frame;
}
