import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { workLine } from '../state/agent-work';
import type { Choice } from '../state/new-chat';
import { confirmLine, switchChoices } from '../state/switch-agent';
import type { Thread } from '../transport/types';
import { color, face, font, leading, space } from '../theme';
import { SeedFace } from './SeedFace';
import { Button, ButtonLook } from './Button';
import { Sheet, SheetSize } from './Sheet';
import { SheetLabel, SheetNote, SheetRow } from './SheetRow';
import { useRoster, useThreads } from './use-crew';

type Props = { now: { provider: string; slug: string | null }; busy: boolean; failure: string; onSwitch: (choice: Choice) => void; onClose: () => void };

const BUSY_LINE = 'Wait for the reply to end, then switch.';

export function SwitchSheet({ now, busy, failure, onSwitch, onClose }: Props) {
  const { roster, ready } = useRoster();
  const chats: Thread[] = useThreads();
  const [chosen, setChosen] = useState<Choice | null>(null);
  const choices = switchChoices(roster.team, roster.providers, now);

  if (chosen) {
    return (
      <Sheet title={`Switch to ${chosen.name}`} onClose={onClose} onBack={() => setChosen(null)}>
        <View style={styles.who}>
          <SeedFace seed={chosen.seed} size={48} />
          <Text style={styles.name}>{chosen.name}</Text>
        </View>
        <Text style={styles.words}>{busy ? BUSY_LINE : confirmLine(chosen.name)}</Text>
        {failure ? <Text style={styles.failure}>{failure}</Text> : null}
        <Button label={`Switch to ${chosen.name}`} disabled={busy} onPress={() => onSwitch(chosen)} />
        <Button label="Keep this agent" look={ButtonLook.Secondary} onPress={onClose} />
      </Sheet>
    );
  }

  const team = choices.filter((choice) => choice.kind === 'team');
  const alone = choices.filter((choice) => choice.kind === 'provider');
  const rowOf = (choice: Choice) => (
    <SheetRow key={choice.id} title={choice.name} note={[choice.note, workLine({ kind: choice.kind, key: choice.seed }, chats)].filter(Boolean).join(' · ')} lead={<SeedFace seed={choice.seed} size={36} />} onPress={() => setChosen(choice)} />
  );

  return (
    <Sheet title="Switch agent" onClose={onClose} size={SheetSize.Tall}>
      {team.length > 0 ? <SheetLabel text="Your team" /> : null}
      {team.map(rowOf)}
      {alone.length > 0 ? <SheetLabel text="Agents on your computer" /> : null}
      {alone.map(rowOf)}
      {ready && choices.length === 0 ? <SheetNote text="No other agent is installed and turned on." /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  name: { color: color.text, fontFamily: face.strong, fontSize: font.title },
  words: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  failure: { color: color.errorInk, fontFamily: face.body, fontSize: font.label }
});
