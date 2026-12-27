import { FlowAudience, type LoadedFlow } from '../host/flow-record';
import type { CanvasView } from './canvas-view';
import { deviceChoice, deviceModeOf, deviceOfFlow, type DeviceMode } from './flow-devices.svelte';
import type { Results, FlowMark } from './flow-status';
import type { FlowsFocus } from './flows-focus';
import { audienceOf, journeysShown } from './journeys';

const nothing = () => undefined;

export const journeys = $state<{ flows: LoadedFlow[]; results: Results; marks: Record<string, FlowMark>; replaying: string | null; account: boolean; analyzing: boolean; signinIcon?: string; landing: FlowsFocus | null; open: (url: string) => void; ask: (prompt: string) => void; signIn: () => void }>({ flows: [], results: {}, marks: {}, replaying: null, account: false, analyzing: false, landing: null, open: nothing, ask: nothing, signIn: nothing });

export const journeyPick = $state<{ audience: FlowAudience | null; query: string; jump: string | null; camera: CanvasView | null; landed: FlowsFocus | null }>({ audience: null, query: '', jump: null, camera: null, landed: null });

const ofAudience = (audience: FlowAudience) => journeys.flows.filter((loaded) => audienceOf(loaded) === audience);

export const shownAudience = (): FlowAudience => journeyPick.audience ?? (ofAudience(FlowAudience.Human).length === 0 && ofAudience(FlowAudience.Agent).length > 0 ? FlowAudience.Agent : FlowAudience.Human);

export const shownMode = (): DeviceMode => deviceModeOf(deviceChoice.chosen, journeys.flows);

export const shownJourneys = (): LoadedFlow[] => journeysShown(journeys.flows, { audience: shownAudience(), mode: shownMode(), query: journeyPick.query });

export function jumpTo(slug: string) {
  const loaded = journeys.flows.find((one) => one.flow.slug === slug);
  if (!loaded) {
    return;
  }
  journeyPick.query = '';
  journeyPick.audience = audienceOf(loaded);
  journeyPick.audience === FlowAudience.Human && (deviceChoice.chosen = deviceOfFlow(loaded));
  journeyPick.jump = slug;
}
