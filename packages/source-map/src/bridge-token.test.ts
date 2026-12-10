import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { installBridge } from './bridge.js';

function bridged() {
  const win = new JSDOM('<body><h1>Title</h1></body>').window;
  installBridge(win as unknown as Window);
  const parent = { postMessage: () => undefined };
  const send = (data: Record<string, unknown>) => win.dispatchEvent(new win.MessageEvent('message', { data, source: parent as unknown as Window }));
  const read = (name: string) => win.document.documentElement.style.getPropertyValue(name);

  return { win, send, read };
}

describe('token preview', () => {
  it('sets the variable on the page root, so everything that uses it follows', () => {
    const { send, read } = bridged();
    send({ type: 'feega:token', name: '--color-brand', value: '#ff0000' });

    expect(read('--color-brand')).toBe('#ff0000');
  });

  it('a later value replaces the earlier one', () => {
    const { send, read } = bridged();
    send({ type: 'feega:token', name: '--spacing', value: '4px' });
    send({ type: 'feega:token', name: '--spacing', value: '6px' });

    expect(read('--spacing')).toBe('6px');
  });

  it('a null value hands the variable back to the stylesheet', () => {
    const { send, read } = bridged();
    send({ type: 'feega:token', name: '--spacing', value: '4px' });
    send({ type: 'feega:token', name: '--spacing', value: null });

    expect(read('--spacing')).toBe('');
  });
});

describe('token preview settling', () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const settle = { type: 'feega:token:settle', name: '--color-brand', value: '#ff0000', every: 5, timeout: 400 };

  it('keeps the preview until the stylesheet shows the written value, then hands over', async () => {
    const { win, send, read } = bridged();
    send({ type: 'feega:token', name: '--color-brand', value: '#ff0000' });
    send(settle);
    await wait(40);

    expect(read('--color-brand')).toBe('#ff0000');

    const style = win.document.createElement('style');
    style.textContent = ':root { --color-brand: #ff0000; }';
    win.document.head.append(style);
    await wait(40);

    expect(read('--color-brand')).toBe('');
  });

  it('never drops the preview while the stylesheet still has the old value', async () => {
    const { win, send, read } = bridged();
    const style = win.document.createElement('style');
    style.textContent = ':root { --color-brand: #1d3557; }';
    win.document.head.append(style);
    send({ type: 'feega:token', name: '--color-brand', value: '#ff0000' });
    send(settle);
    await wait(100);

    expect(read('--color-brand')).toBe('#ff0000');
  });

  it('gives the page back after the timeout when the stylesheet never shows the value', async () => {
    const { send, read } = bridged();
    send({ type: 'feega:token', name: '--color-brand', value: '#ff0000' });
    send({ ...settle, timeout: 60 });
    await wait(150);

    expect(read('--color-brand')).toBe('');
  });
});

describe('token preview superseded', () => {
  it('a newer value is not overwritten by the settling of the older one', async () => {
    const { send, read } = bridged();
    send({ type: 'feega:token', name: '--spacing', value: '4px' });
    send({ type: 'feega:token:settle', name: '--spacing', value: '4px', every: 5, timeout: 400 });
    send({ type: 'feega:token', name: '--spacing', value: '9px' });
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(read('--spacing')).toBe('9px');
  });
});
