import { Columns2, GripVertical, SplitSquareHorizontal, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import type { Picture } from '../transport/types';
import { TAP, color, face, font, leading, radius, space, type } from '../theme';
import { Button, ButtonLook } from './Button';
import { Load } from './use-load';
import type { Shots } from './use-pictures';

enum Layout {
  Wipe = 'wipe',
  Side = 'side'
}

const OTHER: Record<Layout, { next: Layout; label: string }> = {
  [Layout.Wipe]: { next: Layout.Side, label: 'Show side by side' },
  [Layout.Side]: { next: Layout.Wipe, label: 'Show one over the other' }
};

const PHONE_ASPECT = 390 / 844;
const HEAD = TAP + space.s4;
const FOOT = leading.b + space.s6;
const HALF = 0.5;
const STEP = 0.1;
const LINE = 2;
const STEPS = [
  { name: 'increment', label: 'Show more of before' },
  { name: 'decrement', label: 'Show more of after' }
];

type Size = { width: number; height: number };

const fitted = (room: Size, aspect: number): Size => {
  const width = Math.min(room.width, room.height * aspect);

  return { width, height: width / aspect };
};

const bounded = (value: number): number => {
  'worklet';

  return Math.min(1, Math.max(0, value));
};

function useAspect(uri: string): number {
  const [aspect, setAspect] = useState(PHONE_ASPECT);

  useEffect(() => {
    Image.getSize(uri, (width, height) => height > 0 && setAspect(width / height), () => undefined);
  }, [uri]);

  return aspect;
}

function Tag({ text, side }: { text: string; side: 'left' | 'right' }) {
  return (
    <View style={[styles.tag, { [side]: space.s2 }]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text style={styles.tagText}>{text}</Text>
    </View>
  );
}

type WipeProps = { before: string; after: string; room: Size };

function Wipe({ before, after, room }: WipeProps) {
  const size = fitted(room, useAspect(after));
  const cut = useSharedValue(HALF);
  const [said, setSaid] = useState(HALF);

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (event) => {
      cut.value = bounded(event.x / size.width);
    },
    onUpdate: (event) => {
      cut.value = bounded(event.x / size.width);
    },
    onFinalize: () => {
      scheduleOnRN(setSaid, cut.value);
    }
  });

  const step = ({ nativeEvent }: AccessibilityActionEvent) => {
    const next = bounded(cut.value + (nativeEvent.actionName === STEPS[0].name ? STEP : -STEP));
    cut.value = next;
    setSaid(next);
  };

  const clip = useAnimatedStyle(() => ({ width: cut.value * size.width }));
  const edge = useAnimatedStyle(() => ({ transform: [{ translateX: cut.value * size.width - TAP / 2 }] }));
  const percent = Math.round(said * 100);

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.stage, size]}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Before and after"
        accessibilityHint="Swipe up or down to show more of before or after"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% before, ${100 - percent}% after`}
        accessibilityActions={STEPS}
        onAccessibilityAction={step}
      >
        <Image source={{ uri: after }} style={size} resizeMode="contain" />
        <Animated.View style={[styles.clip, clip]}>
          <Image source={{ uri: before }} style={size} resizeMode="contain" />
        </Animated.View>
        <Tag text="Before" side="left" />
        <Tag text="After" side="right" />
        <Animated.View style={[styles.edge, edge]} pointerEvents="none">
          <View style={styles.line} />
          <View style={styles.grip}>
            <GripVertical size={18} color={color.paperInk} />
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function Half({ label, picture, room }: { label: string; picture: Picture; room: Size }) {
  const size = fitted({ width: (room.width - space.s2) / 2, height: room.height }, useAspect('uri' in picture ? picture.uri : ''));

  if ('uri' in picture) {
    return (
      <View style={[styles.stage, size]}>
        <Image source={{ uri: picture.uri }} style={size} resizeMode="contain" accessibilityLabel={`${label} picture`} />
        <Tag text={label} side="left" />
      </View>
    );
  }

  return (
    <View style={[styles.stage, styles.missing, size]} accessible accessibilityLabel={`${label}. ${picture.reason}`}>
      <Text style={styles.reason}>{picture.reason}</Text>
      <Tag text={label} side="left" />
    </View>
  );
}

type Props = { title: string; shots: Shots; onRetry: () => void; onClose: () => void };

export function BeforeAfter({ title, shots, onRetry, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const [view, setView] = useState(Layout.Wipe);
  const pictures = shots.state === Load.Ready ? shots.pictures : null;
  const pair = pictures && 'uri' in pictures.before && 'uri' in pictures.after ? { before: pictures.before.uri, after: pictures.after.uri } : null;
  const room = { width: width - left - right - space.s4 * 2, height: height - top - bottom - HEAD - FOOT - space.s4 };
  const other = OTHER[view];
  const wiping = pair !== null && view === Layout.Wipe;

  return (
    <Modal animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <GestureHandlerRootView style={[styles.root, { paddingTop: top, paddingBottom: bottom, paddingLeft: left, paddingRight: right }]} accessibilityViewIsModal>
        <View style={styles.head}>
          <Pressable style={styles.round} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close before and after">
            <X size={20} color={color.text} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {pair && (
            <Pressable style={styles.round} onPress={() => setView(other.next)} accessibilityRole="button" accessibilityLabel={other.label}>
              {wiping ? <Columns2 size={20} color={color.text} /> : <SplitSquareHorizontal size={20} color={color.text} />}
            </Pressable>
          )}
        </View>

        <View style={styles.body}>
          {shots.state === Load.Loading && (
            <View style={styles.wait} accessibilityLiveRegion="polite">
              <ActivityIndicator color={color.text3} />
              <Text style={styles.reason}>Making the pictures</Text>
            </View>
          )}
          {shots.state === Load.Failed && <Text style={styles.reason} accessibilityRole="alert">{shots.reason}</Text>}
          {pair && wiping && <Wipe before={pair.before} after={pair.after} room={room} />}
          {pictures && !wiping && (
            <View style={styles.side}>
              <Half label="Before" picture={pictures.before} room={room} />
              <Half label="After" picture={pictures.after} room={room} />
            </View>
          )}
          {shots.state !== Load.Loading && pair === null && <Button label="Try again" look={ButtonLook.Secondary} onPress={onRetry} />}
        </View>

        <Text style={styles.hint}>{wiping ? 'Drag to compare' : ''}</Text>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.black },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3, height: HEAD, paddingHorizontal: space.s4 },
  title: { flex: 1, color: color.text, fontFamily: face.strong, fontSize: font.body },
  round: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.float },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4 },
  stage: { overflow: 'hidden', borderRadius: radius.lg, backgroundColor: color.panel },
  clip: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  edge: { position: 'absolute', top: 0, bottom: 0, left: 0, width: TAP, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', top: 0, bottom: 0, width: LINE, backgroundColor: color.paper },
  grip: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.paper },
  tag: { position: 'absolute', top: space.s2, paddingHorizontal: space.s2, paddingVertical: space.s1, borderRadius: radius.sm, backgroundColor: color.scrim },
  tagText: { ...type.small, color: color.accentInk },
  side: { flexDirection: 'row', gap: space.s2 },
  missing: { alignItems: 'center', justifyContent: 'center', padding: space.s4 },
  wait: { alignItems: 'center', gap: space.s3 },
  reason: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b, textAlign: 'center' },
  hint: { height: FOOT, color: color.text3, fontFamily: face.body, fontSize: font.label, lineHeight: FOOT, textAlign: 'center' }
});
