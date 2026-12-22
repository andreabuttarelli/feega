import { ChevronDown, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { chipOf } from '../state/models';
import { POLICY_ROWS } from '../state/policy';
import type { Choice } from '../state/new-chat';
import type { Thread } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { Avatar } from './Avatar';
import { ModelSheet } from './ModelSheet';
import { PolicySheet } from './PolicySheet';
import { TAP } from './SheetRow';
import { usePolicy, useRoster, useSetup } from './use-crew';

const POLICY_SHORT: Record<string, string> = { ask: 'Ask', edits: 'Edits', auto: 'Auto' };

type Props = { thread: string | null; info: Thread | null; target: Choice | null; onPickAgent: () => void };

enum Open {
  None,
  Model,
  Policy
}

export function ChatBar({ thread, info, target, onPickAgent }: Props) {
  const [open, setOpen] = useState(Open.None);
  const [policy, choosePolicy] = usePolicy();
  const { roster } = useRoster();
  const setup = useSetup(thread);
  const chip = setup ? chipOf(setup.configs) : { model: null, effort: null };
  const team = roster.team.find((agent) => agent.slug === (info?.slug ?? target?.target.slug));
  const provider = roster.providers.find((each) => each.id === (info?.agent ?? target?.target.provider));
  const name = team?.name ?? target?.name ?? provider?.label ?? info?.agent ?? '';
  const seed = team?.slug ?? target?.seed ?? info?.agent ?? 'agent';
  const choosing = thread === null;
  const modelText = [chip.model, chip.effort].filter(Boolean).join(' · ');

  return (
    <View style={styles.bar}>
      <Pressable style={styles.chip} disabled={!choosing} onPress={onPickAgent} accessibilityRole="button" accessibilityLabel={choosing ? `Agent: ${name}. Change` : `Agent: ${name}`}>
        {name ? <Avatar name={seed} size={24} /> : null}
        <Text style={styles.text} numberOfLines={1}>{name || 'Choose an agent'}</Text>
        {choosing ? <ChevronDown size={14} color={color.text3} /> : null}
      </Pressable>
      {modelText ? (
        <Pressable style={[styles.chip, styles.model]} onPress={() => setOpen(Open.Model)} accessibilityRole="button" accessibilityLabel={`Model and effort: ${modelText}`}>
          <Text style={styles.text} numberOfLines={1}>{modelText}</Text>
          <ChevronDown size={14} color={color.text3} />
        </Pressable>
      ) : (
        <View style={styles.fill} />
      )}
      <Pressable style={styles.chip} onPress={() => setOpen(Open.Policy)} accessibilityRole="button" accessibilityLabel={`Approvals: ${POLICY_ROWS.find((row) => row.id === policy)?.name}`}>
        <ShieldCheck size={16} color={policy === 'auto' ? color.primary : color.text2} />
        <Text style={styles.text}>{POLICY_SHORT[policy]}</Text>
      </Pressable>
      {open === Open.Model && thread && setup ? <ModelSheet thread={thread} setup={setup} agentName={provider?.label ?? name} onClose={() => setOpen(Open.None)} /> : null}
      {open === Open.Policy ? <PolicySheet policy={policy} onChoose={choosePolicy} onClose={() => setOpen(Open.None)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.s1, paddingHorizontal: space.s2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TAP, paddingHorizontal: space.s2, borderRadius: radius.full, flexShrink: 1 },
  model: { flex: 1, justifyContent: 'center' },
  fill: { flex: 1 },
  text: { color: color.text2, fontFamily: face.body, fontSize: font.md, flexShrink: 1 }
});
