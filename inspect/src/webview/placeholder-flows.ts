import { StepKind, slugOf, type LoadedFlow } from '../host/flow-record';
import { DeviceMode } from './flow-devices.svelte';

type PlaceholderFlow = { name: string; steps: readonly string[] };

export const PLACEHOLDER_FLOWS: readonly PlaceholderFlow[] = [
  { name: 'Sign up', steps: ['Landing', 'Details', 'Verify', 'Welcome'] },
  { name: 'Checkout', steps: ['Cart', 'Shipping', 'Payment', 'Receipt'] },
  { name: 'Onboarding', steps: ['Welcome', 'Profile', 'Invite'] },
  { name: 'Settings', steps: ['Menu', 'Profile', 'Billing'] },
  { name: 'Search', steps: ['Search', 'Results', 'Detail'] }
];

const VIEWPORTS: Record<DeviceMode, { w: number; h: number }> = {
  [DeviceMode.Desktop]: { w: 1280, h: 800 },
  [DeviceMode.Phone]: { w: 390, h: 844 }
};

const SLUG_PREFIX = 'placeholder';

const loadedOf = ({ name, steps }: PlaceholderFlow, mode: DeviceMode): LoadedFlow => ({
  flow: { name, slug: `${SLUG_PREFIX}-${slugOf(name)}`, start: '/', viewport: VIEWPORTS[mode], steps: steps.map((label) => ({ url: '/', kind: StepKind.Navigate, label, src: null, box: null, image: '' })) },
  images: {}
});

const givenWay = (real: number, analyzing: boolean): number => {
  if (real === 0) {
    return 0;
  }

  return analyzing ? real : PLACEHOLDER_FLOWS.length;
};

export const placeholdersFor = (real: number, analyzing: boolean, mode: DeviceMode): LoadedFlow[] => PLACEHOLDER_FLOWS.slice(givenWay(real, analyzing)).map((flow) => loadedOf(flow, mode));
