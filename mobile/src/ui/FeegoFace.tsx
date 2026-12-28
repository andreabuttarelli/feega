import { StyleSheet, View } from 'react-native';
import { color, radius } from '../theme';

const EYE_W = 0.1;
const EYE_H = 0.22;
const EYE_GAP = 0.14;

export function FeegoFace({ size }: { size: number }) {
  const eye = { width: Math.round(size * EYE_W), height: Math.round(size * EYE_H), borderRadius: radius.full, backgroundColor: color.primaryInk };

  return (
    <View style={[styles.ball, { width: size, height: size, borderRadius: size / 2 }]}>
      <View style={[styles.eyes, { gap: Math.round(size * EYE_GAP) }]}>
        <View style={eye} />
        <View style={eye} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ball: { backgroundColor: color.feego, alignItems: 'center', justifyContent: 'center' },
  eyes: { flexDirection: 'row' }
});
