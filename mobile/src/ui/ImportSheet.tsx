import { Download } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { ageOf } from '../age';
import { color, face, font, space } from '../theme';
import { useTransport } from '../transport/context';
import type { Session } from '../transport/types';
import { ListStates } from './ListStates';
import { Sheet, SheetSize } from './Sheet';
import { SheetGroup, SheetRow } from './SheetRow';
import { useLoad } from './use-load';

const SOURCE_LABEL: Record<string, string> = { 'claude-code': 'Claude Code', codex: 'Codex' };

type Props = { onClose: () => void; onBack?: () => void; onOpen: (chat: string) => void };

export function ImportSheet({ onClose, onBack, onOpen }: Props) {
  const transport = useTransport();
  const sessions = useLoad(() => transport.sessions(), [] as Session[], [transport]);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState('');

  const pick = async (session: Session) => {
    setBusy(session.id);
    setFailure('');
    try {
      const result = await transport.importSession(session);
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

  return (
    <Sheet title="Import conversation" onClose={onClose} onBack={onBack} size={SheetSize.Tall}>
      <Text style={styles.hint}>Claude Code and Codex conversations on your computer, for this project.</Text>
      {failure ? <Text style={styles.failure}>{failure}</Text> : null}
      <ListStates state={sessions.state} error={sessions.error} empty={sessions.data.length === 0} emptyText="No conversations found for this project on your computer." onRetry={sessions.reload} />
      {sessions.data.length > 0 && (
        <SheetGroup>
          {sessions.data.map((session) => (
            <SheetRow
              key={`${session.source}:${session.id}`}
              icon={<Download size={16} color={color.text2} />}
              label={session.title || SOURCE_LABEL[session.source]}
              note={busy === session.id ? 'Importing…' : `${SOURCE_LABEL[session.source] ?? session.source} · ${session.count} messages · ${ageOf(session.at, Date.now())}`}
              onPress={() => busy === null && void pick(session)}
            />
          ))}
        </SheetGroup>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { color: color.text3, fontFamily: face.body, fontSize: font.md, lineHeight: 19 },
  failure: { color: color.primary, fontFamily: face.body, fontSize: font.md, paddingVertical: space.s2 }
});
