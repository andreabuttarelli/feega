import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { BAND_LOOP_MS, COLUMNS, Cell, PIXELS, bandCurve, cellOf } from '../../../packages/opening-progress/src';
import { barLayout } from './opening';

const CELL_COLOR: Record<Cell, string> = {
  [Cell.Full]: '#ff5100',
  [Cell.Mid]: '#c94406',
  [Cell.Low]: '#7a2d0a',
  [Cell.Off]: '#1e1e1e'
};
const BAND_COLOR = '#ff8a4d';
const CELL_RADIUS = 1;

const CURVES = Array.from({ length: COLUMNS }, (_, column) => bandCurve(column));

type Props = { screenWidth: number; fraction: number; moving: boolean };

export function PixelBar({ screenWidth, fraction, moving }: Props) {
  const { cell, gap, height } = barLayout(screenWidth);
  const width = COLUMNS * cell + (COLUMNS - 1) * gap;
  const loop = useRef(new Animated.Value(0)).current;
  const travelling = moving && fraction < 1;

  useEffect(() => {
    if (!travelling) {
      return;
    }

    loop.setValue(0);
    const run = Animated.loop(Animated.timing(loop, { toValue: 1, duration: BAND_LOOP_MS, easing: Easing.linear, useNativeDriver: true }));
    run.start();

    return () => run.stop();
  }, [loop, travelling]);

  const cells = useMemo(() => PIXELS.map((pixel) => ({ pixel, state: cellOf(pixel, fraction) })), [fraction]);
  const steps = useMemo(() => CURVES.map((curve) => ({ inputRange: curve.input, outputRange: curve.output })), []);
  const place = (column: number, row: number) => ({ left: column * (cell + gap), top: row * (cell + gap) });

  return (
    <View style={{ width, height }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.min(100, Math.floor(fraction * 100)) }}>
      <Svg width={width} height={height}>
        {cells.map(({ pixel, state }) => {
          const { left, top } = place(pixel.column, pixel.row);

          return <Rect key={pixel.key} x={left} y={top} width={cell} height={cell} rx={CELL_RADIUS} fill={CELL_COLOR[state]} />;
        })}
      </Svg>
      {travelling
        ? cells.map(({ pixel, state }) => {
            if (state !== Cell.Full) {
              return null;
            }

            const { left, top } = place(pixel.column, pixel.row);

            return <Animated.View key={pixel.key} pointerEvents="none" style={[styles.light, { left, top, width: cell, height: cell, opacity: loop.interpolate(steps[pixel.column]) }]} />;
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { position: 'absolute', backgroundColor: BAND_COLOR, borderRadius: CELL_RADIUS }
});
