import { guarded } from '../page-effects';
import { BRIDGE_READY, LOCATION, REST } from '../messages';
import { pageUrlOf } from './app-address';
import { Context, urlIn } from './flow-context';

const SETTLE_MS = 1200;
const TIMEOUT_MS = 15000;
const QUERY = /[?#].*$/;
const BLANK = 'about:blank';

type Timing = { settleMs?: number; timeoutMs?: number };

const HEARD = new Set([BRIDGE_READY, LOCATION]);

export function signedOutLanding(base: string, { settleMs = SETTLE_MS, timeoutMs = TIMEOUT_MS }: Timing = {}) {
  const frame = guarded(document.createElement('iframe'));
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:800px;border:0;opacity:0;pointer-events:none;z-index:-1';
  document.body.appendChild(frame);

  const land = (route: string) =>
    new Promise<string | null>((resolve) => {
      let path: string | null = null;
      let settle: ReturnType<typeof setTimeout> | undefined;
      const finish = (answer: string | null) => (clearTimeout(settle), clearTimeout(giveUp), window.removeEventListener('message', heard), (frame.src = BLANK), resolve(answer));
      const giveUp = setTimeout(() => finish(null), timeoutMs);
      const heard = (event: MessageEvent) => {
        if (event.source !== frame.contentWindow || !HEARD.has(event.data?.type) || event.data.focus) {
          return;
        }
        frame.contentWindow?.postMessage({ type: REST, on: true }, new URL(frame.src).origin);
        path = String(event.data.path ?? '/').replace(QUERY, '');
        clearTimeout(settle);
        settle = setTimeout(() => finish(path), settleMs);
      };

      window.addEventListener('message', heard);
      frame.src = urlIn(pageUrlOf(route, base), Context.SignedOut);
    });

  return { land, close: () => frame.remove() };
}
