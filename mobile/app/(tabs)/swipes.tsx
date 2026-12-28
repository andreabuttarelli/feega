import { Check, Clock, MessageSquare, Pencil, Undo2, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../../src/app-state';
import { Column } from '../../src/layout';
import { Feel, feel } from '../../src/haptics';
import { shortYes } from '../../src/swipes/cards';
import { Decision } from '../../../packages/swipe-model/src';
import { color, radius, space, type } from '../../src/theme';
import { Avatar } from '../../src/ui/Avatar';
import { Centered } from '../../src/ui/Centered';
import { AccountPill } from '../../src/ui/AccountPill';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { EmptyState } from '../../src/ui/kit/States';
import { UNDO_WINDOW_MS, useDeck } from '../../src/ui/DeckProvider';
import { SwipeCard, type CardHandle } from '../../src/ui/SwipeCard';
import { Button, ButtonLook } from '../../src/ui/Button';
import { TweakSheet } from '../../src/ui/TweakSheet';

const STACK_SHOWN = 3;
const BEHIND_LIFT_PX = 8;
const ICON = 22;
const MIN_TO_DEFER = 2;
const ACTION_SIZE = 56;
const PRIMARY_SIZE = 56;

function Countdown() {
  const left = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(left, { toValue: 0, duration: UNDO_WINDOW_MS, easing: Easing.linear, useNativeDriver: false }).start();
  }, [left]);

  return <Animated.View style={[styles.countdown, { width: left.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />;
}

function OpenChat({ chat }: { chat: string }) {
  return (
    <Pressable style={styles.chat} onPress={() => router.push(`/thread/${chat}`)} accessibilityRole="button" accessibilityLabel="Open the chat">
      <MessageSquare size={14} color={color.text} />
      <Text style={styles.undoText}>Open the chat</Text>
    </Pressable>
  );
}

export default function Swipes() {
  const { connected } = useApp();
  const deck = useDeck();
  const card = useRef<CardHandle>(null);
  const [cramped, setCramped] = useState(false);
  const { top, behind } = deck;
  const { done, total } = deck.progress;
  const decided = (decision: Decision) => deck.decide(decision);
  const visit = useRef(deck.visit);
  visit.current = deck.visit;
  useFocusEffect(useCallback(() => () => visit.current(), []));

  const actions = [
    <HeaderAction key="later" label="Later" onPress={() => card.current?.fling(Decision.Later)}>
      <Clock size={ICON} color={behind.length < MIN_TO_DEFER - 1 ? color.text3 : color.text} />
    </HeaderAction>
  ];

  return (
    <Screen title="swipes" lead={Lead.None} actions={top ? [...actions, <AccountPill key="account" />] : [<AccountPill key="account" />]} body={Body.Fixed}>
      <Centered width={Column.Form} style={styles.screen}>
        {top ? (
          <>
            <View style={styles.head}>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${((done + 1) / total) * 100}%` }]} />
              </View>
              <Text style={styles.count}>{done + 1} of {total}</Text>
            </View>
            {deck.canUndo ? (
              <Pressable style={styles.undo} onPress={() => (feel(Feel.Select), deck.undo())} accessibilityRole="button" accessibilityLabel="Undo">
                <Countdown key={done} />
                <Undo2 size={14} color={color.text} />
                <Text style={styles.undoText}>Undo</Text>
              </Pressable>
            ) : null}
            {deck.lastChat ? <OpenChat chat={deck.lastChat} /> : null}
            <View style={styles.stack}>
              {behind
                .slice(0, STACK_SHOWN - 1)
                .map((each, at) => ({ each, depth: at + 1 }))
                .reverse()
                .map(({ each, depth }) => (
                  <View key={each.id} pointerEvents="none" style={[styles.behind, { top: -depth * BEHIND_LIFT_PX, left: depth * BEHIND_LIFT_PX, right: depth * BEHIND_LIFT_PX }]} />
                ))}
              <SwipeCard key={top.id} ref={card} card={top} proposal={deck.proposalOf(top.id)} onDecide={decided} />
            </View>
            <View style={styles.actions}>
              <Pressable style={styles.round} onPress={() => card.current?.fling(Decision.No)} accessibilityRole="button" accessibilityLabel="No">
                <X size={ICON} color={color.text} />
              </Pressable>
              <Pressable style={styles.primary} onPress={() => card.current?.fling(Decision.Yes)} accessibilityRole="button" accessibilityLabel="Yes">
                <Check size={ICON} color={color.primaryInk} />
                <Text style={styles.primaryText} numberOfLines={cramped ? 1 : 2} onTextLayout={(event) => event.nativeEvent.lines.length > 1 && setCramped(true)}>{cramped ? shortYes(top.kind) : top.yesLabel}</Text>
              </Pressable>
              <Pressable style={styles.round} onPress={() => card.current?.fling(Decision.Change)} accessibilityRole="button" accessibilityLabel="Change">
                <Avatar name={top.agent} size={ACTION_SIZE - space.s3} />
              </Pressable>
            </View>
          </>
        ) : (
          <EmptyState
            title="Nothing new right now"
            note="Proposals and agent runs waiting for your review show up here."
            action={connected ? undefined : { label: 'Get started', onPress: () => router.push('/connect') }}
          />
        )}
        {!top && deck.lastChat ? <OpenChat chat={deck.lastChat} /> : null}
        {deck.trouble ? (
          <Pressable style={styles.trouble} onPress={deck.dismissTrouble} accessibilityRole="alert" accessibilityLabel="Dismiss">
            <Text style={styles.troubleText}>Could not apply it: {deck.trouble}</Text>
          </Pressable>
        ) : null}
        {deck.confirming && top ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>{top.yesLabel}? This leaves your computer.</Text>
            <View style={styles.confirmRow}>
              <View style={styles.half}>
                <Button label="Not now" look={ButtonLook.Secondary} onPress={deck.cancel} />
              </View>
              <View style={styles.half}>
                <Button label="Yes, do it" look={ButtonLook.Primary} onPress={deck.confirm} />
              </View>
            </View>
          </View>
        ) : null}
        {deck.changing ? <TweakSheet about={deck.changing.title} onClose={deck.closeChange} onSend={deck.say} /> : null}
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: space.s4, paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  track: { flex: 1, height: space.s1, overflow: 'hidden', borderRadius: radius.full, backgroundColor: color.divider },
  fill: { height: space.s1, borderRadius: radius.full, backgroundColor: color.text },
  half: { flex: 1 },
  confirm: { gap: space.s3, padding: space.s4, borderRadius: radius.lg, backgroundColor: color.card },
  confirmText: type.body,
  confirmRow: { flexDirection: 'row', gap: space.s3 },
  count: { ...type.small, color: color.text2 },
  stack: { flex: 1 },
  behind: { position: 'absolute', bottom: BEHIND_LIFT_PX, borderRadius: radius.lg, backgroundColor: color.tile },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  round: { width: PRIMARY_SIZE, height: PRIMARY_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  primary: { flex: 1, height: PRIMARY_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s2, borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { ...type.label, color: color.primaryInk },
  countdown: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: color.lineStrong },
  undo: { overflow: 'hidden', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.dialog },
  undoText: type.small,
  chat: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card },
  trouble: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.s3, borderRadius: radius.sm, backgroundColor: color.statusBg },
  troubleText: { ...type.small, color: color.statusInk }
});
