import { Device } from './frames';
import type { AgentLoop } from './loop-host';

const HOME = '/';
const DEVICES: readonly string[] = Object.values(Device);
const BAD_DEVICE = `Unknown device. Use one of: ${Object.values(Device).join(', ')}.`;
const NO_VARIANT = 'Compare needs a variant id: pass variant, from feega_variant_list.';

type Route = (query: URLSearchParams) => Promise<Record<string, unknown>>;

const deviceOf = (query: URLSearchParams, fallback?: Device): Device | undefined | null => {
  const given = query.get('device');
  if (given === null) {
    return fallback;
  }

  return DEVICES.includes(given) ? (given as Device) : null;
};

export const loopRoutes = (loop: AgentLoop): Record<string, Route> => ({
  '/look': async (query) => {
    const device = deviceOf(query, Device.Desktop);

    return device === null ? { error: BAD_DEVICE } : loop.look({ route: query.get('route') ?? HOME, device: device as Device, variant: query.get('variant') ?? undefined });
  },
  '/check': async (query) => {
    const device = deviceOf(query);

    return device === null ? { error: BAD_DEVICE } : loop.check({ route: query.get('route') ?? undefined, device: device as Device | undefined, variant: query.get('variant') ?? undefined });
  },
  '/compare': async (query) => {
    const device = deviceOf(query, Device.Desktop);
    const variant = query.get('variant');
    if (device === null) {
      return { error: BAD_DEVICE };
    }

    return variant === null ? { error: NO_VARIANT } : loop.compare({ route: query.get('route') ?? HOME, variant, device: device as Device });
  }
});
