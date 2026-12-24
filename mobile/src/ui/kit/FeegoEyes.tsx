import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

const PAUSE_MIN_MS = 6000;
const PAUSE_SPAN_MS = 8000;
const HOLD_MIN_MS = 800;
const HOLD_SPAN_MS = 800;
const BLINK_SHARE = 0.2;
const LOOK_MS = 300;
const BLINK_MS = 110;
const STEP = 4;
const EYE_WIDTH = 7;
const EYE_HEIGHT = 16;
const EYE_GAP = 11;

const LOOKS = [
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 }
];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function FeegoEyes() {
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const squash = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let alive = true;

    const to = (value: Animated.Value, end: number, ms: number) =>
      new Promise<void>((resolve) => Animated.timing(value, { toValue: end, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => resolve()));

    const loop = async () => {
      while (alive) {
        await wait(PAUSE_MIN_MS + Math.random() * PAUSE_SPAN_MS);
        if (!alive) {
          return;
        }

        if (Math.random() < BLINK_SHARE) {
          await to(squash, 0.15, BLINK_MS);
          await to(squash, 1, BLINK_MS);
          continue;
        }

        const look = LOOKS[Math.floor(Math.random() * LOOKS.length)];
        await Promise.all([to(x, look.x * STEP, LOOK_MS), to(y, look.y * STEP, LOOK_MS)]);
        await wait(HOLD_MIN_MS + Math.random() * HOLD_SPAN_MS);
        await Promise.all([to(x, 0, LOOK_MS), to(y, 0, LOOK_MS)]);
      }
    };

    void loop();

    return () => {
      alive = false;
    };
  }, [x, y, squash]);

  return (
    <View style={styles.eyes}>
      <Animated.View style={[styles.eye, { transform: [{ translateX: x }, { translateY: y }, { scaleY: squash }] }]} />
      <Animated.View style={[styles.eye, { transform: [{ translateX: x }, { translateY: y }, { scaleY: squash }] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  eyes: { flexDirection: 'row', gap: EYE_GAP },
  eye: { width: EYE_WIDTH, height: EYE_HEIGHT, borderRadius: EYE_WIDTH / 2, backgroundColor: '#ffffff' }
});
