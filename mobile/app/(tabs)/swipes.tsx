import { Check, Clock, Pencil, RefreshCw, Undo2, X } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../src/app-state';
import { Column } from '../../src/layout';
import { Verdict } from '../../src/transport/types';
import { color, font, radius, space } from '../../src/theme';
import { Button, ButtonLook } from '../../src/ui/Button';
import { inColumn } from '../../src/ui/Centered';
import { useDeck } from '../../src/ui/DeckProvider';
import { SwipeCard, type CardHandle } from '../../src/ui/SwipeCard';
import { TweakSheet } from '../../src/ui/TweakSheet';

const STACK_SHOWN = 3;
const BEHIND_SCALE_STEP = 0.035;
const BEHIND_LIFT_PX = 10;
const STACK_FOOT_PX = 14;
const MIN_TO_DEFER = 2;
const ACTION_SIZE = 48;
const PRIMARY_SIZE = 52;

const UNDO_LABEL: Record<Verdict, string> = {
  [Verdict.Accept]: 'Undo accept',
  [Verdict.Discard]: 'Undo discard',
  [Verdict.Tweak]: 'Undo',
  [Verdict.Another]: 'Undo'
};

type ActionProps = { label: string; icon: ReactNode; onPress: () => void; disabled?: boolean };

function Action({ label, icon, onPress, disabled = false }: ActionProps) {
  return (
    <Pressable style={[styles.action, disabled && styles.disabled]} disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <View style={styles.circle}>{icon}</View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

function Swipes() {
  const { connected } = useApp();
  const deck = useDeck();
  const card = useRef<CardHandle>(null);
  const [tweaking, setTweaking] = useState(false);
  const cards = deck.deck.cards;
  const top = cards[0];

  const decided = (verdict: Verdict) => (verdict === Verdict.Tweak ? setTweaking(true) : deck.decide(verdict));

  return (
    <View style={styles.screen}>
      <View style={styles.head}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${deck.progress * 100}%` }]} />
        </View>
        {deck.held ? (
          <Pressable style={styles.undo} onPress={deck.undo} accessibilityRole="button" accessibilityLabel={UNDO_LABEL[deck.held.verdict]}>
            <Undo2 size={14} color={color.text} />
            <Text style={styles.undoText}>{UNDO_LABEL[deck.held.verdict]}</Text>
          </Pressable>
        ) : cards.length > 0 ? (
          <Text style={styles.count}>{cards.length} left</Text>
        ) : null}
      </View>
      {top ? (
        <>
          <View style={styles.stack}>
            {cards
              .slice(0, STACK_SHOWN)
              .map((proposal, depth) => ({ proposal, depth }))
              .slice(1)
              .reverse()
              .map(({ proposal, depth }) => (
                <View key={proposal.id} pointerEvents="none" style={[styles.behind, { transform: [{ translateY: depth * BEHIND_LIFT_PX }, { scale: 1 - depth * BEHIND_SCALE_STEP }] }]} />
              ))}
            <SwipeCard key={top.id} ref={card} proposal={top} onDecide={decided} />
          </View>
          <Pressable style={styles.primary} onPress={() => card.current?.fling(Verdict.Accept)} accessibilityRole="button" accessibilityLabel="Accept">
            <Check size={18} color={color.primaryInk} />
            <Text style={styles.primaryText}>Apply changes</Text>
          </Pressable>
          <View style={styles.actions}>
            <Action label="Discard" icon={<X size={18} color={color.text} />} onPress={() => card.current?.fling(Verdict.Discard)} />
            <Action label="Later" icon={<Clock size={17} color={color.text} />} onPress={deck.defer} disabled={cards.length < MIN_TO_DEFER} />
            <Action label="Tweak" icon={<Pencil size={17} color={color.text} />} onPress={() => card.current?.fling(Verdict.Tweak)} />
            <Action label="Another" icon={<RefreshCw size={17} color={color.text} />} onPress={() => card.current?.fling(Verdict.Another)} />
          </View>
        </>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Nothing new right now</Text>
          <Text style={styles.emptyHint}>Proposals and agent runs waiting for your review show up here.</Text>
          {connected ? null : <Button label="Connect a computer" look={ButtonLook.Primary} onPress={() => router.push('/connect')} />}
        </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: space.s4, paddingHorizontal: space.s4, paddingTop: space.s4, paddingBottom: space.s4, backgroundColor: color.panel },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: 44 },
  track: { flex: 1, height: 4, overflow: 'hidden', borderRadius: radius.full, backgroundColor: color.divider },
  fill: { height: 4, borderRadius: radius.full, backgroundColor: color.text },
  count: { color: color.text2, fontSize: font.sm, fontWeight: '500' },
  stack: { paddingBottom: STACK_FOOT_PX },
  behind: { position: 'absolute', top: 0, left: 0, right: 0, bottom: STACK_FOOT_PX, borderRadius: radius.card, backgroundColor: color.card, borderWidth: 1, borderColor: color.divider },
  primary: { height: PRIMARY_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { color: color.primaryInk, fontSize: font.body, fontWeight: '600', letterSpacing: -0.15 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.s2 },
  action: { alignItems: 'center', gap: space.s1, minWidth: 64 },
  circle: { width: ACTION_SIZE, height: ACTION_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card, borderWidth: 1, borderColor: color.lineStrong },
  actionLabel: { color: color.text2, fontSize: font.xs },
  disabled: { opacity: 0.4 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 56, paddingHorizontal: 28, borderRadius: radius.card, backgroundColor: color.card, borderWidth: 1, borderColor: color.divider },
  emptyTitle: { color: color.text, fontSize: font.body, fontWeight: '600', letterSpacing: -0.15 },
  emptyHint: { maxWidth: 300, color: color.text2, fontSize: font.xs, lineHeight: 16.5, textAlign: 'center' },
  undo: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: space.s4, borderWidth: 1, borderColor: color.lineStrong, borderRadius: radius.full, backgroundColor: color.dialog },
  undoText: { color: color.text, fontSize: font.sm },
  trouble: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.statusBg },
  troubleText: { color: color.statusInk, fontSize: font.sm }
});

export default inColumn(Swipes, Column.Form);
