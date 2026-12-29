import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { FACES, FACE_COLORS, SHAPES, type Look } from '../../../packages/faces/src';
import { ChatStatus } from '../state/status';
import { color, radius } from '../theme';
import { GrainBody } from './GrainBody';
import { LivingFeatures } from './LivingFeatures';
import { useMoving } from './pixel/use-moving';

const DOT_RATIO = 0.3;
const PULSE_MS = 900;
const PULSE_LOW = 0.3;
const FACE_NAMES = Object.keys(FACES);

export function Dot({ size, breathing }: { size: number; breathing: boolean }) {
  const moving = useMoving();
  const level = useRef(new Animated.Value(1)).current;
  const live = breathing && moving;

  useEffect(() => {
    if (!live) {
      level.setValue(1);

      return;
    }

    const ease = Easing.inOut(Easing.quad);
    const loop = Animated.loop(Animated.sequence([Animated.timing(level, { toValue: PULSE_LOW, duration: PULSE_MS, easing: ease, useNativeDriver: true }), Animated.timing(level, { toValue: 1, duration: PULSE_MS, easing: ease, useNativeDriver: true })]));
    loop.start();

    return () => loop.stop();
  }, [live, level]);

  return <Animated.View style={[styles.dot, { width: size, height: size, opacity: level }]} />;
}

type Props = { look: Look; size: number; status?: ChatStatus };

export function ProjectFace({ look, size, status = ChatStatus.Idle }: Props) {
  const row = SHAPES[look.shape] ?? SHAPES[0];
  const face = FACE_NAMES[look.face] ?? FACE_NAMES[0];
  const working = status === ChatStatus.Working;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GrainBody shape={row.id} color={FACE_COLORS[look.color]} seed={look.seed} size={size} />
      <LivingFeatures key={face} start={face} row={row} size={size} />
      {status === ChatStatus.Idle ? null : <Dot size={Math.round(size * DOT_RATIO)} breathing={working} />}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', right: 0, bottom: 0, borderRadius: radius.full, borderWidth: 2, borderColor: color.panel, backgroundColor: color.paper }
});
