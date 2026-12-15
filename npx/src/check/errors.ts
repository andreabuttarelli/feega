import type { ErrorItem } from '../../../inspect/src/webview/site-issues';

export enum PageEvent {
  PageError = 'pageerror',
  Console = 'console',
  Request = 'request'
}

export type PageEntry = { type: PageEvent; text: string; status?: number };

const KINDS: Record<PageEvent, string> = {
  [PageEvent.PageError]: 'exception',
  [PageEvent.Console]: 'console',
  [PageEvent.Request]: 'request'
};

export function errorItemsOf(entries: PageEntry[]): ErrorItem[] {
  const found = new Map<string, ErrorItem>();
  for (const { type, text, status } of entries) {
    const key = `${type}|${text}|${status}`;
    const known = found.get(key);
    if (known) {
      known.count += 1;
      continue;
    }
    found.set(key, { kind: KINDS[type], message: text, count: 1, src: null, ...(status !== undefined && { status }) });
  }

  return [...found.values()];
}
