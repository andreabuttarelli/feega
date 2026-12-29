import { Eye, EyeOff, Power } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { workLine } from '../state/agent-work';
import { ChoiceKind } from '../state/new-chat';
import { SEARCH_FROM, Toggle, afterToggle, groupsOf, offAsk, stateOf } from '../state/agent-menu';
import { AgentState, type TeamAgent } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { SeedFace } from './SeedFace';
import { Button, ButtonLook } from './Button';
import { Sheet, SheetSize } from './Sheet';
import { SheetLabel, TAP } from './SheetRow';
import { useRoster, useThreads } from './use-crew';

const IMPORT_LINE = 'Importing agents stays on your computer.';

type Props = { onClose: () => void };

export function AgentsSheet({ onClose }: Props) {
  const { roster, ready, failed, change } = useRoster();
  const chats = useThreads();
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const groups = groupsOf(roster.team, query);

  const toggle = (agent: TeamAgent, which: Toggle) => {
    const next = afterToggle(stateOf(agent), which);
    if (next === AgentState.Off && offAsk(agent.slug, chats)) {
      setAsking(agent.slug);

      return;
    }

    change(agent.slug, next);
  };

  return (
    <Sheet title="Agents" onClose={onClose} size={SheetSize.Tall}>
      {roster.team.length > SEARCH_FROM ? <TextInput style={styles.search} value={query} onChangeText={setQuery} placeholder="Search agents" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search agents" /> : null}
      {failed ? <Text style={styles.note}>{failed}</Text> : null}
      {ready && !failed && roster.team.length === 0 ? <Text style={styles.note}>No team agents yet. Create them in the editor on your computer.</Text> : null}
      {groups.map((group) => (
        <View key={group.label ?? 'active'} style={styles.group}>
          {group.label ? <SheetLabel text={group.label} /> : null}
          {group.agents.map((agent) => {
            const state = stateOf(agent);
            const ask = asking === agent.slug ? offAsk(agent.slug, chats) : null;

            return (
              <View key={agent.slug} style={styles.card}>
                <View style={[styles.row, state === AgentState.Off && styles.off]}>
                  <SeedFace seed={agent.slug} size={36} />
                  <View style={styles.text}>
                    <Text style={styles.name} numberOfLines={1}>{agent.name}</Text>
                    <Text style={styles.role} numberOfLines={1}>{[agent.role, workLine({ kind: ChoiceKind.Team, key: agent.slug }, chats)].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Pressable style={styles.tap} onPress={() => toggle(agent, Toggle.Eye)} disabled={state === AgentState.Off} accessibilityRole="button" accessibilityLabel={`${state === AgentState.Active ? 'Hide' : 'Show'} ${agent.name}`}>
                    {state === AgentState.Active ? <Eye size={20} color={color.text2} /> : <EyeOff size={20} color={color.text3} />}
                  </Pressable>
                  <Pressable style={styles.tap} onPress={() => toggle(agent, Toggle.Power)} accessibilityRole="button" accessibilityLabel={`${state === AgentState.Off ? 'Turn on' : 'Turn off'} ${agent.name}`}>
                    <Power size={20} color={state === AgentState.Off ? color.text : color.text3} />
                  </Pressable>
                </View>
                {ask ? (
                  <View style={styles.ask}>
                    <Text style={styles.askText}>{ask}</Text>
                    <View style={styles.askButtons}>
                      <View style={styles.askButton}><Button label="Turn off" look={ButtonLook.Primary} onPress={() => (setAsking(null), change(agent.slug, AgentState.Off))} /></View>
                      <View style={styles.askButton}><Button label="Keep on" look={ButtonLook.Secondary} onPress={() => setAsking(null)} /></View>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
      <Text style={styles.import}>{IMPORT_LINE}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: { height: TAP, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.panel, color: color.text, fontFamily: face.body, fontSize: font.body },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.body, paddingVertical: space.s3 },
  group: { gap: 0 },
  card: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.divider },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + 12, paddingLeft: space.s3, paddingRight: space.s1 },
  off: { opacity: 0.55 },
  text: { flex: 1, gap: space.s1 },
  name: { color: color.text, fontFamily: face.body, fontSize: font.body },
  role: { color: color.text3, fontFamily: face.body, fontSize: font.small },
  tap: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  ask: { gap: space.s2, padding: space.s3, borderTopWidth: 1, borderTopColor: color.divider },
  askText: { color: color.statusInk, fontFamily: face.body, fontSize: font.body },
  askButtons: { flexDirection: 'row', gap: space.s2 },
  askButton: { flex: 1 },
  import: { color: color.text3, fontFamily: face.body, fontSize: font.label, paddingVertical: space.s3 }
});
