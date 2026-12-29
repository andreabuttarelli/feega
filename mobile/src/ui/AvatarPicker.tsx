import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DEFAULT_FEEGO, FACE_COLORS, SHAPE_IDS, colorOf, isDefaultFeego, shapeOf, type FeegoLook } from '../../../packages/faces/src';
import type { SpeakerLook } from '../state/speaker';
import { TAP, color, radius, space, type } from '../theme';
import { AgentFace } from './AgentFace';
import { GrainBody } from './GrainBody';

const PREVIEW = 96;
const CHOICE = 28;
const DOT = 22;

export function AvatarPicker({ look, onChoose }: { look: SpeakerLook; onChoose: (look: FeegoLook) => void }) {
  const { seed, ...chosen } = look;

  return (
    <View style={styles.picker}>
      <View style={styles.preview}>
        <AgentFace look={look} size={PREVIEW} />
      </View>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Shape">
        {SHAPE_IDS.map((shape) => (
          <Pressable key={shape} style={[styles.choice, shape === look.shape && styles.chosen]} onPress={() => onChoose({ ...chosen, shape })} accessibilityRole="radio" accessibilityState={{ checked: shape === look.shape }} accessibilityLabel={shape}>
            <GrainBody shape={shapeOf(shape).id} color={colorOf(look.color)} seed={seed} size={CHOICE} />
          </Pressable>
        ))}
      </View>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Colour">
        {FACE_COLORS.map((one) => (
          <Pressable key={one.base} style={[styles.choice, one.base === look.color && styles.chosen]} onPress={() => onChoose({ ...chosen, color: one.base })} accessibilityRole="radio" accessibilityState={{ checked: one.base === look.color }} accessibilityLabel={one.base}>
            <View style={[styles.dot, { backgroundColor: one.base }]} />
          </Pressable>
        ))}
      </View>
      <Pressable style={styles.reset} disabled={isDefaultFeego(chosen)} onPress={() => onChoose(DEFAULT_FEEGO)} accessibilityRole="button">
        <Text style={[styles.resetText, isDefaultFeego(chosen) && styles.off]}>Reset</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space.s3 },
  preview: { alignItems: 'center', paddingVertical: space.s2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s1 },
  choice: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, borderWidth: 2, borderColor: 'transparent' },
  chosen: { borderColor: color.bright },
  dot: { width: DOT, height: DOT, borderRadius: radius.full },
  reset: { minHeight: TAP, alignItems: 'center', justifyContent: 'center' },
  resetText: type.label,
  off: { color: color.text3 }
});
