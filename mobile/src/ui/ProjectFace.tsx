import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { Shape, Tone, faceOf } from '../state/project-face';
import { ChatStatus } from '../state/status';
import { color, radius } from '../theme';
import { useMoving } from './pixel/use-moving';

const TONE_FILL: Record<Tone, string> = { [Tone.Orange]: color.primary, [Tone.Blue]: color.feego, [Tone.Neutral]: color.inputHover };

const shapeOf = (shape: Shape, size: number): ViewStyle => {
  const half = size / 2;
  const SHAPES: Record<Shape, ViewStyle> = {
    [Shape.Circle]: { width: size, height: size, borderRadius: half },
    [Shape.Squircle]: { width: size, height: size, borderRadius: size * 0.32 },
    [Shape.Pill]: { width: size, height: size * 0.72, borderRadius: radius.full },
    [Shape.Leaf]: { width: size, height: size, borderRadius: half, borderTopRightRadius: size * 0.12 },
    [Shape.Tile]: { width: size, height: size, borderRadius: size * 0.16 }
  };

  return SHAPES[shape];
};

const EYE_W = 0.1;
const EYE_H = 0.22;
const EYE_GAP = 0.14;
const DOT_RATIO = 0.27;
const PULSE_MS = 900;
const PULSE_LOW = 0.3;

function Pulse({ size }: { size: number }) {
  const moving = useMoving();
  const level = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!moving) {
      level.setValue(1);

      return;
    }

    const loop = Animated.loop(Animated.sequence([Animated.timing(level, { toValue: PULSE_LOW, duration: PULSE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }), Animated.timing(level, { toValue: 1, duration: PULSE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true })]));
    loop.start();

    return () => loop.stop();
  }, [moving, level]);

  return <Animated.View style={[styles.dot, { width: size, height: size, backgroundColor: color.accent, opacity: level }]} />;
}

type Props = { project: string; size: number; status?: ChatStatus };

export function ProjectFace({ project, size, status = ChatStatus.Idle }: Props) {
  const { shape, tone } = faceOf(project);
  const dot = Math.round(size * DOT_RATIO);
  const eye = { width: Math.round(size * EYE_W), height: Math.round(size * EYE_H), borderRadius: radius.full, backgroundColor: color.primaryInk };

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[shapeOf(shape, size), styles.body, { backgroundColor: TONE_FILL[tone] }]}>
        <View style={[styles.eyes, { gap: Math.round(size * EYE_GAP) }]}>
          <View style={eye} />
          <View style={eye} />
        </View>
      </View>
      {status === ChatStatus.Working ? <Pulse size={dot} /> : null}
      {status === ChatStatus.NeedsYou ? <View style={[styles.dot, { width: dot, height: dot, backgroundColor: color.primary }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', justifyContent: 'center' },
  eyes: { flexDirection: 'row' },
  dot: { position: 'absolute', right: 0, bottom: 0, borderRadius: radius.full, borderWidth: 2, borderColor: color.panel }
});
