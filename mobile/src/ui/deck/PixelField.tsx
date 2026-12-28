import { useEffect, useMemo, useState } from 'react';
import { Image, Platform, type ImageStyle, type StyleProp } from 'react-native';
import { fieldCells } from '../../../../packages/swipe-model/src';
import { cellsToPixels, indexedBmp } from '../pixel/bmp';
import { useMoving } from '../pixel/use-moving';

const BITMAP_CELL = 4;
const FRAME_MS = 160;
const PHASE_PER_SECOND = 0.012;
const BLEED_CELLS = 2;

type Props = {
  colors: readonly string[];
  width: number;
  height: number;
  cellPx: number;
  blurPx: number;
  phase?: number;
  style?: StyleProp<ImageStyle>;
};

const uriOf = (colors: readonly string[], cols: number, rows: number, phase: number): string =>
  `data:image/bmp;base64,${indexedBmp(cols * BITMAP_CELL, rows * BITMAP_CELL, colors, cellsToPixels(fieldCells({ cols, rows, colors, phase }), cols, rows, BITMAP_CELL))}`;

const SMOOTHING = Platform.select<object>({ web: { imageRendering: 'pixelated' }, default: {} });

export function PixelField({ colors, width, height, cellPx, blurPx, phase, style }: Props) {
  const cols = width > 0 ? Math.ceil(width / cellPx) + BLEED_CELLS : 0;
  const rows = height > 0 ? Math.ceil(height / cellPx) + BLEED_CELLS : 0;
  const moving = useMoving() && phase === undefined && cols > 0 && rows > 0;
  const [at, setAt] = useState(phase ?? 0);
  const key = colors.join();
  const uri = useMemo(() => (cols > 0 && rows > 0 ? uriOf(colors, cols, rows, at) : ''), [key, cols, rows, at]);

  useEffect(() => {
    if (!moving) {
      return;
    }

    const started = Date.now();
    const timer = setInterval(() => setAt(((Date.now() - started) / 1000) * PHASE_PER_SECOND), FRAME_MS);

    return () => clearInterval(timer);
  }, [moving]);

  if (uri === '') {
    return null;
  }

  const web = Platform.OS === 'web' ? ({ filter: `blur(${blurPx}px)` } as object) : {};

  return (
    <Image
      source={{ uri }}
      blurRadius={blurPx}
      resizeMode="stretch"
      fadeDuration={0}
      style={[{ width: cols * cellPx, height: rows * cellPx, marginLeft: -cellPx, marginTop: -cellPx }, SMOOTHING, web, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
