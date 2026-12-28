import type { Target } from './diagram-targets';

export const DOC_PARAM = 'doc';
export const BLOCK_PARAM = 'block';
export const NODE_MESSAGE = 'feega-diagram-node';

const MAX_PATH = 500;
const OUTSIDE_PROJECT = /^([/\\]|[A-Za-z]:)|(^|[/\\])\.\.([/\\]|$)/;

export type DocRequest = { path: string; block: number | null };

export function docRequestOf(search: string): DocRequest | null {
  const params = new URLSearchParams(search);
  const path = params.get(DOC_PARAM);
  if (!path || path.length > MAX_PATH || OUTSIDE_PROJECT.test(path)) {
    return null;
  }
  const block = params.get(BLOCK_PARAM);
  const index = block === null ? null : Number(block);

  return { path, block: index !== null && Number.isInteger(index) && index >= 0 ? index : null };
}

type Native = { postMessage: (text: string) => void };

type Window3 = Window & { ReactNativeWebView?: Native; webkit?: { messageHandlers?: { feega?: Native } } };

export function tellApp(target: Target, from: Window3 = window): void {
  const text = JSON.stringify({ kind: NODE_MESSAGE, target });
  from.ReactNativeWebView?.postMessage(text);
  from.webkit?.messageHandlers?.feega?.postMessage(text);
  from.parent !== from && from.parent.postMessage(text, '*');
}
