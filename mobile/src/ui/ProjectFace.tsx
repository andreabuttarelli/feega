import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { SHAPES, outlineOf } from '../state/face-shapes';
import { Tone, type Look } from '../state/project-face';
import { ChatStatus } from '../state/status';
import { color, radius } from '../theme';
import { FACES, inkOn } from './agent-face';
import { drawn } from './Avatar';
import { useMoving } from './pixel/use-moving';

const TONE_FILL: Record<Tone, string> = { [Tone.Orange]: color.primary, [Tone.Blue]: color.feego, [Tone.Neutral]: color.inputHover };

const BALL = 40;
const CENTRE = 20;
const PAD = 6;
const VIEW = BALL + PAD * 2;
const BODY_SHARE = 0.9;
const DOT_RATIO = 0.3;
const PULSE_MS = 900;
const PULSE_LOW = 0.3;
const SWAY_MS = 1400;
const SWAY_DEGREES = 6;

const outlines = new Map<string, string>();

const outlineFor = (id: string): string => {
  const known = outlines.get(id);
  if (known) {
    return known;
  }

  const row = SHAPES.find((one) => one.id === id) ?? SHAPES[0];
  const path = outlineOf(row);
  outlines.set(id, path);

  return path;
};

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
  const row = SHAPES.find((one) => one.id === look.shape) ?? SHAPES[0];
  const spec = FACES[look.face] ?? FACES.wide;
  const fill = TONE_FILL[look.tone];
  const ink = inkOn(fill);
  const path = useMemo(() => outlineFor(look.shape), [look.shape]);
  const drawSize = (size * VIEW * BODY_SHARE) / BALL;
  const working = status === ChatStatus.Working;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Beat working={working}>
        <Svg width={drawSize} height={drawSize} viewBox={`${-PAD} ${-PAD} ${VIEW} ${VIEW}`}>
          <Path d={path} fill={fill} />
          <G transform={`translate(${CENTRE} ${CENTRE + row.lift}) scale(${row.fit}) translate(${-CENTRE} ${-CENTRE})`}>
            <G transform={`rotate(${spec.roll} ${CENTRE} ${CENTRE})`}>{spec.features.map((feature, at) => drawn(feature, spec.yaw, ink, at))}</G>
          </G>
        </Svg>
      </Beat>
      {status === ChatStatus.Idle ? null : <Dot size={Math.round(size * DOT_RATIO)} breathing={working} />}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', right: 0, bottom: 0, borderRadius: radius.full, borderWidth: 2, borderColor: color.panel, backgroundColor: color.paper }
});
