import type { LoadedFlow } from '../host/flow-record';
import { boxOfDevice, viewFromFlow } from './board-view';
import type { NewView } from './boards-state.svelte';
import { PHONE_MAX_WIDTH } from './flow-fold';
import { Size } from './sizes';

export function viewOfStep(flows: LoadedFlow[], slug: string, index: number): NewView | null {
  const loaded = flows.find((one) => one.flow.slug === slug);
  if (!loaded) {
    return null;
  }
  const device = loaded.flow.viewport.w <= PHONE_MAX_WIDTH ? Size.Phone : Size.Desktop;

  return { ...viewFromFlow(loaded.flow, index + 1, device), size: boxOfDevice(device) };
}
