import { Check, MessageSquare, X } from 'lucide-react-native';
import { useState, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Column } from '../layout';
import { shortYes } from '../swipes/cards';
import { Decision } from '../../../packages/swipe-model/src';
import { TAP, color, radius, space, type } from '../theme';
import { Avatar } from './Avatar';
import { Button, ButtonLook } from './Button';
import { Centered } from './Centered';
import { TroubleNote, UndoPill } from './DeckNotices';
import { useDeck } from './DeckProvider';
import { SwipeCard, type CardHandle } from './SwipeCard';
import { TweakSheet } from './TweakSheet';

const STACK_SHOWN = 3;
const BEHIND_LIFT_PX = 8;
const ICON = 22;
const ACTION_SIZE = 56;
const PRIMARY_SIZE = 56;
const STACK_MAX = 760;

function OpenChat({ chat }: { chat: string }) {
  return (
    <Pressable style={styles.chat} onPress={() => router.push(`/thread/${chat}`)} accessibilityRole="button" accessibilityLabel="Open the chat">
      <MessageSquare size={14} color={color.text} />
      <Text style={styles.chatText}>Open the chat</Text>
    </Pressable>
  );
}

type Props = { card: RefObject<CardHandle | null>; empty?: ReactNode };

export function DeckView({ card, empty = null }: Props) {
  const deck = useDeck();
  const [cramped, setCramped] = useState(false);
  const { top, behind } = deck;
  const { done, total } = deck.progress;
  const decided = (decision: Decision) => deck.decide(decision);

  return (
    <Centered width={Column.Form} style={styles.screen}>
      {top ? (
        <>
          <View style={styles.head}>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${((done + 1) / total) * 100}%` }]} />
            </View>
            <Text style={styles.count}>{done + 1} of {total}</Text>
            <UndoPill />
          </View>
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
        <>
          {empty}
          <UndoPill />
        </>
      )}
      {!top && deck.lastChat ? <OpenChat chat={deck.lastChat} /> : null}
      <TroubleNote onPress={deck.dismissTrouble} />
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
  );
}

const styles = StyleSheet.create({
  screen: { gap: space.s4, paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP },
  track: { flex: 1, height: space.s1, overflow: 'hidden', borderRadius: radius.full, backgroundColor: color.divider },
  fill: { height: space.s1, borderRadius: radius.full, backgroundColor: color.text },
  half: { flex: 1 },
  confirm: { gap: space.s3, padding: space.s4, borderRadius: radius.lg, backgroundColor: color.card },
  confirmText: type.body,
  confirmRow: { flexDirection: 'row', gap: space.s3 },
  count: { ...type.small, color: color.text2 },
  stack: { flex: 1, maxHeight: STACK_MAX },
  behind: { position: 'absolute', bottom: BEHIND_LIFT_PX, borderRadius: radius.lg, backgroundColor: color.tile },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  round: { width: PRIMARY_SIZE, height: PRIMARY_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  primary: { flex: 1, height: PRIMARY_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s2, borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { ...type.label, color: color.primaryInk },
  chatText: type.small,
  chat: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card }
});
