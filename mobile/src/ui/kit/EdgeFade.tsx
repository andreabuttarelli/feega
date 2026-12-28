import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { color } from '../../theme';

const GRADIENT_ID = 'edge-fade';
const FADE_HEIGHT = 24;

export function EdgeFade() {
  return (
    <Svg pointerEvents="none" style={styles.fade} width="100%" height={FADE_HEIGHT}>
      <Defs>
        <LinearGradient id={GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color.panel} stopOpacity={1} />
          <Stop offset="1" stopColor={color.panel} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={FADE_HEIGHT} fill={`url(#${GRADIENT_ID})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, left: 0, right: 0 }
});

const SIDE_ID = 'side-fade';
const SIDE_WIDTH = 32;

export function SideFade() {
  return (
    <Svg pointerEvents="none" style={sideStyles.fade} width={SIDE_WIDTH} height="100%">
      <Defs>
        <LinearGradient id={SIDE_ID} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={color.panel} stopOpacity={0} />
          <Stop offset="1" stopColor={color.panel} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={SIDE_WIDTH} height="100%" fill={`url(#${SIDE_ID})`} />
    </Svg>
  );
}

const sideStyles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, right: 0, bottom: 0 }
});
