export type Wire = { kind: string; [key: string]: any };

export interface HostLink {
  send(message: Wire): void;
  listen(handle: (message: Wire) => void): () => void;
  closed(handle: () => void): () => void;
  close(): void;
}

export type Chat = { id: string; agent: string; project: string; title: string; updatedAt: number; running: boolean };

export type ProposalCard = { id: string; agent: string; project: string; route: string; line: string };

export type ApprovalCard = { id: string; chat: string; permission: string; agent: string; project: string; line: string; reason?: string; allowId: string | null; denyId: string | null; expiresAt: number };

export enum ChatEventKind {
  Text = 'text',
  Done = 'done',
  Failed = 'failed'
}

export type ChatEvent = { chat: string; kind: ChatEventKind; text?: string };

export type Say = { text: string; chat?: string; agent?: string; project?: string };

const ToHost = {
  ChatsList: 'ai-list',
  Send: 'ai-send',
  ProposalsList: 'proposals-list',
  ProposalAccept: 'proposal-accept',
  ProposalDiscard: 'proposal-discard',
  ApprovalsList: 'approvals-list',
  Answer: 'ai-answer'
} as const;

const ToClient = {
  Chats: 'ai-chats',
  Proposals: 'proposals',
  Approvals: 'approvals',
  Event: 'ai-event'
} as const;

const READY = 'ready';
const LINK_LOST = 'The connection to the computer was lost.';
const NO_ANSWER = 'The computer did not answer in time.';
export const ANSWER_TIMEOUT_MS = 8000;

export class HostSilent extends Error {}

const EVENT_KIND: Record<string, ChatEventKind> = {
  text: ChatEventKind.Text,
  done: ChatEventKind.Done,
  failed: ChatEventKind.Failed
};

const chatOf = (row: Wire): Chat => ({ id: row.id, agent: row.agent, project: row.slug ?? '', title: row.title, updatedAt: row.updatedAt, running: Boolean(row.running) });

const cardOf = (row: Wire): ProposalCard => ({ id: row.id, agent: row.agent, project: row.project, route: row.route, line: row.line });

export class HostClient {
  private lost = false;
  private pending = new Set<() => void>();

  constructor(private link: HostLink, private timeoutMs: number = ANSWER_TIMEOUT_MS) {
    link.closed(() => {
      this.lost = true;
      this.pending.forEach((fail) => fail());
    });
  }

  private ask<T>(request: Wire, answer: (message: Wire) => T | undefined): Promise<T> {
    return new Promise((resolve, reject) => {
      if (this.lost) {
        reject(new Error(LINK_LOST));
        return;
      }

      const finish = (settle: () => void) => {
        stop();
        clearTimeout(timer);
        this.pending.delete(lose);
        settle();
      };
      const lose = () => finish(() => reject(new Error(LINK_LOST)));
      const timer = setTimeout(() => finish(() => reject(new HostSilent(NO_ANSWER))), this.timeoutMs);
      const stop = this.link.listen((message) => {
        const value = answer(message);
        if (value !== undefined) {
          finish(() => resolve(value));
        }
      });

      this.pending.add(lose);
      this.link.send(request);
    });
  }

  chats(): Promise<Chat[]> {
    return this.ask({ kind: ToHost.ChatsList }, (message) => (message.kind === ToClient.Chats ? message.chats.map(chatOf) : undefined));
  }

  proposals(): Promise<ProposalCard[]> {
    return this.ask({ kind: ToHost.ProposalsList }, (message) => (message.kind === ToClient.Proposals ? message.proposals.filter((row: Wire) => row.state === READY).map(cardOf) : undefined));
  }

  approvals(): Promise<ApprovalCard[]> {
    return this.ask({ kind: ToHost.ApprovalsList }, (message) => (message.kind === ToClient.Approvals ? (message.approvals as ApprovalCard[]) : undefined));
  }

  async allow(card: ApprovalCard): Promise<void> {
    card.allowId && this.link.send({ kind: ToHost.Answer, id: card.permission, optionId: card.allowId, chat: card.chat });
  }

  async deny(card: ApprovalCard): Promise<void> {
    this.link.send({ kind: ToHost.Answer, id: card.permission, optionId: card.denyId, chat: card.chat });
  }

  async say({ text, chat, agent, project }: Say): Promise<void> {
    const target = chat ? { chat } : { run: agent, slug: project };

    this.link.send({ kind: ToHost.Send, text, context: null, images: [], ...target });
  }

  async accept(id: string): Promise<void> {
    this.link.send({ kind: ToHost.ProposalAccept, id });
  }

  async discard(id: string): Promise<void> {
    this.link.send({ kind: ToHost.ProposalDiscard, id });
  }

  watch(onEvent: (event: ChatEvent) => void): () => void {
    return this.link.listen((message) => {
      if (message.kind !== ToClient.Event) {
        return;
      }

      const kind = EVENT_KIND[message.event.kind];
      if (kind) {
        onEvent({ chat: message.chat, kind, ...(message.event.text !== undefined && { text: message.event.text }) });
      }
    });
  }

  close(): void {
    this.link.close();
  }
}
