import { useMemo } from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const SEED = 17;
const CURVE = 2.1;
const SOLID_ROWS = 1;

const hash = (x: number, y: number): number => {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(SEED + 3266489917, 374761393);
  h = Math.imul(h ^ (h >>> 13), 1274126177);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

type Props = { width: number; height: number; cell: number; ground: string };

export function Dissolve({ width, height, cell, ground }: Props) {
  const d = useMemo(() => {
    const cols = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    let path = '';

    for (let row = 0; row < rows; row++) {
      const chance = row >= rows - SOLID_ROWS ? 1 : Math.pow((row + 1) / rows, CURVE);
      for (let col = 0; col < cols; col++) {
        if (hash(col, row) < chance) {
          path += `M${col * cell} ${row * cell}h${cell}v${cell}h-${cell}z`;
        }
      }
    }

    return path;
  }, [width, height, cell]);

  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs>
        <LinearGradient id="fall" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={ground} stopOpacity="0" />
          <Stop offset="1" stopColor={ground} stopOpacity="1" />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#fall)" />
      <Path d={d} fill={ground} />
    </Svg>
  );
}
