import type { NewView } from './boards-state.svelte';
import { boxOfDevice } from './board-view';
import { replayOnFrame } from './canvas-shot';
import { Size } from './sizes';
import type { ViewStep } from '../../../packages/boards/src/view';

const SCROLL_TIMEOUT_MS = 8000;

export enum MenuSide {
  Below = 'below',
  Above = 'above'
}

export type Capture = { route: string; device: Size; custom?: number | null; steps?: ViewStep[]; frame: HTMLIFrameElement | null };

export async function captureView({ route, device, custom = null, steps = [], frame }: Capture): Promise<NewView> {
  const where = frame ? await replayOnFrame(frame, { kind: 'scrolls' }, SCROLL_TIMEOUT_MS) : null;

  return { route, device, size: boxOfDevice(device, custom), scroll: { top: where?.scrollY ?? 0, inner: where?.inner ?? [] }, steps };
}
