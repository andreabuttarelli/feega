import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = { blurPx: number; dim: number; style?: StyleProp<ViewStyle> };

const INK = '8,8,8';
const NATIVE_DIM_BOOST = 0.3;

export function Veil({ blurPx, dim, style }: Props) {
  const web = Platform.OS === 'web';
  const alpha = web ? dim : Math.min(dim + NATIVE_DIM_BOOST, 1);
  const blur = web ? ({ backdropFilter: `blur(${blurPx}px)`, WebkitBackdropFilter: `blur(${blurPx}px)` } as object) : {};

  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(${INK},${alpha})` }, blur, style]} />;
}
