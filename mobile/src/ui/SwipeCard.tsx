import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useImperativeHandle, useMemo, useState, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  CardKind as ModelKind,
  DRAG_COMMIT_PX,
  Decision,
  KIND_RULES,
  Risk,
  allLabel,
  decisionOfRelease,
  type DeckCard
} from '../../../packages/swipe-model/src';
import { Feel, feel } from '../haptics';
import { changeLine } from '../state/change-line';
import type { Look } from '../../../packages/faces/src';
import { shortYes } from '../swipes/cards';
import { CardKind, type Proposal } from '../transport/types';
import { BriefFacts } from './BriefFacts';
import { BriefSheet } from './BriefSheet';
import { ProjectFace } from './ProjectFace';
import { AgentFace } from './AgentFace';
import { useCardSpeaker } from './use-chat-speaker';
import { AnswerWord } from './deck/Answer';
import { paletteFor } from './deck/palette';
import { FallbackStage, StagePictures, StageUrlCompare, TextChangeCard } from './deck/StageCompare';
import {
  color,
  face,
  leading,
  radius,
  space,
  stageColor,
  stageFont,
  stageLeading,
  stageRadius,
  stageSize,
  stageSpace,
  stageTrack,
  type
} from './tokens';
import { useLooks } from './use-looks';

const FLING_MS = 260;
const FLING_PX = 520;
const TILT_DEG_PER_PX = 0.055;
const LIFT_PER_PX = 0.04;
const PAN_MIN_PX = 8;
const MAX_SHOWN_FILES = 4;
const MIN_NOTE_LINES = 1;
const TITLE_LINES = 3;
const FACT_LINES = 2;
const MAX_SCALE = 1.6;
const DETAILS_ICON = 14;
const READ = 'read';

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

type Props = {
  card: DeckCard;
  proposal: Proposal | undefined;
  onDecide: (decision: Decision) => void;
  dragX?: SharedValue<number>;
  look?: Look;
  ref?: Ref<CardHandle>;
};

const SPRING = { damping: 16, stiffness: 180 };

export function SwipeCard({ card: model, proposal, onDecide, dragX, look, ref }: Props) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const armed = useSharedValue(false);
  const projectKey = proposal?.project || model.agent;
  const projectList = useMemo(() => [projectKey], [projectKey]);
  const fallbackLooks = useLooks(projectList);
  const projectLook = look ?? fallbackLooks[projectKey];
  const colors = paletteFor(projectLook);
  const speaker = useCardSpeaker(model.agent, proposal?.chat ?? null);

  useEffect(() => {
    if (!dragX) {
      return;
    }

    dragX.value = 0;

    return () => {
      dragX.value = 0;
    };
  }, [dragX, model.id]);

  const settle = () => {
    x.value = withSpring(0, SPRING);
    y.value = withSpring(0, SPRING);
    if (dragX) {
      dragX.value = withSpring(0, SPRING);
    }
  };

  const fling = (decision: Decision) => {
    feel(decision === Decision.Yes ? Feel.Success : Feel.Light);
    const needsConfirm = decision === Decision.Yes && KIND_RULES[model.kind].risk !== Risk.Safe;
    if (decision === Decision.Change || needsConfirm) {
      settle();
      onDecide(decision);

      return;
    }

    const to = FLING_TO[decision];
    y.value = withTiming(to.y, { duration: FLING_MS });
    if (dragX) {
      dragX.value = withTiming(to.x, { duration: FLING_MS });
    }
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
    minDistance: PAN_MIN_PX,
    onUpdate: (event) => {
      x.value = event.translationX;
      y.value = event.translationY;
      if (dragX) {
        dragX.value = event.translationX;
      }

      const crossed = Math.max(Math.abs(event.translationX), Math.abs(event.translationY)) >= DRAG_COMMIT_PX;
      if (crossed !== armed.value) {
        armed.value = crossed;
        if (crossed) {
          scheduleOnRN(feel, Feel.Select);
        }
      }
    },
    onDeactivate: () => {
      armed.value = false;
      scheduleOnRN(release, x.value, y.value);
    }
  });

  const tilt = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value - Math.abs(x.value) * LIFT_PER_PX },
      { rotate: `${x.value * TILT_DEG_PER_PX}deg` }
    ]
  }));

  const paths = proposal?.paths ?? [];
  const shownFiles = paths.slice(0, MAX_SHOWN_FILES);
  const moreFiles = paths.length - shownFiles.length;
  const lines = proposal ? changeLine(proposal) : null;
  const together = allLabel(model);
  const brief = proposal?.brief;
  const isRun = proposal?.kind === CardKind.Run;
  const [reading, setReading] = useState(false);
  const [roomForBody, setRoom] = useState(0);
  const [filesHeight, setFilesHeight] = useState(0);

  const openDetails = () => {
    if (brief) {
      setReading(true);

      return;
    }
    if (isRun && proposal) {
      router.push({ pathname: '/run/[id]', params: { id: proposal.id } });
    }
  };

  const canOpenDetails = Boolean(brief) || Boolean(isRun && proposal);
  const projectLabel = [proposal?.project || proposal?.route, together, isRun ? lines?.files : null].filter(Boolean).join(' · ');
  const askText = brief?.asks ?? model.title;
  const fallbackLine = proposal?.summary || model.why;
  const spoken = [askText, model.agent, projectLabel, brief?.onYes, brief?.consequences].filter(Boolean).join('. ');
  const act = (name: string) => {
    if (name === READ) {
      openDetails();

      return;
    }

    fling(name as Decision);
  };

  const bodyLines = Math.max(MIN_NOTE_LINES, Math.floor((roomForBody - filesHeight) / leading.b));
  const measureBody = (event: LayoutChangeEvent) => setRoom(event.nativeEvent.layout.height);

  const renderArtifact = () => {
    if (model.preview.kind === ModelKind.ContentChange && model.preview.fields.length > 0) {
      return <TextChangeCard changes={model.preview.fields} />;
    }
    if (proposal && proposal.note === null && proposal.afterUrl === '') {
      return <StagePictures id={proposal.id} colors={colors} />;
    }
    if (proposal && proposal.note === null && proposal.afterUrl !== '') {
      return <StageUrlCompare beforeUrl={proposal.beforeUrl} afterUrl={proposal.afterUrl} title={`${proposal.route} after`} />;
    }
    if (proposal && proposal.note !== null && proposal.note !== '') {
      return (
        <View style={styles.noteFrame}>
          <View style={styles.noteRoom} onLayout={measureBody}>
            <Text style={styles.noteBody} numberOfLines={bodyLines}>{proposal.note}</Text>
            <View style={styles.files} onLayout={(event) => setFilesHeight(event.nativeEvent.layout.height)}>
              {shownFiles.map((path) => (
                <Text key={path} style={styles.file} numberOfLines={1}>{path}</Text>
              ))}
              {moreFiles > 0 ? <Text style={[styles.file, styles.more]}>+{moreFiles} more</Text> : null}
            </View>
          </View>
        </View>
      );
    }

    return <FallbackStage look={projectLook} colors={colors} />;
  };

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[styles.card, tilt]}
        accessible
        accessibilityLabel={spoken}
        accessibilityActions={canOpenDetails ? [...ACTIONS, { name: READ, label: 'Details' }] : ACTIONS}
        onAccessibilityAction={(event) => act(event.nativeEvent.actionName)}
      >
        <View style={styles.topRow}>
          <View style={styles.who}>
            {speaker ? <AgentFace look={speaker.look} size={stageSize.avatar} /> : <ProjectFace look={projectLook} size={stageSize.avatar} />}
            <Text style={styles.agent} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>{speaker?.name ?? model.agent}</Text>
            {projectLabel !== '' ? (
              <Text style={styles.project} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>{projectLabel}</Text>
            ) : null}
          </View>
          {canOpenDetails ? (
            <Pressable style={styles.detailsPill} onPress={openDetails} accessibilityRole="button" accessibilityLabel={brief ? 'Details' : 'See the changes'}>
              <Text style={styles.detailsText}>Details</Text>
              <ChevronRight size={DETAILS_ICON} color={color.bright} strokeWidth={2.4} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.stageBox}>
          {renderArtifact()}
          <AnswerWord x={x} y={y} yesWord={shortYes(model.kind)} noWord="No" />
        </View>

        <Pressable style={styles.words} onPress={openDetails} disabled={!canOpenDetails} accessibilityRole={canOpenDetails ? 'button' : undefined} accessibilityLabel={canOpenDetails ? 'Open the details' : undefined}>
          <Text style={styles.ask} numberOfLines={TITLE_LINES} maxFontSizeMultiplier={MAX_SCALE}>{askText}</Text>
          {brief ? (
            <BriefFacts brief={brief} kind={model.kind} lines={FACT_LINES} maxScale={MAX_SCALE} />
          ) : fallbackLine !== '' ? (
            <Text style={styles.fallbackLine} numberOfLines={FACT_LINES} maxFontSizeMultiplier={MAX_SCALE}>{fallbackLine}</Text>
          ) : null}
        </Pressable>

        {brief && reading ? <BriefSheet brief={brief} onClose={() => setReading(false)} /> : null}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, gap: stageSpace.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: stageSpace.md },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: stageSpace.md, minWidth: 0 },
  agent: { fontFamily: face.strong, fontSize: stageFont.who, lineHeight: stageLeading.who, color: color.bright, flexShrink: 0 },
  project: { fontFamily: face.body, fontSize: stageFont.who, lineHeight: stageLeading.who, color: color.text2, flexShrink: 1 },
  detailsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: stageSpace.tight,
    height: stageSize.pillHeight,
    paddingLeft: stageSpace.pillH,
    paddingRight: stageSpace.pillEnd,
    borderRadius: stageRadius.pill,
    backgroundColor: stageColor.pillBg
  },
  detailsText: { fontFamily: face.strong, fontSize: stageFont.badge, color: color.bright },
  stageBox: { flex: 1, minHeight: 0 },
  noteFrame: {
    flex: 1,
    padding: stageSpace.gutter,
    overflow: 'hidden',
    borderRadius: stageRadius.card,
    backgroundColor: stageColor.stageBg,
    shadowColor: stageColor.shadow,
    shadowOpacity: 0.6,
    shadowRadius: stageRadius.card,
    shadowOffset: { width: 0, height: 18 }
  },
  noteRoom: { flex: 1, minHeight: leading.b, overflow: 'hidden', gap: space.s3 },
  noteBody: { ...type.body, color: stageColor.bodyInk },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  file: {
    ...type.mono,
    maxWidth: '100%',
    overflow: 'hidden',
    paddingHorizontal: space.s2,
    paddingVertical: space.s1,
    borderRadius: radius.sm,
    backgroundColor: color.tile,
    color: color.text2
  },
  more: { color: color.text3, backgroundColor: 'transparent' },
  words: { gap: stageSpace.lg, paddingHorizontal: stageSpace.xs },
  ask: {
    fontFamily: face.strong,
    fontSize: stageFont.ask,
    lineHeight: stageLeading.ask,
    letterSpacing: stageTrack.ask,
    color: color.bright
  },
  fallbackLine: { fontFamily: face.body, fontSize: stageFont.yes, lineHeight: stageLeading.yes, color: stageColor.bodyInk }
});
