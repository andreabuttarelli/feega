import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { G } from 'react-native-svg';
import { FACE_COLORS } from '../state/face-colors';
import { SHAPES } from '../state/face-shapes';
import type { Look } from '../state/project-face';
import { ChatStatus } from '../state/status';
import { color, radius } from '../theme';
import { FACES } from './agent-face';
import { drawn } from './Avatar';
import { CENTRE, GrainBody } from './GrainBody';
import { useMoving } from './pixel/use-moving';

const INK = '#ffffff';
const DOT_RATIO = 0.3;
const PULSE_MS = 900;
const PULSE_LOW = 0.3;
const SWAY_MS = 1400;
const SWAY_DEGREES = 6;
const FACE_NAMES = Object.keys(FACES);

function Beat({ working, children }: { working: boolean; children: React.ReactNode }) {
  const moving = useMoving();
  const phase = useRef(new Animated.Value(0)).current;
  const live = working && moving;

  useEffect(() => {
    if (!live) {
      phase.setValue(0);

      return;
    }

    const ease = Easing.inOut(Easing.quad);
    const loop = Animated.loop(Animated.sequence([Animated.timing(phase, { toValue: 1, duration: SWAY_MS, easing: ease, useNativeDriver: true }), Animated.timing(phase, { toValue: -1, duration: SWAY_MS * 2, easing: ease, useNativeDriver: true }), Animated.timing(phase, { toValue: 0, duration: SWAY_MS, easing: ease, useNativeDriver: true })]));
    loop.start();

    return () => loop.stop();
  }, [live, phase]);

  const rotate = phase.interpolate({ inputRange: [-1, 1], outputRange: [`-${SWAY_DEGREES}deg`, `${SWAY_DEGREES}deg`] });

  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
}

function Dot({ size, breathing }: { size: number; breathing: boolean }) {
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
  const spec = FACES[FACE_NAMES[look.face]] ?? FACES.wide;
  const working = status === ChatStatus.Working;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Beat working={working}>
        <GrainBody shape={row.id} color={FACE_COLORS[look.color]} seed={look.seed} size={size}>
          <G transform={`translate(${CENTRE} ${CENTRE + row.lift}) scale(${row.fit}) translate(${-CENTRE} ${-CENTRE})`}>
            <G transform={`rotate(${spec.roll} ${CENTRE} ${CENTRE})`}>{spec.features.map((feature, at) => drawn(feature, spec.yaw, INK, at))}</G>
          </G>
        </GrainBody>
      </Beat>
      {status === ChatStatus.Idle ? null : <Dot size={Math.round(size * DOT_RATIO)} breathing={working} />}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', right: 0, bottom: 0, borderRadius: radius.full, borderWidth: 2, borderColor: color.panel, backgroundColor: color.paper }
});
