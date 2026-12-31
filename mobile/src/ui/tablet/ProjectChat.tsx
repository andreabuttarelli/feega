import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SHELL_TOKENS } from '../../../../packages/desktop-ui/src/shell';
import { useHardwareBack } from '../../nav/use-back';
import { NEW_CHAT as NEW_CHAT_SPEAKER } from '../../state/speaker';
import { ChatStatus } from '../../state/status';
import { color } from '../../theme';
import { ChatHead } from '../ChatHead';
import { Header, Lead } from '../kit/Header';
import { ProjectChatsSheet } from '../ProjectChatsSheet';
import { NEW_CHAT, ThreadView } from '../ThreadView';

type Props = { project: string; onOpenChat: (chat: string) => void; onNewIn: (project: string) => void; onClose: () => void };

export function ProjectChat({ project, onOpenChat, onNewIn, onClose }: Props) {
  const [status, setStatus] = useState(ChatStatus.Idle);
  const [switching, setSwitching] = useState(false);
  const back = useCallback(() => (onClose(), true), [onClose]);
  useHardwareBack(back);

  const startNew = () => (setSwitching(false), onNewIn(project));

  return (
    <View style={styles.pane}>
      <Header lead={Lead.Back} onLead={onClose} center={<ChatHead speaker={NEW_CHAT_SPEAKER} project={project} status={status} onPress={() => setSwitching(true)} />} />
      <ThreadView id={NEW_CHAT} project={project} fixed onStatus={setStatus} />
      {switching ? <ProjectChatsSheet project={project} current={NEW_CHAT} onPick={onOpenChat} onNew={startNew} onClose={() => setSwitching(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, borderRadius: SHELL_TOKENS.paneRadius, overflow: 'hidden', backgroundColor: color.panel }
});
