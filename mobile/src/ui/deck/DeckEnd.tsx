import { Check } from 'lucide-react-native';
import { useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect } from 'react';
import { paletteOf } from '../../../../packages/swipe-model/src';
import { FACE_COLORS, FEEGO_COLOR } from '../../state/face-colors';
import { color, face, space } from '../../theme';
import { PixelField } from './PixelField';
import type { Tally } from './types';

const SPARKS = 64;
const BURST_MS = 1000;
const SPARK_PX = 10;
const REACH = 190;
const SEED = 29;
const ORANGE_FACE = 0;
const SPARK_COLORS = [ORANGE_FACE, FEEGO_COLOR].flatMap((at) => FACE_COLORS[at].ramp.slice(0, 4));
const FIELD_COLORS = paletteOf(FACE_COLORS[FEEGO_COLOR].ramp);

const unit = (index: number, salt: number): number => {
  let h = Math.imul(index + 374761393, 668265263) ^ Math.imul(salt + SEED, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function Spark({ index, progress }: { index: number; progress: Animated.Value }) {
  const angle = unit(index, 1) * Math.PI * 2;
  const reach = REACH * (0.35 + unit(index, 2) * 0.65);
  const size = SPARK_PX * (0.6 + unit(index, 3) * 0.9);
  const hue = SPARK_COLORS[Math.floor(unit(index, 4) * SPARK_COLORS.length)];

  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        backgroundColor: hue,
        opacity: progress.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
        transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * reach] }) }, { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * reach] }) }]
      }}
    />
  );
}

const plural = (count: number, word: string): string => `${count} ${word}`;

const lineOf = (tally: Tally): string => [tally.applied > 0 && plural(tally.applied, 'applied'), tally.sent > 0 && plural(tally.sent, 'sent'), tally.declined > 0 && plural(tally.declined, 'declined'), tally.later > 0 && plural(tally.later, 'for later')].filter(Boolean).join(' · ');

type Props = { tally: Tally; tookLabel: string | null; frozenAt?: number; onDone: () => void; width: number; height: number };

export function DeckEnd({ tally, tookLabel, frozenAt, onDone, width, height }: Props) {
  const progress = useRef(new Animated.Value(frozenAt ?? 0)).current;
  const total = tally.applied + tally.sent + tally.declined + tally.later;

  useEffect(() => {
    if (frozenAt !== undefined) {
      return;
    }

    Animated.timing(progress, { toValue: 1, duration: BURST_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [progress, frozenAt]);

  return (
    <View style={styles.root}>
      <PixelField colors={FIELD_COLORS} width={width} height={height} cellPx={18} blurPx={6} phase={0.3} style={styles.field} />
      <View style={styles.dim} />
      <View style={styles.centre}>
        <View style={styles.sparks}>
          {Array.from({ length: SPARKS }, (_, index) => (
            <Spark key={index} index={index} progress={progress} />
          ))}
        </View>
        <View style={styles.seal}>
          <Check size={44} color={color.primaryInk} strokeWidth={3} />
        </View>
        <Text style={styles.title}>{total === 1 ? 'You decided 1' : `You decided ${total}`}</Text>
        <Text style={styles.line}>{lineOf(tally)}</Text>
        {tookLabel ? <Text style={styles.took}>{tookLabel}</Text> : null}
      </View>
      <View style={styles.foot}>
        <Pressable style={styles.button} onPress={onDone} accessibilityRole="button" accessibilityLabel="Back to chats">
          <Text style={styles.buttonText}>Back to chats</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#080808' },
  field: { position: 'absolute' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,8,8,0.55)' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s3 },
  sparks: { position: 'absolute', width: 0, height: 0, top: '38%' },
  seal: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: color.primary, marginBottom: space.s4 },
  title: { fontFamily: face.strong, fontSize: 36, lineHeight: 40, letterSpacing: -1.4, color: color.bright },
  line: { fontFamily: face.body, fontSize: 17, lineHeight: 24, color: '#e6e6e6' },
  took: { fontFamily: face.body, fontSize: 14, lineHeight: 20, color: color.text2 },
  foot: { paddingHorizontal: space.gutter, paddingBottom: 46 },
  button: { height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 32, backgroundColor: color.primary },
  buttonText: { fontFamily: face.strong, fontSize: 19, color: color.primaryInk }
});
