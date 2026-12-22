import { guarded } from '../page-effects';
import { BRIDGE_READY, LOGGED_IN, LOGIN } from '../messages';
import type { TestAccount } from '../host/test-account';
import { pageUrlOf } from './app-address';

const TIMEOUT_MS = 20000;

type Timing = { timeoutMs?: number };

let counter = 0;

export function accountLogin(base: string, loginRoute: string, account: TestAccount, { timeoutMs = TIMEOUT_MS }: Timing = {}): Promise<boolean> {
  const frame = guarded(document.createElement('iframe'));
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:800px;border:0;opacity:0;pointer-events:none;z-index:-1';
  document.body.appendChild(frame);
  const id = ++counter;

  let sent = false;

  return new Promise((resolve) => {
    const finish = (worked: boolean) => (clearTimeout(giveUp), window.removeEventListener('message', heard), frame.remove(), resolve(worked));
    const giveUp = setTimeout(() => finish(false), timeoutMs);
    const heard = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) {
        return;
      }
      if (event.data?.type === BRIDGE_READY && !event.data.focus && sent) {
        String(event.data.path).startsWith(loginRoute) || finish(true);
        return;
      }
      if (event.data?.type === BRIDGE_READY && !event.data.focus) {
        sent = true;
        frame.contentWindow!.postMessage({ type: LOGIN, id, account: { email: account.email, password: account.password } }, new URL(frame.src).origin);
      }
      if (event.data?.type === LOGGED_IN && event.data.id === id) {
        finish(event.data.ok === true);
      }
    };

    window.addEventListener('message', heard);
    frame.src = pageUrlOf(loginRoute, base);
  });
}
