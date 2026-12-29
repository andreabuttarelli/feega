import { Download } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { ageOf } from '../age';
import { color, face, font, leading, space } from '../theme';
import { useTransport } from '../transport/context';
import type { Session } from '../transport/types';
import { ListStates } from './ListStates';
import { Sheet, SheetSize } from './Sheet';
import { SheetGroup, SheetLabel, SheetRow } from './SheetRow';
import { useRoster } from './use-crew';
import { useLoad } from './use-load';

const SOURCE_LABEL: Record<string, string> = { 'claude-code': 'Claude Code', codex: 'Codex' };

type Props = { onClose: () => void; onBack?: () => void; onOpen: (chat: string) => void };

export function ImportSheet({ onClose, onBack, onOpen }: Props) {
  const transport = useTransport();
  const sessions = useLoad(() => transport.sessions(), [] as Session[], [transport]);
  const { roster } = useRoster();
  const [chosen, setChosen] = useState<Session | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState('');

  const pick = async (session: Session, picked: string | null) => {
    setBusy(picked ?? session.agent);
    setFailure('');
    try {
      const result = await transport.importSession(session, picked);
      if ('chat' in result) {
        onClose();
        onOpen(result.chat);

        return;
      }

      setFailure(result.error);
    } catch (error) {
      setFailure(String((error as Error).message ?? error));
    } finally {
      setBusy(null);
    }
  };

  if (chosen) {
    const others = roster.providers.filter((provider) => provider.installed && provider.id !== chosen.agent);

    return (
      <Sheet title={chosen.title || SOURCE_LABEL[chosen.source]} onClose={onClose} onBack={() => setChosen(null)} size={SheetSize.Tall}>
        <Text style={styles.hint}>The original conversation is only read. It is never changed.</Text>
        {failure ? <Text style={styles.failure}>{failure}</Text> : null}
        <SheetGroup>
          <SheetRow title="Resume" note={busy === chosen.agent ? 'Importing…' : `Continue in ${SOURCE_LABEL[chosen.source] ?? chosen.source}`} onPress={() => busy === null && void pick(chosen, null)} />
        </SheetGroup>
        {others.length > 0 && <SheetLabel text="Continue with another agent" />}
        <SheetGroup>
          {others.map((provider) => (
            <SheetRow key={provider.id} title={provider.label} note={busy === provider.id ? 'Importing…' : 'Starts from a summary'} onPress={() => busy === null && void pick(chosen, provider.id)} />
          ))}
        </SheetGroup>
      </Sheet>
    );
  }

  return (
    <Sheet title="Import conversation" onClose={onClose} onBack={onBack} size={SheetSize.Tall}>
      <Text style={styles.hint}>Claude Code and Codex conversations on your computer, for this project.</Text>
      <ListStates state={sessions.state} error={sessions.error} empty={sessions.data.length === 0} emptyText="No conversations found for this project on your computer." onRetry={sessions.reload} />
      {sessions.data.length > 0 && (
        <SheetGroup>
          {sessions.data.map((session) => (
            <SheetRow key={`${session.source}:${session.id}`} lead={<Download size={16} color={color.text2} />} title={session.title || SOURCE_LABEL[session.source]} note={`${SOURCE_LABEL[session.source] ?? session.source} · ${session.count} messages · ${ageOf(session.at, Date.now())}`} onPress={() => setChosen(session)} />
          ))}
        </SheetGroup>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { color: color.text3, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  failure: { color: color.errorInk, fontFamily: face.body, fontSize: font.label, paddingVertical: space.s2 }
});
