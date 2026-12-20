import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { installBridge } from './bridge.js';
import { REST } from './rest.js';

const WAKE_WAIT_MS = 80;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function parentPage() {
  const win = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost:5173/', pretendToBeVisual: true }).window as unknown as Window & Record<string, any>;
  installBridge(win, { emit: () => undefined });
  const send = (on: boolean) => win.dispatchEvent(new win.MessageEvent('message', { data: { type: REST, on } }));

  return { win, send };
}

function embedded(win: Window & Record<string, any>) {
  const frame = win.document.createElement('iframe');
  win.document.body.append(frame);
  const inner = frame.contentWindow as unknown as Record<string, any>;
  const frameRan = async () => {
    let ran = false;
    inner.requestAnimationFrame(() => (ran = true));
    await wait(WAKE_WAIT_MS);

    return ran;
  };

  return { frameRan };
}

describe('an embedded frame created while the page rests', () => {
  it('holds its animation frames', async () => {
    const { win, send } = parentPage();
    send(true);

    expect(await embedded(win).frameRan()).toBe(false);
  });

  it('runs them again when the page wakes', async () => {
    const { win, send } = parentPage();
    send(true);
    const frame = embedded(win);

    const whileResting = await frame.frameRan();
    send(false);

    expect({ whileResting, awake: await frame.frameRan() }).toEqual({ whileResting: false, awake: true });
  });

  it('keeps running when the page is awake', async () => {
    const { win } = parentPage();

    expect(await embedded(win).frameRan()).toBe(true);
  });
});

describe('an embedded frame that exists when the page starts resting', () => {
  it('rests without a bridge of its own', async () => {
    const { win, send } = parentPage();
    const frame = embedded(win);

    send(true);

    expect(await frame.frameRan()).toBe(false);
  });
});
