import { StyleSheet, View } from 'react-native';
import { FACE_COLORS, FEEGO_COLOR, FEEGO_SEED } from '../../../packages/faces/src';
import { color, radius } from '../theme';
import { GrainBody } from './GrainBody';

const EYE_W = 0.1;
const EYE_H = 0.22;
const EYE_GAP = 0.14;

const STILL = { x: 0, y: 0 };

export function FeegoFace({ size, gaze = STILL }: { size: number; gaze?: { x: number; y: number } }) {
  const eye = { width: Math.round(size * EYE_W), height: Math.round(size * EYE_H), borderRadius: radius.full, backgroundColor: color.primaryInk };

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GrainBody shape="circle" color={FACE_COLORS[FEEGO_COLOR]} seed={FEEGO_SEED} size={size} />
      <View style={[styles.eyes, { gap: Math.round(size * EYE_GAP), transform: [{ translateX: gaze.x }, { translateY: gaze.y }] }]}>
        <View style={eye} />
        <View style={eye} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyes: { position: 'absolute', flexDirection: 'row' }
});
