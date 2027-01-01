import { ToHost, ToView, type ChatRow, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import { leaseHost, type LeaseHost, type LeaseMode } from '../../inspect/src/lease/host';
import type { Transport } from '../../inspect/src/host/platform';

export const LEASE_TICK_MS = 15_000;
export const SILENT_WORK_MS = 20 * 60_000;

const PERSON_USE: ReadonlySet<string> = new Set([ToHost.Active, ToHost.Edit, ToHost.EditMany, ToHost.AiSend, ToHost.AiAnswer, ToHost.AgentRunApprove, ToHost.Selected, ToHost.View]);
const AGENT_WORK: ReadonlySet<string> = new Set([ToView.AgentStep, ToView.AgentPoint]);

const isWorking = (chat: ChatRow): boolean => chat.running && !chat.waiting;

export function leasedTransport(transport: Transport, host: LeaseHost, now: () => number): { transport: Transport; beat: () => void } {
  let aliveAt = new Map<string, number>();

  const heardChats = (chats: ChatRow[]) => {
    aliveAt = new Map(chats.filter(isWorking).map((chat) => [chat.id, aliveAt.get(chat.id) ?? now()]));
  };

  const heardAgent = (chat: string | undefined) => {
    if (chat !== undefined && aliveAt.has(chat)) {
      aliveAt.set(chat, now());
    }
  };

  const isAlive = () => [...aliveAt.values()].some((at) => now() - at <= SILENT_WORK_MS);

  const leased: Transport = {
    send: (message) => {
      if (message.kind === ToView.AiChats) {
        heardChats(message.chats);
      }
      if (message.kind === ToView.AiEvent) {
        heardAgent(message.chat);
      }
      if (AGENT_WORK.has(message.kind)) {
        host.use();
      }

      return transport.send(message);
    },
    receive: (handle) =>
      transport.receive((message: HostMessage) => {
        if (message.kind === ToHost.Stay) {
          return host.stay();
        }
        if (PERSON_USE.has(message.kind)) {
          host.use();
        }

        return message.kind === ToHost.Active ? undefined : handle(message);
      })
  };

  return { transport: leased, beat: () => (isAlive() ? host.use() : undefined) };
}

type Api = { lease: (mode: LeaseMode) => Promise<{ stopsInMs: number | null; because?: 'idle' | 'cap' }> };

type Timers = { every: (run: () => void, ms: number) => unknown };

const realTimers: Timers = { every: (run, ms) => (setInterval(run, ms) as unknown as { unref: () => void }).unref() };

export function sandboxLeased(transport: Transport, api: Api, timers: Timers = realTimers): Transport {
  const host = leaseHost({
    now: Date.now,
    report: (mode) => api.lease(mode),
    warn: (seconds, because) => void transport.send({ kind: ToView.StillThere, seconds, because } satisfies ViewMessage)
  });
  const leased = leasedTransport(transport, host, Date.now);
  timers.every(() => {
    leased.beat();
    void host.tick();
  }, LEASE_TICK_MS);

  return leased.transport;
}
