import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ChatStatus } from '../../src/state/status';
import type { Thread } from '../../src/transport/types';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { ChatEditorButton } from '../../src/ui/ChatEditorButton';
import { ThreadHeader } from '../../src/ui/ThreadHeader';
import { ThreadView } from '../../src/ui/ThreadView';
import { useOpenChat } from '../../src/ui/use-open-chat';

export default function ThreadScreen() {
  const { id, project } = useLocalSearchParams<{ id: string; project?: string }>();
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState(ChatStatus.Idle);
  useOpenChat(id === 'new' ? null : id);

  return (
    <Screen body={Body.Fixed} actions={[<ChatEditorButton key="editor" chat={id} />]} center={<ThreadHeader id={id} thread={thread} status={status} />}>
      <ThreadView id={id} project={project} onThread={setThread} onStatus={setStatus} />
    </Screen>
  );
}
