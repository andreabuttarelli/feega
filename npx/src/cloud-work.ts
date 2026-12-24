import { ToHost, ToView, type Authored } from '../../inspect/src/messages';
import { CloudAct, type CloudWork } from '../../inspect/src/cloud-work';
import type { Transport } from '../../inspect/src/host/platform';

export const STATUS_FRESH_MS = 5_000;

type Api = { work: (act: CloudAct) => Promise<CloudWork> };

type Held = { atMs: number; work: Promise<CloudWork | null> };

export function sandboxWork(transport: Transport, api: Api, nowMs: () => number = Date.now): Transport {
  let held: Held | null = null;

  const ask = (act: CloudAct) => api.work(act).catch(() => null);

  function status(): Promise<CloudWork | null> {
    if (!held || nowMs() - held.atMs >= STATUS_FRESH_MS) {
      held = { atMs: nowMs(), work: ask(CloudAct.Status) };
    }

    return held.work;
  }

  async function run(act: CloudAct): Promise<CloudWork | null> {
    if (act === CloudAct.Status) {
      return status();
    }

    const work = await ask(act);
    held = null;

    return work;
  }

  return {
    send: (message) => transport.send(message),
    receive: (handle) =>
      transport.receive(async (message: Authored) => {
        if (message.kind !== ToHost.CloudWork) {
          return handle(message);
        }

        await transport.send({ kind: ToView.CloudWork, act: message.act, work: await run(message.act), ...(message.by && { for: message.by.userId }) });
      })
  };
}
