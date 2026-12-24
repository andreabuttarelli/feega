import type { Helper } from './dictation';
import { HelperEventKind, type HelperEvent } from './dictation-events';

export class MicBusy extends Error {}

type Spawn = (on: (event: HelperEvent) => void, recordTo: string) => Promise<Helper>;

export function leased(spawn: Spawn): Spawn {
  let held = false;

  return async (on, recordTo) => {
    if (held) {
      throw new MicBusy('the microphone is already in use');
    }
    held = true;
    const release = () => {
      held = false;
    };

    return spawn((event) => {
      if (event.kind === HelperEventKind.Exit) {
        release();
      }
      on(event);
    }, recordTo).catch((error: unknown) => {
      release();

      return Promise.reject(error);
    });
  };
}
