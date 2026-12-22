import { describe, expect, it } from 'vitest';
import { COMFORTABLE_CANVAS_PX, RoomPlan, rightYields, rightToggled, roomPlan, rightIdle } from './canvas-room';
import { EditorMode } from './editor-mode';

const base = { viewport: 1440, rail: 48, left: 288, right: 288, chat: 0, leftOpen: true, autoClosed: false };

describe('room for the canvas', () => {
  it('keeps the panels when the canvas stays comfortable beside the chat', () => {
    expect(roomPlan({ ...base, viewport: 1920, chat: 420 })).toBe(RoomPlan.Keep);
  });

  it('closes the left panel when the chat would squeeze the canvas', () => {
    const squeezed = { ...base, viewport: 1100, chat: 420 };

    expect(1100 - 48 - 288 - 288 - 420).toBeLessThan(COMFORTABLE_CANVAS_PX);
    expect(roomPlan(squeezed)).toBe(RoomPlan.CloseLeft);
  });

  it('opens it again when the chat goes away, but only if the chat closed it', () => {
    expect(roomPlan({ ...base, viewport: 1100, leftOpen: false, autoClosed: true })).toBe(RoomPlan.OpenLeft);
    expect(roomPlan({ ...base, viewport: 1100, leftOpen: false, autoClosed: false })).toBe(RoomPlan.Keep);
  });

  it('keeps the panel closed while the chat would still squeeze the canvas', () => {
    expect(roomPlan({ ...base, viewport: 1100, chat: 420, leftOpen: false, autoClosed: true })).toBe(RoomPlan.Keep);
  });

  it('opens it again when the chat gets narrower and there is room', () => {
    expect(roomPlan({ ...base, viewport: 1700, chat: 300, leftOpen: false, autoClosed: true })).toBe(RoomPlan.OpenLeft);
  });

  it('does nothing when the chat is an overlay and takes no room', () => {
    expect(roomPlan({ ...base, viewport: 800, chat: 0 })).toBe(RoomPlan.Keep);
  });
});

describe('the right panel gives way', () => {
  const docked = { ...base, viewport: 1000, chat: 420, left: 0, right: 320 };

  it('closes when the docked chat leaves the canvas narrower than comfortable', () => {
    expect(rightYields(docked)).toBe(true);
  });

  it('stays when the canvas is comfortable', () => {
    expect(rightYields({ ...docked, viewport: 1920 })).toBe(false);
  });

  it('stays when the chat takes no room', () => {
    expect(rightYields({ ...docked, chat: 0 })).toBe(false);
  });
});

describe('the right panel opened by hand', () => {
  it('opens when the person asks while it gives way', () => {
    expect(rightToggled({ yielding: true, held: false, closed: false })).toEqual({ held: true, closed: false });
    expect(rightToggled({ yielding: true, held: false, closed: true })).toEqual({ held: true, closed: false });
  });

  it('closes again on the next ask', () => {
    expect(rightToggled({ yielding: false, held: true, closed: false })).toEqual({ held: false, closed: true });
  });

  it('toggles like before when nothing gives way', () => {
    expect(rightToggled({ yielding: false, held: false, closed: false })).toEqual({ held: false, closed: true });
    expect(rightToggled({ yielding: false, held: false, closed: true })).toEqual({ held: false, closed: false });
  });
});

describe('the right bar with nothing to show', () => {
  const idle = (place: EditorMode, selected: boolean, opened = false) => rightIdle({ place, selected, opened });

  it.each([EditorMode.Flows, EditorMode.Boards])('closes itself in %s with nothing selected', (place) => {
    expect(idle(place, false)).toBe(true);
  });

  it.each([EditorMode.Flows, EditorMode.Boards])('comes back in %s when something is selected', (place) => {
    expect(idle(place, true)).toBe(false);
  });

  it('stays open when the person opened it', () => {
    expect(idle(EditorMode.Flows, false, true)).toBe(false);
  });

  it.each([EditorMode.Design, EditorMode.DesignSystem, EditorMode.Data])('never closes itself in %s', (place) => {
    expect(idle(place, false)).toBe(false);
  });
});
