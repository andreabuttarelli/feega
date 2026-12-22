import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { color } from '../theme';
import { pixelsOf } from './pixel-field';

const COLS = 14;
const FADE_EXPONENT = 1.6;
const MAX_OPACITY = 0.32;

export function Pixels({ height, seed }: { height: number; seed: number }) {
  const [width, setWidth] = useState(0);
  const size = width / COLS;
  const rows = Math.ceil(height / (size || 1));
  const cells = useMemo(() => (width ? pixelsOf({ seed, cols: COLS, rows, fade: FADE_EXPONENT }) : []), [seed, width, rows]);

  return (
    <View pointerEvents="none" style={[styles.box, { height }]} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        {cells.map((cell) => (
          <Rect key={`${cell.col}-${cell.row}`} x={cell.col * size} y={cell.row * size} width={size - 1} height={size - 1} fill={cell.blue ? color.accent : color.primary} opacity={cell.strength * MAX_OPACITY} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' }
});
