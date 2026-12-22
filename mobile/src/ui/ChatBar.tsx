import { ChevronDown, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { chipOf } from '../state/models';
import { POLICY_ROWS } from '../state/policy';
import type { Choice } from '../state/new-chat';
import type { ChatSetup, Thread } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { Avatar } from './Avatar';
import { ContextMeter } from './ContextMeter';
import { ModelSheet } from './ModelSheet';
import { PolicySheet } from './PolicySheet';
import { TAP } from './SheetRow';
import { usePolicy, useWho } from './use-crew';

const POLICY_SHORT: Record<string, string> = { ask: 'Ask', edits: 'Edits', auto: 'Auto' };

type Props = { thread: string | null; info: Thread | null; target: Choice | null; setup: ChatSetup | null; onPickAgent: () => void; onSwitchAgent: () => void };

enum Open {
  None,
  Model,
  Policy
}

export function ChatBar({ thread, info, target, setup, onPickAgent, onSwitchAgent }: Props) {
  const [open, setOpen] = useState(Open.None);
  const [policy, choosePolicy] = usePolicy();
  const { name, seed, label } = useWho(info, target);
  const chip = setup ? chipOf(setup.configs) : { model: null, effort: null };
  const choosing = thread === null;
  const modelText = [chip.model, chip.effort].filter(Boolean).join(' · ');

  return (
    <View style={styles.bar}>
      <Pressable style={[styles.chip, styles.agent]} onPress={choosing ? onPickAgent : onSwitchAgent} accessibilityRole="button" accessibilityLabel={`Agent: ${name}. Change`}>
        {name ? <Avatar name={seed} size={24} /> : null}
        <Text style={styles.text} numberOfLines={1}>{name || 'Choose an agent'}</Text>
        <ChevronDown size={14} color={color.text3} />
      </Pressable>
      {modelText ? (
        <Pressable style={[styles.chip, styles.model]} onPress={() => setOpen(Open.Model)} accessibilityRole="button" accessibilityLabel={`Model and effort: ${modelText}`}>
          <Text style={[styles.text, styles.whole]}>{modelText}</Text>
          <ChevronDown size={14} color={color.text3} />
        </Pressable>
      ) : null}
      <View style={styles.fill} />
      {setup?.usage ? <ContextMeter usage={setup.usage} model={chip.model} /> : null}
      <Pressable style={styles.chip} onPress={() => setOpen(Open.Policy)} accessibilityRole="button" accessibilityLabel={`Approvals: ${POLICY_ROWS.find((row) => row.id === policy)?.name}`}>
        <ShieldCheck size={16} color={policy === 'auto' ? color.primary : color.text2} />
        <Text style={styles.text}>{POLICY_SHORT[policy]}</Text>
      </Pressable>
      {open === Open.Model && thread && setup ? <ModelSheet thread={thread} setup={setup} agentName={label || name} onClose={() => setOpen(Open.None)} /> : null}
      {open === Open.Policy ? <PolicySheet policy={policy} onChoose={choosePolicy} onClose={() => setOpen(Open.None)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.s1, paddingHorizontal: space.s2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TAP, paddingHorizontal: space.s2, borderRadius: radius.full, flexShrink: 1 },
  agent: { flexShrink: 1, minWidth: TAP },
  model: { flexShrink: 0, justifyContent: 'center' },
  fill: { flex: 1 },
  whole: { flexShrink: 0 },
  text: { color: color.text2, fontFamily: face.body, fontSize: font.md, flexShrink: 1 }
});
