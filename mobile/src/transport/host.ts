import { EventKind, ItemKind, ProposalState, Route, ToolState, Verdict, type Item, type Proposal, type Thread, type ThreadEvent, type ToolStep, type Transport, type Unsubscribe } from './types';

type Wire = { kind: string; [key: string]: any };

export interface HostLink {
  send(message: Wire): void;
  listen(handle: (message: Wire) => void): Unsubscribe;
}

const REDO_UNSUPPORTED = 'Redo needs the host to accept it: the editor protocol has no redo message yet.';

const TOOL_STATE: Record<string, ToolState> = {
  pending: ToolState.Running,
  running: ToolState.Running,
  done: ToolState.Done,
  failed: ToolState.Failed
};

const PROPOSAL_STATE: Record<string, ProposalState> = {
  ready: ProposalState.Ready,
  accepted: ProposalState.Accepted,
  discarded: ProposalState.Discarded,
  failed: ProposalState.Discarded
};

const stepOf = (tool: Wire): ToolStep => ({ id: tool.id, title: tool.title, state: TOOL_STATE[tool.status] ?? ToolState.Running });

const ITEM: Record<string, (item: Wire) => Item | null> = {
  user: (item) => ({ kind: ItemKind.User, text: item.text }),
  agent: (item) => ({ kind: ItemKind.Agent, text: item.text }),
  tool: (item) => ({ kind: ItemKind.Tool, tool: stepOf(item.tool) })
};

const EVENT: Record<string, (event: Wire) => ThreadEvent | null> = {
  text: (event) => ({ kind: EventKind.Delta, text: event.text }),
  tool: (event) => ({ kind: EventKind.Tool, tool: stepOf(event.tool) }),
  done: () => ({ kind: EventKind.Finished }),
  failed: () => ({ kind: EventKind.Finished })
};

const proposalOf = (row: Wire): Proposal => ({
  id: row.id,
  agent: row.agent,
  title: row.line,
  route: row.route,
  summary: row.line,
  paths: [],
  pr: null,
  note: null,
  state: PROPOSAL_STATE[row.state] ?? ProposalState.Ready,
  beforeUrl: '',
  afterUrl: '',
  project: row.project
});

export class HostTransport implements Transport {
  constructor(private link: HostLink, readonly route: Route = Route.Host) {}

  private ask<T>(request: Wire, answer: (message: Wire) => T | undefined): Promise<T> {
    return new Promise((resolve) => {
      const stop = this.link.listen((message) => {
        const value = answer(message);
        if (value === undefined) {
          return;
        }

        stop();
        resolve(value);
      });
      this.link.send(request);
    });
  }

  listThreads(): Promise<Thread[]> {
    return this.ask({ kind: 'ai-list' }, (message) =>
      message.kind !== 'ai-chats'
        ? undefined
        : message.chats.map((chat: Wire) => ({ id: chat.id, agent: chat.agent, title: chat.title, last: '', updatedAt: chat.updatedAt, running: chat.running, project: chat.slug ?? '' }))
    );
  }

  history(threadId: string): Promise<Item[]> {
    return this.ask({ kind: 'ai-open', chat: threadId }, (message) =>
      message.kind !== 'ai-chat' || message.chat !== threadId ? undefined : message.items.flatMap((item: Wire) => ITEM[item.kind]?.(item) ?? [])
    );
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    return this.link.listen((message) => {
      if (message.kind !== 'ai-event' || message.chat !== threadId) {
        return;
      }

      const event = EVENT[message.event.kind]?.(message.event);
      event && onEvent(event);
    });
  }

  async send(threadId: string, text: string): Promise<void> {
    this.link.send({ kind: 'ai-send', text, context: null, images: [], chat: threadId });
  }

  proposals(): Promise<Proposal[]> {
    return this.ask({ kind: 'proposals-list' }, (message) => (message.kind === 'proposals' ? message.proposals.map(proposalOf) : undefined));
  }

  async decide(proposalId: string, verdict: Verdict): Promise<void> {
    if (verdict === Verdict.Redo) {
      throw new Error(REDO_UNSUPPORTED);
    }

    this.link.send({ kind: verdict === Verdict.Accept ? 'proposal-accept' : 'proposal-discard', id: proposalId });
  }
}
