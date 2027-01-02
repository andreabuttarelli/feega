import { describe, expect, it } from 'vitest';
import { ChatSide } from '../view-places';
import { dropSide } from './chat-drop';
import { EMPTY_PANELS, PanelMode, PanelSide, dockHint, dropPanel, open, openBeside } from './chat-panels';

const BOX = { x: 0, y: 0, w: 1400, h: 900 };

describe('letting go of a chat', () => {
  it('docks near an edge and floats anywhere else', () => {
    expect(dropSide(40, BOX)).toBe(ChatSide.Left);
    expect(dropSide(1380, BOX)).toBe(ChatSide.Right);
    expect(dropSide(700, BOX)).toBeNull();
  });

  it('opens the first chat beside the main one and floats the next', () => {
    const two = openBeside(openBeside(EMPTY_PANELS, 'a'), 'b');

    expect(two.panels.map((one) => one.mode)).toEqual([PanelMode.Docked, PanelMode.Overlay]);
  });

  it('docks a panel dropped at an edge and leaves it where it is in the middle', () => {
    const one = open(EMPTY_PANELS, 'a');
    const docked = dropPanel(one, 1, PanelSide.Right, { x: 900, y: 40 });

    expect(docked.panels[0]).toMatchObject({ mode: PanelMode.Docked, side: PanelSide.Right });
    expect(dropPanel(docked, 1, null, { x: 500, y: 40 }).panels[0]).toMatchObject({ mode: PanelMode.Overlay, at: { x: 500, y: 40 } });
  });

  it('hints a panel only where letting go would dock it', () => {
    const one = open(EMPTY_PANELS, 'a');
    const view = { w: 1400, h: 900, left: 52, main: { x: 0, w: 0, side: PanelSide.Left } };

    expect(dockHint(one, 1, null, { x: 500, y: 40 }, view)).toBeNull();
    expect(dockHint(one, 1, PanelSide.Right, { x: 900, y: 40 }, view)).toMatchObject({ docked: true });
  });
});
