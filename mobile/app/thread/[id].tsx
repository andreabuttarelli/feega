import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type { FeegoLook } from '../../../packages/faces/src';
import { FEEGO } from '../../src/state/speaker';
import { ChatStatus } from '../../src/state/status';
import type { Thread } from '../../src/transport/types';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { ChatEditorButton } from '../../src/ui/ChatEditorButton';
import { ChatHead } from '../../src/ui/ChatHead';
import { AgentSheet } from '../../src/ui/AgentSheet';
import { ProjectChatsSheet } from '../../src/ui/ProjectChatsSheet';
import { ThreadHeader } from '../../src/ui/ThreadHeader';
import { ThreadView } from '../../src/ui/ThreadView';
import { useTransport } from '../../src/transport/context';
import { isAway } from '../../src/transport/away';
import { useOpenChat } from '../../src/ui/use-open-chat';
import { usePhone } from '../../src/ui/use-phone';
import { recallVoice, recentProject, rememberVoices, useTeam } from '../../src/ui/use-team';

enum Sheet {
  None = 'none',
  Agent = 'agent',
  Chats = 'chats'
}

type Params = { id: string; project?: string; draft?: string; scroll?: string; fixed?: string };

export default function ThreadScreen() {
  const params = useLocalSearchParams<Params>();

  return <Chat key={params.id} {...params} />;
}

function Chat({ id, project, draft, scroll, fixed }: Params) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState(ChatStatus.Idle);
  const [sheet, setSheet] = useState(Sheet.None);
  const [dressed, setDressed] = useState<FeegoLook | undefined>();
  const [failure, setFailure] = useState('');
  const transport = useTransport();
  const phone = usePhone();
  const { speak } = useTeam();
  useOpenChat(id === 'new' ? null : id);

  const known = thread ?? recallVoice(id);
  const where = known?.project ?? project ?? recentProject();
  const swap = (params: Params) => (setSheet(Sheet.None), router.setParams({ project: undefined, draft: undefined, scroll: undefined, ...params }));
  const speaker = known ? speak({ ...known, ...(dressed && { face: dressed }) }) : FEEGO;
  const head = phone ? <ChatHead speaker={speaker} project={where} status={status} onPress={() => setSheet(Sheet.Agent)} /> : <ThreadHeader id={id} thread={thread} status={status} />;
  const dress = (look: FeegoLook) => {
    const before = dressed;
    setFailure('');
    setDressed(look);
    transport.setFace(id, look).then(
      () => thread && rememberVoices([{ ...thread, face: look }]),
      (error) => (setDressed(before), setFailure(String(error.message ?? error)))
    );
  };
  const dressable = id !== 'new' && !isAway(id) && Boolean(known?.persona);

  return (
    <Screen body={Body.Fixed} actions={[<ChatEditorButton key="editor" chat={id} project={where} />]} center={head}>
      <ThreadView id={id} face={dressed} project={project} fixed={fixed !== undefined} seed={{ draft, scroll: scroll ? Number(scroll) : undefined }} onThread={setThread} onStatus={setStatus} />
      {sheet === Sheet.Agent ? <AgentSheet thread={id} speaker={speaker} onDress={dressable ? dress : null} failure={failure} onChats={() => setSheet(Sheet.Chats)} onClose={() => setSheet(Sheet.None)} /> : null}
      {sheet === Sheet.Chats ? <ProjectChatsSheet project={where} current={id} onPick={(chat) => swap({ id: chat })} onNew={() => swap({ id: 'new', project: where })} onClose={() => setSheet(Sheet.None)} /> : null}
    </Screen>
  );
}
