import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeAllPanels, holdOpen } from './open-panels';

const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

afterEach(() => {
  closeAllPanels();
  document.body.innerHTML = '';
});

describe('open panels', () => {
  it('opening one panel closes the one that was open', () => {
    const first = vi.fn();
    holdOpen({ close: first });
    holdOpen({ close: vi.fn() });
    expect(first).toHaveBeenCalledOnce();
  });

  it('escape closes the top panel and gives the focus back', () => {
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();
    const close = vi.fn();
    holdOpen({ close });
    document.body.focus();
    press('Escape');
    expect(close).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(button);
  });

  it('escape goes back one page before it closes', () => {
    const close = vi.fn();
    let page = 1;
    holdOpen({ close, back: () => (page > 0 ? (page--, true) : false) });
    press('Escape');
    expect(close).not.toHaveBeenCalled();
    press('Escape');
    expect(close).toHaveBeenCalledOnce();
  });

  it('a click outside closes, a click inside or on the ignored trigger does not', () => {
    const root = document.createElement('div');
    const trigger = document.createElement('button');
    const elsewhere = document.createElement('p');
    document.body.append(root, trigger, elsewhere);
    const close = vi.fn();
    holdOpen({ close, inside: () => root, ignore: () => [trigger] });
    root.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(close).not.toHaveBeenCalled();
    elsewhere.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(close).toHaveBeenCalledOnce();
  });

  it('a panel without a root ignores clicks outside', () => {
    const close = vi.fn();
    holdOpen({ close });
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(close).not.toHaveBeenCalled();
  });

  it('closing all panels closes them on a tab or page change', () => {
    const close = vi.fn();
    holdOpen({ close });
    closeAllPanels();
    expect(close).toHaveBeenCalledOnce();
  });
});
