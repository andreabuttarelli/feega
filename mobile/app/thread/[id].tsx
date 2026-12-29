import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FEEGO } from '../../src/state/speaker';
import { ChatStatus } from '../../src/state/status';
import type { Thread } from '../../src/transport/types';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { ChatEditorButton } from '../../src/ui/ChatEditorButton';
import { ChatHead } from '../../src/ui/ChatHead';
import { ProjectChatsSheet } from '../../src/ui/ProjectChatsSheet';
import { ThreadHeader } from '../../src/ui/ThreadHeader';
import { ThreadView } from '../../src/ui/ThreadView';
import { useOpenChat } from '../../src/ui/use-open-chat';
import { usePhone } from '../../src/ui/use-phone';
import { recallVoice, recentProject, useTeam } from '../../src/ui/use-team';

type Params = { id: string; project?: string; draft?: string; scroll?: string; fixed?: string };

export default function ThreadScreen() {
  const params = useLocalSearchParams<Params>();

  return <Chat key={params.id} {...params} />;
}

function Chat({ id, project, draft, scroll, fixed }: Params) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState(ChatStatus.Idle);
  const [switching, setSwitching] = useState(false);
  const phone = usePhone();
  const { speak } = useTeam();
  useOpenChat(id === 'new' ? null : id);

  const known = thread ?? recallVoice(id);
  const where = known?.project ?? project ?? recentProject();
  const swap = (params: Params) => (setSwitching(false), router.setParams({ project: undefined, draft: undefined, scroll: undefined, ...params }));
  const head = phone ? <ChatHead speaker={known ? speak(known) : FEEGO} project={where} status={status} onPress={() => setSwitching(true)} /> : <ThreadHeader id={id} thread={thread} status={status} />;

  return (
    <Screen body={Body.Fixed} actions={[<ChatEditorButton key="editor" chat={id} project={where} />]} center={head}>
      <ThreadView id={id} project={project} fixed={fixed !== undefined} seed={{ draft, scroll: scroll ? Number(scroll) : undefined }} onThread={setThread} onStatus={setStatus} />
      {switching ? <ProjectChatsSheet project={where} current={id} onPick={(chat) => swap({ id: chat })} onNew={() => swap({ id: 'new', project: where })} onClose={() => setSwitching(false)} /> : null}
    </Screen>
  );
}
