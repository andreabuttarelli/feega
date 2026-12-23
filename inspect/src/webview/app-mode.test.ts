import { describe, expect, it } from 'vitest';
import { Haptic, StatusBar, WebKind } from '../../../packages/app-bridge/src/bridge';
import { appOf, barOf, buyVia, savedEdge } from './app-mode';

const inside = () => {
  const sent: string[] = [];
  const win = { __FEEGA_APP__: { platform: 'ios' }, ReactNativeWebView: { postMessage: (text: string) => sent.push(text) } };

  return { win, sent };
};

describe('the editor inside the app', () => {
  it('knows it is in the app only when the app said so', () => {
    expect(appOf(inside().win)).not.toBeNull();
    expect(appOf({ ReactNativeWebView: { postMessage: () => undefined } })).toBeNull();
    expect(appOf({})).toBeNull();
  });

  it('sends typed messages to the app', () => {
    const { win, sent } = inside();
    const app = appOf(win)!;

    app.ready();
    app.haptic(Haptic.Save);
    app.statusBar(StatusBar.Dark);
    app.purchase();

    expect(sent.map((text) => JSON.parse(text))).toEqual([{ type: WebKind.Ready }, { type: WebKind.Haptic, style: Haptic.Save }, { type: WebKind.StatusBar, style: StatusBar.Dark }, { type: WebKind.Purchase }]);
  });
});

describe('buying', () => {
  it('opens the app purchase screen inside the app and never the web link', () => {
    const { win, sent } = inside();
    const opened: string[] = [];

    buyVia(appOf(win), 'https://oh.feega.app/app/settings/billing', (url) => opened.push(url));

    expect(opened).toEqual([]);
    expect(sent).toEqual([JSON.stringify({ type: WebKind.Purchase })]);
  });

  it('opens the web link in a browser', () => {
    const opened: string[] = [];

    buyVia(null, 'https://oh.feega.app/app/settings/billing', (url) => opened.push(url));

    expect(opened).toEqual(['https://oh.feega.app/app/settings/billing']);
  });
});

describe('the status bar', () => {
  it('has light text on a dark top bar and dark text on a light one', () => {
    expect(barOf('rgb(14, 14, 14)')).toBe(StatusBar.Light);
    expect(barOf('rgb(250, 247, 241)')).toBe(StatusBar.Dark);
    expect(barOf('rgba(0, 0, 0, 0)')).toBe(StatusBar.Light);
    expect(barOf('nonsense')).toBe(StatusBar.Light);
  });
});

describe('a save', () => {
  it('is felt when saving ends without a problem', () => {
    expect(savedEdge('saving', 'saved')).toBe(true);
    expect(savedEdge('saved', 'saved')).toBe(false);
    expect(savedEdge('saving', 'not saved')).toBe(false);
  });
});
