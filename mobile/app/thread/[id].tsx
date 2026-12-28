import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ShellLayout } from '../../src/layout';
import { ChatStatus } from '../../src/state/status';
import type { Thread } from '../../src/transport/types';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { useLayout } from '../../src/ui/Centered';
import { ChatEditorButton } from '../../src/ui/ChatEditorButton';
import { DesktopShell } from '../../src/ui/DesktopShell';
import { ThreadHeader } from '../../src/ui/ThreadHeader';
import { ThreadView } from '../../src/ui/ThreadView';
import { useOpenChat } from '../../src/ui/use-open-chat';

export default function ThreadScreen() {
  const { id, project, draft, scroll } = useLocalSearchParams<{ id: string; project?: string; draft?: string; scroll?: string }>();
  const { mode } = useLayout();
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState(ChatStatus.Idle);
  useOpenChat(mode === ShellLayout.Phone && id !== 'new' ? id : null);

  if (mode === ShellLayout.Desktop) {
    return <DesktopShell threadId={id} />;
  }

  return (
    <Screen body={Body.Fixed} actions={[<ChatEditorButton key="editor" chat={id} project={thread?.project} />]} center={<ThreadHeader id={id} thread={thread} status={status} />}>
      <ThreadView id={id} project={project} seed={{ draft, scroll: scroll ? Number(scroll) : undefined }} onThread={setThread} onStatus={setStatus} />
    </Screen>
  );
}
