import type { FigmaNode, FigmaTextStyle } from './figma-file';

export type Measured = { w: number; h: number };

export type TextMeasure = (text: string, style: FigmaTextStyle, width: number | null) => Measured;

const HUG = 'HUG';
const FILL = 'FILL';
const FIXED = 'FIXED';
const ROW = 'HORIZONTAL';
const COLUMN = 'VERTICAL';
const GRID = 'GRID';
const BETWEEN = 'SPACE_BETWEEN';

type Context = { measure: TextMeasure };

const visible = (node: FigmaNode) => (node.children ?? []).filter((child) => child.visible !== false);

const modeOf = (node: FigmaNode) => (node.layoutMode === ROW || node.layoutMode === COLUMN || node.layoutMode === GRID ? node.layoutMode : null);

const sizingH = (node: FigmaNode) => node.layoutSizingHorizontal ?? (node.absoluteBoundingBox ? FIXED : HUG);

const sizingV = (node: FigmaNode) => node.layoutSizingVertical ?? (node.absoluteBoundingBox ? FIXED : HUG);

const padX = (node: FigmaNode) => (node.paddingLeft ?? 0) + (node.paddingRight ?? 0);

const padY = (node: FigmaNode) => (node.paddingTop ?? 0) + (node.paddingBottom ?? 0);

const gapsOf = (node: FigmaNode, count: number) => Math.max(0, count - 1) * (node.itemSpacing ?? 0);

const style = (node: FigmaNode): FigmaTextStyle => node.style ?? {};

function hugW(node: FigmaNode, c: Context): number {
  if (node.type === 'TEXT') {
    return c.measure(node.characters ?? '', style(node), null).w;
  }
  const mode = modeOf(node);
  const kids = visible(node);
  if (!mode) {
    return node.absoluteBoundingBox?.width ?? 0;
  }
  const widths = kids.map((child) => widthOf(child, null, c));
  if (mode === ROW) {
    return widths.reduce((sum, w) => sum + w, 0) + gapsOf(node, kids.length) + padX(node);
  }
  if (mode === GRID) {
    const columns = node.gridColumnCount ?? 1;

    return columns * Math.max(0, ...widths) + (columns - 1) * (node.gridColumnGap ?? 0) + padX(node);
  }

  return Math.max(0, ...widths) + padX(node);
}

function widthOf(node: FigmaNode, assigned: number | null, c: Context): number {
  const mode = sizingH(node);
  if (mode === FIXED) {
    return node.absoluteBoundingBox!.width;
  }

  return mode === FILL && assigned !== null ? assigned : hugW(node, c);
}

function hugH(node: FigmaNode, w: number, c: Context): number {
  if (node.type === 'TEXT') {
    return c.measure(node.characters ?? '', style(node), sizingH(node) === HUG ? null : w).h;
  }
  const mode = modeOf(node);
  const kids = visible(node);
  if (!mode) {
    return node.absoluteBoundingBox?.height ?? 0;
  }
  const inner = w - padX(node);
  if (mode === GRID) {
    return gridRows(node, inner, c).reduce((sum, row) => sum + row, 0) + (gridRows(node, inner, c).length - 1) * (node.gridRowGap ?? 0) + padY(node);
  }
  const heights = kids.map((child) => heightOf(child, childWidth(node, child, inner, c), null, c));

  return (mode === ROW ? Math.max(0, ...heights) : heights.reduce((sum, h) => sum + h, 0) + gapsOf(node, kids.length)) + padY(node);
}

function heightOf(node: FigmaNode, w: number, assigned: number | null, c: Context): number {
  const mode = sizingV(node);
  if (mode === FIXED) {
    return node.absoluteBoundingBox!.height;
  }

  return mode === FILL && assigned !== null ? assigned : hugH(node, w, c);
}

function childWidth(parent: FigmaNode, child: FigmaNode, inner: number, c: Context): number {
  if (modeOf(parent) === ROW) {
    return widthOf(child, null, c);
  }

  return widthOf(child, inner, c);
}

function gridRows(node: FigmaNode, inner: number, c: Context): number[] {
  const columns = node.gridColumnCount ?? 1;
  const cell = (inner - (columns - 1) * (node.gridColumnGap ?? 0)) / columns;
  const kids = visible(node);
  const rows: number[] = [];
  for (let at = 0; at < kids.length; at += columns) {
    rows.push(Math.max(0, ...kids.slice(at, at + columns).map((child) => heightOf(child, widthOf(child, cell, c), null, c))));
  }

  return rows;
}

const offsetOf = (align: string | undefined, free: number) => (align === 'CENTER' ? free / 2 : align === 'MAX' ? free : 0);

function setBox(node: FigmaNode, x: number, y: number, width: number, height: number) {
  node.absoluteBoundingBox = { x, y, width, height };
}

function placeFlow(node: FigmaNode, x: number, y: number, w: number, h: number, c: Context) {
  const row = modeOf(node) === ROW;
  const kids = visible(node);
  const innerW = w - padX(node);
  const innerH = h - padY(node);
  const main = row ? innerW : innerH;
  const cross = row ? innerH : innerW;
  const fixedMain = kids.map((child) => (row ? (sizingH(child) === FILL ? null : widthOf(child, null, c)) : sizingV(child) === FILL ? null : heightOf(child, widthOf(child, innerW, c), null, c)));
  const fills = fixedMain.filter((size) => size === null).length;
  const spacing = node.itemSpacing ?? 0;
  const used = fixedMain.reduce<number>((sum, size) => sum + (size ?? 0), 0);
  const share = fills ? (main - used - gapsOf(node, kids.length)) / fills : 0;
  const sizes = fixedMain.map((size) => size ?? share);
  const free = main - sizes.reduce((sum, size) => sum + size, 0) - gapsOf(node, kids.length);
  const between = node.primaryAxisAlignItems === BETWEEN && kids.length > 1;
  const step = between ? free / (kids.length - 1) : spacing;
  let cursor = (row ? node.paddingLeft ?? 0 : node.paddingTop ?? 0) + (between || fills ? 0 : offsetOf(node.primaryAxisAlignItems, free));

  kids.forEach((child, at) => {
    const mainSize = sizes[at]!;
    const crossW = row ? mainSize : sizingH(child) === FILL ? innerW : widthOf(child, innerW, c);
    const crossH = row ? (sizingV(child) === FILL ? innerH : heightOf(child, crossW, null, c)) : mainSize;
    const crossSize = row ? crossH : crossW;
    const crossAt = (row ? node.paddingTop ?? 0 : node.paddingLeft ?? 0) + offsetOf(node.counterAxisAlignItems, cross - crossSize);
    place(child, x + (row ? cursor : crossAt), y + (row ? crossAt : cursor), crossW, crossH, c);
    cursor += mainSize + step;
  });
}

function placeGrid(node: FigmaNode, x: number, y: number, w: number, c: Context) {
  const columns = node.gridColumnCount ?? 1;
  const inner = w - padX(node);
  const cell = (inner - (columns - 1) * (node.gridColumnGap ?? 0)) / columns;
  const rows = gridRows(node, inner, c);
  const kids = visible(node);

  kids.forEach((child, at) => {
    const column = at % columns;
    const line = Math.floor(at / columns);
    const top = rows.slice(0, line).reduce((sum, row) => sum + row + (node.gridRowGap ?? 0), 0);
    const width = sizingH(child) === FIXED ? child.absoluteBoundingBox!.width : cell;
    const height = sizingV(child) === FIXED ? child.absoluteBoundingBox!.height : rows[line]!;
    place(child, x + (node.paddingLeft ?? 0) + column * (cell + (node.gridColumnGap ?? 0)), y + (node.paddingTop ?? 0) + top, width, height, c);
  });
}

function place(node: FigmaNode, x: number, y: number, w: number, h: number, c: Context) {
  const relative = node.absoluteBoundingBox;
  setBox(node, x, y, w, h);
  const mode = modeOf(node);
  if (mode === GRID) {
    placeGrid(node, x, y, w, c);
  }
  if (mode === ROW || mode === COLUMN) {
    placeFlow(node, x, y, w, h, c);
  }
  if (!mode && relative) {
    for (const child of visible(node)) {
      const at = child.absoluteBoundingBox!;
      const width = widthOf(child, null, c);
      place(child, x + at.x, y + at.y, width, heightOf(child, width, null, c), c);
    }
  }
}

export function solveLayout(root: FigmaNode, width: number, measure: TextMeasure): void {
  const c: Context = { measure };
  const w = sizingH(root) === FIXED ? width : hugW(root, c);
  const h = sizingV(root) === FIXED ? root.absoluteBoundingBox!.height : hugH(root, w, c);
  place(root, 0, 0, w, h, c);
}
