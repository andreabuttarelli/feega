import type { Step } from '@feega/live-edit/theme-scales';
import type { Rect } from '../messages';
import { Snap, snap } from './snap';

export enum SpacingKind {
  Padding = 'padding',
  Margin = 'margin',
  Gap = 'gap'
}

export enum SpacingSide {
  Top = 'top',
  Right = 'right',
  Bottom = 'bottom',
  Left = 'left',
  Row = 'row',
  Column = 'column'
}

export type SpacingHandle = {
  id: string;
  kind: SpacingKind;
  side: SpacingSide;
  cssProp: string;
  value: number;
  bar: Rect;
  area: Rect;
  axis: 'x' | 'y';
  direction: 1 | -1;
};

const BAR_THICKNESS = 8;
const BAR_MIN_SPAN = 28;
const BAR_MAX_SPAN = 64;
const MIN_AREA_SIZE = 16;

const parsePx = (raw: string | undefined): number => {
  if (!raw) {
    return 0;
  }
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? Math.round(value) : 0;
};

const spanOf = (length: number): number => Math.min(BAR_MAX_SPAN, Math.max(BAR_MIN_SPAN, Math.round(length * 0.3)));

const hasGapLayout = (styles: Record<string, string>, elements: number): boolean => {
  if (elements < 2) {
    return false;
  }
  const display = styles['display'] ?? '';
  return display.includes('flex') || display.includes('grid');
};

export function dragValueOf(startValue: number, deltaPx: number, direction: 1 | -1, kind: SpacingKind, scale = 1): number {
  const safeScale = scale > 0 ? scale : 1;
  const next = Math.round(startValue + (deltaPx / safeScale) * direction);
  return kind === SpacingKind.Margin ? next : Math.max(0, next);
}

export function snappedDrag(px: number, steps: Step[] | null, mode: Snap): { px: number; step: Step | null } {
  if (!steps) {
    return { px, step: null };
  }
  const found = snap(Math.abs(px), steps, mode);

  return { px: px < 0 ? -found.px : found.px, step: found.step };
}

export function spacingHandlesOf(box: Rect, styles: Record<string, string>, override?: { id: string; value: number } | null, elements = 0): SpacingHandle[] {
  const pickVal = (id: string, raw: string | undefined) => (override?.id === id ? override.value : parsePx(raw));
  const out: SpacingHandle[] = [];
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const hSpan = spanOf(box.width);
  const vSpan = spanOf(box.height);

  const pTop = pickVal('padding-top', styles['padding-top'] ?? styles['paddingTop']);
  const pRight = pickVal('padding-right', styles['padding-right'] ?? styles['paddingRight']);
  const pBottom = pickVal('padding-bottom', styles['padding-bottom'] ?? styles['paddingBottom']);
  const pLeft = pickVal('padding-left', styles['padding-left'] ?? styles['paddingLeft']);

  const mTop = pickVal('margin-top', styles['margin-top'] ?? styles['marginTop']);
  const mRight = pickVal('margin-right', styles['margin-right'] ?? styles['marginRight']);
  const mBottom = pickVal('margin-bottom', styles['margin-bottom'] ?? styles['marginBottom']);
  const mLeft = pickVal('margin-left', styles['margin-left'] ?? styles['marginLeft']);

  const isAuto = (raw: string | undefined) => (raw ?? '').trim().toLowerCase() === 'auto';
  const hasMaxWidth = Boolean(styles['max-width'] && styles['max-width'] !== 'none');

  const pushPadding = (side: SpacingSide, cssProp: string, value: number, bar: Rect, area: Rect, axis: 'x' | 'y', direction: 1 | -1) => {
    const id = `padding-${side}`;
    if (isAuto(styles[cssProp]) || (value <= 0 && override?.id !== id)) {
      return;
    }
    out.push({ id, kind: SpacingKind.Padding, side, cssProp, value, bar, area, axis, direction });
  };

  pushPadding(
    SpacingSide.Top,
    'padding-top',
    pTop,
    { x: cx - hSpan / 2, y: box.y + Math.max(4, pTop / 2) - BAR_THICKNESS / 2, width: hSpan, height: BAR_THICKNESS },
    { x: box.x, y: box.y, width: box.width, height: Math.max(MIN_AREA_SIZE, pTop) },
    'y',
    1
  );
  pushPadding(
    SpacingSide.Bottom,
    'padding-bottom',
    pBottom,
    { x: cx - hSpan / 2, y: box.y + box.height - Math.max(4, pBottom / 2) - BAR_THICKNESS / 2, width: hSpan, height: BAR_THICKNESS },
    { x: box.x, y: box.y + box.height - Math.max(MIN_AREA_SIZE, pBottom), width: box.width, height: Math.max(MIN_AREA_SIZE, pBottom) },
    'y',
    -1
  );
  pushPadding(
    SpacingSide.Left,
    'padding-left',
    pLeft,
    { x: box.x + Math.max(4, pLeft / 2) - BAR_THICKNESS / 2, y: cy - vSpan / 2, width: BAR_THICKNESS, height: vSpan },
    { x: box.x, y: box.y, width: Math.max(MIN_AREA_SIZE, pLeft), height: box.height },
    'x',
    1
  );
  pushPadding(
    SpacingSide.Right,
    'padding-right',
    pRight,
    { x: box.x + box.width - Math.max(4, pRight / 2) - BAR_THICKNESS / 2, y: cy - vSpan / 2, width: BAR_THICKNESS, height: vSpan },
    { x: box.x + box.width - Math.max(MIN_AREA_SIZE, pRight), y: box.y, width: Math.max(MIN_AREA_SIZE, pRight), height: box.height },
    'x',
    -1
  );

  const pushMargin = (side: SpacingSide, cssProp: string, value: number, bar: Rect, area: Rect, axis: 'x' | 'y', direction: 1 | -1) => {
    const id = `margin-${side}`;
    const horizontalAuto = (side === SpacingSide.Left || side === SpacingSide.Right) && hasMaxWidth;
    if (isAuto(styles[cssProp]) || horizontalAuto || (value === 0 && override?.id !== id)) {
      return;
    }
    out.push({ id, kind: SpacingKind.Margin, side, cssProp, value, bar, area, axis, direction });
  };

  const mTopBand = Math.max(MIN_AREA_SIZE, Math.abs(mTop));
  const mBottomBand = Math.max(MIN_AREA_SIZE, Math.abs(mBottom));
  const mLeftBand = Math.max(MIN_AREA_SIZE, Math.abs(mLeft));
  const mRightBand = Math.max(MIN_AREA_SIZE, Math.abs(mRight));

  pushMargin(
    SpacingSide.Top,
    'margin-top',
    mTop,
    { x: cx - hSpan / 2, y: box.y - Math.max(10, Math.abs(mTop) / 2) - BAR_THICKNESS / 2, width: hSpan, height: BAR_THICKNESS },
    { x: box.x, y: box.y - mTopBand, width: box.width, height: mTopBand },
    'y',
    -1
  );
  pushMargin(
    SpacingSide.Bottom,
    'margin-bottom',
    mBottom,
    { x: cx - hSpan / 2, y: box.y + box.height + Math.max(10, Math.abs(mBottom) / 2) - BAR_THICKNESS / 2, width: hSpan, height: BAR_THICKNESS },
    { x: box.x, y: box.y + box.height, width: box.width, height: mBottomBand },
    'y',
    1
  );
  pushMargin(
    SpacingSide.Left,
    'margin-left',
    mLeft,
    { x: box.x - Math.max(10, Math.abs(mLeft) / 2) - BAR_THICKNESS / 2, y: cy - vSpan / 2, width: BAR_THICKNESS, height: vSpan },
    { x: box.x - mLeftBand, y: box.y, width: mLeftBand, height: box.height },
    'x',
    -1
  );
  pushMargin(
    SpacingSide.Right,
    'margin-right',
    mRight,
    { x: box.x + box.width + Math.max(10, Math.abs(mRight) / 2) - BAR_THICKNESS / 2, y: cy - vSpan / 2, width: BAR_THICKNESS, height: vSpan },
    { x: box.x + box.width, y: box.y, width: mRightBand, height: box.height },
    'x',
    1
  );

  if (hasGapLayout(styles, elements)) {
    const gapFallback = parsePx(styles['gap']);
    const rGap = override?.id === 'gap-row' ? override.value : (parsePx(styles['row-gap'] ?? styles['rowGap']) || gapFallback);
    const cGap = override?.id === 'gap-column' ? override.value : (parsePx(styles['column-gap'] ?? styles['columnGap']) || gapFallback);
    const rBand = Math.max(MIN_AREA_SIZE, rGap);
    const cBand = Math.max(MIN_AREA_SIZE, cGap);
    const flexDir = styles['flex-direction'] ?? styles['flexDirection'] ?? '';
    const isColumn = flexDir.includes('column');
    const showRow = isColumn && (rGap > 0 || override?.id === 'gap-row');
    const showCol = !isColumn && (cGap > 0 || override?.id === 'gap-column');

    if (showRow) {
      out.push({
        id: 'gap-row',
        kind: SpacingKind.Gap,
        side: SpacingSide.Row,
        cssProp: 'row-gap',
        value: rGap,
        bar: { x: cx - hSpan / 2, y: cy - BAR_THICKNESS / 2, width: hSpan, height: BAR_THICKNESS },
        area: { x: box.x, y: cy - rBand / 2, width: box.width, height: rBand },
        axis: 'y',
        direction: 1
      });
    }

    if (showCol) {
      out.push({
        id: 'gap-column',
        kind: SpacingKind.Gap,
        side: SpacingSide.Column,
        cssProp: 'column-gap',
        value: cGap,
        bar: { x: cx - BAR_THICKNESS / 2, y: cy - vSpan / 2, width: BAR_THICKNESS, height: vSpan },
        area: { x: cx - cBand / 2, y: box.y, width: cBand, height: box.height },
        axis: 'x',
        direction: 1
      });
    }
  }

  return out;
}
