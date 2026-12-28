import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTransport } from '../transport/context';
import { ProposalState, Verdict, type Proposal } from '../transport/types';
import { ShellLayout } from '../layout';
import { color, face, font, radius, space } from '../theme';
import { useLayout } from './Centered';
import { Preview } from './Preview';
import { useViewTabs } from './ViewTabsProvider';

const SETTLED: Record<ProposalState, string> = {
  [ProposalState.Ready]: '',
  [ProposalState.Accepted]: 'Accepted',
  [ProposalState.Discarded]: 'Discarded',
  [ProposalState.Redoing]: 'Asked for another version'
};

const ACTION_SIZE = 44;

type Props = { proposal: Proposal };

export function ProposalCard({ proposal }: Props) {
  const transport = useTransport();
  const { mode } = useLayout();
  const { openProposalTab } = useViewTabs();
  const [state, setState] = useState(proposal.state);
  const decide = (verdict: Verdict, next: ProposalState) => {
    setState(next);
    transport.decide(proposal.id, verdict);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{proposal.title}</Text>
      <Text style={styles.why}>{proposal.agent} · {proposal.route} · {proposal.files} {proposal.files === 1 ? 'file' : 'files'}</Text>
      <View style={styles.artifact}>
        <Preview beforeUrl={proposal.beforeUrl} afterUrl={proposal.afterUrl} title={`${proposal.route} after`} onOpen={mode === ShellLayout.Desktop ? () => openProposalTab(proposal) : undefined} />
      </View>
      {state === ProposalState.Ready ? (
        <View style={styles.actions}>
          <Pressable style={styles.circle} onPress={() => decide(Verdict.Discard, ProposalState.Discarded)} accessibilityLabel="Reject">
            <X size={16} color={color.text2} />
          </Pressable>
          <Pressable style={styles.primary} onPress={() => decide(Verdict.Accept, ProposalState.Accepted)} accessibilityLabel="Accept">
            <Check size={16} color={color.primaryInk} />
            <Text style={styles.primaryText}>Apply changes</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.settled}>{SETTLED[state]}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.s3, padding: space.s4, borderRadius: radius.lg, backgroundColor: color.card },
  title: { color: color.text, fontSize: font.body, fontFamily: face.strong, letterSpacing: -0.3 },
  why: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  artifact: { overflow: 'hidden', borderRadius: radius.md, backgroundColor: color.panel },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  circle: { width: ACTION_SIZE, height: ACTION_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { flex: 1, height: ACTION_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s2, borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { color: color.primaryInk, fontSize: font.body, fontFamily: face.strong },
  settled: { color: color.text2, fontFamily: face.body, fontSize: font.small }
});
