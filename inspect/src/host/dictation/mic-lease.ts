import type { Helper } from './dictation';
import { HelperEventKind, type HelperEvent } from './dictation-events';

export class MicBusy extends Error {}

type Spawn = (on: (event: HelperEvent) => void, recordTo: string) => Promise<Helper>;

export function micLease() {
  let held = false;

  return {
    take: () => {
      if (held) {
        throw new MicBusy('the microphone is already in use');
      }
      held = true;
    },
    give: () => {
      held = false;
    }
  };
}

export type Lease = ReturnType<typeof micLease>;

export function leased(spawn: Spawn, lease: Lease = micLease()): Spawn {
  return async (on, recordTo) => {
    lease.take();

    return spawn((event) => {
      if (event.kind === HelperEventKind.Exit) {
        lease.give();
      }
      on(event);
    }, recordTo).catch((error: unknown) => {
      lease.give();

      return Promise.reject(error);
    });
  };
}

export function leasedWarm(warm: Spawn, lease: Lease): Spawn {
  return async (on, recordTo) => {
    let mine = false;
    const helper = await warm((event) => {
      if (event.kind === HelperEventKind.Exit && mine) {
        lease.give();
      }
      on(event);
    }, recordTo);

    return {
      stop: helper.stop,
      wake: () => {
        lease.take();
        mine = true;
        helper.wake?.();
      }
    };
  };
}
