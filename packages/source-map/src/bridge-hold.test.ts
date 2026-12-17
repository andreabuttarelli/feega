import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPEN_PATH, PATH_OPENED, installBridge } from './bridge.js';
import { HOLD_RELEASE } from './hold.js';

const MENU = '<button id="add" data-feega-src="a.svelte:1:1" onclick="document.body.append(Object.assign(document.createElement(\'ul\'), {id: \'menu\'}))">Add</button>';

function bridged() {
  const win = new JSDOM(`<!doctype html><body>${MENU}</body>`, { url: 'http://localhost:5173/', pretendToBeVisual: true, runScripts: 'dangerously' }).window as unknown as Window & Record<string, any>;
  win.setTimeout = globalThis.setTimeout as unknown as typeof win.setTimeout;
  const sent: Record<string, any>[] = [];
  installBridge(win, { emit: (message: Record<string, unknown>) => sent.push(message) });
  const send = (data: Record<string, unknown>) => win.dispatchEvent(new win.MessageEvent('message', { data }));
  const heardBlur = vi.fn();
  win.addEventListener('blur', heardBlur);

  return { win, send, sent, heardBlur };
}

const STEP = { src: 'a.svelte:1:1', nth: 0, kind: 'click', role: 'button', name: 'Add', opens: 'menu' };

describe('the bridge opens a path and holds it', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('answers with the id it was asked with', async () => {
    const { send, sent } = bridged();
    send({ type: OPEN_PATH, id: 7, steps: [STEP], hold: true });
    await vi.runAllTimersAsync();

    expect(sent.find((m) => m.type === PATH_OPENED)).toMatchObject({ id: 7, ok: true });
  });

  it('keeps focus loss from closing the menu until released', async () => {
    const { win, send, heardBlur } = bridged();
    send({ type: OPEN_PATH, id: 1, steps: [STEP], hold: true });
    await vi.runAllTimersAsync();

    win.dispatchEvent(new win.Event('blur'));
    expect(heardBlur).not.toHaveBeenCalled();

    send({ type: HOLD_RELEASE });
    win.dispatchEvent(new win.Event('blur'));
    expect(heardBlur).toHaveBeenCalledTimes(1);
  });

  it('holds while the steps run, so a blur between two steps closes nothing', async () => {
    const { win, send, heardBlur } = bridged();
    send({ type: OPEN_PATH, id: 1, steps: [STEP], hold: true });
    win.dispatchEvent(new win.Event('blur'));
    await vi.runAllTimersAsync();

    expect(heardBlur).not.toHaveBeenCalled();
  });

  it('opens a held path once when it is asked twice, and answers both', async () => {
    const { win, send, sent } = bridged();
    send({ type: OPEN_PATH, id: 1, steps: [STEP], hold: true });
    send({ type: OPEN_PATH, id: 2, steps: [STEP], hold: true });
    await vi.runAllTimersAsync();
    send({ type: OPEN_PATH, id: 3, steps: [STEP], hold: true });
    await vi.runAllTimersAsync();

    expect(win.document.querySelectorAll('#menu')).toHaveLength(1);
    expect([...new Set(sent.filter((m) => m.type === PATH_OPENED).map((m) => m.id))]).toEqual([1, 2, 3]);
  });

  it('does not hold a path it was not asked to hold', async () => {
    const { win, send, heardBlur } = bridged();
    send({ type: OPEN_PATH, id: 1, steps: [STEP] });
    await vi.runAllTimersAsync();

    win.dispatchEvent(new win.Event('blur'));

    expect(heardBlur).toHaveBeenCalledTimes(1);
  });

  it('does not hold a path that failed', async () => {
    const { win, send, sent, heardBlur } = bridged();
    send({ type: OPEN_PATH, id: 2, steps: [{ ...STEP, src: 'gone:1:1', name: 'Gone' }], hold: true });
    await vi.runAllTimersAsync();

    win.dispatchEvent(new win.Event('blur'));

    expect(sent.find((m) => m.type === PATH_OPENED)).toMatchObject({ id: 2, ok: false, reason: 'not-found', step: "button 'Gone'" });
    expect(heardBlur).toHaveBeenCalledTimes(1);
  });
});
