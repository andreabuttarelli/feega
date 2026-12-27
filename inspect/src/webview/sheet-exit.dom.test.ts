import { afterEach, describe, expect, it } from 'vitest';
import { slideOutSheet } from './sheet-exit';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('closing the controls sheet', () => {
  it('slides a copy of the sheet out, so the chat is not blocked while it leaves', () => {
    const slid: string[] = [];
    HTMLElement.prototype.animate = function (this: HTMLElement) {
      slid.push(this.className);
      return { finished: new Promise(() => undefined) } as never;
    };
    window.matchMedia = (() => ({ matches: false })) as never;
    document.body.innerHTML = '<section class="chat-column"><div class="overlay"><section class="sheet"></section></div></section>';

    slideOutSheet();

    const ghost = document.querySelector('[data-testid=controls-leaving]') as HTMLElement;
    expect(ghost.getAttribute('inert')).not.toBeNull();
    expect(slid).toContain('sheet');
  });

  it('keeps still when motion is reduced', () => {
    window.matchMedia = (() => ({ matches: true })) as never;
    document.body.innerHTML = '<section class="chat-column"><div class="overlay"><section class="sheet"></section></div></section>';

    slideOutSheet();

    expect(document.querySelector('[data-testid=controls-leaving]')).toBeNull();
  });
});
