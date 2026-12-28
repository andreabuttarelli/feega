import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sheet = readFileSync(join(import.meta.dirname, 'chat-layout.css'), 'utf8');

const placeOf = (html: string) => {
  document.head.innerHTML = '';
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = sheet;
  document.body.innerHTML = `<div class="shell chat-layout">${html}</div>`;
  const { position, bottom, left } = getComputedStyle(document.querySelector('.fmenu')!);

  return { position, bottom, left };
};

describe('menu placement', () => {
  it('leaves a rail menu to place itself', () => {
    expect(placeOf('<div class="fmenu"></div>')).not.toMatchObject({ position: 'absolute' });
    expect(placeOf('<div class="fmenu"></div>').bottom).not.toBe('8px');
  });

  it('anchors the chat menu above the composer', () => {
    expect(placeOf('<div class="fm-anchor"><div class="fmenu"></div></div>')).toEqual({ position: 'absolute', bottom: '8px', left: '0px' });
  });
});
