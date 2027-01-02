import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlertKind, type Alert } from '../host/ai/agent-alert';
import { FACE_WAIT_MS, pageAlerts, type Bridge, type PageAlertsDeps } from './alerts';

const FACE = 'data:image/png;base64,AAAA';
const finished: Alert = { kind: AlertKind.Finished, chat: 'c1', title: 'Ada finished', text: 'shop' };
const asking: Alert = { kind: AlertKind.Permission, chat: 'c1', title: 'Ada needs permission to edit a file', text: 'shop' };

enum Via {
  Browser,
  Shell
}

function page(portrait: PageAlertsDeps['portrait'], via = Via.Browser) {
  const shown: unknown[] = [];
  const closed: string[] = [];
  const bridge: Bridge = { show: async (alert) => void shown.push(alert), clear: (chat) => void closed.push(chat), onOpen: () => undefined };
  const alerts = pageAlerts({
    ...(via === Via.Shell && { bridge }),
    portrait,
    permission: () => 'granted',
    request: async () => 'granted',
    create: (title, options) => (shown.push({ title, ...options }), { onclick: null, close: () => void closed.push(title) }),
    looking: () => false,
    focus: () => undefined,
    open: () => undefined
  });

  return { alerts, shown, closed };
}

describe('a notification with a face', () => {
  afterEach(() => void vi.useRealTimers());

  it('shows the title, the body and the face in the browser', async () => {
    const { alerts, shown } = page(async () => FACE);

    await alerts.show(finished);

    expect(shown).toEqual([{ title: 'Ada finished', body: 'shop', tag: 'finished-c1', icon: FACE }]);
  });

  it('hands the face to the shell', async () => {
    const { alerts, shown } = page(async () => FACE, Via.Shell);

    await alerts.show(finished);

    expect(shown).toEqual([{ ...finished, face: FACE }]);
  });

  it('goes out without a face when there is none or drawing fails', async () => {
    for (const portrait of [async () => null, async () => Promise.reject(new Error('no canvas'))]) {
      const { alerts, shown } = page(portrait, Via.Shell);

      await alerts.show(finished);

      expect(shown).toEqual([finished]);
    }
  });

  it('does not wait for a slow drawing', async () => {
    vi.useFakeTimers();
    const { alerts, shown } = page(() => new Promise(() => undefined), Via.Shell);

    const showing = alerts.show(finished);
    await vi.advanceTimersByTimeAsync(FACE_WAIT_MS);
    await showing;

    expect(shown).toEqual([finished]);
  });

  it('never shows a request answered while the face was being drawn', async () => {
    const { alerts, shown } = page(async () => FACE, Via.Shell);

    const showing = alerts.show(asking);
    alerts.clear('c1');
    await showing;

    expect(shown).toEqual([]);
  });

  it('still shows a finished turn cleared in the same breath', async () => {
    const { alerts, shown } = page(async () => FACE, Via.Shell);

    const showing = alerts.show(finished);
    alerts.clear('c1');
    await showing;

    expect(shown).toHaveLength(1);
  });
});
