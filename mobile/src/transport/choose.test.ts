import { describe, expect, it } from 'vitest';
import { HostPresence, Route, chooseTransport } from './choose';
import type { Transport } from './types';

const named = (route: Route): Transport => ({ route }) as Transport;

const adapters = { [Route.Host]: named(Route.Host), [Route.Cloud]: named(Route.Cloud) };

describe('chooseTransport', () => {
  it('uses the host when the computer is online', () => {
    expect(chooseTransport(adapters, HostPresence.Online).route).toBe(Route.Host);
  });

  it('falls back to the cloud when the computer is offline', () => {
    expect(chooseTransport(adapters, HostPresence.Offline).route).toBe(Route.Cloud);
  });
});
