import { StyleSheet, View } from 'react-native';
import { FACE_COLORS, FEEGO_COLOR } from '../state/face-colors';
import { color, radius } from '../theme';
import { GrainBody } from './GrainBody';

const EYE_W = 0.1;
const EYE_H = 0.22;
const EYE_GAP = 0.14;
const FEEGO_SEED = 1;

export function FeegoFace({ size }: { size: number }) {
  const eye = { width: Math.round(size * EYE_W), height: Math.round(size * EYE_H), borderRadius: radius.full, backgroundColor: color.primaryInk };

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GrainBody shape="circle" color={FACE_COLORS[FEEGO_COLOR]} seed={FEEGO_SEED} size={size} />
      <View style={[styles.eyes, { gap: Math.round(size * EYE_GAP) }]}>
        <View style={eye} />
        <View style={eye} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyes: { position: 'absolute', flexDirection: 'row' }
});
