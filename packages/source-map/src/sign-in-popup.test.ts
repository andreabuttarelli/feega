import { describe, expect, it, vi } from 'vitest';
import { POPUP_NAME, watchSignIn } from './sign-in-popup.js';

function fakeWindow(href: string, name = '') {
  const navigation = new EventTarget();
  const channel = new EventTarget() as EventTarget & { postMessage: (data: unknown) => void };
  const sent: unknown[] = [];
  channel.postMessage = (data) => void sent.push(data);
  const win = {
    name,
    location: new URL(href) as unknown as Location & { reload: () => void },
    navigation,
    open: vi.fn(),
    close: vi.fn(),
    setTimeout: (run: () => void) => run(),
    BroadcastChannel: function () { return channel; }
  };
  win.location.reload = vi.fn();
  return { win, navigation, channel, sent };
}

function navigate(navigation: EventTarget, url: string) {
  const event = Object.assign(new Event('navigate', { cancelable: true }), { destination: { url }, canIntercept: false });
  navigation.dispatchEvent(event);
  return event;
}

describe('a sign-in started by the page', () => {
  it('opens the provider in a popup instead of leaving the preview', () => {
    const { win, navigation } = fakeWindow('http://127.0.0.1:5000/');
    watchSignIn(win);

    const event = navigate(navigation, 'https://abc.supabase.co/auth/v1/authorize?provider=github');

    expect(event.defaultPrevented).toBe(true);
    expect(win.open).toHaveBeenCalledWith('https://abc.supabase.co/auth/v1/authorize?provider=github', POPUP_NAME, expect.any(String));
  });

  it('lets navigations inside the app go on', () => {
    const { win, navigation } = fakeWindow('http://127.0.0.1:5000/');
    watchSignIn(win);

    expect(navigate(navigation, 'http://127.0.0.1:5000/settings').defaultPrevented).toBe(false);
    expect(win.open).not.toHaveBeenCalled();
  });

  it('closes the popup back on the app and reloads the preview', () => {
    const popup = fakeWindow('http://127.0.0.1:5000/#access_token=x', POPUP_NAME);
    watchSignIn(popup.win);

    expect(popup.sent).toEqual([{ signedIn: true }]);
    expect(popup.win.close).toHaveBeenCalled();

    const preview = fakeWindow('http://127.0.0.1:5000/');
    watchSignIn(preview.win);
    preview.channel.dispatchEvent(Object.assign(new Event('message'), { data: { signedIn: true } }));

    expect(preview.win.location.reload).toHaveBeenCalled();
  });
});
