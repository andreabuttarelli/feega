import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const INK = '#080808';

export function TopScrim({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id="top" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={INK} stopOpacity="0.82" />
          <Stop offset="1" stopColor={INK} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#top)" />
    </Svg>
  );
}
