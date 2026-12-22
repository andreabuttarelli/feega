import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { radius } from '../theme';
import { pixelField, toneAt, type Cell } from './pixels';

const COLS = 18;
const COVER_RADIUS = radius.lg;
const DRIFT_MS = 450;
const DRIFT_CELLS = 7;
const DEFAULT_HEIGHT = 0;

type Props = { seed: number; height?: number; alive?: boolean; center?: boolean; children?: React.ReactNode };

const drifted = (cells: Cell[], rows: number): Cell[] => {
  const next = cells.slice();
  for (let n = 0; n < DRIFT_CELLS; n++) {
    const at = Math.floor(Math.random() * next.length);
    const cell = next[at];
    next[at] = { ...cell, tone: toneAt(cell.row / Math.max(1, rows - 1), Math.random()) };
  }

  return next;
};

export function PixelCover({ seed, height, alive = false, center = false, children }: Props) {
  const [box, setBox] = useState({ width: 0, height: height ?? DEFAULT_HEIGHT });
  const size = box.width / COLS;
  const rows = Math.max(1, Math.ceil(box.height / (size || 1)));
  const [cells, setCells] = useState<Cell[]>([]);

  useEffect(() => {
    setCells(box.width ? pixelField(seed, COLS, rows) : []);
  }, [seed, box.width, rows]);

  useEffect(() => {
    if (!alive) {
      return;
    }

    const timer = setInterval(() => setCells((current) => (current.length ? drifted(current, rows) : current)), DRIFT_MS);

    return () => clearInterval(timer);
  }, [alive, rows]);

  const onLayout = (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout);

  return (
    <View style={[{ overflow: 'hidden', borderRadius: COVER_RADIUS, backgroundColor: '#0a0a0a' }, height ? { height } : { flex: 1 }, center && { justifyContent: 'center' }]} onLayout={onLayout}>
      <Svg width={box.width} height={box.height} style={{ position: 'absolute' }}>
        {cells.map((cell) => (
          <Rect key={`${cell.col}-${cell.row}`} x={cell.col * size} y={cell.row * size} width={size + 0.5} height={size + 0.5} fill={cell.tone} />
        ))}
      </Svg>
      {children}
    </View>
  );
}
