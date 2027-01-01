import { afterEach, describe, expect, it } from 'vitest';
import { Beside, beside, besideBox, trackBeside } from './beside';

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });

describe('besideBox', () => {
  it('sits on the panel edge at the height of the control that was touched', () => {
    expect(besideBox(box(60, 0, 372, 900), box(190, 340, 330, 368), Beside.Right)).toEqual(box(372, 340, 372, 368));
  });
});

describe('beside', () => {
  afterEach(() => document.body.replaceChildren());

  it('falls back to the left of the control when no panel is tracked', () => {
    expect(beside()).toEqual({ side: 'left' });
  });

  it('opens to the right of the panel once one is tracked, and forgets it on destroy', () => {
    const panel = document.createElement('div');
    document.body.append(panel);
    const stop = trackBeside(panel);

    expect(beside()).toMatchObject({ side: 'right', align: 'start' });

    stop.destroy();

    expect(beside()).toEqual({ side: 'left' });
  });

  it('opens to the left of a panel on the right side of the window', () => {
    const panel = document.createElement('div');
    document.body.append(panel);
    panel.getBoundingClientRect = () => ({ left: window.innerWidth - 332, top: 0, right: window.innerWidth - 12, bottom: 700 }) as DOMRect;
    const stop = trackBeside(panel);

    expect(beside().side).toBe('left');
    expect(beside().customAnchor!.getBoundingClientRect().left).toBe(window.innerWidth - 332);
    stop.destroy();
  });

  it('follows the control that was pressed last', () => {
    const panel = document.createElement('div');
    const button = document.createElement('button');
    panel.append(button);
    document.body.append(panel);
    panel.getBoundingClientRect = () => ({ left: 60, top: 0, right: 372, bottom: 900 }) as DOMRect;
    button.getBoundingClientRect = () => ({ left: 190, top: 500, right: 330, bottom: 528 }) as DOMRect;
    const stop = trackBeside(panel);
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));

    const at = beside().customAnchor!.getBoundingClientRect();

    expect([at.left, at.top, at.bottom]).toEqual([372, 500, 528]);
    stop.destroy();
  });
});
