import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { HOLD_RELEASE, holdOpen, releaseHold } from './hold.js';

function page() {
  const win = new JSDOM('<body><button id="a">Add</button><ul id="menu"><li>New event</li></ul></body>', { url: 'http://localhost:5173/' }).window as unknown as Window & typeof globalThis;
  const heard: string[] = [];
  for (const type of ['blur', 'focusout', 'visibilitychange']) {
    win.addEventListener(type, () => heard.push(type));
    win.document.addEventListener(type, () => heard.push(`doc:${type}`));
  }
  win.document.addEventListener('keydown', (e) => heard.push(`key:${(e as KeyboardEvent).key}`));
  win.document.addEventListener('click', (e) => heard.push(`click:${(e.target as Element).id || (e.target as Element).tagName}`));

  return { win, doc: win.document, heard };
}

describe('holdOpen', () => {
  it('keeps the page from hearing that focus left', () => {
    const { win, doc, heard } = page();
    holdOpen(win);

    win.dispatchEvent(new win.Event('blur'));
    doc.dispatchEvent(new win.Event('focusout', { bubbles: true }));
    doc.dispatchEvent(new win.Event('visibilitychange'));

    expect(heard).toEqual([]);
  });

  it('keeps Escape from closing what is open', () => {
    const { win, doc, heard } = page();
    holdOpen(win);

    doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'a', bubbles: true }));

    expect(heard).toEqual(['key:a']);
  });

  it('keeps a click on the page background from closing what is open', () => {
    const { win, doc, heard } = page();
    holdOpen(win);

    doc.body.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    doc.getElementById('menu')!.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));

    expect(heard).toEqual(['click:menu']);
  });

  it('lets go when the user interacts inside', () => {
    const { win, doc, heard } = page();
    holdOpen(win, () => true);

    doc.getElementById('menu')!.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
    win.dispatchEvent(new win.Event('blur'));

    expect(heard).toEqual(['blur']);
  });

  it('lets go when told to', () => {
    const { win, heard } = page();
    holdOpen(win);

    releaseHold(win);
    win.dispatchEvent(new win.Event('blur'));

    expect(heard).toEqual(['blur']);
  });

  it('holds once however many times it is asked', () => {
    const { win, heard } = page();
    holdOpen(win);
    holdOpen(win);

    win.dispatchEvent(new win.Event('blur'));
    releaseHold(win);
    win.dispatchEvent(new win.Event('blur'));

    expect(heard).toEqual(['blur']);
  });
});

describe('HOLD_RELEASE', () => {
  it('is a bridge message', () => {
    expect(HOLD_RELEASE).toBe('feega:hold-release');
  });
});
