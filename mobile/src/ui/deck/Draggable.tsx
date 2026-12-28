import { useImperativeHandle, type ReactNode, type Ref } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { DRAG_COMMIT_PX, Decision } from '../../../../packages/swipe-model/src';
import { Feel, feel } from '../../haptics';

const FLING_MS = 260;
const FLING_PX = 520;
const TILT_DEG_PER_PX = 0.055;
const LIFT_PER_PX = 0.04;

export enum YesMode {
  Fling = 'fling',
  Ask = 'ask'
}

export type DragHandle = { fling: (decision: Decision.Yes | Decision.No) => void };

type Props = { x: SharedValue<number>; yes: YesMode; onDecide: (decision: Decision.Yes | Decision.No) => void; style?: StyleProp<ViewStyle>; children: ReactNode; ref?: Ref<DragHandle> };

export function Draggable({ x, yes, onDecide, style, children, ref }: Props) {
  const settle = () => {
    x.value = withSpring(0, { damping: 16, stiffness: 180 });
  };

  const fling = (decision: Decision.Yes | Decision.No) => {
    feel(decision === Decision.Yes ? Feel.Success : Feel.Light);
    if (decision === Decision.Yes && yes === YesMode.Ask) {
      settle();
      onDecide(decision);

      return;
    }

    x.value = withTiming(decision === Decision.Yes ? FLING_PX : -FLING_PX, { duration: FLING_MS }, (done) => {
      if (done) {
        scheduleOnRN(onDecide, decision);
      }
    });
  };

  const release = (dx: number) => {
    if (dx >= DRAG_COMMIT_PX) {
      fling(Decision.Yes);

      return;
    }
    if (dx <= -DRAG_COMMIT_PX) {
      fling(Decision.No);

      return;
    }

    settle();
  };

  useImperativeHandle(ref, () => ({ fling }));

  const armed = useSharedValue(false);
  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-24, 24],
    onUpdate: (event) => {
      x.value = event.translationX;
      const now = Math.abs(event.translationX) >= DRAG_COMMIT_PX;
      if (now !== armed.value) {
        armed.value = now;
        now && scheduleOnRN(feel, Feel.Select);
      }
    },
    onDeactivate: () => {
      armed.value = false;
      scheduleOnRN(release, x.value);
    }
  });

  const move = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: -Math.abs(x.value) * LIFT_PER_PX }, { rotate: `${x.value * TILT_DEG_PER_PX}deg` }]
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.fill, style, move]}>{children}</Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
