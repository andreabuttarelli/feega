import type { Bounds, CanvasFrame, CanvasPage, CanvasRow, Heights } from './canvas-layout';
import { Gate, loginRouteOf, type Gates } from './flow-gates';
import { columnsOfPages, layoutFlows, type Devices, type Tree } from './flow-layout';

export enum Section {
  Before = 'before',
  After = 'after'
}

export const LOGIN_GAP = 900;
const LOGIN_LABEL = 'Log in';

const loginLabelOf = (pages: CanvasPage[]) => {
  const route = loginRouteOf(pages.map((page) => page.route));

  return route ? `${LOGIN_LABEL} at ${route}` : LOGIN_LABEL;
};

const LABELS: Record<Section, string> = { [Section.Before]: 'Before login', [Section.After]: 'After login' };

export type SectionBox = { section: Section; label: string; x: number; y: number; width: number; height: number };

export type LoginStep = { label: string; from: number; to: number; y: number };

type Placed = { frames: CanvasFrame[]; rows: CanvasRow[]; bounds: Bounds; sections: SectionBox[]; login: LoginStep | null };

const layoutOf = (pages: CanvasPage[], devices: Devices, heights: Heights, tree: Tree) =>
  layoutFlows(pages, columnsOfPages(pages.map((page) => page.route)), devices, heights, Object.fromEntries(Object.entries(tree).filter(([route]) => pages.some((page) => page.route === route))));

const boxOf = (section: Section, bounds: Bounds, x: number): SectionBox => ({ section, label: LABELS[section], x, y: bounds.y, width: bounds.width, height: bounds.height });

export function sectionedLayout(pages: CanvasPage[], gates: Gates, devices: Devices, heights: Heights, tree: Tree): Placed {
  const behind = pages.filter((page) => gates[page.route] === Gate.Protected);
  if (behind.length === 0) {
    return { ...layoutOf(pages, devices, heights, tree), sections: [], login: null };
  }
  const before = layoutOf(
    pages.filter((page) => !behind.includes(page)),
    devices,
    heights,
    tree
  );
  const after = layoutOf(behind, devices, heights, tree);
  const shift = before.bounds.width + LOGIN_GAP;
  const frames = [...before.frames, ...after.frames.map((frame) => ({ ...frame, x: frame.x + shift }))];
  const rows = [...before.rows, ...after.rows.map((row) => ({ ...row, x: row.x + shift }))];
  const height = Math.max(before.bounds.height, after.bounds.height);

  return {
    frames,
    rows,
    bounds: { x: 0, y: 0, width: shift + after.bounds.width, height },
    sections: [boxOf(Section.Before, { ...before.bounds, height }, 0), boxOf(Section.After, { ...after.bounds, height }, shift)],
    login: { label: loginLabelOf(pages), from: before.bounds.width, to: shift, y: height / 2 }
  };
}
