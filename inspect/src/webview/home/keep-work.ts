import { whenQuiet } from '../canvas-pool';
import type { HomeBridge } from './home-bridge';
import { stageSpots } from './stage-picture';
import type { WorkMemory } from './work-memory';

const QUIET_MS = 500;
const PICTURE_QUIET_MS = 900;

let told: (() => void) | null = null;

export const workFlushed = () => {
  told?.();
  told = null;
};

export type KeepPorts = { ready: () => boolean; now: () => WorkMemory; send: (work: WorkMemory) => void; stage: () => string; settle: () => Promise<void>; bridge: Pick<HomeBridge, 'onFlush' | 'flushed' | 'keepStage'> | undefined };

export function keepWork({ ready, now, send, stage, settle, bridge }: KeepPorts) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pictureTimer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;

  const picture = () => {
    clearTimeout(pictureTimer);
    pictureTimer = undefined;
    const spots = document.hidden ? [] : stageSpots(document);
    spots.length > 0 && bridge?.keepStage(stage(), spots);
  };

  const pictureSoon = () => {
    if (!bridge) {
      return;
    }
    clearTimeout(pictureTimer);
    pictureTimer = setTimeout(() => whenQuiet(picture), PICTURE_QUIET_MS);
  };

  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    dirty = false;
    send(now());
  };

  const changed = () => {
    if (!bridge || !ready()) {
      return;
    }
    dirty = true;
    timer ??= setTimeout(save, QUIET_MS);
    pictureSoon();
  };

  bridge?.onFlush(() => {
    pictureTimer !== undefined && picture();
    if (!ready()) {
      bridge.flushed();
      return;
    }
    const settled = settle();
    told = () => void settled.then(bridge.flushed);
    save();
  });

  window.addEventListener('pagehide', () => (timer !== undefined || dirty) && save());

  bridge && document.addEventListener('scroll', (event) => (event.target as Element | null)?.matches?.('[data-chat-scroller]') && changed(), true);

  return { changed, pictureSoon, saveNow: save };
}
