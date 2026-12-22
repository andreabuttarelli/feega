import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useImperativeHandle, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { changeLine } from '../state/change-line';
import { verdictOfDrag } from '../state/swipe';
import { CardKind, Verdict, type Proposal } from '../transport/types';
import { MONO, color, font, radius, space } from '../theme';
import { Avatar } from './Avatar';
import { Pictures } from './Pictures';
import { Preview } from './Preview';

const FLING_MS = 280;
const FLING_PX = 520;
const TILT_DEG_PER_PX = 0.05;
const STAMP_FULL_PX = 120;
const MAX_SHOWN_FILES = 8;

const FLING_TO: Record<Exclude<Verdict, Verdict.Tweak>, { x: number; y: number }> = {
  [Verdict.Accept]: { x: FLING_PX, y: 0 },
  [Verdict.Discard]: { x: -FLING_PX, y: 0 },
  [Verdict.Another]: { x: 0, y: FLING_PX }
};

export type CardHandle = { fling: (verdict: Verdict) => void };

type Props = { proposal: Proposal; onDecide: (verdict: Verdict) => void; ref?: Ref<CardHandle> };

export function SwipeCard({ proposal, onDecide, ref }: Props) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  const settle = () => {
    x.value = withSpring(0);
    y.value = withSpring(0);
  };

  const fling = (verdict: Verdict) => {
    if (verdict === Verdict.Tweak) {
      settle();
      onDecide(verdict);

      return;
    }

    const to = FLING_TO[verdict];
    y.value = withTiming(to.y, { duration: FLING_MS });
    x.value = withTiming(to.x, { duration: FLING_MS }, (done) => {
      if (done) {
        scheduleOnRN(onDecide, verdict);
      }
    });
  };

  const release = (dx: number, dy: number) => {
    const verdict = verdictOfDrag(dx, dy);
    if (verdict) {
      fling(verdict);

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

  const card = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${x.value * TILT_DEG_PER_PX}deg` }]
  }));
  const accept = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, STAMP_FULL_PX], [0, 1], 'clamp') }));
  const discard = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-STAMP_FULL_PX, 0], [1, 0], 'clamp') }));
  const tweak = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [-STAMP_FULL_PX, 0], [1, 0], 'clamp') }));
  const another = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, STAMP_FULL_PX], [0, 1], 'clamp') }));

  const shownFiles = proposal.paths.slice(0, MAX_SHOWN_FILES);
  const moreFiles = proposal.paths.length - shownFiles.length;
  const change = changeLine(proposal);

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, card]}>
        <View style={styles.head}>
          <Text style={styles.title} numberOfLines={2}>{proposal.title}</Text>
          <Text style={styles.why}>
            {[proposal.agent, proposal.route, change.files].filter(Boolean).join(' · ')}
            {change.added ? <Text> · <Text style={styles.added}>{change.added}</Text></Text> : null}
            {change.removed ? <Text> <Text style={styles.removed}>{change.removed}</Text></Text> : null}
            {proposal.pr ? <Text> · <Text style={styles.link}>PR #{proposal.pr}</Text></Text> : null}
          </Text>
        </View>
        <View style={styles.artifact}>
          {proposal.note === null && proposal.afterUrl === '' ? <Pictures id={proposal.id} /> : null}
          {proposal.note === null && proposal.afterUrl !== '' ? <Preview beforeUrl={proposal.beforeUrl} afterUrl={proposal.afterUrl} title={`${proposal.route} after`} /> : null}
          {proposal.note !== null ? (
            <View style={styles.note}>
              <View style={styles.noteHead}>
                <Avatar name={proposal.agent} size={24} />
                <Text style={styles.noteAgent}>{proposal.agent}</Text>
                <Text style={styles.noteMeta}>{change.files}</Text>
              </View>
              <Text style={styles.noteBody}>{proposal.note}</Text>
              <View style={styles.files}>
                {shownFiles.map((path) => (
                  <Text key={path} style={styles.file} numberOfLines={1}>{path}</Text>
                ))}
                {moreFiles > 0 ? <Text style={[styles.file, styles.more]}>+{moreFiles} more</Text> : null}
              </View>
              {proposal.kind === CardKind.Run ? (
                <Pressable style={styles.review} onPress={() => router.push({ pathname: '/run/[id]', params: { id: proposal.id } })} accessibilityRole="button" accessibilityLabel="See the changes">
                  <Text style={styles.reviewText}>See the changes</Text>
                  <ChevronRight size={16} color={color.text3} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
        <Animated.View style={[styles.stamp, accept]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.accent }]}>Accept</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, discard]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.orange }]}>Discard</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, tweak]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.accent }]}>Tweak</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, another]} pointerEvents="none">
          <Text style={[styles.stampText, { color: color.accent }]}>Another</Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14, padding: 24, borderRadius: radius.card, backgroundColor: color.panel, borderWidth: 1, borderColor: color.divider, boxShadow: '0 10px 30px rgba(0,0,0,0.14)' },
  head: { gap: 6 },
  title: { color: color.text, fontSize: font.card, fontWeight: '600', lineHeight: 25, letterSpacing: -0.4 },
  why: { color: color.text2, fontSize: font.md, lineHeight: 19.5 },
  link: { color: color.accent },
  added: { color: color.accent },
  removed: { color: color.orange },
  artifact: { overflow: 'hidden', borderWidth: 1, borderColor: color.divider, borderRadius: radius.artifact, backgroundColor: color.backdrop },
  note: { gap: 12, paddingVertical: 16, paddingHorizontal: 18 },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: color.divider },
  noteAgent: { color: color.text, fontSize: font.md, fontWeight: '600' },
  noteMeta: { marginLeft: 'auto', color: color.text3, fontSize: font.xs },
  noteBody: { color: color.text, fontSize: font.note, lineHeight: 22 },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: color.divider },
  file: { maxWidth: '100%', overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: color.divider, borderRadius: 6, backgroundColor: color.panel, color: color.text2, fontFamily: MONO, fontSize: font.xs },
  review: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, borderTopWidth: 1, borderTopColor: color.divider },
  reviewText: { color: color.text, fontSize: font.md, fontWeight: '500' },
  more: { color: color.text3, fontFamily: undefined, fontWeight: '500', borderWidth: 0 },
  stamp: { position: 'absolute', top: '40%', alignSelf: 'center', paddingHorizontal: space.s4, paddingVertical: 6, borderWidth: 2, borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.7)' },
  stampText: { fontWeight: '700', textTransform: 'uppercase' }
});
