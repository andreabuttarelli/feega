import { PhoneState, type PhonePort, type PhoneView } from '../../../inspect/src/host/phone-port';
import type { PhoneGate } from '../../../inspect/src/host/share/phone-gate';
import { phoneLinkOf } from '../../../packages/share-protocol/src/phone-link';
import type { HostConfig } from './files';
import { hostKeyPrint } from './key-print';
import type { LinkEnd } from './link';

export type PhonePortDeps = {
  register: () => Promise<HostConfig | null>;
  keys: () => Promise<{ publicKey: string; privateKey: string }>;
  gate: (hostId: string) => Promise<PhoneGate>;
  link: (opening: { config: HostConfig; privateKey: string; publicKey: string; phones: PhoneGate }) => Promise<LinkEnd>;
  access: (hostId: string, remote: boolean) => Promise<boolean>;
};

type Running = { config: HostConfig; gate: PhoneGate; publicKey: string };

export function phonePort(deps: PhonePortDeps): PhonePort {
  let running: Running | null = null;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((handle) => handle());

  const phonesOf = (gate: PhoneGate) => gate.devices().map(({ id, name, lastUsedAt }) => ({ id, name, lastUsedAt }));

  const start = async (config: HostConfig): Promise<Running> => {
    if (running) {
      return running;
    }

    const { publicKey, privateKey } = await deps.keys();
    const gate = await deps.gate(config.id);
    gate.onEnrolled(tell);
    gate.onRemoved(tell);
    running = { config, gate, publicKey };
    void deps.link({ config, privateKey, publicKey, phones: gate });

    return running;
  };

  const show = async (): Promise<PhoneView> => {
    const config = await deps.register();
    if (!config) {
      return { state: PhoneState.SignIn, phones: [] };
    }

    const { gate, publicKey } = await start(config);

    return { state: PhoneState.Ready, link: phoneLinkOf(config.web, { hostId: config.id, keyPrint: hostKeyPrint(publicKey), token: gate.open() }), phones: phonesOf(gate) };
  };

  const list = async (): Promise<PhoneView> => ({ state: PhoneState.Ready, phones: running ? phonesOf(running.gate) : [] });

  const remove = async (id: string): Promise<PhoneView> => {
    running?.gate.remove(id);

    return list();
  };

  const browsersOff = async (): Promise<PhoneView> => {
    const off = running ? await deps.access(running.config.id, false) : true;

    return { state: off ? PhoneState.Off : PhoneState.Unavailable, phones: running ? phonesOf(running.gate) : [] };
  };

  const changed = (handle: () => void) => (listeners.add(handle), () => void listeners.delete(handle));

  return { show, list, remove, browsersOff, changed };
}
