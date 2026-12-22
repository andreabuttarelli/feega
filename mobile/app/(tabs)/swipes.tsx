import { Check, Clock, Pencil, RefreshCw, Undo2, X } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../src/app-state';
import { Column } from '../../src/layout';
import { Feel, feel } from '../../src/haptics';
import { Verdict } from '../../src/transport/types';
import { color, radius, space, type } from '../../src/theme';
import { Avatar } from '../../src/ui/Avatar';
import { Centered } from '../../src/ui/Centered';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { EmptyState } from '../../src/ui/kit/States';
import { useDeck } from '../../src/ui/DeckProvider';
import { SwipeCard, type CardHandle } from '../../src/ui/SwipeCard';
import { TweakSheet } from '../../src/ui/TweakSheet';

const STACK_SHOWN = 3;
const BEHIND_LIFT_PX = 8;
const ICON = 22;
const MIN_TO_DEFER = 2;
const ACTION_SIZE = 56;
const PRIMARY_SIZE = 56;

const UNDO_LABEL: Record<Verdict, string> = {
  [Verdict.Accept]: 'Undo accept',
  [Verdict.Discard]: 'Undo discard',
  [Verdict.Tweak]: 'Undo',
  [Verdict.Another]: 'Undo'
};

export default function Swipes() {
  const { connected } = useApp();
  const deck = useDeck();
  const card = useRef<CardHandle>(null);
  const [tweaking, setTweaking] = useState(false);
  const cards = deck.deck.cards;
  const top = cards[0];
  const total = deck.deck.done + cards.length;

  const decided = (verdict: Verdict) => (verdict === Verdict.Tweak ? setTweaking(true) : deck.decide(verdict));

  const actions = [
    <HeaderAction key="later" label="Later" onPress={() => (feel(Feel.Select), deck.defer())}>
      <Clock size={ICON} color={cards.length < MIN_TO_DEFER ? color.text3 : color.text} />
    </HeaderAction>,
    <HeaderAction key="another" label="Another" onPress={() => card.current?.fling(Verdict.Another)}>
      <RefreshCw size={ICON} color={top ? color.text : color.text3} />
    </HeaderAction>
  ];

  return (
    <Screen title="swipes" lead={Lead.None} actions={top ? actions : []} body={Body.Fixed}>
      <Centered width={Column.Form} style={styles.screen}>
        {top ? (
          <>
            <View style={styles.head}>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${deck.progress * 100}%` }]} />
              </View>
              <Text style={styles.count}>{deck.deck.done + 1} of {total}</Text>
            </View>
            {deck.held ? (
              <Pressable style={styles.undo} onPress={() => (feel(Feel.Select), deck.undo())} accessibilityRole="button" accessibilityLabel={UNDO_LABEL[deck.held.verdict]}>
                <Undo2 size={14} color={color.text} />
                <Text style={styles.undoText}>{UNDO_LABEL[deck.held.verdict]}</Text>
              </Pressable>
            ) : null}
            <View style={styles.stack}>
              {cards
                .slice(0, STACK_SHOWN)
                .map((proposal, depth) => ({ proposal, depth }))
                .slice(1)
                .reverse()
                .map(({ proposal, depth }) => (
                  <View key={proposal.id} pointerEvents="none" style={[styles.behind, { top: -depth * BEHIND_LIFT_PX, left: depth * BEHIND_LIFT_PX, right: depth * BEHIND_LIFT_PX }]} />
                ))}
              <SwipeCard key={top.id} ref={card} proposal={top} onDecide={decided} />
            </View>
            <View style={styles.actions}>
              <Pressable style={styles.round} onPress={() => card.current?.fling(Verdict.Discard)} accessibilityRole="button" accessibilityLabel="Discard">
                <X size={ICON} color={color.text} />
              </Pressable>
              <Pressable style={styles.primary} onPress={() => card.current?.fling(Verdict.Accept)} accessibilityRole="button" accessibilityLabel="Accept">
                <Check size={ICON} color={color.primaryInk} />
                <Text style={styles.primaryText}>Apply changes</Text>
              </Pressable>
              <Pressable style={styles.round} onPress={() => card.current?.fling(Verdict.Tweak)} accessibilityRole="button" accessibilityLabel="Tweak">
                <Avatar name={top.agent} size={ACTION_SIZE - space.s3} />
              </Pressable>
            </View>
          </>
        ) : (
          <EmptyState
            title="Nothing new right now"
            note="Proposals and agent runs waiting for your review show up here."
            action={connected ? undefined : { label: 'Connect a computer', onPress: () => router.push('/connect') }}
          />
        )}
        {deck.trouble ? (
          <Pressable style={styles.trouble} onPress={deck.dismissTrouble} accessibilityRole="alert" accessibilityLabel="Dismiss">
            <Text style={styles.troubleText}>Could not apply it: {deck.trouble}</Text>
          </Pressable>
        ) : null}
        {tweaking && top ? (
          <TweakSheet
            about={top.title}
            onClose={() => setTweaking(false)}
            onSend={(say) => {
              setTweaking(false);
              deck.decide(Verdict.Tweak, say);
            }}
          />
        ) : null}
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: space.s4, paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  track: { flex: 1, height: space.s1, overflow: 'hidden', borderRadius: radius.full, backgroundColor: color.divider },
  fill: { height: space.s1, borderRadius: radius.full, backgroundColor: color.text },
  count: { ...type.small, color: color.text2 },
  stack: { flex: 1 },
  behind: { position: 'absolute', bottom: BEHIND_LIFT_PX, borderRadius: radius.lg, backgroundColor: color.tile },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  round: { width: PRIMARY_SIZE, height: PRIMARY_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  primary: { flex: 1, height: PRIMARY_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s2, borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { ...type.label, color: color.primaryInk },
  undo: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.dialog },
  undoText: type.small,
  trouble: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.s3, borderRadius: radius.sm, backgroundColor: color.statusBg },
  troubleText: { ...type.small, color: color.statusInk }
});
