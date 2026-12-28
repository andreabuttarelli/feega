import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import type { Look } from '../../../../packages/faces/src';
import { stageColor } from '../tokens';
import type { Size } from './crop';
import { paletteFor } from './palette';
import { PixelField } from './PixelField';
import { Veil } from './Veil';

const STAGE_CELL = 14;
const STAGE_BLUR = 6;
const STAGE_VEIL_BLUR = 10;
const STAGE_DIM = 0.28;
const DRAG_TINT_PX = 130;
const DRAG_TINT_ALPHA = 0.5;

type Props = { look: Look; x: SharedValue<number>; size: Size };

export function StageGround({ look, x, size }: Props) {
  const colors = paletteFor(look);
  const yes = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, DRAG_TINT_PX], [0, DRAG_TINT_ALPHA], 'clamp') }));
  const no = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-DRAG_TINT_PX, 0], [DRAG_TINT_ALPHA, 0], 'clamp') }));

  return (
    <View style={styles.root} pointerEvents="none">
      <PixelField colors={colors} width={size.width} height={size.height} cellPx={STAGE_CELL} blurPx={STAGE_BLUR} />
      <Veil blurPx={STAGE_VEIL_BLUR} dim={STAGE_DIM} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.yes, yes]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.no, no]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: stageColor.ground },
  yes: { backgroundColor: stageColor.yes },
  no: { backgroundColor: stageColor.no }
});
