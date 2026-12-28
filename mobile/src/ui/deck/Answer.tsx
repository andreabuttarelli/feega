import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { color, face } from '../../theme';

export const ORANGE = color.primary;
export const BLUE = '#004dff';

const FULL_PX = 130;
const WORD_SIZE = 44;
const WORD_FROM = 0.55;
const WORD_TO = 1.12;
const GLOW_ALPHA = 0.55;

type TintProps = { x: SharedValue<number> };

export function AnswerGlow({ x }: TintProps) {
  const yes = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, FULL_PX], [0, GLOW_ALPHA], 'clamp') }));
  const no = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-FULL_PX, 0], [GLOW_ALPHA, 0], 'clamp') }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.glowYes, yes]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.glowNo, no]} />
    </View>
  );
}

type WordProps = TintProps & { yesWord: string; noWord: string };

export function AnswerWord({ x, yesWord, noWord }: WordProps) {
  const yes = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [20, FULL_PX], [0, 1], 'clamp'), transform: [{ scale: interpolate(x.value, [0, FULL_PX], [WORD_FROM, WORD_TO], 'clamp') }] }));
  const no = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-FULL_PX, -20], [1, 0], 'clamp'), transform: [{ scale: interpolate(x.value, [-FULL_PX, 0], [WORD_TO, WORD_FROM], 'clamp') }] }));

  return (
    <View pointerEvents="none" style={styles.words}>
      <Animated.View style={[styles.word, styles.yesAt, yes]}>
        <Text style={[styles.text, styles.yesInk]}>{yesWord}</Text>
      </Animated.View>
      <Animated.View style={[styles.word, styles.noAt, no]}>
        <Text style={[styles.text, styles.noInk]}>{noWord}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  glowYes: { backgroundColor: ORANGE },
  glowNo: { backgroundColor: BLUE },
  words: { ...StyleSheet.absoluteFill },
  word: { position: 'absolute', top: '22%', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 14, backgroundColor: 'rgba(8,8,8,0.72)' },
  yesAt: { left: 22 },
  noAt: { right: 22 },
  text: { fontFamily: face.strong, fontSize: WORD_SIZE, lineHeight: WORD_SIZE + 6, letterSpacing: -WORD_SIZE * 0.04 },
  yesInk: { color: '#ff8a3d' },
  noInk: { color: '#7aa2ff' }
});
