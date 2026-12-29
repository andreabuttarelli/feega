import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { workLine } from '../state/agent-work';
import { ChoiceKind, choicesOf, searchable, suggested, type Choice } from '../state/new-chat';
import { color, face, font, radius, space } from '../theme';
import { SeedFace } from './SeedFace';
import { Button, ButtonLook } from './Button';
import { Sheet, SheetSize } from './Sheet';
import { SheetLabel, SheetRow, TAP } from './SheetRow';
import { useRoster, useThreads } from './use-crew';

type Props = { selected: string | null; onPick: (choice: Choice) => void; onManage: () => void; onClose: () => void };

const NOTE: Record<ChoiceKind, string> = { [ChoiceKind.Team]: '', [ChoiceKind.Provider]: 'Runs alone, no team role' };

export function NewChatSheet({ selected, onPick, onManage, onClose }: Props) {
  const { roster, ready, failed } = useRoster();
  const chats = useThreads();
  const [query, setQuery] = useState('');
  const everyone = choicesOf(roster.team, roster.providers, '');
  const shown = choicesOf(roster.team, roster.providers, query);
  const first = selected ?? suggested(everyone, chats)?.id ?? null;
  const team = shown.filter((choice) => choice.kind === ChoiceKind.Team);
  const providers = shown.filter((choice) => choice.kind === ChoiceKind.Provider);

  const rowOf = (choice: Choice) => (
    <SheetRow key={choice.id} title={choice.name} note={[choice.note || NOTE[choice.kind], workLine({ kind: choice.kind, key: choice.seed }, chats)].filter(Boolean).join(' · ')} selected={choice.id === first} lead={<SeedFace seed={choice.seed} size={36} />} onPress={() => onPick(choice)} />
  );

  return (
    <Sheet title="New chat" onClose={onClose} size={SheetSize.Tall}>
      {searchable(everyone.length) ? <TextInput style={styles.search} value={query} onChangeText={setQuery} placeholder="Search agents" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search agents" /> : null}
      {failed ? <Text style={styles.empty}>{failed}</Text> : null}
      {ready && !failed && everyone.length === 0 ? <Text style={styles.empty}>No agent is installed on your computer yet.</Text> : null}
      {team.length > 0 ? <SheetLabel text="Your team" /> : null}
      {team.map(rowOf)}
      {providers.length > 0 ? <SheetLabel text="Agents on your computer" /> : null}
      {providers.map(rowOf)}
      {ready && shown.length === 0 && everyone.length > 0 ? <Text style={styles.empty}>Nothing matches.</Text> : null}
      <View style={styles.foot}>
        <Button label="Hide or turn off agents" look={ButtonLook.Secondary} onPress={onManage} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: { height: TAP, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.panel, color: color.text, fontFamily: face.body, fontSize: font.body },
  empty: { color: color.text3, fontFamily: face.body, fontSize: font.body, paddingVertical: space.s3 },
  foot: { paddingTop: space.s3, paddingBottom: space.s2 }
});
