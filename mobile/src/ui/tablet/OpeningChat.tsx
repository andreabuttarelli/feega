import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SHELL_TOKENS } from '../../../../packages/desktop-ui/src/shell';
import { NEW_CHAT } from '../../state/speaker';
import { ChatStatus } from '../../state/status';
import type { Thread } from '../../transport/types';
import { space, type } from '../../theme';
import { BubbleFillProvider } from '../bubble-fill';
import { ChatHead } from '../ChatHead';
import { FeegoFace } from '../FeegoFace';
import { HEADER_HEIGHT } from '../kit/Header';
import { LaterComposer } from '../LaterComposer';
import { ThreadView, Writing } from '../ThreadView';
import { useLeg } from '../../transport/trail-book';
import { recallVoice, useTeam } from '../use-team';

const FEEGO_SIZE = 124;
const FIRST_LINE = 'what are we changing?';

const ignore = () => undefined;

function KnownChat({ chat, project }: { chat: string; project: string }) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState(ChatStatus.Idle);
  const { speak } = useTeam();
  const leg = useLeg(chat);
  const known = thread ?? recallVoice(leg.chat);

  return (
    <>
      <View style={styles.head} pointerEvents="none">
        <ChatHead speaker={known ? speak(known) : NEW_CHAT} project={known?.project ?? project} status={status} onPress={ignore} />
      </View>
      <BubbleFillProvider value={SHELL_TOKENS.hover}>
        <ThreadView id={chat} writing={Writing.Later} onThread={setThread} onStatus={setStatus} />
      </BubbleFillProvider>
    </>
  );
}

function FirstChat() {
  return (
    <>
      <View style={styles.first}>
        <FeegoFace size={FEEGO_SIZE} />
        <Text style={styles.line}>{FIRST_LINE}</Text>
      </View>
      <LaterComposer />
    </>
  );
}

export function OpeningChat({ chat, project }: { chat: string; project: string }) {
  return chat ? <KnownChat chat={chat} project={project} /> : <FirstChat />;
}

const styles = StyleSheet.create({
  head: { height: HEADER_HEIGHT, justifyContent: 'center' },
  first: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4 },
  line: { ...type.body, color: SHELL_TOKENS.text2 }
});
