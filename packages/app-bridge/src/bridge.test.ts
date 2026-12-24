import { describe, expect, it } from 'vitest';
import { APP_FLAG, ASK_LEAVE_SCRIPT, Haptic, Navigation, StatusBar, WebKind, appFlagScript, navigationOf, parseWebMessage, trustedSender } from './bridge';

const ALLOWED = ['https://oh.feega.app', 'https://abcdefghij.feega.cloud'];

describe('messages from the editor', () => {
  it('reads each kind with its fields', () => {
    expect(parseWebMessage('{"type":"feega:ready"}')).toEqual({ type: WebKind.Ready });
    expect(parseWebMessage('{"type":"feega:leave-project"}')).toEqual({ type: WebKind.Back });
    expect(parseWebMessage('{"type":"feega:haptic","style":"save"}')).toEqual({ type: WebKind.Haptic, style: Haptic.Save });
    expect(parseWebMessage('{"type":"feega:share","url":"https://oh.feega.app/s/abc"}')).toEqual({ type: WebKind.Share, url: 'https://oh.feega.app/s/abc' });
    expect(parseWebMessage('{"type":"feega:open-external","url":"https://docs.feega.app/x"}')).toEqual({ type: WebKind.Outside, url: 'https://docs.feega.app/x' });
    expect(parseWebMessage('{"type":"feega:status-bar","style":"dark"}')).toEqual({ type: WebKind.StatusBar, style: StatusBar.Dark });
    expect(parseWebMessage('{"type":"feega:purchase"}')).toEqual({ type: WebKind.Purchase });
    expect(parseWebMessage('{"type":"feega:leave-asked"}')).toEqual({ type: WebKind.LeaveAsked });
    expect(ASK_LEAVE_SCRIPT).toContain('window.feegaAskLeave() : window.ReactNativeWebView.postMessage(JSON.stringify({ type: \'feega:leave-project\' }))');
  });

  it('drops anything it does not know or that is badly shaped', () => {
    for (const raw of ['', 'nope', '[]', '{"type":"feega:haptic","style":"boom"}', '{"type":"feega:share"}', '{"type":"feega:open-external","url":"javascript:alert(1)"}', '{"type":"other"}', '{"type":"feega:status-bar","style":3}']) {
      expect(parseWebMessage(raw)).toBeNull();
    }
  });
});

describe('who may talk to the app', () => {
  it('trusts only our own origins', () => {
    expect(trustedSender('https://abcdefghij.feega.cloud/page', ALLOWED)).toBe(true);
    expect(trustedSender('https://oh.feega.app/app', ALLOWED)).toBe(true);
    expect(trustedSender('https://evil.example/', ALLOWED)).toBe(false);
    expect(trustedSender('https://oh.feega.app.evil.example/', ALLOWED)).toBe(false);
    expect(trustedSender('', ALLOWED)).toBe(false);
  });
});

describe('where a link opens', () => {
  it('keeps our hosts inside, sends the rest outside, never a script', () => {
    expect(navigationOf('https://oh.feega.app/login', ALLOWED)).toBe(Navigation.Inside);
    expect(navigationOf('https://abcdefghij.feega.cloud/__feega/auth?token=t', ALLOWED)).toBe(Navigation.Inside);
    expect(navigationOf('https://docs.feega.app/more', ALLOWED)).toBe(Navigation.Outside);
    expect(navigationOf('mailto:hi@feega.app', ALLOWED)).toBe(Navigation.Outside);
    expect(navigationOf('javascript:alert(1)', ALLOWED)).toBe(Navigation.Blocked);
    expect(navigationOf('about:blank', ALLOWED)).toBe(Navigation.Inside);
  });
});

describe('telling the editor it is in the app', () => {
  it('sets one flag before the page loads', () => {
    const script = appFlagScript();

    expect(script).toContain(APP_FLAG);
    expect(script).toContain('viewport-fit=cover');
    expect(script.trim().endsWith('true;')).toBe(true);
  });
});

describe('asking the editor whether the person may leave', () => {
  const run = (askLeave?: () => void) => {
    const posted: string[] = [];
    const page = { feegaAskLeave: askLeave, ReactNativeWebView: { postMessage: (text: string) => posted.push(text) } };
    new Function('window', ASK_LEAVE_SCRIPT)(page);

    return posted;
  };

  it('leaves at once when the editor has no such function', () => {
    expect(run()).toEqual(['{"type":"feega:leave-project"}']);
  });

  it('asks and posts nothing itself when the editor answers', () => {
    let asked = 0;

    expect(run(() => void (asked += 1))).toEqual([]);
    expect(asked).toBe(1);
  });

  it('posts nothing when the editor is silent, so the app timer decides', () => {
    expect(run(() => undefined)).toEqual([]);
  });
});
