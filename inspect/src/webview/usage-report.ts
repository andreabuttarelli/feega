import { ToHost, WebviewUsage, type HostMessage } from '../messages';
import { errorOnce, hintOf } from '../error-hint';
import { SIZES, type Size } from './sizes';

const NON_ERROR = 'NonError';
const SCRIPT_ERROR = 'ScriptError';
const UNNAMED = 'Error';
const ERROR_NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;

enum Origin {
  Network = 'network',
  Bridge = 'bridge',
  Mount = 'mount',
  Props = 'props',
  Other = 'other'
}

const ORIGINS: [Origin, RegExp][] = [
  [Origin.Network, /fetch|network|load failed|websocket|ERR_/i],
  [Origin.Bridge, /postMessage|contentWindow|cross-origin|blocked a frame|could not be cloned/i],
  [Origin.Mount, /mount|hydrat|render/i],
  [Origin.Props, /\bprops?\b/i]
];

type Named = { name?: unknown; message?: unknown };

const nameOf = (reason: unknown): string => {
  if (reason === undefined || reason === null) {
    return SCRIPT_ERROR;
  }
  if (typeof reason !== 'object') {
    return NON_ERROR;
  }
  const name = (reason as Named).name;

  return typeof name === 'string' && ERROR_NAME.test(name) ? name : UNNAMED;
};

const originOf = (reason: unknown): Origin => {
  const message = typeof reason === 'object' && reason !== null ? String((reason as Named).message ?? '') : '';

  return ORIGINS.find(([, pattern]) => pattern.test(message))?.[0] ?? Origin.Other;
};

export const errorClassOf = (reason: unknown): string => `${nameOf(reason)}.${originOf(reason)}`;

const BREAKPOINT_FLOORS: [number, string][] = [[1536, '2xl'], [1280, 'xl'], [1024, 'lg'], [768, 'md'], [640, 'sm']];

export const breakpointOfSize = (size: Size): string => {
  const width = SIZES[size].width;
  if (width === null) {
    return size === 'full' ? 'base' : 'custom';
  }

  return BREAKPOINT_FLOORS.find(([floor]) => width >= floor)?.[1] ?? 'base';
};

export function watchErrors(send: (message: HostMessage) => unknown, target: Pick<Window, 'addEventListener'> = window) {
  const fresh = errorOnce();
  const report = (reason: unknown, filename?: string) => {
    const error_class = errorClassOf(reason);
    const error_hint = hintOf(reason, filename);
    if (!fresh(error_class, error_hint)) {
      return;
    }
    send({ kind: ToHost.Usage, event: WebviewUsage.ErrorWebview, dims: { error_class, ...(error_hint ? { error_hint } : {}), area: 'webview' } });
  };
  target.addEventListener('error', (event) => report((event as ErrorEvent).error, (event as ErrorEvent).filename));
  target.addEventListener('unhandledrejection', (event) => report((event as PromiseRejectionEvent).reason));
}
