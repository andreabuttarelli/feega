import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useImperativeHandle, useState, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { changeLine } from '../state/change-line';
import { Feel, feel } from '../haptics';
import { Decision, allLabel, decisionOfRelease, type DeckCard } from '../../../packages/swipe-model/src';
import { CardKind, type Proposal } from '../transport/types';
import { TAP, color, font, leading, radius, space, type } from '../theme';
import { Avatar } from './Avatar';
import { Pictures } from './Pictures';
import { Fit, Preview } from './Preview';

const FLING_MS = 280;
const FLING_PX = 520;
const TILT_DEG_PER_PX = 0.05;
const STAMP_FULL_PX = 120;
const MAX_SHOWN_FILES = 4;
const MIN_NOTE_LINES = 1;
const USEFUL_ARTIFACT_PX = 140;
const TITLE_LINES = 3;
const TITLE_LINES_TIGHT = 2;

const FLING_TO: Record<Exclude<Decision, Decision.Change>, { x: number; y: number }> = {
  [Decision.Yes]: { x: FLING_PX, y: 0 },
  [Decision.No]: { x: -FLING_PX, y: 0 },
  [Decision.Later]: { x: 0, y: FLING_PX }
};

const ACTIONS = [
  { name: Decision.Yes, label: 'Yes' },
  { name: Decision.No, label: 'No' },
  { name: Decision.Change, label: 'Change' },
  { name: Decision.Later, label: 'Later' }
];

export type CardHandle = { fling: (decision: Decision) => void };

type Props = { card: DeckCard; proposal: Proposal | undefined; onDecide: (decision: Decision) => void; ref?: Ref<CardHandle> };

export function SwipeCard({ card: model, proposal, onDecide, ref }: Props) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  const settle = () => {
    x.value = withSpring(0);
    y.value = withSpring(0);
  };

  const fling = (decision: Decision) => {
    feel(decision === Decision.Yes ? Feel.Success : Feel.Light);
    if (decision === Decision.Change) {
      settle();
      onDecide(decision);

      return;
    }

    const to = FLING_TO[decision];
    y.value = withTiming(to.y, { duration: FLING_MS });
    x.value = withTiming(to.x, { duration: FLING_MS }, (done) => {
      if (done) {
        scheduleOnRN(onDecide, decision);
      }
    });
  };

  const release = (dx: number, dy: number) => {
    const decision = decisionOfRelease(dx, dy);
    if (decision) {
      fling(decision);

      return;
    }

    settle();
  };

  useImperativeHandle(ref, () => ({ fling }));

  const pan = usePanGesture({
    onUpdate: (event) => {
      x.value = event.translationX;
      y.value = event.translationY;
    },
    onDeactivate: () => {
      scheduleOnRN(release, x.value, y.value);
    }
  });

  const tilt = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${x.value * TILT_DEG_PER_PX}deg` }]
  }));
  const yes = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, STAMP_FULL_PX], [0, 1], 'clamp') }));
  const no = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-STAMP_FULL_PX, 0], [1, 0], 'clamp') }));
  const change = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [-STAMP_FULL_PX, 0], [1, 0], 'clamp') }));
  const later = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, STAMP_FULL_PX], [0, 1], 'clamp') }));

  const paths = proposal?.paths ?? [];
  const shownFiles = paths.slice(0, MAX_SHOWN_FILES);
  const moreFiles = paths.length - shownFiles.length;
  const lines = proposal ? changeLine(proposal) : null;
  const together = allLabel(model);
  const [roomForBody, setRoom] = useState(0);
  const [artifactRoom, setArtifactRoom] = useState<number | null>(null);
  const [tight, setTight] = useState(false);
  const measureArtifact = (event: LayoutChangeEvent) => {
    const room = event.nativeEvent.layout.height;
    setArtifactRoom(room);
    room < USEFUL_ARTIFACT_PX + leading.l && setTight(true);
  };
  const showArtifact = artifactRoom === null || artifactRoom >= USEFUL_ARTIFACT_PX;
  const bodyLines = Math.max(MIN_NOTE_LINES, Math.floor(roomForBody / leading.b));
  const measureBody = (event: LayoutChangeEvent) => setRoom(event.nativeEvent.layout.height);

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, tilt]} accessible accessibilityLabel={`${model.title}. ${model.agent}`} accessibilityActions={ACTIONS} onAccessibilityAction={(event) => fling(event.nativeEvent.actionName as Decision)}>
        <View style={styles.head}>
          <Text style={styles.title} numberOfLines={tight ? TITLE_LINES_TIGHT : TITLE_LINES}>{model.title}</Text>
          <Text style={styles.why} numberOfLines={1}>{[model.agent, proposal?.route, together].filter(Boolean).join(' · ')}</Text>
        </View>
        <View style={styles.artifact} onLayout={measureArtifact}>
          {proposal && showArtifact ? (
            <>
          {proposal.note === null && proposal.afterUrl === '' ? <Pictures id={proposal.id} /> : null}
          {proposal.note === null && proposal.afterUrl !== '' ? <Preview beforeUrl={proposal.beforeUrl} afterUrl={proposal.afterUrl} title={`${proposal.route} after`} fit={Fit.Phone} /> : null}
          {proposal.note !== null ? (
            <View style={styles.note}>
              <View style={styles.noteHead}>
                <Avatar name={proposal.agent} size={24} />
                <Text style={styles.noteAgent}>{proposal.agent}</Text>
                <Text style={styles.noteMeta}>{lines?.files}</Text>
              </View>
              <View style={styles.noteRoom} onLayout={measureBody}>
                <Text style={styles.noteBody} numberOfLines={bodyLines}>{proposal.note}</Text>
              </View>
              <View style={styles.files}>
                {shownFiles.map((path) => (
                  <Text key={path} style={styles.file} numberOfLines={1}>{path}</Text>
                ))}
                {moreFiles > 0 ? <Text style={[styles.file, styles.more]}>+{moreFiles} more</Text> : null}
              </View>
            </View>
          ) : null}
            </>
          ) : null}
        </View>
        {proposal?.kind === CardKind.Run ? (
          <Pressable style={styles.review} onPress={() => router.push({ pathname: '/run/[id]', params: { id: proposal.id } })} accessibilityRole="button" accessibilityLabel="See the changes">
            <Text style={styles.reviewText}>See the changes</Text>
            <ChevronRight size={16} color={color.text3} />
          </Pressable>
        ) : null}
        <Animated.View style={[styles.stamp, yes]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.accent }]}>Yes</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, no]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.orange }]}>No</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, change]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.accent }]}>Change</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, later]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.accent }]}>Later</Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, gap: space.s4, padding: space.gutter, borderRadius: radius.lg, backgroundColor: color.card, borderWidth: 1, borderColor: color.divider },
  head: { gap: space.s2, flexShrink: 0 },
  title: type.large,
  why: { ...type.body, color: color.text2 },
  link: { color: color.accent },
  added: { color: color.accent },
  removed: { color: color.orange },
  artifact: { flex: 1, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: color.backdrop },
  note: { flex: 1, gap: space.s3, padding: space.s4 },
  noteRoom: { flex: 1, minHeight: leading.b, overflow: 'hidden' },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingBottom: space.s3, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.divider },
  noteAgent: type.label,
  noteMeta: { ...type.small, marginLeft: 'auto', color: color.text3 },
  noteBody: type.body,
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, paddingTop: space.s3, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.divider },
  file: { ...type.mono, maxWidth: '100%', overflow: 'hidden', paddingHorizontal: space.s2, paddingVertical: space.s1, borderRadius: radius.sm, backgroundColor: color.panel, color: color.text2 },
  review: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TAP, flexShrink: 0 },
  reviewText: type.label,
  more: { color: color.text3, backgroundColor: 'transparent' },
  stamp: { position: 'absolute', top: '40%', alignSelf: 'center', paddingHorizontal: space.s4, paddingVertical: space.s2, borderWidth: 2, borderRadius: radius.sm, backgroundColor: color.scrim },
  stampText: { ...type.label, textTransform: 'uppercase' }
});
