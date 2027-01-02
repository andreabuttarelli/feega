import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { EDGE, PANEL_WIDTH, PanelSide, RAIL_PX, EMPTY_PANELS, openBeside, placeChats, setSide, type PanelRect, type Viewport } from './chat-panels';

const MAIN_W = 512;
const view = (main: PanelSide, w = 1600): Viewport => ({ w, h: 900, left: RAIL_PX, main: main === PanelSide.Left ? { x: RAIL_PX, w: MAIN_W, side: main } : { x: w - EDGE - MAIN_W, w: MAIN_W, side: main } });
const overlap = (a: { x: number; w: number }, b: { x: number; w: number }) => a.x < b.x + b.w && b.x < a.x + a.w;
const two = (side: PanelSide) => setSide(openBeside(EMPTY_PANELS, 'a', side), 1, side);

describe('two docked chats', () => {
  it.each([
    [PanelSide.Left, PanelSide.Left],
    [PanelSide.Right, PanelSide.Right],
    [PanelSide.Left, PanelSide.Right],
    [PanelSide.Right, PanelSide.Left]
  ])('sit side by side with the main one on the %s and the other on the %s', (main, other) => {
    const at = view(main);
    const { rects, stage } = placeChats(two(other), at);
    const panel = rects.get(1) as PanelRect;

    expect(panel.docked).toBe(true);
    expect(overlap(panel, at.main)).toBe(false);
    expect(overlap(panel, stage)).toBe(false);
    expect(overlap(at.main, stage)).toBe(false);
    expect(panel.x).toBeGreaterThanOrEqual(RAIL_PX);
    expect(panel.x + panel.w).toBeLessThanOrEqual(at.w);
    const beside = main === PanelSide.Left ? panel.x - (at.main.x + at.main.w) : at.main.x - (panel.x + panel.w);
    const edge = other === PanelSide.Left ? panel.x - RAIL_PX : at.w - (panel.x + panel.w);
    const farGap = other === PanelSide.Left ? 0 : EDGE;
    expect(main === other ? beside : edge).toBe(main === other ? EDGE : farGap);
  });

  it('starts at the free left edge when no rail is shown', () => {
    const { rects, stage } = placeChats(two(PanelSide.Left), { ...view(PanelSide.Right), left: EDGE });

    expect(rects.get(1)!.x).toBe(EDGE);
    expect(stage.x - (EDGE + PANEL_WIDTH)).toBe(EDGE);
  });

  it('floats the second in a window too narrow to keep a stage', () => {
    const { rects, insets } = placeChats(two(PanelSide.Left), view(PanelSide.Left, 1200));

    expect(rects.get(1)!.docked).toBe(false);
    expect(rects.get(1)!.w).toBe(PANEL_WIDTH);
    expect(insets).toEqual({ left: 0, right: 0 });
  });
});

describe('the stage beside a docked chat', () => {
  it('keeps its room on the left when the main chat is on the right', () => {
    const shell = readFileSync(new URL('./ChatShell.svelte', import.meta.url), 'utf8');
    const rule = shell.slice(shell.indexOf('.chat-right > :global(.view-area) {'));

    expect(rule.slice(0, rule.indexOf('}'))).toContain('var(--dock-l');
  });
});
