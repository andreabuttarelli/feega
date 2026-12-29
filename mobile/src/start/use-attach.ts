import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useApp } from '../app-state';
import { persisted } from '../persisted';
import { LAST_HOST_KEY } from '../transport/auto-connect';
import { ConnectionKind, type Connection } from '../transport/connect';
import type { PairingOffer } from '../transport/host-pair';
import { isExpiredCode } from '../transport/phone-auth';
import { HostKind, type Host } from '../transport/relay';

export { LAST_HOST_KEY };

const KIND_TO: Record<HostKind, ConnectionKind.Remote | ConnectionKind.Cloud> = { [HostKind.Own]: ConnectionKind.Remote, [HostKind.Cloud]: ConnectionKind.Cloud };

export const connectionTo = (host: Host): Connection => ({ kind: KIND_TO[host.kind], hostId: host.id, name: host.name });

export enum Attempt {
  Idle = 'idle',
  Busy = 'busy',
  Done = 'done',
  Failed = 'failed',
  Expired = 'expired'
}

type Trying = { attempt: Attempt; note: string };

const IDLE: Trying = { attempt: Attempt.Idle, note: '' };

export function useAttach() {
  const { use, pairWith, pairWithCode } = useApp();
  const [trying, setTrying] = useState(IDLE);
  const busy = useRef(false);

  const run = async (note: string, work: () => Promise<void>, landed: () => void) => {
    if (busy.current) {
      return;
    }

    busy.current = true;
    setTrying({ attempt: Attempt.Busy, note });
    try {
      await work();
      landed();
    } catch (error) {
      setTrying({ attempt: isExpiredCode(error) ? Attempt.Expired : Attempt.Failed, note: (error as Error).message });
    } finally {
      busy.current = false;
    }
  };

  const attach = (target: Connection | PairingOffer) =>
    run('name' in target ? `Connecting to ${target.name}…` : 'Connecting…', async () => {
      await ('kind' in target ? use(target) : pairWith(target));
      'hostId' in target && (await persisted.set(LAST_HOST_KEY, target.hostId));
    }, () => router.replace('/'));

  const attachCode = (text: string) => run('Connecting…', () => pairWithCode(text), () => setTrying({ attempt: Attempt.Done, note: '' }));

  const say = (note: string) => setTrying({ attempt: Attempt.Failed, note });

  return { ...trying, attach, attachCode, say, clear: () => setTrying(IDLE) };
}
