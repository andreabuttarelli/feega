import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import type { FeegoLook } from '../../../packages/faces/src';
import { NEW_CHAT } from '../../src/state/speaker';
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
import { ONE_CHAT } from '../../src/state/one-chat';
import { book, useLeg } from '../../src/transport/trail-book';
import { modeOf } from '../../src/transport/trail-leg';
import { isTrail } from '../../src/transport/trails';
import { findChatId } from '../../src/notify/push-link';
import { isAway } from '../../src/transport/away';
import { dresser } from '../../src/state/dress';
import { useThreads } from '../../src/ui/use-crew';
import { useOpenChat } from '../../src/ui/use-open-chat';
import { usePhone } from '../../src/ui/use-phone';
import { headProjectOf } from '../../src/state/chat-route';
import { recallVoice, recentProject, rememberFace, useTeam } from '../../src/ui/use-team';

enum Sheet {
  None = 'none',
  Agent = 'agent',
  Chats = 'chats'
}

type Params = { id: string; project?: string; on?: string; computer?: string; draft?: string; scroll?: string; fixed?: string };

export default function ThreadScreen() {
  const params = useLocalSearchParams<Params>();
  const threads = useThreads();
  const resolved = findChatId(book, threads, params.id, modeOf(ONE_CHAT));
  const anchor = useRef({ id: resolved, key: resolved });
  if (ONE_CHAT && anchor.current.id === 'new' && isTrail(resolved)) {
    anchor.current.id = resolved;
  } else if (anchor.current.id !== resolved) {
    anchor.current = { id: resolved, key: resolved };
  }

  return <Chat key={anchor.current.key} {...params} id={resolved} />;
}

function Chat({ id, project, on, computer, draft, scroll, fixed }: Params) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState(ChatStatus.Idle);
  const [sheet, setSheet] = useState(Sheet.None);
  const [dressed, setDressed] = useState<FeegoLook | undefined>();
  const [failure, setFailure] = useState('');
  const transport = useTransport();
  const phone = usePhone();
  const { speak } = useTeam();
  const leg = useLeg(id);
  useOpenChat(id === 'new' ? null : id);
  const dress = useMemo(() => dresser((look) => transport.setFace(id, look).then(() => rememberFace(leg.chat, look)), setDressed, setFailure), [transport, id, leg.chat]);

  const known = thread ?? recallVoice(leg.chat);
  const named = leg.project ?? known?.project ?? project;
  const where = named ?? recentProject();
  const swap = (params: Params) => (setSheet(Sheet.None), router.setParams({ project: undefined, on: undefined, computer: undefined, draft: undefined, scroll: undefined, ...params }));
  const speaker = known ? speak({ ...known, ...(dressed && { face: dressed }) }) : NEW_CHAT;
  const head = phone ? <ChatHead speaker={speaker} project={headProjectOf(named)} status={status} onPress={() => setSheet(Sheet.Agent)} /> : <ThreadHeader id={id} thread={thread} status={status} />;
  const dressable = id !== 'new' && !isAway(leg.chat) && Boolean(known?.persona);

  return (
    <Screen body={Body.Fixed} actions={[<ChatEditorButton key="editor" chat={id} project={where} />]} center={head}>
      <ThreadView id={id} face={dressed} project={project} on={on} computer={computer} fixed={fixed !== undefined} seed={{ draft, scroll: scroll ? Number(scroll) : undefined }} onThread={setThread} onStatus={setStatus} />
      {sheet === Sheet.Agent ? <AgentSheet thread={id} project={where} speaker={speaker} onDress={dressable ? dress : null} failure={failure} onChats={() => setSheet(Sheet.Chats)} onClose={() => setSheet(Sheet.None)} /> : null}
      {sheet === Sheet.Chats ? <ProjectChatsSheet project={where} current={id} onPick={(chat) => swap({ id: chat })} onNew={() => swap({ id: 'new', project: where })} onClose={() => setSheet(Sheet.None)} /> : null}
    </Screen>
  );
}
