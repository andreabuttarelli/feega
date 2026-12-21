import { Check, Clock, RefreshCw, Undo2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { inProject } from '../../src/transport/hub';
import { useTransport } from '../../src/transport/context';
import { ProposalState, Verdict, type Proposal } from '../../src/transport/types';
import { color, font, radius, space } from '../../src/theme';
import { SwipeCard, type CardHandle } from '../../src/ui/SwipeCard';
import { router } from 'expo-router';
import { Column } from '../../src/layout';
import { Button, ButtonLook } from '../../src/ui/Button';
import { inColumn } from '../../src/ui/Centered';

const UNDO_WINDOW_MS = 4000;
const STACK_SHOWN = 3;
const BEHIND_SCALE_STEP = 0.035;
const BEHIND_LIFT_PX = 10;
const STACK_FOOT_PX = 14;
const MIN_TO_DEFER = 2;
const ACTION_SIZE = 48;

const VERDICT_LABEL: Record<Verdict, string> = {
  [Verdict.Accept]: 'accept',
  [Verdict.Discard]: 'discard',
  [Verdict.Redo]: 'request'
};

type Decision = { proposal: Proposal; verdict: Verdict; timer: ReturnType<typeof setTimeout> };

function Swipes() {
  const transport = useTransport();
  const { project, connected } = useApp();
  const [queue, setQueue] = useState<Proposal[]>([]);
  const [total, setTotal] = useState(0);
  const [lead, setLead] = useState<Decision | null>(null);
  const card = useRef<CardHandle>(null);
  const latest = useRef({ queue, lead });
  latest.current = { queue, lead };

  useEffect(() => {
    transport.proposals().then((all) => {
      const ready = inProject(all, project).filter((p) => p.state === ProposalState.Ready);
      setQueue(ready);
      setTotal(ready.length);
    });
  }, [transport, project]);

  const commit = (proposal: Proposal, verdict: Verdict) => {
    transport.decide(proposal.id, verdict);
    setLead((current) => (current?.proposal.id === proposal.id ? null : current));
  };

  const decided = (verdict: Verdict) => {
    const { queue: waiting, lead: previous } = latest.current;
    const proposal = waiting[0];
    setQueue((current) => current.slice(1));
    if (previous) {
      clearTimeout(previous.timer);
      transport.decide(previous.proposal.id, previous.verdict);
    }

    if (verdict === Verdict.Redo) {
      commit(proposal, verdict);
      setLead(null);

      return;
    }

    setLead({ proposal, verdict, timer: setTimeout(() => commit(proposal, verdict), UNDO_WINDOW_MS) });
  };

  const undo = () => {
    if (!lead) {
      return;
    }

    clearTimeout(lead.timer);
    setQueue((current) => [lead.proposal, ...current]);
    setLead(null);
  };

  const defer = () => setQueue((current) => [...current.slice(1), current[0]]);

  const top = queue[0];
  const progress = total > 0 ? Math.min(100, ((total - queue.length + (queue.length > 0 ? 1 : 0)) / total) * 100) : 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.head}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress}%` }]} />
        </View>
        {queue.length > 0 ? <Text style={styles.count}>{queue.length} left</Text> : null}
      </View>
      {top ? (
        <>
          <View style={styles.stack}>
            {queue
              .slice(0, STACK_SHOWN)
              .map((proposal, depth) => ({ proposal, depth }))
              .slice(1)
              .reverse()
              .map(({ proposal, depth }) => (
                <View key={proposal.id} pointerEvents="none" style={[styles.behind, { transform: [{ translateY: depth * BEHIND_LIFT_PX }, { scale: 1 - depth * BEHIND_SCALE_STEP }] }]} />
              ))}
            <SwipeCard key={top.id} ref={card} proposal={top} onDecide={decided} />
          </View>
          <View style={styles.actions}>
            <Pressable style={styles.circle} onPress={() => card.current?.fling(Verdict.Discard)} accessibilityLabel="Discard">
              <X size={18} color={color.text} />
            </Pressable>
            <Pressable style={[styles.circle, queue.length < MIN_TO_DEFER && styles.disabled]} disabled={queue.length < MIN_TO_DEFER} onPress={defer} accessibilityLabel="Decide later">
              <Clock size={16} color={color.text} />
            </Pressable>
            <Pressable style={styles.primary} onPress={() => card.current?.fling(Verdict.Accept)} accessibilityLabel="Accept">
              <Check size={16} color={color.primaryInk} />
              <Text style={styles.primaryText}>Apply changes</Text>
            </Pressable>
            <Pressable style={styles.circle} onPress={() => card.current?.fling(Verdict.Redo)} accessibilityLabel="Another version">
              <RefreshCw size={16} color={color.text} />
            </Pressable>
          </View>
        </>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Nothing new right now</Text>
          <Text style={styles.emptyHint}>Proposals and agent runs waiting for your review show up here.</Text>
          {connected ? null : <Button label="Connect a computer" look={ButtonLook.Primary} onPress={() => router.push('/connect')} />}
        </View>
      )}
      {lead ? (
        <Pressable style={styles.undo} onPress={undo}>
          <Undo2 size={12} color={color.text2} />
          <Text style={styles.undoText}>Undo {VERDICT_LABEL[lead.verdict]}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  content: { gap: space.s4, paddingHorizontal: space.s4, paddingTop: space.s1 + space.s3, paddingBottom: space.s6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  track: { flex: 1, height: 4, overflow: 'hidden', borderRadius: radius.full, backgroundColor: color.divider },
  fill: { height: 4, borderRadius: radius.full, backgroundColor: color.text },
  count: { color: color.text2, fontSize: font.sm, fontWeight: '500' },
  stack: { paddingBottom: STACK_FOOT_PX },
  behind: { position: 'absolute', top: 0, left: 0, right: 0, bottom: STACK_FOOT_PX, borderRadius: radius.card, backgroundColor: color.card, borderWidth: 1, borderColor: color.divider },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingTop: space.s1 },
  circle: { width: ACTION_SIZE, height: ACTION_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card, borderWidth: 1, borderColor: color.lineStrong },
  disabled: { opacity: 0.4 },
  primary: { flex: 1, height: ACTION_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: space.s5, borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { color: color.primaryInk, fontSize: 14, fontWeight: '600', letterSpacing: -0.14 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 56, paddingHorizontal: 28, borderRadius: radius.card, backgroundColor: color.card, borderWidth: 1, borderColor: color.divider },
  emptyTitle: { color: color.text, fontSize: font.body, fontWeight: '600', letterSpacing: -0.15 },
  emptyHint: { maxWidth: 300, color: color.text2, fontSize: font.xs, lineHeight: 16.5, textAlign: 'center' },
  undo: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 10, borderWidth: 1, borderColor: color.divider, borderRadius: radius.full, backgroundColor: color.card },
  undoText: { color: color.text2, fontSize: font.xs }
});

export default inColumn(Swipes, Column.Form);
