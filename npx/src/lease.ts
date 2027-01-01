import { ToHost, ToView, type ChatRow, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import { leaseHost, type LeaseHost, type LeaseMode } from '../../inspect/src/lease/host';
import type { Transport } from '../../inspect/src/host/platform';

export const LEASE_TICK_MS = 15_000;

const PERSON_USE: ReadonlySet<string> = new Set([ToHost.Active, ToHost.Edit, ToHost.EditMany, ToHost.AiSend, ToHost.AiAnswer, ToHost.AgentRunApprove, ToHost.Selected, ToHost.View]);
const AGENT_WORK: ReadonlySet<string> = new Set([ToView.AgentStep, ToView.AgentPoint]);

const isWorking = (chats: ChatRow[]): boolean => chats.some((chat) => chat.running && !chat.waiting);

export function leasedTransport(transport: Transport, host: LeaseHost): { transport: Transport; beat: () => void } {
  let working = false;

  const leased: Transport = {
    send: (message) => {
      if (message.kind === ToView.AiChats) {
        working = isWorking(message.chats);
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

  return { transport: leased, beat: () => (working ? host.use() : undefined) };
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
  const leased = leasedTransport(transport, host);
  timers.every(() => {
    leased.beat();
    void host.tick();
  }, LEASE_TICK_MS);

  return leased.transport;
}
