import { router } from 'expo-router';
import { MessageSquare, Pencil, Undo2, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { Decision, timeLeft } from '../../../packages/swipe-model/src';
import { Feel, feel } from '../haptics';
import { Column } from '../layout';
import { shortYes } from '../swipes/cards';
import { Centered, WebZoom } from './Centered';
import { TroubleNote, UndoPill } from './DeckNotices';
import { useDeck } from './DeckProvider';
import { SwipeCard, type CardHandle } from './SwipeCard';
import { TweakSheet } from './TweakSheet';
import { StageGround } from './deck/StageGround';
import type { Size } from './deck/crop';
import {
  TAP,
  color,
  face,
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

const STACK_SHOWN = 2;
const CHAT_ICON = 14;

function OpenChat({ chat }: { chat: string }) {
  return (
    <Pressable style={styles.chat} onPress={() => router.push(`/thread/${chat}`)} accessibilityRole="button" accessibilityLabel="Open the chat">
      <MessageSquare size={CHAT_ICON} color={color.text} />
      <Text style={styles.chatText}>Open the chat</Text>
    </Pressable>
  );
}

function Segments({ total, at }: { total: number; at: number }) {
  return (
    <View style={styles.segments}>
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          style={[styles.segment, index < at && styles.segmentDone, index === at && styles.segmentNow]}
        />
      ))}
    </View>
  );
}

type Props = { card: RefObject<CardHandle | null>; empty?: ReactNode; webZoom?: WebZoom };

export function DeckView({ card, empty = null, webZoom }: Props) {
  const deck = useDeck();
  const screen = useWindowDimensions();
  const [ground, setGround] = useState<Size>(screen);
  const [cramped, setCramped] = useState(false);
  const [measuredMs, setMeasuredMs] = useState<number[]>([]);
  const shownAt = useRef(Date.now());
  const dragX = useSharedValue(0);

  const { top, behind } = deck;
  const { done, total } = deck.progress;

  const projects = useMemo(() => {
    const cards = top ? [top, ...behind] : behind;

    return cards.map((each) => deck.proposalOf(each.id)?.project || each.agent);
  }, [top, behind, deck]);

  const looks = useLooks(projects);
  const topProposal = top ? deck.proposalOf(top.id) : undefined;
  const topProject = top ? topProposal?.project || top.agent : '';
  const topLook = top ? looks[topProject] : undefined;

  useEffect(() => {
    setCramped(false);
    shownAt.current = Date.now();
    dragX.value = 0;
  }, [top?.id, dragX]);

  const decided = (decision: Decision) => {
    if (decision === Decision.Yes || decision === Decision.No) {
      const elapsed = Math.max(0, Date.now() - shownAt.current);
      setMeasuredMs((samples) => [...samples, elapsed]);
    }

    deck.decide(decision);
  };

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setGround({ width, height });
    }
  };

  const undo = () => {
    feel(Feel.Select);
    deck.undo();
  };

  const neverAgain = () => {
    feel(Feel.Light);
    deck.neverAgain();
  };

  const remaining = Math.max(0, total - done);
  const left = timeLeft(measuredMs, remaining);
  const count = `${done + 1} of ${total}${left ? ` · ${left}` : ''}`;

  return (
    <View style={styles.root} onLayout={measure}>
      {top && topLook ? <StageGround look={topLook} x={dragX} size={ground} /> : null}
      <Centered width={Column.Form} webZoom={webZoom} style={styles.screen}>
        {top ? (
          <>
            <View style={styles.head}>
              <View style={styles.progress}>
                <Segments total={total} at={done} />
                <Text style={styles.count}>{count}</Text>
              </View>
              <Pressable
                style={styles.headAction}
                onPress={() => card.current?.fling(Decision.Change)}
                accessibilityRole="button"
                accessibilityLabel="Ask for a change"
              >
                <Pencil size={stageSize.headIcon} color={color.bright} />
              </Pressable>
            </View>
            {deck.lastChat ? <OpenChat chat={deck.lastChat} /> : null}
            <View style={styles.stack}>
              {behind
                .slice(0, STACK_SHOWN - 1)
                .map((each, at) => ({ each, depth: at + 1 }))
                .reverse()
                .map(({ each, depth }) => (
                  <View
                    key={each.id}
                    pointerEvents="none"
                    style={[
                      styles.behind,
                      {
                        top: depth * stageSize.peekLift,
                        left: depth * stageSize.peekLift,
                        right: depth * stageSize.peekLift
                      }
                    ]}
                  />
                ))}
              <SwipeCard
                key={top.id}
                ref={card}
                card={top}
                proposal={topProposal}
                look={topLook}
                dragX={dragX}
                onDecide={decided}
              />
            </View>
            {deck.confirming ? (
              <View style={styles.confirmBox}>
                <Text style={styles.confirmText}>{top.yesLabel}? This leaves your computer.</Text>
                <View style={styles.actions}>
                  <Pressable
                    style={styles.secondary}
                    onPress={deck.cancel}
                    accessibilityRole="button"
                    accessibilityLabel="Not now"
                  >
                    <Text style={styles.secondaryText}>Not now</Text>
                  </Pressable>
                  <Pressable
                    style={styles.yes}
                    onPress={deck.confirm}
                    accessibilityRole="button"
                    accessibilityLabel="Yes, do it"
                  >
                    <Text style={styles.yesText} numberOfLines={1}>{top.yesLabel}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.actionsWrap}>
                <View style={styles.actions}>
                  {deck.undoBy !== null ? (
                    <Pressable
                      style={styles.undo}
                      onPress={undo}
                      accessibilityRole="button"
                      accessibilityLabel="Undo the last decision"
                    >
                      <Undo2 size={stageSize.undoIcon} color={color.bright} strokeWidth={2.2} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    style={styles.no}
                    onPress={() => card.current?.fling(Decision.No)}
                    accessibilityRole="button"
                    accessibilityLabel="No"
                  >
                    <X size={stageSize.actionIcon} color={color.bright} strokeWidth={2.2} />
                  </Pressable>
                  <Pressable
                    style={styles.yes}
                    onPress={() => card.current?.fling(Decision.Yes)}
                    accessibilityRole="button"
                    accessibilityLabel={top.yesLabel}
                  >
                    <Text
                      style={styles.yesText}
                      numberOfLines={cramped ? 1 : 2}
                      onTextLayout={(event) => {
                        if (event.nativeEvent.lines.length > 1) {
                          setCramped(true);
                        }
                      }}
                    >
                      {cramped ? shortYes(top.kind) : top.yesLabel}
                    </Text>
                  </Pressable>
                </View>
                <Pressable
                  style={styles.never}
                  onPress={neverAgain}
                  accessibilityRole="button"
                  accessibilityLabel="Don't suggest this again"
                >
                  <Text style={styles.neverText}>Don't suggest this again</Text>
                </Pressable>
              </View>
            )}
          </>
        ) : (
          <>
            {empty}
            <UndoPill />
          </>
        )}
        {!top && deck.lastChat ? <OpenChat chat={deck.lastChat} /> : null}
        <TroubleNote onPress={deck.dismissTrouble} />
        {deck.changing ? <TweakSheet about={deck.changing.title} onClose={deck.closeChange} onSend={deck.say} /> : null}
      </Centered>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden', backgroundColor: stageColor.ground },
  screen: { gap: stageSpace.lg, paddingHorizontal: stageSpace.gutter, paddingTop: stageSpace.md, paddingBottom: space.s4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: stageSpace.md, minHeight: TAP },
  progress: { flex: 1, gap: stageSpace.sm },
  segments: { flexDirection: 'row', gap: stageSpace.xs },
  segment: { flex: 1, height: stageSize.segmentHeight, borderRadius: stageRadius.segment, backgroundColor: stageColor.trackBg },
  segmentDone: { backgroundColor: color.bright },
  segmentNow: { backgroundColor: stageColor.trackNow },
  count: { fontFamily: face.strong, fontSize: stageFont.badge, lineHeight: stageLeading.badge, color: color.bright, textAlign: 'center' },
  headAction: {
    width: stageSize.headAction,
    height: stageSize.headAction,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: stageColor.pillBg
  },
  stack: { flex: 1, maxHeight: stageSize.stackMax },
  behind: {
    position: 'absolute',
    bottom: '45%',
    borderRadius: stageRadius.card,
    backgroundColor: stageColor.pillBg,
    opacity: 0.45
  },
  confirmBox: { gap: stageSpace.lg },
  confirmText: { ...type.body, color: color.bright, textAlign: 'center' },
  actionsWrap: { gap: stageSpace.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: stageSpace.lg },
  never: { alignSelf: 'flex-start', paddingVertical: space.s1, paddingHorizontal: stageSpace.xs },
  neverText: { fontFamily: face.body, fontSize: stageFont.badge, lineHeight: stageLeading.badge, color: color.text3 },
  undo: {
    width: stageSize.undo,
    height: stageSize.action,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: stageRadius.button,
    backgroundColor: stageColor.actionBg,
    borderWidth: 1.5,
    borderColor: stageColor.undoBorder
  },
  no: {
    width: stageSize.action,
    height: stageSize.action,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: stageRadius.button,
    backgroundColor: stageColor.actionBg,
    borderWidth: 1.5,
    borderColor: stageColor.actionBorder
  },
  secondary: {
    width: stageSize.secondaryWidth,
    height: stageSize.action,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: stageRadius.button,
    backgroundColor: stageColor.actionBg,
    borderWidth: 1.5,
    borderColor: stageColor.actionBorder
  },
  secondaryText: { fontFamily: face.strong, fontSize: stageFont.buttonSecondary, color: color.bright },
  yes: {
    flex: 1,
    height: stageSize.action,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: stageSpace.xl,
    borderRadius: stageRadius.button,
    backgroundColor: stageColor.yes
  },
  yesText: {
    fontFamily: face.strong,
    fontSize: stageFont.button,
    lineHeight: stageLeading.button,
    letterSpacing: stageTrack.button,
    color: color.primaryInk,
    textAlign: 'center'
  },
  chatText: type.small,
  chat: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    minHeight: TAP,
    paddingHorizontal: space.s4,
    borderRadius: radius.full,
    backgroundColor: stageColor.pillBg
  }
});
