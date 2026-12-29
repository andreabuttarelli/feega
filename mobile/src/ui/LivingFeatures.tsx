import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { BALL, BEAT_MOVES, BODY_SHARE, CENTRE, PAD, VIEW, decalMatrix, fitMatrix, joined, morphArcPath, turned, type Matrix, type MorphFeature, type MoveOp, type ShapeRow } from '../../../packages/faces/src';
import { useLivingFace, type Mood, type Nudge } from './use-living-face';

const INK = '#ffffff';
const SMALL_FACE = 90;
const HALF_RATE_MS = 30;
const FULL_RATE_MS = 0;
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

  return useMemo(() => {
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
  }, [move, progress, unit]);
}

function Shape({ feature, yaw, place }: { feature: MorphFeature; yaw: number; place: Matrix }) {
  if (feature.kind === 'arc') {
    return <Path transform={joined(place, decalMatrix(feature.x + yaw, feature.y))} d={morphArcPath(feature)} fill="none" stroke={INK} strokeWidth={feature.weight} strokeLinecap="round" />;
  }

  return <Rect transform={joined(place, decalMatrix(feature.x + yaw, feature.y), turned(feature.tilt))} x={-feature.w / 2} y={-feature.h / 2} width={feature.w} height={feature.h} rx={Math.min(feature.w, feature.h) / 2} fill={INK} />;
}

type Props = { start: string; row: ShapeRow; size: number; mood?: Mood };

function Drawing({ start, row, mood, drawSize, onNudge }: { start: string; row: ShapeRow; mood?: Mood; drawSize: number; onNudge: (nudge: Nudge | null) => void }) {
  const spec = useLivingFace(start, drawSize < SMALL_FACE ? HALF_RATE_MS : FULL_RATE_MS, onNudge, mood);
  const place = joined(fitMatrix(row), turned(spec.roll, CENTRE, CENTRE));

  return (
    <Svg width={drawSize} height={drawSize} viewBox={`${-PAD} ${-PAD} ${VIEW} ${VIEW}`}>
      {spec.features.map((feature, at) => (
        <Shape key={at} feature={feature} yaw={spec.yaw} place={place} />
      ))}
    </Svg>
  );
}

export function LivingFeatures({ start, row, size, mood }: Props) {
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const unit = (size * BODY_SHARE) / BALL;
  const transform = useMove(nudge, unit);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centre, { transform }]}>
      <Drawing start={start} row={row} mood={mood} drawSize={VIEW * unit} onNudge={setNudge} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' }
});
