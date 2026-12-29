import { StyleSheet, View } from 'react-native';
import { DEFAULT_FEEGO, FACE_COLORS, FEEGO_COLOR, FEEGO_SEED, shapeOf } from '../../../packages/faces/src';
import { GrainBody } from './GrainBody';
import { LivingFeatures } from './LivingFeatures';

const STILL = { x: 0, y: 0 };
const ROW = shapeOf(DEFAULT_FEEGO.shape);

export function FeegoFace({ size, gaze = STILL }: { size: number; gaze?: { x: number; y: number } }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GrainBody shape={ROW.id} color={FACE_COLORS[FEEGO_COLOR]} seed={FEEGO_SEED} size={size} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: gaze.x }, { translateY: gaze.y }] }]}>
        <LivingFeatures start={DEFAULT_FEEGO.face} row={ROW} size={size} />
      </View>
    </View>
  );
}
