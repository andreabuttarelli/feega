import { FlowAudience, type LoadedFlow } from '../host/flow-record';
import { parentOf } from './flow-branch';
import { deviceOfFlow, type DeviceMode } from './flow-devices.svelte';
import { FlowMark } from './flow-status';

export enum FlowsView {
  Journeys = 'journeys',
  States = 'states',
  Map = 'map'
}

export type JourneyFilter = { audience: FlowAudience; mode: DeviceMode; query: string };

export const audienceOf = (loaded: LoadedFlow): FlowAudience => loaded.flow.audience ?? FlowAudience.Human;

const mentions = ({ flow }: LoadedFlow, query: string) => [flow.name, ...flow.steps.flatMap((step) => [step.label, step.url])].some((text) => text.toLowerCase().includes(query));

export function journeysShown(flows: LoadedFlow[], { audience, mode, query }: JourneyFilter): LoadedFlow[] {
  const all = flows.map((loaded) => loaded.flow);
  const rootOf = (loaded: LoadedFlow) => flows.find((one) => one.flow === parentOf(loaded.flow, all)) ?? loaded;
  const wanted = query.trim().toLowerCase();
  const found = new Set(flows.filter((loaded) => mentions(loaded, wanted)).map(rootOf));

  return flows.filter((loaded) => {
    const root = rootOf(loaded);
    const onDevice = audience === FlowAudience.Agent || deviceOfFlow(root) === mode;

    return audienceOf(root) === audience && onDevice && found.has(root);
  });
}

export type Attention = { broken: string[]; findings: number; withFindings: string | null };

export function attentionOf(flows: LoadedFlow[], marks: Record<string, FlowMark>): Attention {
  const found = flows.filter((loaded) => (loaded.flow.findings?.length ?? 0) > 0);

  return {
    broken: flows.filter((loaded) => marks[loaded.flow.slug] === FlowMark.Broken).map((loaded) => loaded.flow.slug),
    findings: found.reduce((sum, loaded) => sum + loaded.flow.findings!.length, 0),
    withFindings: found[0]?.flow.slug ?? null
  };
}
