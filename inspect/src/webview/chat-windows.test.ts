import { describe, expect, it } from 'vitest';
import { Action, RailMark, WINDOW_STATES, WindowState } from './chat-window-states';
import { DOCK_PX, EMPTY, canvasInsets, change, close, dock, expandedId, focus, forget, frontId, marks, minimise, move, open, beside, pick, holding, resize, restore, collapse, expand, float, resized, previewing, withPreview, savedOf, restoredFrom, releasable, type Windows } from './chat-windows';
import { DEFAULT_WINDOW, Edge, MIN_CANVAS_PX, OVERLAY_BELOW_PX, Side } from './window-geometry';

const AREA = { x: 48, y: 0, w: 1392, h: 900 };
const slugs = (windows: Windows) => windows.list.map((one) => one.slug);
const stateOf = (windows: Windows, slug: string) => windows.list.find((one) => one.slug === slug)!.state;
const floating = (windows: Windows, slug: string) => float(windows, slug, { x: 200, y: 100 }, AREA);
const opened = (...names: string[]) => names.reduce((windows, name) => open(windows, name, AREA), EMPTY);

describe('chat windows', () => {
  it('opens a chat docked to the left at the remembered width', () => {
    const windows = opened('ui-polisher');

    expect(stateOf(windows, 'ui-polisher')).toBe(WindowState.DockedLeft);
    expect(canvasInsets(windows, AREA)).toEqual({ left: DOCK_PX, right: 0 });
    expect(frontId(windows)).toBe('ui-polisher');
  });

  it('opening another chat swaps the docked one back to its face', () => {
    const windows = opened('a', 'b');

    expect(stateOf(windows, 'a')).toBe(WindowState.Minimised);
    expect(stateOf(windows, 'b')).toBe(WindowState.DockedLeft);
    expect(marks(windows)).toEqual({ a: RailMark.Minimised, b: RailMark.Open });
    expect(canvasInsets(windows, AREA).left).toBe(DOCK_PX);
  });

  it('opening an open chat only focuses it', () => {
    const windows = open(opened('a', 'b'), 'b', AREA);

    expect(slugs(windows)).toEqual(['a', 'b']);
    expect(stateOf(windows, 'b')).toBe(WindowState.DockedLeft);
  });

  it('opening a minimised chat docks it again and sends the docked one back', () => {
    const windows = open(opened('a', 'b'), 'a', AREA);

    expect(stateOf(windows, 'a')).toBe(WindowState.DockedLeft);
    expect(stateOf(windows, 'b')).toBe(WindowState.Minimised);
    expect(frontId(windows)).toBe('a');
  });

  it('a window dragged away from the dock floats at the pointer and the canvas gets its room back', () => {
    const windows = float(opened('a'), 'a', { x: 300, y: 80 }, AREA);

    expect(stateOf(windows, 'a')).toBe(WindowState.Floating);
    expect(windows.list[0].rect).toMatchObject({ x: 300, y: 80, w: DOCK_PX });
    expect(canvasInsets(windows, AREA)).toEqual({ left: 0, right: 0 });
  });

  it('a floating chat dropped on an edge docks there, and the docked one goes back to its face', () => {
    const base = floating(opened('a'), 'a');
    const windows = dock(open(base, 'b', AREA), 'a', Side.Left, AREA);

    expect(stateOf(windows, 'a')).toBe(WindowState.DockedLeft);
    expect(stateOf(windows, 'b')).toBe(WindowState.Minimised);
  });

  it('a floating window is smaller by default when the editor is small', () => {
    const small = { x: 48, y: 0, w: 1052, h: 700 };
    const windows = open(EMPTY, 'a', small);
    const { rect } = windows.list[0];

    expect(rect.h).toBeLessThan(DEFAULT_WINDOW.h);
    expect(rect.y + rect.h).toBeLessThanOrEqual(small.h);
  });

  it('focus raises the window and leaves the rest', () => {
    const windows = focus(open(floating(opened('a'), 'a'), 'b', AREA), 'a');

    expect(frontId(windows)).toBe('a');
    expect(windows.order).toEqual(['b', 'a']);
  });

  it('minimise hides the window and the rail shows it as minimised', () => {
    const windows = minimise(opened('a'), 'a');

    expect(stateOf(windows, 'a')).toBe(WindowState.Minimised);
    expect(marks(windows)).toEqual({ a: RailMark.Minimised });
    expect(canvasInsets(windows, AREA)).toEqual({ left: 0, right: 0 });
  });

  it('restore returns a minimised window to the state it had', () => {
    const windows = restore(minimise(floating(opened('a'), 'a'), 'a'), 'a');

    expect(stateOf(windows, 'a')).toBe(WindowState.Floating);
    expect(frontId(windows)).toBe('a');
  });

  it('closing removes the window and does not touch the others', () => {
    const windows = close(opened('a', 'b'), 'a');

    expect(slugs(windows)).toEqual(['b']);
    expect(windows.order).toEqual(['b']);
    expect(marks(windows)).toEqual({ b: RailMark.Open });
  });

  it('expand and collapse return to the previous place and size', () => {
    const placed = resize(move(floating(opened('a'), 'a'), 'a', 100, 40, AREA), 'a', Edge.SE, 30, 20, AREA);
    const before = placed.list[0].rect;
    const windows = collapse(expand(placed, 'a'), 'a');

    expect(stateOf(windows, 'a')).toBe(WindowState.Floating);
    expect(windows.list[0].rect).toEqual(before);
  });

  it('collapse returns a docked window to its dock', () => {
    const windows = collapse(expand(opened('a'), 'a'), 'a');

    expect(stateOf(windows, 'a')).toBe(WindowState.DockedLeft);
  });

  it('only one window is expanded at a time', () => {
    const both = open(floating(opened('a'), 'a'), 'b', AREA);
    const windows = expand(expand(both, 'a'), 'b');

    expect(expandedId(windows)).toBe('b');
    expect(stateOf(windows, 'a')).toBe(WindowState.Floating);
  });

  it('opening another agent while expanded shows it in the expanded view', () => {
    const windows = open(expand(opened('a'), 'a'), 'b', AREA);

    expect(expandedId(windows)).toBe('b');
    expect(stateOf(windows, 'a')).toBe(WindowState.DockedLeft);
  });

  it('a window that cannot do an action ignores it', () => {
    const windows = minimise(opened('a'), 'a');

    expect(expand(windows, 'a')).toEqual(windows);
    expect(move(windows, 'a', 10, 10, AREA)).toEqual(windows);
    expect(dock(windows, 'a', Side.Left, AREA)).toEqual(windows);
  });

  it('the state table is the one place that says what each state allows', () => {
    expect(WINDOW_STATES[WindowState.Minimised].allows).toEqual([Action.Restore, Action.Close]);
    expect(WINDOW_STATES[WindowState.Floating].allows).toContain(Action.Move);
    expect(WINDOW_STATES[WindowState.Expanded].allows).not.toContain(Action.Move);
    expect(Object.keys(WINDOW_STATES)).toHaveLength(5);
  });

  it('two docks never leave the canvas narrower than its minimum', () => {
    let windows = floating(opened('a'), 'a');
    windows = floating(open(windows, 'b', AREA), 'b');
    windows = dock(dock(windows, 'a', Side.Left, AREA), 'b', Side.Right, AREA);
    windows = resized(windows, 'a', 5000, AREA);
    const insets = canvasInsets(windows, AREA);

    expect(AREA.w - insets.left - insets.right).toBeGreaterThanOrEqual(MIN_CANVAS_PX);
  });

  it('remembers the width of the last dock for the next chat', () => {
    const wider = resized(opened('a'), 'a', 520, AREA);
    const windows = open(wider, 'b', AREA);

    expect(canvasInsets(windows, AREA).left).toBe(520);
  });

  it('a dock becomes an overlay and reserves nothing when the editor is small', () => {
    const small = { x: 48, y: 0, w: OVERLAY_BELOW_PX - 1, h: 700 };

    expect(canvasInsets(opened('a'), small)).toEqual({ left: 0, right: 0 });
  });

  it('keeps the windows inside the area when the editor gets smaller', () => {
    const small = { x: 48, y: 0, w: 1052, h: 700 };
    const windows = change(floating(opened('a'), 'a'), small);
    const { rect } = windows.list[0];

    expect(rect.x + rect.w).toBeLessThanOrEqual(small.x + small.w);
    expect(rect.y + rect.h).toBeLessThanOrEqual(small.y + small.h);
  });

  it('forgets a window whose agent is gone', () => {
    expect(slugs(forget(opened('a', 'b'), ['b']))).toEqual(['b']);
  });

  it('is saved per project and loaded back the same', () => {
    const windows = minimise(dock(floating(opened('a', 'b'), 'b'), 'b', Side.Right, AREA), 'a');
    const back = restoredFrom(JSON.parse(JSON.stringify(savedOf(windows))), AREA);

    expect(back).toEqual(windows);
  });

  it('ignores a saved value that is not valid', () => {
    expect(restoredFrom(undefined, AREA)).toEqual(EMPTY);
    expect(restoredFrom({ list: [{ slug: 3 }] } as never, AREA)).toEqual(EMPTY);
  });

  it('drops a saved window whose state this version does not know', () => {
    const old = { slug: 'a', state: 'docked', back: 'floating', dockWidth: DOCK_PX, rect: { x: 0, y: 0, w: 400, h: 400 } };
    const fine = { ...old, slug: 'b', state: 'floating' };

    const back = restoredFrom({ list: [old, fine], order: ['a', 'b'] } as never, AREA);

    expect(slugs(back)).toEqual(['b']);
    expect(back.order).toEqual(['b']);
  });

  it('lets go of the oldest minimised chats once too many are live', () => {
    const windows = minimise(minimise(minimise(opened('a', 'b', 'c', 'd'), 'd'), 'c'), 'b');

    expect(releasable(windows, ['a', 'b', 'c', 'd'], 3)).toEqual(['a']);
    expect(releasable(windows, ['a', 'b', 'c', 'd'], 4)).toEqual([]);
  });

  it('never lets go of a chat that is on screen', () => {
    const windows = opened('a', 'b');

    expect(releasable(windows, ['a', 'b'], 1)).toEqual(['a']);
  });

  it('shows the app next to the expanded chat until the user closes it, and remembers that', () => {
    expect(previewing(EMPTY)).toBe(true);

    const closed = withPreview(EMPTY, false);
    const back = restoredFrom(JSON.parse(JSON.stringify(savedOf(closed))), AREA);

    expect(previewing(back)).toBe(false);
    expect(previewing(withPreview(back, true))).toBe(true);
  });

  it('keeps the app preview choice when windows open and close', () => {
    const windows = close(open(withPreview(EMPTY, false), 'a', AREA), 'a');

    expect(previewing(windows)).toBe(false);
  });

  describe('a new chat', () => {
    it('opens beside the chat of the same agent and leaves that one in place', () => {
      const wide = { ...AREA, w: 1800 };
      const before = open(EMPTY, 'a', wide);
      const windows = beside(before, 'a', wide);

      expect(windows.list[0]).toEqual(before.list[0]);
      expect(windows.list.map((one) => [one.slug, one.state])).toEqual([['a', WindowState.DockedLeft], ['a', WindowState.DockedRight]]);
      expect(frontId(windows)).toBe(windows.list[1].id);
    });

    it('floats when a second dock would squeeze the canvas', () => {
      const narrow = { ...AREA, w: 1050 };
      const windows = beside(open(EMPTY, 'a', narrow), 'a', narrow);

      expect(windows.list.map((one) => one.state)).toEqual([WindowState.DockedLeft, WindowState.Floating]);
    });

    it('floats when both docks are taken, and no window is hidden', () => {
      const wide = { ...AREA, w: 1800 };
      const windows = beside(beside(open(EMPTY, 'a', wide), 'b', wide), 'a', wide);

      expect(windows.list.map((one) => one.state)).toEqual([WindowState.DockedLeft, WindowState.DockedRight, WindowState.Floating]);
      expect(new Set(windows.list.map((one) => one.id)).size).toBe(3);
    });

    it('the face of the agent hides all its chats and brings them all back', () => {
      const both = beside(opened('a'), 'a', AREA);
      const hidden = pick(both, 'a', AREA);

      expect(hidden.list.map((one) => one.state)).toEqual([WindowState.Minimised, WindowState.Minimised]);
      expect(pick(hidden, 'a', AREA).list.map((one) => one.state)).toEqual(both.list.map((one) => one.state));
    });

    it('two chats that were both docked left come back side by side', () => {
      const both = beside(minimise(opened('a'), 'a'), 'a', AREA);
      const back = pick(both, 'a', AREA);

      expect(back.list.every((one) => one.state !== WindowState.Minimised)).toBe(true);
    });

    it('opened in full screen stays in full screen and leaves the other chat its own window', () => {
      const wide = { ...AREA, w: 1800 };
      const full = expand(open(EMPTY, 'a', wide), 'a');
      const windows = beside(full, 'a', wide);

      expect(windows.list.map((one) => one.state)).toEqual([WindowState.DockedLeft, WindowState.Expanded]);
      expect(collapse(windows, windows.list[1].id).list.map((one) => one.state)).toEqual([WindowState.DockedLeft, WindowState.DockedRight]);
    });

    it('never leaves two chats in the same dock', () => {
      const wide = { ...AREA, w: 1800 };
      const swapped = open(expand(open(EMPTY, 'a', wide), 'a'), 'b', wide);
      const windows = beside(swapped, 'b', wide);

      expect(windows.list.filter((one) => one.state === WindowState.DockedLeft)).toHaveLength(1);
    });

    it('floats over the canvas, clear of both docks', () => {
      const wide = { ...AREA, w: 1800 };
      const windows = beside(beside(open(EMPTY, 'a', wide), 'a', wide), 'a', wide);
      const insets = canvasInsets(windows, wide);
      const { rect } = windows.list[2];

      expect(rect.x).toBeGreaterThanOrEqual(wide.x + insets.left);
      expect(rect.x + rect.w).toBeLessThanOrEqual(wide.x + wide.w - insets.right);
    });

    it('remembers which chat each window holds', () => {
      const both = beside(opened('a'), 'a', AREA);
      const held = holding(both, (id) => `chat of ${id}`);
      const back = restoredFrom(JSON.parse(JSON.stringify(savedOf(held))), AREA);

      expect(back.list.map((one) => one.chat)).toEqual(both.list.map((one) => `chat of ${one.id}`));
      expect(holding(back, () => null)).toBe(back);
    });

    it('a layout saved before windows had their own id still loads', () => {
      const { id, ...old } = opened('a').list[0];

      expect(restoredFrom({ list: [old as never], order: ['a'] }, AREA).list[0].id).toBe(id);
    });
  });
});
