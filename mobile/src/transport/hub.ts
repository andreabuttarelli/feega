import { ItemKind, Route, type AgentState, type ChatSetup, type Item, type Proposal, type Roster, type StartTarget, type Thread, type ThreadEvent, type Transport, type Unsubscribe, type Verdict } from './types';

export type Source = { id: string; label: string; project?: string | null; reachable?: boolean; transport: Transport };

const SEPARATOR = '|';
const SOURCE_TIMEOUT_MS = 8000;

const within = <T,>(ms: number, work: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The computer did not answer in time.')), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });

const join = (source: string, id: string) => `${source}${SEPARATOR}${id}`;

const projectOf = (source: Source, reported: string): string => source.project || reported || source.label;

export const inProject = <T extends { project: string }>(items: T[], project: string | null): T[] => (project === null ? items : items.filter((item) => item.project === project));

export const projectNames = (threads: Thread[], proposals: Proposal[]): string[] => [...new Set([...threads, ...proposals].map((item) => item.project))];

export class Hub implements Transport {
  readonly route = Route.Host;

  constructor(private sources: Source[], private timeoutMs: number = SOURCE_TIMEOUT_MS) {}

  private owner(id: string): { source: Source; local: string } {
    const cut = id.indexOf(SEPARATOR);
    const source = this.sources.find((candidate) => candidate.id === id.slice(0, cut));
    if (!source) {
      throw new Error(`No connected computer named ${id.slice(0, cut)}.`);
    }

    return { source, local: id.slice(cut + 1) };
  }

  private async gather<T>(read: (source: Source) => Promise<T[]>): Promise<T[]> {
    const settled = await Promise.allSettled(this.sources.map((source) => within(this.timeoutMs, read(source))));

    return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  }

  async listThreads(): Promise<Thread[]> {
    const rows = await this.gather(async (source) => (await source.transport.listThreads()).map((thread) => ({ ...thread, id: join(source.id, thread.id), project: projectOf(source, thread.project) })));

    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  private first(): Source {
    const source = this.sources.find((candidate) => candidate.reachable !== false) ?? this.sources[0];
    if (!source) {
      throw new Error('Connect a computer first.');
    }

    return source;
  }

  async start(text: string, target?: StartTarget): Promise<string> {
    const source = this.first();

    return join(source.id, await source.transport.start(text, target));
  }

  roster(): Promise<Roster> {
    return this.first().transport.roster();
  }

  setAgentState(slug: string, state: AgentState): Promise<void> {
    return this.first().transport.setAgentState(slug, state);
  }

  policy(onChange: (policy: string) => void): Unsubscribe {
    return this.first().transport.policy(onChange);
  }

  setPolicy(policy: string): Promise<void> {
    return this.first().transport.setPolicy(policy);
  }

  setup(threadId: string, onChange: (setup: Partial<ChatSetup>) => void): Unsubscribe {
    const { source, local } = this.owner(threadId);

    return source.transport.setup(local, onChange);
  }

  setConfig(threadId: string, config: string, value: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.setConfig(local, config, value);
  }

  setMode(threadId: string, mode: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.setMode(local, mode);
  }

  upgrade(threadId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.upgrade(local);
  }

  async proposals(): Promise<Proposal[]> {
    return this.gather(async (source) => (await source.transport.proposals()).map((proposal) => ({ ...proposal, id: join(source.id, proposal.id), project: projectOf(source, proposal.project) })));
  }

  answer(threadId: string, permissionId: string, optionId: string | null): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.answer(local, permissionId, optionId);
  }

  stop(threadId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.stop(local);
  }

  unqueue(threadId: string, queuedId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.unqueue(local, queuedId);
  }

  retry(threadId: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.retry(local);
  }

  detail(onChange: (level: string) => void): Unsubscribe {
    const stops = this.sources.map((source) => source.transport.detail(onChange));

    return () => stops.forEach((stop) => stop());
  }

  async setDetail(level: string): Promise<void> {
    await Promise.all(this.sources.map((source) => source.transport.setDetail(level)));
  }

  async history(threadId: string): Promise<Item[]> {
    const { source, local } = this.owner(threadId);
    const items = await source.transport.history(local);

    return items.map((item) => (item.kind === ItemKind.Peer && item.from.chat !== null ? { ...item, from: { ...item.from, chat: join(source.id, item.from.chat) } } : item));
  }

  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    const { source, local } = this.owner(threadId);

    return source.transport.watch(local, onEvent);
  }

  async send(threadId: string, text: string): Promise<void> {
    const { source, local } = this.owner(threadId);

    return source.transport.send(local, text);
  }

  async decide(proposalId: string, verdict: Verdict): Promise<void> {
    const { source, local } = this.owner(proposalId);

    return source.transport.decide(local, verdict);
  }
}
