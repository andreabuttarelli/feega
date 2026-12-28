import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { face, stageColor, stageFont, stageLeading, stageRadius, stageSpace, stageTrack } from '../tokens';

const START_PX = 20;
const FULL_PX = 130;
const WORD_FROM = 0.55;
const WORD_TO = 1.12;
const SIDE_OFFSET = 22;

type Props = { x: SharedValue<number>; y: SharedValue<number>; yesWord: string; noWord: string };

export function AnswerWord({ x, y, yesWord, noWord }: Props) {
  const yes = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [START_PX, FULL_PX], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(x.value, [0, FULL_PX], [WORD_FROM, WORD_TO], 'clamp') }]
  }));
  const no = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [-FULL_PX, -START_PX], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(x.value, [-FULL_PX, 0], [WORD_TO, WORD_FROM], 'clamp') }]
  }));
  const change = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [-FULL_PX, -START_PX], [1, 0], 'clamp')
  }));
  const later = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [START_PX, FULL_PX], [0, 1], 'clamp')
  }));

  return (
    <View pointerEvents="none" style={styles.words}>
      <Animated.View style={[styles.word, styles.yesAt, yes]}>
        <Text style={[styles.text, styles.yesInk]}>{yesWord}</Text>
      </Animated.View>
      <Animated.View style={[styles.word, styles.noAt, no]}>
        <Text style={[styles.text, styles.noInk]}>{noWord}</Text>
      </Animated.View>
      <Animated.View style={[styles.word, styles.verticalAt, change]}>
        <Text style={[styles.text, styles.yesInk]}>Change</Text>
      </Animated.View>
      <Animated.View style={[styles.word, styles.verticalAt, later]}>
        <Text style={[styles.text, styles.noInk]}>Later</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { ...StyleSheet.absoluteFill },
  word: {
    position: 'absolute',
    top: '22%',
    paddingHorizontal: stageSpace.wordH,
    paddingVertical: stageSpace.wordV,
    borderRadius: stageRadius.word,
    backgroundColor: stageColor.pillBg
  },
  yesAt: { left: SIDE_OFFSET },
  noAt: { right: SIDE_OFFSET },
  verticalAt: { alignSelf: 'center' },
  text: {
    fontFamily: face.strong,
    fontSize: stageFont.answer,
    lineHeight: stageLeading.answer,
    letterSpacing: stageTrack.answer
  },
  yesInk: { color: stageColor.yesInk },
  noInk: { color: stageColor.noInk }
});
