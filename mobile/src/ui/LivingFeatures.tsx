import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { BALL, BEAT_MOVES, BODY_SHARE, CENTRE, PAD, VIEW, decalTransform, fitTransform, morphArcPath, type MorphFeature, type MoveOp, type ShapeRow } from '../../../packages/faces/src';
import { useLivingFace, type Nudge } from './use-living-face';

const INK = '#ffffff';
const REST: Record<MoveOp, number> = { translateY: 0, scale: 1, rotate: 0 };

function useMove(nudge: Nudge | null, unit: number) {
  const progress = useRef(new Animated.Value(0)).current;
  const move = nudge ? BEAT_MOVES[nudge.move] : null;

  useEffect(() => {
    if (!nudge) {
      return;
    }

    progress.setValue(0);
    const run = Animated.timing(progress, { toValue: 1, duration: BEAT_MOVES[nudge.move].ms, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true });
    run.start();

    return () => (run.stop(), progress.setValue(0));
  }, [nudge, progress]);

  if (!move) {
    return [];
  }

  const inputRange = move.frames.map((frame) => frame.at);
  const track = (op: MoveOp) => move.frames.map((frame) => frame.ops[op] ?? REST[op]);

  return [
    { translateY: progress.interpolate({ inputRange, outputRange: track('translateY').map((value) => value * unit) }) },
    { scale: progress.interpolate({ inputRange, outputRange: track('scale') }) },
    { rotate: progress.interpolate({ inputRange, outputRange: track('rotate').map((value) => `${value}deg`) }) }
  ];
}

function Shape({ feature, yaw }: { feature: MorphFeature; yaw: number }) {
  if (feature.kind === 'arc') {
    return (
      <G transform={decalTransform(feature.x + yaw, feature.y)}>
        <Path d={morphArcPath(feature)} fill="none" stroke={INK} strokeWidth={feature.weight} strokeLinecap="round" />
      </G>
    );
  }

  return (
    <G transform={decalTransform(feature.x + yaw, feature.y, feature.tilt)}>
      <Rect x={-feature.w / 2} y={-feature.h / 2} width={feature.w} height={feature.h} rx={Math.min(feature.w, feature.h) / 2} fill={INK} />
    </G>
  );
}

type Props = { start: string; row: ShapeRow; size: number };

export function LivingFeatures({ start, row, size }: Props) {
  const { spec, nudge } = useLivingFace(start);
  const unit = (size * BODY_SHARE) / BALL;
  const drawSize = VIEW * unit;
  const transform = useMove(nudge, unit);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centre, { transform }]}>
      <Svg width={drawSize} height={drawSize} viewBox={`${-PAD} ${-PAD} ${VIEW} ${VIEW}`}>
        <G transform={fitTransform(row)}>
          <G transform={`rotate(${spec.roll} ${CENTRE} ${CENTRE})`}>
            {spec.features.map((feature, at) => (
              <Shape key={at} feature={feature} yaw={spec.yaw} />
            ))}
          </G>
        </G>
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' }
});
