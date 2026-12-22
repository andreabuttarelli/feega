import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { radius } from '../theme';
import { pixelField } from './pixels';

const COLS = 18;
const COVER_RADIUS = radius.lg;

type Props = { seed: number; height: number; children?: React.ReactNode };

export function PixelCover({ seed, height, children }: Props) {
  const [width, setWidth] = useState(0);
  const size = width / COLS;
  const rows = Math.max(1, Math.ceil(height / (size || 1)));
  const cells = width ? pixelField(seed, COLS, rows) : [];

  return (
    <View style={{ height, overflow: 'hidden', borderRadius: COVER_RADIUS, backgroundColor: '#0a0a0a' }} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
      <Svg width={width} height={height} style={{ position: 'absolute' }}>
        {cells.map((cell) => (
          <Rect key={`${cell.col}-${cell.row}`} x={cell.col * size} y={cell.row * size} width={size + 0.5} height={size + 0.5} fill={cell.tone} />
        ))}
      </Svg>
      {children}
    </View>
  );
}
